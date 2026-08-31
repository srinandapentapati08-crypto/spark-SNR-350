#!/usr/bin/env node
/**
 * SPARK Pi Display HTTP Bridge
 * ─────────────────────────────────────────────────────────────────
 * Discovers the available Linux backlight device (if any), reads the
 * current and maximum brightness values, and exposes them as JSON
 * endpoints the Chromium renderer can reach via fetch().
 *
 * Why this exists:
 *   LinuxDisplayAdapter.ts runs inside the Chromium renderer.
 *   Browser JavaScript cannot read or write /sys/class/backlight/*.
 *   This bridge runs as a companion systemd service and performs
 *   filesystem operations on behalf of the renderer.
 *
 * Port:   4178  (4173=serve, 4174=power, 4175=wifi, 4176=bt, 4177=gps)
 * Origin: http://localhost:4173  (CORS — only the SPARK app may call)
 *
 * Hardware independence:
 *   The bridge discovers the backlight device at startup by listing
 *   /sys/class/backlight/. It does NOT hardcode a device name.
 *   If multiple devices exist, the first one found is used.
 *   If no device exists (e.g. HDMI display), all endpoints return
 *   { available: false } — the rest of SPARK continues normally.
 *
 * Safety:
 *   - Brightness values are clamped to [0, maxBrightness] before writing.
 *   - The device path is discovered once at startup and validated.
 *   - No user-supplied path is ever used to construct a filesystem path.
 *   - Only the brightness file of the discovered device is written.
 *   - Bound to 127.0.0.1 only — not network-accessible.
 *
 * Runtime: Node.js 20 (already installed by pi/setup.sh)
 * System dependency: /sys/class/backlight/ (kernel backlight driver)
 * Install: see pi/systemd/spark-display-bridge.service
 */

import http from "node:http";
import fs   from "node:fs";
import path from "node:path";

const PORT              = 4178;
const BACKLIGHT_BASE    = "/sys/class/backlight";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin":  "http://localhost:4173",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ─── Backlight device discovery ──────────────────────────────────

/**
 * Discover the first usable backlight device under /sys/class/backlight.
 * Returns an object with:
 *   { devicePath, maxBrightness } on success
 *   null when no backlight device is available
 *
 * Called once at startup. The result is cached — device paths do not
 * change while the system is running.
 */
function discoverBacklight() {
  try {
    if (!fs.existsSync(BACKLIGHT_BASE)) {
      console.log("[spark-display-bridge] /sys/class/backlight not found — no backlight hardware");
      return null;
    }

    const entries = fs.readdirSync(BACKLIGHT_BASE);
    if (entries.length === 0) {
      console.log("[spark-display-bridge] /sys/class/backlight is empty — no backlight devices");
      return null;
    }

    for (const name of entries) {
      const devicePath    = path.join(BACKLIGHT_BASE, name);
      const maxFile       = path.join(devicePath, "max_brightness");
      const currentFile   = path.join(devicePath, "brightness");

      try {
        const maxRaw = fs.readFileSync(maxFile, "utf8").trim();
        const max    = parseInt(maxRaw, 10);
        if (!Number.isFinite(max) || max <= 0) continue; // malformed — skip

        // Verify we can read current brightness too
        fs.readFileSync(currentFile, "utf8");

        console.log(`[spark-display-bridge] Found backlight device: ${name} (max=${max})`);
        return { devicePath, maxBrightness: max, name };
      } catch {
        // Permission denied or unreadable — try next device
        continue;
      }
    }

    console.log("[spark-display-bridge] No usable backlight device found in /sys/class/backlight");
    return null;
  } catch (e) {
    console.warn("[spark-display-bridge] Backlight discovery error:", e.message);
    return null;
  }
}

// Discover once at startup
const backlight = discoverBacklight();

// ─── Brightness read/write ───────────────────────────────────────

/**
 * Read the current raw brightness value (integer).
 * Returns null on error.
 */
function readRawBrightness() {
  if (!backlight) return null;
  try {
    const raw = fs.readFileSync(
      path.join(backlight.devicePath, "brightness"),
      "utf8"
    ).trim();
    const val = parseInt(raw, 10);
    return Number.isFinite(val) ? val : null;
  } catch {
    return null;
  }
}

