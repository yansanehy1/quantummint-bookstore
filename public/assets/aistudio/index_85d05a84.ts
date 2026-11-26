// Public entry point of the native speech engine. Pure function: text in, WAV out.
// No network calls, no third-party speech libraries.

import { normalizeText, toClauses } from './normalize';
import { plan } from './prosody';
import { encodeWav, render, SAMPLE_RATE } from './renderer';

// Bump when the engine's output changes, so cached audio is regenerated.
export const ENGINE_VERSION = 'native-formant-v1';

export type SynthesisOptions = { speed: number; pitch: number };
export type SynthesisResult = { wav: Buffer; durationMs: number };

export function synthesize(text: string, opts: SynthesisOptions): SynthesisResult {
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
