#!/usr/bin/env bash
# SPARK OS — Raspberry Pi setup script.
# Run this ON THE PI, after Raspberry Pi OS Lite is flashed and booted,
# and after this repo has been copied onto the Pi (scp/git clone) into
# /home/pi/spark-os.
#
# Usage:  cd /home/pi/spark-os && chmod +x pi/setup.sh && ./pi/setup.sh

set -euo pipefail

REPO_DIR="/home/pi/spark-os"
cd "$REPO_DIR"

echo "==> Installing system packages (Node, Chromium, cage compositor, Plymouth)"
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt-get update
sudo apt-get install -y nodejs chromium-browser cage plymouth plymouth-themes python3-pip

echo "==> Installing Wi-Fi management (NetworkManager + nmcli)"
sudo apt-get install -y network-manager

echo "==> Installing Bluetooth stack (BlueZ + bluetoothctl)"
sudo apt-get install -y bluez

echo "==> Installing GPS daemon (hardware-independent — configure /etc/default/gpsd separately)"
sudo apt-get install -y gpsd gpsd-clients

echo "==> Installing GPIO library for the ignition watcher"
pip3 install gpiozero --break-system-packages

echo "==> Installing project dependencies and building (Pi target)"
npm install
# Build with VITE_TARGET=pi so the production bundle uses all Pi adapters
# (LinuxGpsAdapter, LinuxDisplayAdapter, LinuxWiFiAdapter, LinuxBluetoothAdapter).
# Never build for production without this flag on the Pi.
VITE_TARGET=pi npm run build

echo "==> Installing 'serve' globally to host the built app"
sudo npm install -g serve

echo "==> Installing systemd services"
sudo cp pi/systemd/spark-serve.service            /etc/systemd/system/
sudo cp pi/systemd/spark-kiosk.service            /etc/systemd/system/
sudo cp pi/systemd/spark-ignition.service         /etc/systemd/system/
sudo cp pi/systemd/spark-power-bridge.service     /etc/systemd/system/
sudo cp pi/systemd/spark-wifi-bridge.service      /etc/systemd/system/
sudo cp pi/systemd/spark-bluetooth-bridge.service /etc/systemd/system/
sudo cp pi/systemd/spark-gps-bridge.service       /etc/systemd/system/
sudo cp pi/systemd/spark-display-bridge.service   /etc/systemd/system/
sudo systemctl daemon-reload
sudo systemctl enable spark-serve.service spark-kiosk.service \
                       spark-ignition.service spark-power-bridge.service \
                       spark-wifi-bridge.service spark-bluetooth-bridge.service \
                       spark-gps-bridge.service spark-display-bridge.service

echo "==> Installing Plymouth boot splash"
sudo mkdir -p /usr/share/plymouth/themes/spark
sudo cp pi/plymouth/spark/spark.plymouth pi/plymouth/spark/spark.script /usr/share/plymouth/themes/spark/
if [ -f pi/plymouth/spark/logo.png ]; then
  sudo cp pi/plymouth/spark/logo.png /usr/share/plymouth/themes/spark/
else
  echo "    (!) No logo.png found in pi/plymouth/spark/ — splash will render without the logo."
  echo "        Drop a 96x96 PNG there and re-run: sudo plymouth-set-default-theme -R spark"
fi
sudo plymouth-set-default-theme -R spark

echo "==> Done."
echo "    Reboot to test the full chain: Plymouth splash -> spark-serve -> spark-kiosk -> SPARK Home."
echo "    Wire the ignition-sense circuit to GPIO17 (or edit IGNITION_PIN in pi/scripts/ignition_watch.py) before relying on spark-ignition.service."
echo "    spark-power-bridge.service     exposes the ignition state  at http://127.0.0.1:4174/spark/power-state."
echo "    spark-wifi-bridge.service      exposes Wi-Fi controls       at http://127.0.0.1:4175/spark/wifi/*."
echo "    spark-bluetooth-bridge.service exposes Bluetooth controls   at http://127.0.0.1:4176/spark/bt/*."
echo "    spark-gps-bridge.service       exposes GPS location          at http://127.0.0.1:4177/spark/gps/location."
echo "    spark-display-bridge.service   exposes brightness control    at http://127.0.0.1:4178/spark/display/*."
echo "    GPS hardware: configure /etc/default/gpsd with your device (USB, serial, BT) before enabling gpsd."
echo "    Display brightness: requires a backlight driver (DSI/I2C displays). HDMI displays return available=false."
