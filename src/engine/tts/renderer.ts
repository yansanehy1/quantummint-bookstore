// Sample-level synthesizer (source-filter model, Klatt style).
//
//   voiced source:  impulse train at F0 (the glottal pulse), plus a little breath noise
//                   -> three cascaded formant resonators (vocal tract)
//   noise source:   white noise -> one resonator (fricative and burst spectrum)
//
// Parameters update every 5 ms, and within the first ~40 ms of a sound they blend
// from the previous sound's targets. Output is deterministic (seeded noise), so the
// same text always produces the same bytes, which keeps the audio cache valid.

import type { Seg } from './prosody';
import { SILENCE, type Target } from './phonemes';

export const SAMPLE_RATE = 22050;
const FRAME_MS = 5;
const TRANSITION_MS = 40;
const BURST_DECAY_S = 0.008;

// Two-pole resonator, the formant filter. Gain is normalized to 1 at DC.
class Resonator {
  private y1 = 0;
  private y2 = 0;
  private a = 0;
  private b = 0;
  private c = 0;

  set(freq: number, bw: number): void {
    const f = Math.min(Math.max(freq, 50), SAMPLE_RATE * 0.45);
    const r = Math.exp((-Math.PI * Math.max(bw, 20)) / SAMPLE_RATE);
    this.c = -(r * r);
    this.b = 2 * r * Math.cos((2 * Math.PI * f) / SAMPLE_RATE);
    this.a = 1 - this.b - this.c;
  }

  run(x: number): number {
    const y = this.a * x + this.b * this.y1 + this.c * this.y2;
    this.y2 = this.y1;
    this.y1 = y;
    return y;
  }

  reset(): void {
    this.y1 = 0;
    this.y2 = 0;
  }
}

type Params = Omit<Target, 'stop' | 'dur'>;

const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

function blend(p: Params, q: Params, t: number): Params {
  return {
    f: p.f.map((v, k) => lerp(v, q.f[k], t)),
    bw: p.bw.map((v, k) => lerp(v, q.bw[k], t)),
    voice: lerp(p.voice, q.voice, t),
    noiseC: lerp(p.noiseC, q.noiseC, t),
    noiseBw: lerp(p.noiseBw, q.noiseBw, t),
    noise: lerp(p.noise, q.noise, t),
  };
}

// Mulberry32: small seeded PRNG. Returns values in [0, 1).
function seededRandom(seed: number): () => number {
  let s = seed >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function render(segs: Seg[]): Float32Array {
  const lengths = segs.map((s) => Math.round((s.dur * SAMPLE_RATE) / 1000));
  const total = lengths.reduce((sum, n) => sum + n, 0);
  const out = new Float32Array(total);

  const rand = seededRandom(20260101);
  const r1 = new Resonator();
  const r2 = new Resonator();
  const r3 = new Resonator();
  const rn = new Resonator();
  const frameN = Math.max(1, Math.round((FRAME_MS * SAMPLE_RATE) / 1000));
  const burstDecay = BURST_DECAY_S * SAMPLE_RATE;

  let prev: Target = SILENCE;
  let phase = 0;
  let pos = 0;

  segs.forEach((seg, si) => {
    const n = lengths[si];
    if (n <= 0) return;
    const tgt = seg.target;
    const transMs = Math.min(TRANSITION_MS, seg.dur * 0.4);
    const closureEnd = tgt.stop ? Math.round(tgt.stop.closure * n) : 0;

    let i = 0;
    while (i < n) {
      const tMs = (i / SAMPLE_RATE) * 1000;
      const a = transMs > 0 ? Math.min(1, tMs / transMs) : 1;
      const p = blend(prev, tgt, a);
      const f0 = seg.f0a + (seg.f0b - seg.f0a) * (i / n);
      const period = SAMPLE_RATE / Math.max(60, f0);

      if (p.voice > 0.001) {
        r1.set(p.f[0], p.bw[0]);
        r2.set(p.f[1], p.bw[1]);
        r3.set(p.f[2], p.bw[2]);
      } else {
        r1.reset();
        r2.reset();
        r3.reset();
      }
      rn.set(p.noiseC, p.noiseBw);

      const end = Math.min(n, i + frameN);
      for (let k = i; k < end; k++) {
        let s = 0;

        if (p.voice > 0.001) {
          phase += 1;
          let src = 0;
          if (phase >= period) {
            phase -= period;
            src = 1; // glottal pulse
          }
          src += (rand() * 2 - 1) * 0.005; // breath noise
          s += r3.run(r2.run(r1.run(src))) * p.voice;
        }

        if (p.noise > 0) {
          let env = 1;
          if (tgt.stop) env = k < closureEnd ? 0 : Math.exp(-(k - closureEnd) / burstDecay);
          s += rn.run(rand() * 2 - 1) * p.noise * env;
        }

        out[pos + k] += s;
      }
      i = end;
    }

    prev = tgt;
    pos += n;
  });

  // Short fades remove clicks at the start and end.
  const fade = Math.round(0.01 * SAMPLE_RATE);
  for (let k = 0; k < fade && k < total; k++) {
    const g = k / fade;
    out[k] *= g;
    out[total - 1 - k] *= g;
  }

  let peak = 0;
  for (let k = 0; k < total; k++) peak = Math.max(peak, Math.abs(out[k]));
  if (peak > 0) {
    const gain = 0.85 / peak;
    for (let k = 0; k < total; k++) out[k] *= gain;
  }
  return out;
}

function writeAscii(view: DataView, offset: number, str: string): void {
  for (let i = 0; i < str.length; i++) {
    view.setUint8(offset + i, str.charCodeAt(i));
  }
}

export function encodeWav(samples: Float32Array, sampleRate = SAMPLE_RATE): Uint8Array {
  const dataBytes = samples.length * 2;
  const buf = new ArrayBuffer(44 + dataBytes);
  const view = new DataView(buf);
  writeAscii(view, 0, 'RIFF');
  view.setUint32(4, 36 + dataBytes, true);
  writeAscii(view, 8, 'WAVE');
  writeAscii(view, 12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeAscii(view, 36, 'data');
  view.setUint32(40, dataBytes, true);
  for (let i = 0; i < samples.length; i++) {
    const v = Math.max(-1, Math.min(1, samples[i]));
    view.setInt16(44 + i * 2, Math.round(v * 32767), true);
  }
  return new Uint8Array(buf);
}

export function wavToBlobUrl(wav: Uint8Array): string {
  const copy = new Uint8Array(wav.byteLength);
  copy.set(wav);
  const blob = new Blob([copy.buffer], { type: 'audio/wav' });
  return URL.createObjectURL(blob);
}
