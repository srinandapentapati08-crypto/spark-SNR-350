/**
 * VoiceService — Context Engine Foundation
 * ─────────────────────────────────────────────────────────────────
 * Architecture defined in Build 0.2.0. Implementation arrives in
 * Build 0.5.0+ when the AI layer is integrated.
 *
 * This service defines the complete interface contract so all consumers
 * (apps, hooks, UI components) can be built against it today without
 * waiting for the AI backend. The stub implementation provides
 * developer-friendly mock responses.
 *
 * Design: "One SPARK. Different contexts."
 * The VoiceService knows the active SparkContext and routes queries
 * to the appropriate knowledge domain. On SNR-350 (riding context),
 * a fitness query ("how much protein today?") is answered using
 * cached SNF-85 data — the dashboard doesn't need a fitness UI.
 *
 * Pattern: useSyncExternalStore-compatible (subscribe + getState).
 */

import { eventBus } from "../core/eventBus";
import type { SparkContext, VoiceIntent, ContextualQuery } from "../types";

export type VoiceStatus =
  | "idle"
  | "listening"
  | "processing"
  | "responding"
  | "error";

export interface VoiceState {
  status: VoiceStatus;
  lastTranscript: string | null;
  lastResponse: string | null;
  lastIntent: VoiceIntent | null;
  error: string | null;
}

type Listener = () => void;

class VoiceService {
  private listeners = new Set<Listener>();
  private state: VoiceState = {
    status: "idle",
    lastTranscript: null,
    lastResponse: null,
    lastIntent: null,
    error: null,
  };

  getState(): VoiceState {
    return this.state;
  }

  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    return () => this.listeners.delete(listener);
  }

  private notify(): void {
    this.listeners.forEach((l) => l());
  }

  private setState(patch: Partial<VoiceState>): void {
    this.state = { ...this.state, ...patch };
    this.notify();
  }

  /**
   * Start listening for a voice command.
   * In Build 0.5.0+, this activates the wake-word / microphone pipeline.
   */
  startListening(): void {
    this.setState({ status: "listening", error: null });
    eventBus.emit("voice:listening-started");

    // Stub: simulate listening timeout
    setTimeout(() => {
      if (this.state.status === "listening") {
        this.stopListening();
      }
    }, 8000);
  }

  stopListening(): void {
    if (this.state.status !== "listening") return;
    this.setState({ status: "idle" });
    eventBus.emit("voice:listening-ended");
  }

  /**
   * Process a contextual query (text or transcribed speech).
   * Routes to appropriate knowledge domain based on active context.
   *
   * @param query - The query text
   * @param context - The current SPARK context
   * Build 0.5.0+: routes to SPARK AI backend with full context
   */
  async processQuery(query: string, context: SparkContext): Promise<string> {
    this.setState({ status: "processing", lastTranscript: query });

    const contextualQuery: ContextualQuery = {
      query,
      context,
      edition: "SNR-350",
      timestamp: Date.now(),
    };

    try {
      // Stub: mock response based on keywords
      const response = await this.mockProcess(contextualQuery);

      this.setState({
        status: "idle",
        lastResponse: response,
        lastIntent: null,
      });

      eventBus.emit("voice:response-ready", { text: response });
      return response;
    } catch (err) {
      const error = err instanceof Error ? err.message : "Voice processing failed";
      this.setState({ status: "error", error });
      return "I couldn't process that. Please try again.";
    }
  }

  /**
   * Stub implementation — replaced by real AI backend in Build 0.5.0+
   */
  private async mockProcess(query: ContextualQuery): Promise<string> {
    await new Promise<void>((r) => setTimeout(r, 800));

    const q = query.query.toLowerCase();

    if (q.includes("weather")) {
      return "It's 31°C and partly cloudy in Rajahmundry. Good conditions for riding.";
    }
    if (q.includes("music") || q.includes("song")) {
      return "Now playing Perfect by Ed Sheeran.";
    }
    if (q.includes("fuel")) {
      return "Your fuel level is at 78%. You have an estimated range of 286 kilometres.";
    }
    if (q.includes("navigate") || q.includes("directions")) {
      return "Navigation service arrives in Build 0.4.0. I'll route you there once it's ready.";
    }
    if (q.includes("protein") || q.includes("fitness") || q.includes("calories")) {
      return "Fitness sync arrives when SNF-85 is online. Once connected, I'll have your full nutrition data here.";
    }

    return `I heard: "${query.query}". Full AI capability arrives in Build 0.5.0.`;
  }
}

export const voiceService = new VoiceService();
