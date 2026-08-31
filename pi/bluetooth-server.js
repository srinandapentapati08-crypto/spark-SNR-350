#!/usr/bin/env node
/**
 * SPARK Pi Bluetooth HTTP Bridge
 * ─────────────────────────────────────────────────────────────────
 * A minimal Node.js HTTP server that exposes BlueZ / bluetoothctl
 * operations as JSON endpoints the Chromium renderer can reach via
 * fetch().
 *
 * Why this exists:
 *   LinuxBluetoothAdapter.ts runs inside the Chromium renderer.
 *   Browser JavaScript cannot execute shell commands. This bridge
 *   runs as a companion systemd service, executes bluetoothctl on
 *   behalf of the renderer, and returns structured JSON responses.
 *
 * Port:   4176  (4173=spark-serve, 4174=power-bridge, 4175=wifi-bridge)
 * Origin: http://localhost:4173  (CORS — only the SPARK app may call)
 *
 * Security:
 *   - Bound to 127.0.0.1 only — not network-accessible.
 *   - Device addresses validated as strict MAC format before use.
 *   - bluetoothctl commands use execFile (array args, no shell string).
 *   - No pairing PINs or sensitive info are logged.
 *   - Only explicit Bluetooth operations required by BluetoothService
 *     are exposed — no arbitrary command execution.
 *
 * What this does NOT implement:
 *   - A2DP audio routing (requires PipeWire/PulseAudio config, not bluetoothctl)
 *   - HFP/HSP phone calls
 *   - AVRCP media control
 *   - Bluetooth tethering
 *   These are separate capabilities beyond the BluetoothAdapter contract.
 *
 * Runtime: Node.js 20 (already installed by pi/setup.sh)
 * System dependency: BlueZ (bluetoothctl)
 * Install: see pi/systemd/spark-bluetooth-bridge.service
 */

import http           from "node:http";
import { execFile, spawn } from "node:child_process";

const PORT    = 4176;
const TIMEOUT = 15_000; // ms — pair/connect can take up to 12 s

const CORS_HEADERS = {
  "Access-Control-Allow-Origin":  "http://localhost:4173",
  "Access-Control-Allow-Methods": "GET, POST, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
};

// ─── MAC address validation ──────────────────────────────────────

const MAC_RE = /^([0-9A-Fa-f]{2}:){5}[0-9A-Fa-f]{2}$/;

function isValidMac(addr) {
  return typeof addr === "string" && MAC_RE.test(addr);
}

// ─── bluetoothctl execution ──────────────────────────────────────

/**
 * Run bluetoothctl with the given arguments using execFile.
 * Arguments are NEVER passed through a shell — they are array elements
 * passed directly to execFile, preventing command injection regardless
 * of device names or MAC addresses.
 *
 * @returns  stdout string on success
 * @throws   Error with a safe message on failure or timeout
 */
function btctl(args) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new Error("bluetoothctl timed out"));
    }, TIMEOUT);

    execFile("bluetoothctl", args, { env: process.env }, (err, stdout, stderr) => {
      clearTimeout(timer);
      if (err) {
        const detail = (stderr || err.message || "unknown error")
          .split("\n")[0]
          .trim();
        reject(new Error(`bluetoothctl failed: ${detail}`));
      } else {
        resolve(stdout);
      }
    });
  });
}

// ─── Scan management ────────────────────────────────────────────
//
// bluetoothctl scan is interactive — we run it as a long-lived child
// process and poll "bluetoothctl devices" separately.
// The scan process is kept alive until stopScan() is called or the
// bridge is restarted.

let _scanProcess    = null;
let _scanActive     = false;
let _scanPollTimer  = null;
const SCAN_POLL_MS  = 1_500;

// In-memory cache of discovered devices during active scan.
// Cleared when a new scan starts.
let _scanResults = new Map(); // address → BtDevice

function startScanProcess() {
  if (_scanProcess) return;
  _scanActive  = true;
  _scanResults = new Map();

  // Run: bluetoothctl scan on
  // This keeps scanning in the background. We poll device list separately.
  _scanProcess = spawn("bluetoothctl", ["scan", "on"], { env: process.env });

  _scanProcess.on("error", () => {
    stopScanProcess();
  });
  _scanProcess.on("exit", () => {
    _scanProcess = null;
    _scanActive  = false;
    if (_scanPollTimer) { clearInterval(_scanPollTimer); _scanPollTimer = null; }
  });

  // Poll discovered devices every SCAN_POLL_MS
  _scanPollTimer = setInterval(async () => {
    try {
      const results = await getPairedAndDiscoveredDevices();
      for (const d of results) {
        _scanResults.set(d.address, d);
      }
    } catch { /* ignore — scan poll errors must not crash the bridge */ }
  }, SCAN_POLL_MS);
}

