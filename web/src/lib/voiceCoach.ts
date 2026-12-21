/**
 * Web Speech API Voice Coach Engine ("Coach In Your Ear") with:
 * - Audio Ducking: dips background audio GainNode by -12 dB (gain ≈ 0.25) while speaking
 * - Concise 2-4 word cue truncation ("Sink deeper", "Chest up", "Two more")
 * - Hands-free command debouncing & acoustic feedback-loop suppression
 */

export type VoiceCommand = "NEXT_SET" | "PAUSE" | "STOP" | "RESUME";

interface SpeechRecognitionAlternativeLike {
  transcript: string;
}
interface SpeechRecognitionResultLike {
  readonly length: number;
  [index: number]: SpeechRecognitionAlternativeLike;
}
interface SpeechRecognitionEventLike {
  resultIndex: number;
  results: {
    readonly length: number;
    [index: number]: SpeechRecognitionResultLike;
  };
}
interface SpeechRecognitionLike {
  continuous: boolean;
  interimResults: boolean;
  lang: string;
  onresult: ((ev: SpeechRecognitionEventLike) => void) | null;
  onend: (() => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
}
type SpeechRecognitionCtor = new () => SpeechRecognitionLike;

/** -12 dB linear gain factor: 10^(-12/20) ≈ 0.251 */
const DUCK_GAIN_LINEAR = 0.251;

export class WebVoiceCoach {
  private recognition: SpeechRecognitionLike | null = null;
  private audioCtx: AudioContext | null = null;
  private musicGainNode: GainNode | null = null;
  private isSpeaking = false;
  private listeningRequested = false;
  private lastCueMs = 0;
  private lastCommandMs = 0;

  private readonly cueCooldownMs = 2400;
  private readonly commandDebounceMs = 1500;
  private readonly tailGuardMs = 350;

  constructor(
    private readonly onCommand: (cmd: VoiceCommand) => void,
    private readonly onSpeakingChange?: (speaking: boolean) => void
  ) {}

  /** Optional Web Audio API GainNode binding for -12 dB background media ducking. */
  attachBackgroundGainNode(ctx: AudioContext, gainNode: GainNode): void {
    this.audioCtx = ctx;
    this.musicGainNode = gainNode;
  }

  /** Speaks a concise 2-4 word cue with -12 dB audio ducking. */
  speakCue(text: string, force = false): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) return;
    const now = performance.now();
    if (!force && now - this.lastCueMs < this.cueCooldownMs) return;

    // Limit cue to concise 2-4 words unless forced
    const words = text.trim().split(/\s+/);
    const concise = force ? text.trim() : words.slice(0, 4).join(" ");

    this.lastCueMs = now;
    this.isSpeaking = true;
    this.onSpeakingChange?.(true);
    this.applyDucking(true);
    this.suspendRecognition();

    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(concise);
    utterance.rate = 1.05;
    utterance.onend = () => this.resumeAfterTailGuard();
    utterance.onerror = () => this.resumeAfterTailGuard();
    window.speechSynthesis.speak(utterance);
  }

  startListening(): void {
    if (typeof window === "undefined") return;
    this.listeningRequested = true;

    const w = window as unknown as {
      SpeechRecognition?: SpeechRecognitionCtor;
      webkitSpeechRecognition?: SpeechRecognitionCtor;
    };
    const Ctor = w.SpeechRecognition ?? w.webkitSpeechRecognition;
    if (!Ctor) return;

    if (!this.recognition) {
      this.recognition = new Ctor();
      this.recognition.continuous = true;
      this.recognition.interimResults = false;
      this.recognition.lang = "en-US";
      this.recognition.onresult = (event) => {
        if (this.isSpeaking) return;
        const idx = event.resultIndex;
        const transcript = (event.results[idx]?.[0]?.transcript ?? "").toLowerCase();
        const command = this.parseCommand(transcript);
        const now = performance.now();
        if (command && now - this.lastCommandMs >= this.commandDebounceMs) {
          this.lastCommandMs = now;
          this.onCommand(command);
        }
      };
      this.recognition.onend = () => {
        if (this.listeningRequested && !this.isSpeaking) {
          try {
            this.recognition?.start();
          } catch {
            // Safe no-op
          }
        }
      };
    }

    if (!this.isSpeaking) {
      try {
        this.recognition.start();
      } catch {
        // Safe no-op
      }
    }
  }

  stopListening(): void {
    this.listeningRequested = false;
    try {
      this.recognition?.stop();
    } catch {
      // Safe no-op
    }
  }

  dispose(): void {
    this.stopListening();
    this.applyDucking(false);
    if (typeof window !== "undefined" && "speechSynthesis" in window) {
      window.speechSynthesis.cancel();
    }
  }

  private applyDucking(active: boolean): void {
    if (!this.audioCtx || !this.musicGainNode) return;
    const now = this.audioCtx.currentTime;
    this.musicGainNode.gain.cancelScheduledValues(now);
    this.musicGainNode.gain.setTargetAtTime(active ? DUCK_GAIN_LINEAR : 1.0, now, 0.06);
  }

  private suspendRecognition(): void {
    try {
      this.recognition?.abort();
    } catch {
      // Safe no-op
    }
  }

  private resumeAfterTailGuard(): void {
    setTimeout(() => {
      this.isSpeaking = false;
      this.onSpeakingChange?.(false);
      this.applyDucking(false);
      if (this.listeningRequested) {
        try {
          this.recognition?.start();
        } catch {
          // Safe no-op
        }
      }
    }, this.tailGuardMs);
  }

  private parseCommand(transcript: string): VoiceCommand | null {
    if (transcript.includes("next set")) return "NEXT_SET";
    if (transcript.includes("pause")) return "PAUSE";
    if (transcript.includes("stop")) return "STOP";
    if (transcript.includes("resume") || transcript.includes("start")) return "RESUME";
    return null;
  }
}
