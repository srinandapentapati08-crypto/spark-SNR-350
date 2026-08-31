#!/usr/bin/env node
/**
 * SPARK Pi Wi-Fi HTTP Bridge
 * ─────────────────────────────────────────────────────────────────
 * A minimal Node.js HTTP server that exposes NetworkManager / nmcli
 * Wi-Fi operations as JSON endpoints the Chromium renderer can reach
 * via fetch().
 *
 * Why this exists:
 *   LinuxWiFiAdapter.ts runs inside the Chromium renderer process.
 *   Browser JavaScript cannot execute shell commands. This bridge
 *   runs as a system service alongside the app, executes nmcli on
 *   behalf of the renderer, and returns structured JSON responses.
 *
 * Port:  4175  (4173 = spark-serve, 4174 = spark-power-bridge)
 * Origin: http://localhost:4173  (CORS — only the SPARK app may call)
 *
 * Security:
 *   - Bound to 127.0.0.1 only — not reachable from the network.
 *   - Passwords are accepted in POST body JSON, never in URLs.
 *   - Passwords are NEVER logged anywhere in this file.
 *   - nmcli is called via execFile (array args, no shell expansion).
 *   - SSID and password are passed as separate arguments to execFile,
 *     which prevents shell injection regardless of their content.
 *
 * Runtime: Node.js 20 (already installed by pi/setup.sh)
 * System dependency: NetworkManager + nmcli
 * Install: see pi/systemd/spark-wifi-bridge.service
 */

import http      from "node:http";
import { execFile } from "node:child_process";

const PORT    = 4175;
const TIMEOUT = 15_000; // ms — nmcli scan can take up to 10 s

const CORS_HEADERS = {
  "Access-Control-Allow-Origin":  "http://localhost:4173",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ─── nmcli execution ────────────────────────────────────────────

/**
 * Execute nmcli with the given arguments.
 * Uses execFile (not exec/shell) so arguments are never shell-expanded.
 * This is the only place in this file where a subprocess is spawned.
 *
 * @returns stdout string on success
 * @throws  Error with a safe (non-credential) message on failure
 */
function nmcli(args) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("nmcli command timed out"));
    }, TIMEOUT);

    execFile("nmcli", args, { env: process.env }, (err, stdout, stderr) => {
      clearTimeout(timer);
      if (err) {
        // Produce a safe error message — never echo args (may contain password)
        const detail = (stderr || err.message || "unknown error")
          .split("\n")[0]          // first line only
          .replace(/password.*$/i, "[password redacted]") // belt-and-braces
          .trim();
        reject(new Error(`nmcli failed: ${detail}`));
      } else {
        resolve(stdout);
      }
    });
  });
}

// ─── Wi-Fi interface detection ──────────────────────────────────

let _wifiIface = null;

async function getWifiInterface() {
  if (_wifiIface) return _wifiIface;
  try {
    // List all devices, find the first wifi type
    const out = await nmcli(["-t", "-f", "DEVICE,TYPE", "device", "status"]);
    for (const line of out.split("\n")) {
      const parts = line.split(":");
      if (parts[1] === "wifi") {
        _wifiIface = parts[0];
        return _wifiIface;
      }
    }
  } catch { /* fall through */ }
  return null;
}

// ─── Response helpers ───────────────────────────────────────────

function json(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    ...CORS_HEADERS,
    "Content-Type":   "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function ok(res, body)    { json(res, 200, body); }
function err(res, msg, code = 500) { json(res, code, { error: msg }); }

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

// ─── Parsers ────────────────────────────────────────────────────

/**
 * Parse `nmcli -t -f SSID,BSSID,SIGNAL,SECURITY,FREQ dev wifi list` output.
 * nmcli -t uses colon as separator; escaped colons within fields are `\:`.
 * Returns an array of WiFiNetwork objects matching the TypeScript interface.
 */
function parseNetworks(raw, savedSsids, connectedSsid) {
  const networks = [];
  const seen = new Set();

  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;

    // Split on unescaped colons only
    const parts = line.split(/:(?<!\\:)/).map((p) => p.replace(/\\:/g, ":"));
    if (parts.length < 5) continue;

    const [ssid, bssid, signalRaw, security, freqRaw] = parts;
    if (!ssid || ssid === "--") continue;   // hidden / empty SSID
    if (seen.has(ssid)) continue;           // deduplicate by SSID
    seen.add(ssid);

    const signal   = Math.min(100, Math.max(0, parseInt(signalRaw, 10) || 0));
    const freq     = parseInt(freqRaw, 10) || 0;
    const secLower = (security || "").toLowerCase();

    let secType = "open";
    if (secLower.includes("wpa3"))     secType = "wpa3";
    else if (secLower.includes("wpa")) secType = "wpa2";
    else if (secLower.includes("wep")) secType = "wep";

    networks.push({
      ssid,
      bssid:     bssid || "",
      signal,
      security:  secType,
      frequency: freq,
      saved:     savedSsids.has(ssid),
      connected: ssid === connectedSsid,
    });
  }

  return networks;
}

