#!/usr/bin/env node
/**
 * SPARK Pi GPS HTTP Bridge
 * ─────────────────────────────────────────────────────────────────
 * Maintains a persistent TCP connection to gpsd (localhost:2947),
 * caches the latest TPV fix, and exposes it as a JSON HTTP endpoint
 * the Chromium renderer can reach via fetch().
 *
 * Why a persistent gpsd connection (not per-request):
 *   gpsd uses a watch/unwatch protocol. Reconnecting on every HTTP
 *   request would lose fixes between requests and create spurious
 *   client churn on gpsd. One persistent connection receives every
 *   TPV at ~1 Hz and the HTTP endpoint simply returns the cache.
 *
 * Port:   4177  (4173=spark-serve, 4174=power, 4175=wifi, 4176=bt)
 * Origin: http://localhost:4173  (CORS — only the SPARK app may call)
 *
 * GPS hardware independence:
 *   This bridge does not reference /dev/ttyUSB*, /dev/ttyACM*, baud
 *   rates, or any specific GPS module. All device configuration
 *   belongs to gpsd (/etc/default/gpsd), not to SPARK.
 *
 * Stale-fix suppression:
 *   If the last TPV is older than STALE_MS, the bridge returns
 *   { available: false } — it never serves a stale position as
 *   current. NavigationService has its own watchdog as a second layer.
 *
 * Runtime: Node.js 20 (already installed by pi/setup.sh)
 * System dependency: gpsd (apt-get install gpsd gpsd-clients)
 * Install: see pi/systemd/spark-gps-bridge.service
 */

import http   from "node:http";
import net    from "node:net";

const HTTP_PORT   = 4177;
const GPSD_HOST   = "127.0.0.1";
const GPSD_PORT   = 2947;
const STALE_MS    = 3_000;   // suppress fixes older than this
const RECONNECT_MS = 5_000;  // delay before reconnecting to gpsd

