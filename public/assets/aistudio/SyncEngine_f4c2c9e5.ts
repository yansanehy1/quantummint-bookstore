export type CueType = 'visual' | 'formula' | 'step';

export type Cue = {
  type: CueType;
  atMs: number;
  payload: unknown;
  intervalMs?: number; // step cues: spacing between revealed items
};

export type ActiveCues = Partial<Record<CueType, Cue>>;

type Options = {
  audio: HTMLAudioElement;
  cues: Cue[];
  /** Fires once each time playback crosses a cue (analytics hook). */
  onCue?: (cue: Cue) => void;
  /** Full on-screen state after a seek, or on start: latest cue of each type at this time. */
  onSeek?: (active: ActiveCues) => void;
  /** Called on timeupdate (about 4 Hz), used for step reveal. */
  onTime?: (ms: number) => void;
};

export class SyncEngine {
  private readonly audio: HTMLAudioElement;
  private readonly cues: Cue[];
  private readonly opts: Options;
  private next = 0;
  private rafId: number | null = null;
  private readonly listeners: [string, () => void][];

  constructor(opts: Options) {
    this.audio = opts.audio;
    this.opts = opts;
    this.cues = [...opts.cues].sort((a, b) => a.atMs - b.atMs);
    this.listeners = [
      ['play', () => this.start()],
      ['pause', () => this.stop()],
      ['ended', () => this.stop()],
      ['seeked', () => this.seekTo(this.nowMs())],
      ['timeupdate', () => this.opts.onTime?.(this.nowMs())],
    ];
    for (const [event, fn] of this.listeners) this.audio.addEventListener(event, fn);
    this.seekTo(this.nowMs());
  }

  private nowMs(): number {
    return Math.round(this.audio.currentTime * 1000);
  }

  private tick = (): void => {
    const t = this.nowMs();
    while (this.next < this.cues.length && this.cues[this.next].atMs <= t) {
      this.opts.onCue?.(this.cues[this.next]);
      this.next++;
    }
    this.rafId = requestAnimationFrame(this.tick);
  };

  start(): void {
    if (this.rafId === null) this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
  }

  seekTo(ms: number): void {
    const idx = this.cues.findIndex((c) => c.atMs > ms);
    this.next = idx === -1 ? this.cues.length : idx;
    const active: ActiveCues = {};
    for (let i = 0; i < this.next; i++) active[this.cues[i].type] = this.cues[i];
    this.opts.onSeek?.(active);
  }

  dispose(): void {
    this.stop();
    for (const [event, fn] of this.listeners) this.audio.removeEventListener(event, fn);
  }
}