/**
 * Parse `nmcli -t -f NAME,TYPE,DEVICE con show` to extract saved Wi-Fi SSIDs.
 * Returns a Set<string>.
 */
function parseSavedSsids(raw) {
  const ssids = new Set();
  for (const line of raw.split("\n")) {
    if (!line.trim()) continue;
    const parts = line.split(":");
    // TYPE field (index 1) is "802-11-wireless" for Wi-Fi connections
    if (parts[1] === "802-11-wireless" && parts[0]) {
      ssids.add(parts[0]);
    }
  }
  return ssids;
}

/**
 * Get the SSID of the currently active Wi-Fi connection.
 * Returns null if disconnected.
 */
async function getActiveSSID() {
  try {
    const out = await nmcli(
      ["-t", "-f", "ACTIVE,SSID,TYPE", "dev", "wifi"]
    );
    for (const line of out.split("\n")) {
      const parts = line.split(":");
      // ACTIVE:SSID:TYPE — look for yes + (non-empty SSID)
      if (parts[0] === "yes" && parts[1] && parts[1] !== "--") {
        return parts[1];
      }
    }
  } catch { /* disconnected or nmcli unavailable */ }
  return null;
}

/**
 * Get the currently connected WiFiNetwork object, or null.
 * Marked as async because it needs to do a scan to get signal/bssid.
 * For getConnectedNetwork() calls we avoid a full rescan — just read
 * the currently active device.
 */
async function buildConnectedNetwork() {
  try {
    const activeSsid = await getActiveSSID();
    if (!activeSsid) return null;

    // Get details for the active network without triggering a rescan
    const out = await nmcli(
      ["-t", "-f", "ACTIVE,SSID,BSSID,SIGNAL,SECURITY,FREQ", "dev", "wifi"]
    );
    for (const line of out.split("\n")) {
      const parts = line.split(/:(?<!\\:)/).map((p) => p.replace(/\\:/g, ":"));
      if (parts.length < 6) continue;
      const [active, ssid, bssid, signalRaw, security, freqRaw] = parts;
      if (active !== "yes" || ssid !== activeSsid) continue;

      const signal   = Math.min(100, Math.max(0, parseInt(signalRaw, 10) || 0));
      const freq     = parseInt(freqRaw, 10) || 0;
      const secLower = (security || "").toLowerCase();
      let secType = "open";
      if (secLower.includes("wpa3"))     secType = "wpa3";
      else if (secLower.includes("wpa")) secType = "wpa2";
      else if (secLower.includes("wep")) secType = "wep";

      return { ssid, bssid, signal, security: secType, frequency: freq, saved: true, connected: true };
    }
  } catch { /* fall through */ }
  return null;
}

// ─── Route handlers ─────────────────────────────────────────────

async function handleGetState(res) {
  // Return adapter state, connected network, and saved SSIDs
  try {
    const radioOut   = await nmcli(["radio", "wifi"]);
    const radioState = radioOut.trim().toLowerCase();
    const enabled    = radioState === "enabled";

    const connectedNetwork = enabled ? await buildConnectedNetwork() : null;

    let adapterState = enabled ? "on" : "off";
    if (!enabled) adapterState = "off";

    ok(res, { adapterState, connectedNetwork });
  } catch {
    // nmcli unavailable — return safe degraded state
    ok(res, { adapterState: "unavailable", connectedNetwork: null });
  }
}