function stopScanProcess() {
  if (_scanPollTimer) { clearInterval(_scanPollTimer); _scanPollTimer = null; }
  if (_scanProcess) {
    try { _scanProcess.kill("SIGTERM"); } catch { /* ignore */ }
    _scanProcess = null;
  }
  _scanActive = false;
}

// ─── Parsers ────────────────────────────────────────────────────

/**
 * Parse `bluetoothctl info <addr>` output into a BtDevice object.
 * Returns null if the output cannot be parsed.
 *
 * Example output:
 *   Device AA:BB:CC:DD:EE:01
 *     Name: JBL Clip 4
 *     Alias: JBL Clip 4
 *     Class: 0x00240404
 *     Icon: audio-headphones
 *     Paired: yes
 *     Trusted: yes
 *     Connected: yes
 *     RSSI: -52
 */
function parseDeviceInfo(output, address) {
  if (!output || !output.trim()) return null;

  const get = (key) => {
    const m = output.match(new RegExp(`^\\s*${key}:\\s*(.+)$`, "m"));
    return m ? m[1].trim() : null;
  };

  const name      = get("Name") ?? get("Alias") ?? address;
  const paired    = get("Paired") === "yes";
  const trusted   = get("Trusted") === "yes";
  const connected = get("Connected") === "yes";
  const rssiRaw   = get("RSSI");
  const rssi      = rssiRaw ? parseInt(rssiRaw, 10) || null : null;
  const icon      = (get("Icon") ?? "").toLowerCase();
  const classHex  = get("Class") ?? "";

  // Infer device type from BlueZ icon / class
  let type = "other";
  if (icon.includes("audio") || icon.includes("headphone") ||
      icon.includes("headset") || icon.includes("speaker")) {
    type = "audio";
  } else if (icon.includes("phone")) {
    type = "phone";
  } else if (icon.includes("input") || icon.includes("keyboard") ||
             icon.includes("mouse")) {
    type = "hid";
  } else {
    // Fall back to Bluetooth class: 0x002404xx = audio, 0x000500xx = phone
    const cls = parseInt(classHex, 16);
    const major = (cls >> 8) & 0x1f;
    if (major === 4) type = "audio";         // Audio/Video
    else if (major === 2) type = "phone";    // Phone
    else if (major === 5) type = "hid";      // Peripheral (HID)
  }

  return { name, address, type, paired, trusted, connected, rssi };
}

/**
 * Parse `bluetoothctl devices` output.
 * Each line: "Device AA:BB:CC:DD:EE:FF Device Name"
 * Returns array of { address, name }.
 */
function parseDeviceList(output) {
  const devices = [];
  for (const line of output.split("\n")) {
    const m = line.match(/^Device\s+([0-9A-Fa-f:]{17})\s+(.*)$/);
    if (m) devices.push({ address: m[1], name: m[2].trim() });
  }
  return devices;
}

/**
 * Get full info for all paired + cached devices.
 * Returns array of BtDevice objects.
 */
async function getPairedAndDiscoveredDevices() {
  const listOut  = await btctl(["devices"]);
  const entries  = parseDeviceList(listOut);
  const devices  = [];

  for (const { address, name } of entries) {
    try {
      const infoOut = await btctl(["info", address]);
      const device  = parseDeviceInfo(infoOut, address);
      if (device) devices.push(device);
    } catch {
      // Device disappeared — include minimal entry
      devices.push({
        name, address, type: "other",
        paired: false, trusted: false, connected: false, rssi: null,
      });
    }
  }
  return devices;
}

// ─── Response helpers ────────────────────────────────────────────

function json(res, statusCode, body) {
  const payload = JSON.stringify(body);
  res.writeHead(statusCode, {
    ...CORS_HEADERS,
    "Content-Type":   "application/json",
    "Content-Length": Buffer.byteLength(payload),
  });
  res.end(payload);
}

function ok(res, body)              { json(res, 200, body); }
function err(res, msg, code = 500)  { json(res, code, { error: msg }); }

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

// ─── Route handlers ─────────────────────────────────────────────