const CORS_HEADERS = {
  "Access-Control-Allow-Origin":  "http://localhost:4173",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ─── Latest fix cache ────────────────────────────────────────────

/**
 * The most recently received valid TPV from gpsd.
 * null until the first fix with lat/lon arrives.
 */
let latestFix = null;

// ─── gpsd JSON protocol ──────────────────────────────────────────

/**
 * Parse a gpsd TPV object into our internal fix shape.
 * Returns null if the object lacks required lat/lon fields.
 *
 * gpsd TPV fields used:
 *   lat   — latitude degrees (required)
 *   lon   — longitude degrees (required)
 *   alt   — altitude metres MSL (optional)
 *   speed — speed m/s (optional)
 *   track — course over ground degrees true (optional, = heading)
 *   epx   — longitude error estimate metres (optional)
 *   epy   — latitude error estimate metres (optional)
 *   time  — ISO 8601 UTC time string (optional)
 *
 * accuracy: we derive a single scalar from epx/epy (root-sum-square).
 * When both are absent we report a conservative 50 m.
 */
function parseTpv(tpv) {
  if (typeof tpv.lat !== "number" || typeof tpv.lon !== "number") return null;

  // Validate and convert gpsd time to ms timestamp
  let timestamp = Date.now();
  if (typeof tpv.time === "string" && tpv.time.length > 0) {
    const parsed = Date.parse(tpv.time);
    if (!Number.isNaN(parsed) && parsed > 0) {
      timestamp = parsed;
    }
  }

  const epx = typeof tpv.epx === "number" ? tpv.epx : null;
  const epy = typeof tpv.epy === "number" ? tpv.epy : null;
  let accuracy = 50; // conservative default when error estimates absent
  if (epx !== null && epy !== null) {
    accuracy = Math.sqrt(epx * epx + epy * epy);
  } else if (epx !== null) {
    accuracy = epx;
  } else if (epy !== null) {
    accuracy = epy;
  }

  return {
    latitude:  tpv.lat,
    longitude: tpv.lon,
    accuracy:  Math.round(accuracy * 10) / 10,
    heading:   typeof tpv.track === "number" ? tpv.track   : null,
    speed:     typeof tpv.speed === "number" ? tpv.speed   : null,
    altitude:  typeof tpv.alt   === "number" ? tpv.alt     : null,
    timestamp,
    receivedAt: Date.now(), // wall-clock time this bridge received the fix
  };
}

// ─── gpsd TCP client ─────────────────────────────────────────────

let gpsdSocket    = null;
let gpsdBuffer    = "";
let reconnectTimer = null;
let reconnecting  = false;

function connectGpsd() {
  if (reconnecting) return;
  reconnecting = true;

  gpsdSocket = new net.Socket();
  gpsdBuffer = "";

  gpsdSocket.connect(GPSD_PORT, GPSD_HOST, () => {
    reconnecting = false;
    console.log("[spark-gps-bridge] Connected to gpsd");

    // Enable JSON watch mode — gpsd will now stream TPV objects
    gpsdSocket.write(JSON.stringify({ class: "WATCH", enable: true, json: true }) + "\n");
  });

  gpsdSocket.on("data", (chunk) => {
    gpsdBuffer += chunk.toString();

    // gpsd sends newline-delimited JSON objects
    let newlineIdx;
    while ((newlineIdx = gpsdBuffer.indexOf("\n")) !== -1) {
      const line = gpsdBuffer.slice(0, newlineIdx).trim();
      gpsdBuffer  = gpsdBuffer.slice(newlineIdx + 1);

      if (!line) continue;
      try {
        const obj = JSON.parse(line);
        if (obj.class === "TPV") {
          const fix = parseTpv(obj);
          if (fix !== null) {
            latestFix = fix;
          }
        }
        // SKY (satellite info), DEVICE, DEVICES, WATCH — silently ignored
      } catch {
        // Malformed JSON from gpsd — ignore the line, keep going
      }
    }
  });

  gpsdSocket.on("error", (err) => {
    // Connection refused = gpsd not running; reset = gpsd restarted
    if (err.code !== "ECONNREFUSED" && err.code !== "ECONNRESET") {
      console.warn("[spark-gps-bridge] gpsd socket error:", err.code);
    }
  });

  gpsdSocket.on("close", () => {
    gpsdSocket    = null;
    reconnecting  = false;
    // Schedule reconnect — gpsd may restart after a device is plugged in
    reconnectTimer = setTimeout(() => { connectGpsd(); }, RECONNECT_MS);
  });
}

// ─── HTTP response helpers ────────────────────────────────────────

function jsonResponse(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    ...CORS_HEADERS,
    "Content-Type":   "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

// ─── Route handler ───────────────────────────────────────────────

function handleLocation(res) {
  // No fix yet
  if (latestFix === null) {
    jsonResponse(res, 200, { available: false });
    return;
  }

  // Stale fix suppression — never serve a stale position as current
  const ageMs = Date.now() - latestFix.receivedAt;
  if (ageMs > STALE_MS) {
    jsonResponse(res, 200, { available: false });
    return;
  }

  jsonResponse(res, 200, {
    available:  true,
    latitude:   latestFix.latitude,
    longitude:  latestFix.longitude,
    accuracy:   latestFix.accuracy,
    heading:    latestFix.heading,
    speed:      latestFix.speed,
    altitude:   latestFix.altitude,
    timestamp:  latestFix.timestamp,
  });
}

// ─── HTTP server ──────────────────────────────────────────────────

const server = http.createServer((req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/spark/gps/location") {
    handleLocation(res);
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(HTTP_PORT, "127.0.0.1", () => {
  console.log(`[spark-gps-bridge] HTTP listening on http://127.0.0.1:${HTTP_PORT}/spark/gps/location`);
  console.log(`[spark-gps-bridge] Connecting to gpsd at ${GPSD_HOST}:${GPSD_PORT}`);
  connectGpsd();
});

server.on("error", (err) => {
  console.error("[spark-gps-bridge] HTTP server error:", err);
  process.exit(1);
});

// ─── Clean shutdown ───────────────────────────────────────────────

function shutdown() {
  if (reconnectTimer) clearTimeout(reconnectTimer);
  if (gpsdSocket) {
    try { gpsdSocket.destroy(); } catch { /* ignore */ }
  }
  process.exit(0);
}

process.on("SIGTERM", shutdown);
process.on("SIGINT",  shutdown);