async function handleScan(res) {
  try {
    // Get saved SSIDs first so we can annotate results
    const savedOut   = await nmcli(["-t", "-f", "NAME,TYPE,DEVICE", "con", "show"]);
    const savedSsids = parseSavedSsids(savedOut);
    const activeSsid = await getActiveSSID();

    // Trigger a rescan — this can take several seconds on real hardware
    const scanOut = await nmcli(
      ["-t", "-f", "SSID,BSSID,SIGNAL,SECURITY,FREQ", "dev", "wifi", "list", "--rescan", "yes"]
    );
    const networks = parseNetworks(scanOut, savedSsids, activeSsid);
    ok(res, { networks });
  } catch (e) {
    err(res, e.message || "Scan failed");
  }
}

async function handleGetSaved(res) {
  try {
    const savedOut   = await nmcli(["-t", "-f", "NAME,TYPE,DEVICE", "con", "show"]);
    const savedSsids = parseSavedSsids(savedOut);
    const activeSsid = await getActiveSSID();

    // Build minimal network objects for saved SSIDs (no signal data — no scan)
    const networks = [...savedSsids].map((ssid) => ({
      ssid,
      bssid:     "",
      signal:    0,
      security:  "wpa2",   // unknown without scanning — safe fallback
      frequency: 0,
      saved:     true,
      connected: ssid === activeSsid,
    }));
    ok(res, { networks });
  } catch (e) {
    err(res, e.message || "Failed to read saved networks");
  }
}

async function handleSetPower(res, body) {
  const on = body.on === true;
  try {
    await nmcli(["radio", "wifi", on ? "on" : "off"]);
    ok(res, { ok: true });
  } catch (e) {
    err(res, e.message || "Failed to set Wi-Fi power");
  }
}

async function handleConnect(res, body) {
  const { ssid, password } = body;
  if (typeof ssid !== "string" || !ssid) {
    err(res, "ssid is required", 400);
    return;
  }

  try {
    const iface = await getWifiInterface();
    // Build args array — password is a separate argument, NEVER shell-interpolated
    const args = ["dev", "wifi", "connect", ssid];
    if (iface) args.push("ifname", iface);
    if (typeof password === "string" && password.length > 0) {
      args.push("password", password);
      // NOTE: password is in args array passed to execFile, NOT to a shell.
      // execFile does not expand arguments through a shell — this is safe.
    }
    await nmcli(args);
    const connectedNetwork = await buildConnectedNetwork();
    ok(res, { ok: true, connectedNetwork });
  } catch (e) {
    // Safe message — the error from nmcli may mention credentials in some
    // edge cases; we already strip those in the nmcli() wrapper above.
    err(res, e.message || "Connection failed");
  }
}

async function handleDisconnect(res) {
  try {
    const iface = await getWifiInterface();
    if (!iface) { ok(res, { ok: true }); return; }
    await nmcli(["dev", "disconnect", iface]);
    ok(res, { ok: true });
  } catch (e) {
    err(res, e.message || "Disconnect failed");
  }
}

async function handleForget(res, body) {
  const { ssid } = body;
  if (typeof ssid !== "string" || !ssid) {
    err(res, "ssid is required", 400);
    return;
  }
  try {
    await nmcli(["con", "delete", ssid]);
    ok(res, { ok: true });
  } catch {
    // Connection may not exist in NM — treat as success (already forgotten)
    ok(res, { ok: true });
  }
}

// ─── Router ─────────────────────────────────────────────────────

const server = http.createServer(async (req, res) => {
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  const url = req.url ?? "";

  try {
    if (req.method === "GET"  && url === "/spark/wifi/state")   { await handleGetState(res);    return; }
    if (req.method === "GET"  && url === "/spark/wifi/scan")    { await handleScan(res);        return; }
    if (req.method === "GET"  && url === "/spark/wifi/saved")   { await handleGetSaved(res);    return; }
    if (req.method === "POST" && url === "/spark/wifi/power")   { await handleSetPower(res,  await readBody(req)); return; }
    if (req.method === "POST" && url === "/spark/wifi/connect") { await handleConnect(res,   await readBody(req)); return; }
    if (req.method === "POST" && url === "/spark/wifi/disconnect") { await handleDisconnect(res); return; }
    if (req.method === "POST" && url === "/spark/wifi/forget")  { await handleForget(res,    await readBody(req)); return; }
  } catch {
    if (!res.headersSent) err(res, "Internal server error");
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[spark-wifi-bridge] Listening on http://127.0.0.1:${PORT}/spark/wifi/*`);
});

server.on("error", (e) => {
  console.error("[spark-wifi-bridge] Server error:", e);
  process.exit(1);
});