/**
 * Write a raw brightness value to the backlight device.
 * The value must be an integer in [0, maxBrightness].
 * @throws on permission error or write failure
 */
function writeRawBrightness(raw) {
  if (!backlight) throw new Error("No backlight device available");
  fs.writeFileSync(
    path.join(backlight.devicePath, "brightness"),
    String(raw),
    "utf8"
  );
}

/**
 * Convert SPARK brightness (0.0–1.0) to a raw device integer.
 * Clamped to [0, maxBrightness] before returning.
 */
function toRaw(level) {
  const clamped = Math.min(1, Math.max(0, level));
  return Math.round(clamped * backlight.maxBrightness);
}

/**
 * Convert a raw device integer to SPARK brightness (0.0–1.0).
 * Returns 1.0 on invalid input (safe — better to show too bright than black).
 */
function toLevel(raw) {
  if (!backlight || !Number.isFinite(raw) || backlight.maxBrightness <= 0) return 1;
  return Math.min(1, Math.max(0, raw / backlight.maxBrightness));
}

// ─── Response helpers ─────────────────────────────────────────────

function jsonResponse(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    ...CORS_HEADERS,
    "Content-Type":   "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    let data = "";
    req.on("data", (chunk) => { data += chunk; });
    req.on("end",  () => {
      try { resolve(JSON.parse(data || "{}")); }
      catch { reject(new Error("Invalid JSON body")); }
    });
    req.on("error", reject);
  });
}

// ─── Route handlers ───────────────────────────────────────────────

function handleGetState(res) {
  if (!backlight) {
    jsonResponse(res, 200, { available: false });
    return;
  }

  const raw   = readRawBrightness();
  if (raw === null) {
    // Device exists but read failed (e.g. transient permission error)
    jsonResponse(res, 200, { available: false });
    return;
  }

  jsonResponse(res, 200, {
    available:     true,
    level:         toLevel(raw),      // 0.0–1.0
    rawValue:      raw,
    maxRawValue:   backlight.maxBrightness,
    deviceName:    backlight.name,
  });
}

function handleSetBrightness(res, body) {
  if (!backlight) {
    jsonResponse(res, 200, { ok: false, error: "No backlight device" });
    return;
  }

  const { level } = body;

  // Validate: must be a finite number
  if (typeof level !== "number" || !Number.isFinite(level)) {
    jsonResponse(res, 400, { ok: false, error: "level must be a finite number" });
    return;
  }

  // Clamp to [0, 1] before converting — never write out-of-range values
  const raw = toRaw(level);

  try {
    writeRawBrightness(raw);
    jsonResponse(res, 200, {
      ok:    true,
      level: toLevel(raw),
      raw,
    });
  } catch (e) {
    // Permission denied writing /sys — root or special capability required
    jsonResponse(res, 500, {
      ok:    false,
      error: e.code === "EACCES"
        ? "Permission denied — brightness control requires write access to backlight device"
        : (e.message || "Write failed"),
    });
  }
}

// ─── HTTP server ──────────────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const url = req.url ?? "";

  try {
    if (req.method === "GET"  && url === "/spark/display/state")      { handleGetState(res);                          return; }
    if (req.method === "POST" && url === "/spark/display/brightness")  { handleSetBrightness(res, await readBody(req)); return; }
  } catch {
    if (!res.headersSent) {
      jsonResponse(res, 500, { error: "Internal server error" });
    }
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[spark-display-bridge] Listening on http://127.0.0.1:${PORT}/spark/display/*`);
  if (backlight) {
    console.log(`[spark-display-bridge] Backlight device: ${backlight.name}, max=${backlight.maxBrightness}`);
  } else {
    console.log("[spark-display-bridge] No backlight device — brightness control unavailable");
  }
});

server.on("error", (e) => {
  console.error("[spark-display-bridge] Server error:", e);
  process.exit(1);
});

process.on("SIGTERM", () => { process.exit(0); });
process.on("SIGINT",  () => { process.exit(0); });
