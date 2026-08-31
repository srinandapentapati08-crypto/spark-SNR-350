#!/usr/bin/env python3
"""
SPARK ignition-off watcher.

Watches a GPIO pin wired to the bike's ignition-sense circuit
(opto-isolated — never wire 12V directly into a Pi GPIO pin).
When ignition drops, waits a short debounce window, then triggers
a clean OS shutdown so the filesystem flushes BEFORE the supercap/UPS
runs out of held-up power.

This is the physical-world counterpart of platform/types.ts ->
PowerAdapter.onShutdownSignal(). The browser-dev adapter simulates
this with `beforeunload`; a future piAdapter.ts should read this
same GPIO state (e.g. via a small local HTTP/WebSocket bridge, or
by having the React app poll a status file this script writes to)
so the UI can show a "shutting down" screen instead of just going dark.

Install as a systemd service (see pi/systemd/spark-ignition.service).
Requires: pip install gpiozero --break-system-packages
"""

import subprocess
import time

from gpiozero import Button

# Adjust to whatever GPIO pin the ignition-sense circuit is wired to.
IGNITION_PIN = 17

# How long the signal must be continuously "off" before we trust it —
# guards against electrical noise on a motorcycle's 12V rail causing
# a false shutdown mid-ride.
DEBOUNCE_SECONDS = 3.0

STATUS_FILE = "/run/spark-power-state"


def write_status(state: str) -> None:
    try:
        with open(STATUS_FILE, "w") as f:
            f.write(state)
    except OSError:
        pass


def shutdown() -> None:
    write_status("shutting-down")
    # Real shutdown — flushes filesystem before power is fully cut.
    subprocess.run(["sudo", "shutdown", "-h", "now"], check=False)


def main() -> None:
    ignition = Button(IGNITION_PIN, pull_up=True)
    write_status("on")

    while True:
        if not ignition.is_pressed:
            # Ignition reads "off" — start debounce window.
            off_since = time.monotonic()
            still_off = True
            while time.monotonic() - off_since < DEBOUNCE_SECONDS:
                time.sleep(0.2)
                if ignition.is_pressed:
                    still_off = False
                    break
            if still_off:
                shutdown()
                return
        time.sleep(0.5)


if __name__ == "__main__":
    main()
