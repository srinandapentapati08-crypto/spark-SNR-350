/**
 * AudioService — SUPERSEDED in Build 0.3.0
 * ─────────────────────────────────────────────────────────────────
 * This service managed mock Bluetooth audio playback.
 * It has been replaced by:
 *
 *   MusicService  → src/services/MusicService.ts
 *     ↓ YouTubeMusicProvider (search + IFrame playback)
 *     ↓ LocalMediaProvider   (future: AVRCP Bluetooth metadata)
 *
 * When real AVRCP Bluetooth media metadata integration is needed
 * (Build 0.4.0+), implement a BluetoothAVRCPProvider that implements
 * the MusicProvider interface and plug it into MusicService.
 *
 * This file is kept as a tombstone. Do not import it.
 */

export {};
