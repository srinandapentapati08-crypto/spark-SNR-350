/**
 * SPARK Global Type Definitions
 * ─────────────────────────────────────────────────────────────────
 * Shared types used across the entire SPARK ecosystem.
 * Edition-specific types live in their respective domain modules.
 *
 * Design rule: types here must be valid for ALL future SPARK editions
 * (SNR-350, SNP-M, SNF-85). Do not add SNR-350-only types here.
 */

// ─── SPARK Edition ──────────────────────────────────────────────

/**
 * Which physical/software edition of SPARK is running.
 * Determines which shell, which apps, and which context is active.
 */
export type SparkEdition =
  | "SNR-350"   // SPARK Navigation & Riding — motorcycle dashboard
  | "SNP-M"     // SPARK Personal — laptop/mobile (future)
  | "SNF-85";   // SPARK Nutrition & Fitness — watch/mobile (future)

// ─── SPARK Context ──────────────────────────────────────────────

/**
 * The active context SPARK is operating in.
 * Context changes behavior without changing the underlying intelligence.
 * The same SPARK brain reads context and adjusts its responses accordingly.
 *
 * "Same intelligence. Different experience." — Product Philosophy
 */
export type SparkContext =
  | "riding"      // Active on SNR-350 while bike is running
  | "parked"      // SNR-350 with ignition on but not moving
  | "personal"    // SNP-M personal productivity context
  | "fitness"     // SNF-85 workout/nutrition context
  | "ambient";    // Idle / transitional state

// ─── User Identity ──────────────────────────────────────────────

/**
 * Minimal user identity shared across all SPARK editions.
 * Extended by each edition with domain-specific profile data.
 */
export interface SparkUser {
  id: string;
  name: string;
  /** First name for greeting purposes */
  displayName: string;
  /** Preferred units, shared across all editions */
  units: "metric" | "imperial";
}

// ─── Voice / AI Layer ───────────────────────────────────────────

/**
 * A structured intent parsed from a voice command.
 * The VoiceService emits these; apps/services subscribe and respond.
 *
 * Implementation note: this interface is defined now so the AI layer
 * can be plugged in (Build 0.5.0+) without restructuring call sites.
 */
export interface VoiceIntent {
  /** The top-level domain of the request */
  domain:
    | "navigation"
    | "music"
    | "fitness"
    | "system"
    | "weather"
    | "vehicle"
    | "unknown";
  /** Normalized action verb */
  action: string;
  /** Key-value entities extracted from the utterance */
  entities: Record<string, string | number | boolean>;
  /** Original raw transcription */
  rawTranscript: string;
  /** 0–1 confidence score */
  confidence: number;
}

/**
 * A contextual query that SPARK Intelligence processes.
 * Unlike VoiceIntent, a ContextualQuery carries the full SPARK context
 * so the AI layer can pull from any SPARK edition's knowledge base.
 */
export interface ContextualQuery {
  query: string;
  context: SparkContext;
  edition: SparkEdition;
  timestamp: number;
}

// ─── Notification ───────────────────────────────────────────────

export type NotificationPriority = "low" | "normal" | "high" | "critical";

export interface SparkNotification {
  id: string;
  title: string;
  body?: string;
  priority: NotificationPriority;
  /** Whether this notification is safe to display while riding */
  rideAware: boolean;
  createdAt: number;
  /** Auto-dismiss after ms (undefined = persistent) */
  ttl?: number;
}
