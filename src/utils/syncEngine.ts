export type CueType = 'visual' | 'formula' | 'step';

export interface Cue {
  type: CueType;
  atMs: number;
  payload: any;
  intervalMs?: number; // step cues: spacing between revealed items
  durationMs?: number;
  formulaType?: 'inline' | 'block' | 'chemistry' | 'physics';
  spoken?: string;
  complexity?: number;
  stemType?: string;
}

export type ActiveCues = Partial<Record<CueType, Cue>>;

interface SyncEngineOptions {
  audio: HTMLAudioElement;
  cues: Cue[];
  /** Fires once each time playback crosses a cue (analytics / UI hook). */
  onCue?: (cue: Cue) => void;
  /** Full on-screen state after a seek, or on start: latest cue of each type at this time. */
  onSeek?: (active: ActiveCues) => void;
  /** Called on timeupdate (about 4 Hz), used for progressive step reveal. */
  onTime?: (ms: number) => void;
  /** Fired when a timed cue's duration elapses (e.g. hide FormulaPane). */
  onCueEnd?: (cue: Cue) => void;
}

/**
 * Visual Sync Trigger engine: runs a requestAnimationFrame loop while audio plays,
 * fires STEM / visual / step cues at narration timestamps, and recomputes active
 * screen state on seek.
 */
export class SyncEngine {
  private readonly audio: HTMLAudioElement;
  private cues: Cue[];
  private readonly opts: SyncEngineOptions;
  private next = 0;
  private fired = new Set<number>();
  private endTimers = new Map<number, number>();
  private rafId: number | null = null;
  private readonly listeners: Array<[string, () => void]>;

  constructor(opts: SyncEngineOptions) {
    this.audio = opts.audio;
    this.opts = opts;
    this.cues = [...(opts.cues ?? [])].sort((a, b) => a.atMs - b.atMs);

    this.listeners = [
      ['play', () => this.start()],
      ['pause', () => this.stop()],
      ['ended', () => this.stop()],
      ['seeked', () => this.seekTo(this.nowMs())],
      ['timeupdate', () => this.opts.onTime?.(this.nowMs())],
    ];
    for (const [event, fn] of this.listeners) {
      this.audio.addEventListener(event, fn);
    }

    this.seekTo(this.nowMs());
  }

  private nowMs(): number {
    return Math.round((this.audio?.currentTime || 0) * 1000);
  }

  private scheduleCueEnd(idx: number, cue: Cue) {
    if (!cue.durationMs || cue.durationMs <= 0 || !this.opts.onCueEnd) return;
    const existing = this.endTimers.get(idx);
    if (existing) window.clearTimeout(existing);
    const timer = window.setTimeout(() => {
      this.opts.onCueEnd?.(cue);
      this.endTimers.delete(idx);
    }, cue.durationMs);
    this.endTimers.set(idx, timer);
  }

  private tick = (): void => {
    if (!this.audio) return;
    const t = this.nowMs();

    while (this.next < this.cues.length && this.cues[this.next].atMs <= t) {
      const idx = this.next;
      const cue = this.cues[idx];
      if (!this.fired.has(idx)) {
        this.fired.add(idx);
        this.opts.onCue?.(cue);
        this.scheduleCueEnd(idx, cue);
      }
      this.next++;
    }

    this.rafId = requestAnimationFrame(this.tick);
  };

  start(): void {
    if (this.rafId === null) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  seekTo(ms: number): void {
    this.fired.clear();
    for (const timer of this.endTimers.values()) {
      window.clearTimeout(timer);
    }
    this.endTimers.clear();

    const idx = this.cues.findIndex((c) => c.atMs > ms);
    this.next = idx === -1 ? this.cues.length : idx;

    const active: ActiveCues = {};
    for (let i = 0; i < this.next; i++) {
      this.fired.add(i);
      active[this.cues[i].type] = this.cues[i];
    }

    this.opts.onSeek?.(active);
    this.opts.onTime?.(ms);

    // Maintain legacy Player.tsx behavior if caller uses onCue without onSeek
    if (!this.opts.onSeek && active.formula) {
      this.opts.onCue?.(active.formula);
    }
  }

  resetFrom(ms: number): void {
    this.seekTo(ms);
  }

  updateCues(cues: Cue[]): void {
    this.cues = [...(cues ?? [])].sort((a, b) => a.atMs - b.atMs);
    this.seekTo(this.nowMs());
  }

  dispose(): void {
    this.stop();
    for (const timer of this.endTimers.values()) {
      window.clearTimeout(timer);
    }
    this.endTimers.clear();
    for (const [event, fn] of this.listeners) {
      this.audio.removeEventListener(event, fn);
    }
  }
}