async function handleGetState(res) {
  try {
    // "bluetoothctl show" — prints default controller info
    const out = await btctl(["show"]);
    const powered = /^\s*Powered:\s*yes$/m.test(out);
    const adapterState = powered
      ? (_scanActive ? "scanning" : "on")
      : "off";
    ok(res, { adapterState });
  } catch {
    ok(res, { adapterState: "unavailable" });
  }
}

async function handleSetPower(res, body) {
  const on = body.on === true;
  try {
    await btctl(["power", on ? "on" : "off"]);
    ok(res, { ok: true });
  } catch (e) {
    err(res, e.message || "Failed to set Bluetooth power");
  }
}

async function handleScanStart(res) {
  startScanProcess();
  ok(res, { ok: true, scanning: true });
}

async function handleScanStop(res) {
  stopScanProcess();
  // Tell the adapter the current scan results before clearing
  const devices = [..._scanResults.values()];
  ok(res, { ok: true, scanning: false, devices });
}

async function handleScanResults(res) {
  ok(res, { scanning: _scanActive, devices: [..._scanResults.values()] });
}

async function handleGetPaired(res) {
  try {
    const devices = await getPairedAndDiscoveredDevices();
    const paired  = devices.filter((d) => d.paired);
    ok(res, { devices: paired });
  } catch (e) {
    err(res, e.message || "Failed to get paired devices");
  }
}

async function handleGetConnected(res) {
  try {
    const devices    = await getPairedAndDiscoveredDevices();
    const connected  = devices.filter((d) => d.connected);
    ok(res, { devices: connected });
  } catch (e) {
    err(res, e.message || "Failed to get connected devices");
  }
}

async function handlePair(res, body) {
  const { address } = body;
  if (!isValidMac(address)) { err(res, "Invalid device address", 400); return; }
  try {
    await btctl(["pair", address]);
    ok(res, { ok: true });
  } catch (e) {
    err(res, e.message || "Pairing failed");
  }
}

async function handleUnpair(res, body) {
  const { address } = body;
  if (!isValidMac(address)) { err(res, "Invalid device address", 400); return; }
  try {
    await btctl(["remove", address]);
    ok(res, { ok: true });
  } catch {
    // Device may already be removed — treat as success
    ok(res, { ok: true });
  }
}

async function handleConnect(res, body) {
  const { address } = body;
  if (!isValidMac(address)) { err(res, "Invalid device address", 400); return; }
  try {
    await btctl(["connect", address]);
    ok(res, { ok: true });
  } catch (e) {
    err(res, e.message || "Connection failed");
  }
}

async function handleDisconnect(res, body) {
  const { address } = body;
  if (!isValidMac(address)) { err(res, "Invalid device address", 400); return; }
  try {
    await btctl(["disconnect", address]);
    ok(res, { ok: true });
  } catch (e) {
    err(res, e.message || "Disconnect failed");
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
    if (req.method === "GET"  && url === "/spark/bt/state")          { await handleGetState(res);                         return; }
    if (req.method === "GET"  && url === "/spark/bt/paired")         { await handleGetPaired(res);                        return; }
    if (req.method === "GET"  && url === "/spark/bt/connected")      { await handleGetConnected(res);                     return; }
    if (req.method === "GET"  && url === "/spark/bt/scan/results")   { await handleScanResults(res);                      return; }
    if (req.method === "POST" && url === "/spark/bt/power")          { await handleSetPower(res,    await readBody(req)); return; }
    if (req.method === "POST" && url === "/spark/bt/scan/start")     { await handleScanStart(res);                        return; }
    if (req.method === "POST" && url === "/spark/bt/scan/stop")      { await handleScanStop(res);                         return; }
    if (req.method === "POST" && url === "/spark/bt/pair")           { await handlePair(res,        await readBody(req)); return; }
    if (req.method === "POST" && url === "/spark/bt/unpair")         { await handleUnpair(res,      await readBody(req)); return; }
    if (req.method === "POST" && url === "/spark/bt/connect")        { await handleConnect(res,     await readBody(req)); return; }
    if (req.method === "POST" && url === "/spark/bt/disconnect")     { await handleDisconnect(res,  await readBody(req)); return; }
  } catch {
    if (!res.headersSent) err(res, "Internal server error");
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[spark-bluetooth-bridge] Listening on http://127.0.0.1:${PORT}/spark/bt/*`);
});

server.on("error", (e) => {
  console.error("[spark-bluetooth-bridge] Server error:", e);
  process.exit(1);
});

// Clean up scan process on server shutdown
process.on("SIGTERM", () => { stopScanProcess(); process.exit(0); });
process.on("SIGINT",  () => { stopScanProcess(); process.exit(0); });
