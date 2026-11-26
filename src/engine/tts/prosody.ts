// Prosody planner: turns clauses into timed segments with a pitch contour.
// Covers phoneme durations, word gaps, phrase-final lengthening, punctuation
// pauses, declination (pitch falls across a sentence), and question rises.

import { EXPAND, PHONES, SILENCE, type Target } from './phonemes';
import { wordToPhones } from './g2p';
import type { Clause } from './normalize';

export type Seg = { target: Target; dur: number; f0a: number; f0b: number };
export type PlanOptions = { speed: number; pitch: number };

const BASE_F0 = 118;      // Hz, a neutral adult speaking voice
const WORD_GAP_MS = 35;
const PAUSE_MS: Record<string, number> = {
  ',': 160, ';': 220, ':': 220, '.': 420, '!': 420, '?': 420, '\n': 600,
};

type Local = { target: Target; dur: number };

function clauseSegments(clause: Clause): Local[] {
  const out: Local[] = [];
  clause.words.forEach((word, wi) => {
    if (wi > 0) out.push({ target: SILENCE, dur: WORD_GAP_MS });
    for (const raw of wordToPhones(word)) {
      for (const sym of EXPAND[raw] ?? [raw]) {
        const t = PHONES[sym];
        if (t) out.push({ target: t, dur: t.dur });
      }
    }
  });
  // Lengthen the last sound of the clause, which is how speakers mark a phrase end.
  for (let i = out.length - 1; i >= 0; i--) {
    if (out[i].target !== SILENCE) {
      out[i].dur *= 1.25;
      break;
    }
  }
  return out;
}

// Pitch within one clause. Statements fall, questions stay level then rise over the last 30%.
function contour(frac: number, start: number, end: number, question: boolean): number {
  if (question) {
    if (frac < 0.7) return start;
    return start + (end - start) * ((frac - 0.7) / 0.3);
  }
  return start + (end - start) * frac;
}

export function plan(clauses: Clause[], { speed, pitch }: PlanOptions): Seg[] {
  const safeSpeed = Math.min(2.0, Math.max(0.5, speed || 1));
  const safePitch = Math.min(12, Math.max(-12, pitch || 0));
  const base = BASE_F0 * 2 ** (safePitch / 12);
  const segs: Seg[] = [];
  const count = Math.max(1, clauses.length);

  clauses.forEach((clause, ci) => {
    const local = clauseSegments(clause);
    const pause = PAUSE_MS[clause.end];
    if (pause) local.push({ target: SILENCE, dur: pause });
    if (local.length === 0) return;

    const clauseDur = local.reduce((sum, l) => sum + l.dur, 0);
    const start = base * (1 - 0.12 * (ci / count)); // declination across the text
    const question = clause.end === '?';
    const end = question ? start * 1.3 : start * 0.86;

    let elapsed = 0;
    for (const l of local) {
      const fa = elapsed / clauseDur;
      const fb = (elapsed + l.dur) / clauseDur;
      segs.push({
        target: l.target,
        dur: l.dur / safeSpeed,
        f0a: contour(fa, start, end, question),
        f0b: contour(fb, start, end, question),
      });
      elapsed += l.dur;
    }
  });

  return segs;
}
