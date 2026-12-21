/**
 * Multi-Screen & Wearable Casting WebSocket Emitter.
 * Broadcasts real-time Rep Count, Form Score, Exercise, and Haptic pulse cues
 * to Smart TVs and Wear OS / Apple Watch companion receivers.
 */

export interface CastPayload {
  type: "HUD_UPDATE" | "HAPTIC_PULSE" | "SET_COMPLETE";
  exercise: string;
  reps: number;
  formScore: number;
  phase: string;
  hapticPattern?: "LIGHT_TICK" | "REP_SUCCESS" | "FORM_WARNING";
  timestampMs: number;
}

export class WearableCastClient {
  private ws: WebSocket | null = null;
  private connected = false;

  connect(sessionId: string, baseWsUrl = "ws://localhost:8000/api/v1/ws/cast", onStatus?: (ok: boolean) => void): void {
    if (typeof window === "undefined" || !("WebSocket" in window)) {
      onStatus?.(false);
      return;
    }
    this.disconnect();
    try {
      const ws = new WebSocket(`${baseWsUrl}/${encodeURIComponent(sessionId)}`);
      ws.onopen = () => {
        this.connected = true;
        onStatus?.(true);
      };
      ws.onclose = () => {
        this.connected = false;
        onStatus?.(false);
      };
      ws.onerror = () => {
        this.connected = false;
        onStatus?.(false);
      };
      this.ws = ws;
    } catch {
      this.connected = false;
      onStatus?.(false);
    }
  }

  emit(payload: CastPayload): boolean {
    if (!this.connected || !this.ws || this.ws.readyState !== WebSocket.OPEN) return false;
    try {
      this.ws.send(JSON.stringify(payload));
      return true;
    } catch {
      return false;
    }
  }

  isConnected(): boolean {
    return this.connected;
  }

  disconnect(): void {
    if (this.ws) {
      try {
        this.ws.close();
      } catch {
        // Safe no-op
      }
      this.ws = null;
    }
    this.connected = false;
  }
}
