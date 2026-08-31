#!/usr/bin/env node
/**
 * SPARK Pi Power-State HTTP Bridge
 * ─────────────────────────────────────────────────────────────────
 * A minimal HTTP server that exposes /run/spark-power-state (written
 * by ignition_watch.py) as a JSON endpoint the Chromium renderer
 * can reach via fetch().
 *
 * Why this exists:
 *   The SPARK OS React app runs inside a Chromium browser process.
 *   Browser-context JavaScript cannot read Linux filesystem paths
 *   directly. piAdapter.ts polls this server at a fixed local URL
 *   to determine the current ignition/power state.
 *
 * Why a separate process (not part of spark-serve):
 *   spark-serve.service runs `serve -s dist/` which serves only
 *   static files from the build output. It cannot serve dynamic
 *   system state. This companion process runs alongside it on a
 *   different port, owned by the same service user.
 *
 * Port: 4174 (4173 is spark-serve; next port keeps them adjacent)
 * Endpoint: GET http://localhost:4174/spark/power-state
 * Response: { "state": "on" | "shutting-down" | "unavailable" }
 *
 * The "unavailable" state is returned when the status file does not
 * exist or cannot be read. piAdapter.ts treats "unavailable" as a
 * safe unknown — it does not fabricate a state in either direction.
 *
 * Install: see pi/systemd/spark-power-bridge.service
 * Runtime: Node.js 20 (already installed by pi/setup.sh)
 * Dependencies: none (Node built-ins only)
 */

import http from "node:http";
import fs from "node:fs";

const PORT = 4174;
const STATUS_FILE = "/run/spark-power-state";
const VALID_STATES = new Set(["on", "shutting-down", "suspended"]);

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "http://localhost:4173",
  "Access-Control-Allow-Methods": "GET, OPTIONS",
  "Access-Control-Allow-Headers": "Content-Type",
  "Content-Type": "application/json",
};

function readPowerState() {
  try {
    const raw = fs.readFileSync(STATUS_FILE, "utf8").trim();
    return VALID_STATES.has(raw) ? raw : "unavailable";
  } catch {
    // File does not exist (ignition_watch.py not running) or
    // permission denied — return safe unknown state.
    return "unavailable";
  }
}

const server = http.createServer((req, res) => {
  // Handle CORS preflight for the Chromium renderer
  if (req.method === "OPTIONS") {
    res.writeHead(204, CORS_HEADERS);
    res.end();
    return;
  }

  if (req.method === "GET" && req.url === "/spark/power-state") {
    const state = readPowerState();
    res.writeHead(200, CORS_HEADERS);
    res.end(JSON.stringify({ state }));
    return;
  }

  res.writeHead(404, { "Content-Type": "text/plain" });
  res.end("Not found");
});

server.listen(PORT, "127.0.0.1", () => {
  console.log(`[spark-power-bridge] Listening on http://127.0.0.1:${PORT}/spark/power-state`);
  console.log(`[spark-power-bridge] Reading state from: ${STATUS_FILE}`);
});

server.on("error", (err) => {
  console.error("[spark-power-bridge] Server error:", err);
  process.exit(1);
});
