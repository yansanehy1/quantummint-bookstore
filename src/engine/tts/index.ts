// Public entry point of the native speech engine. Pure function: text in, WAV out.
// No network calls, no third-party speech libraries.

import { normalizeText, toClauses } from './normalize';
import { plan } from './prosody';
import { encodeWav, render, SAMPLE_RATE, wavToBlobUrl } from './renderer';
import { audioCache, cacheKey } from './cache';

export { latexToSpeech } from './latex';
export { normalizeText, toClauses, numberToWords } from './normalize';
export { audioCache, cacheKey } from './cache';

// Bump when the engine's output changes, so cached audio is regenerated.
export const ENGINE_VERSION = 'native-formant-v1';

export type NativeSynthesisOptions = { speed: number; pitch: number };
export type NativeSynthesisResult = { wav: Uint8Array; durationMs: number };
export type CachedSynthesisResult = {
  id: string;
  audioUrl: string;
  durationMs: number;
  cached: boolean;
};

export function synthesize(text: string, opts: NativeSynthesisOptions): NativeSynthesisResult {
  const clauses = toClauses(normalizeText(text));
  // Punctuation alone is not speech: return no audio instead of a silent file.
  if (!clauses.some((c) => c.words.length > 0)) {
    return { wav: encodeWav(new Float32Array(0)), durationMs: 0 };
  }
  const segments = plan(clauses, opts);
  const samples = render(segments);
  return {
    wav: encodeWav(samples, SAMPLE_RATE),
    durationMs: Math.round((samples.length / SAMPLE_RATE) * 1000),
  };
}

export function synthesizeCached(
  text: string,
  opts: Partial<NativeSynthesisOptions> = {}
): CachedSynthesisResult {
  const speed = opts.speed ?? 1;
  const pitch = opts.pitch ?? 0;
  const key = cacheKey({ engine: ENGINE_VERSION, text, speed, pitch });
  const existing = audioCache.get(key);
  if (existing) {
    return {
      id: existing.id,
      audioUrl: existing.audioUrl,
      durationMs: existing.durationMs,
      cached: true,
    };
  }

  const result = synthesize(text, { speed, pitch });
  if (result.durationMs === 0) {
    throw new Error('Nothing speakable in this text');
  }
  const audioUrl = typeof URL !== 'undefined' && typeof Blob !== 'undefined'
    ? wavToBlobUrl(result.wav)
    : '';
  const entry = audioCache.put(key, audioUrl, result.durationMs, result.wav.byteLength);
  return {
    id: entry.id,
    audioUrl: entry.audioUrl,
    durationMs: entry.durationMs,
    cached: false,
  };
}
