export type CueType = 'visual' | 'formula' | 'step';

export interface Cue {
  type: CueType;
  atMs: number;
  payload: any;
  durationMs?: number;
  formulaType?: 'inline' | 'block' | 'chemistry' | 'physics';
  spoken?: string;
  complexity?: number;
  stemType?: string;
}

interface SyncEngineOptions {
  audio: HTMLAudioElement;
  cues: Cue[];
  onCue: (cue: Cue) => void;
  /** Fired when a timed cue's duration elapses (e.g. hide FormulaPane). */
  onCueEnd?: (cue: Cue) => void;
}

/**
 * Visual Sync Trigger engine: fires STEM / visual / step cues at the
 * exact narration timestamps produced by the TTS microservice.
 */
export class SyncEngine {
  private audio: HTMLAudioElement;
  private cues: Cue[];
  private fired = new Set<number>();
  private endTimers = new Map<number, number>();
  private rafId = 0;
  private onCue: (cue: Cue) => void;
  private onCueEnd?: (cue: Cue) => void;

  constructor(opts: SyncEngineOptions) {
    this.audio = opts.audio;
    this.cues = (opts.cues ?? []).sort((a, b) => a.atMs - b.atMs);
    this.onCue = opts.onCue;
    this.onCueEnd = opts.onCueEnd;

    this.loop = this.loop.bind(this);

    this.audio.addEventListener('play', () => this.start());
    this.audio.addEventListener('pause', () => this.stop());
    this.audio.addEventListener('seeked', () => this.resetFrom(this.audio.currentTime * 1000));
    this.audio.addEventListener('ended', () => this.stop());
  }

  private loop() {
    if (!this.audio) return;

    const t = Math.floor(this.audio.currentTime * 1000);

    for (let i = 0; i < this.cues.length; i++) {
      const cue = this.cues[i];
      if (t >= cue.atMs && !this.fired.has(i)) {
        this.fired.add(i);
        this.onCue(cue);

        if (cue.durationMs && cue.durationMs > 0 && this.onCueEnd) {
          const existing = this.endTimers.get(i);
          if (existing) window.clearTimeout(existing);
          const timer = window.setTimeout(() => {
            this.onCueEnd?.(cue);
            this.endTimers.delete(i);
          }, cue.durationMs);
          this.endTimers.set(i, timer);
        }
      }
    }
    this.rafId = requestAnimationFrame(this.loop);
  }

  start() {
    this.stop();
    this.rafId = requestAnimationFrame(this.loop);
  }

  stop() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = 0;
  }

  resetFrom(ms: number) {
    this.fired.clear();
    for (const timer of this.endTimers.values()) {
      window.clearTimeout(timer);
    }
    this.endTimers.clear();

    let lastFormula: Cue | null = null;
    for (let i = 0; i < this.cues.length; i++) {
      if (this.cues[i].atMs < ms) {
        this.fired.add(i);
        if (this.cues[i].type === 'formula') {
          lastFormula = this.cues[i];
        }
      }
    }
    // Restore current formula state after seek
    if (lastFormula) {
      this.onCue(lastFormula);
    }
  }

  updateCues(cues: Cue[]) {
    this.cues = (cues ?? []).sort((a, b) => a.atMs - b.atMs);
    this.resetFrom(this.audio.currentTime * 1000);
  }

  dispose() {
    this.stop();
    for (const timer of this.endTimers.values()) {
      window.clearTimeout(timer);
    }
    this.endTimers.clear();
  }
}
