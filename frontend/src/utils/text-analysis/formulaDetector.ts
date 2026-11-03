/**
 * Client-side Automatic STEM Recognition.
 * Mirrors the TTS microservice parser enough for FormulaPane previews
 * and offline visual-sync cue scaffolding.
 */

export type StemFragmentType = 'math' | 'chemistry' | 'physics' | 'inline' | 'block';

export interface DetectedFormula {
  content: string;
  type: StemFragmentType;
  index: number;
  end: number;
  original: string;
  display: 'inline' | 'block';
}

const LATEX_RE =
  /\$\$([\s\S]{0,2000}?)\$\$|\\\[([\s\S]{0,2000}?)\\\]|\\\(([\s\S]{0,800}?)\\\)|\$([^$\n]{1,800}?)\$/g;

const CHEM_RE =
  /\b(?:(?:[A-Z][a-z]?(?:[₀-₉0-9]{1,3})?)+(?:[₊⁻⁺−+\-][A-Z][a-z]?(?:[₀-₉0-9]{1,3})?)*)\b/g;

const PHYSICS_RE =
  /(?<![A-Za-z0-9_/\\$])([A-Za-zα-ωΑ-ΩℏλμσπθφψΩ∇∂](?:[_₀-₉0-9]{0,3})?\s*=\s*[A-Za-z0-9α-ωΑ-Ω²³¹⁰⁴⁵⁶⁷⁸⁹₊₋⁺⁻⋅·×÷/^\\{\}_\-+\s]{1,60})(?![A-Za-z0-9_/\\$])/g;

const EXCLUDED = new Set([
  'He', 'In', 'As', 'At', 'Be', 'No', 'Am', 'If', 'Is', 'To', 'On', 'Or', 'Of', 'An', 'All',
  'USA', 'UK', 'API', 'ID', 'PDF', 'HTML', 'CSS', 'SQL', 'CPU', 'GPU', 'AI', 'ML', 'STEM', 'TTS', 'SSML',
]);

const SUB_MAP: Record<string, string> = {
  '₀': '0', '₁': '1', '₂': '2', '₃': '3', '₄': '4',
  '₅': '5', '₆': '6', '₇': '7', '₈': '8', '₉': '9',
};

function normalizeSubscripts(s: string): string {
  return s.replace(/[₀-₉]/g, (ch) => SUB_MAP[ch] ?? ch);
}

function overlaps(aStart: number, aEnd: number, list: DetectedFormula[]): boolean {
  return list.some((f) => !(aEnd <= f.index || aStart >= f.end));
}

/** Detect LaTeX, chemistry, and physics formulas in plain text. */
export const detectFormulas = (text: string): DetectedFormula[] => {
  if (!text) return [];
  const formulas: DetectedFormula[] = [];

  let match: RegExpExecArray | null;
  LATEX_RE.lastIndex = 0;
  while ((match = LATEX_RE.exec(text)) !== null) {
    const content = (match[1] ?? match[2] ?? match[3] ?? match[4] ?? '').trim();
    if (!content) continue;
    const display = match[0].startsWith('$$') || match[0].startsWith('\\[') ? 'block' : 'inline';
    formulas.push({
      content,
      type: display,
      index: match.index,
      end: match.index + match[0].length,
      original: match[0],
      display,
    });
  }

  PHYSICS_RE.lastIndex = 0;
  while ((match = PHYSICS_RE.exec(text)) !== null) {
    const content = (match[1] || '').trim();
    if (!content || overlaps(match.index, match.index + match[0].length, formulas)) continue;
    formulas.push({
      content,
      type: 'physics',
      index: match.index,
      end: match.index + match[0].length,
      original: match[0],
      display: 'inline',
    });
  }

  CHEM_RE.lastIndex = 0;
  while ((match = CHEM_RE.exec(text)) !== null) {
    const raw = match[0];
    const content = normalizeSubscripts(raw);
    if (EXCLUDED.has(content)) continue;
    const hasDigit = /\d/.test(content);
    const upperCount = (content.match(/[A-Z]/g) || []).length;
    if (!(hasDigit || (upperCount >= 2 && content.length >= 3))) continue;
    if (overlaps(match.index, match.index + raw.length, formulas)) continue;
    formulas.push({
      content,
      type: 'chemistry',
      index: match.index,
      end: match.index + raw.length,
      original: raw,
      display: 'inline',
    });
  }

  return formulas.sort((a, b) => a.index - b.index);
};

/** Estimate FormulaPane cues from text (client-side approximation). */
export const buildFormulaCues = (
  text: string,
  charsPerSecond = 14
): Array<{
  type: 'formula';
  atMs: number;
  durationMs: number;
  payload: string;
  formulaType: 'inline' | 'block' | 'chemistry';
}> => {
  const formulas = detectFormulas(text);
  const cps = Math.max(charsPerSecond, 1);
  return formulas.map((f) => {
    const atMs = Math.floor((f.index / cps) * 1000);
    const durationMs = Math.max(800, Math.floor((f.content.length / (cps * 0.85)) * 1000));
    const formulaType =
      f.type === 'chemistry' ? 'chemistry' : f.display === 'block' ? 'block' : 'inline';
    return {
      type: 'formula' as const,
      atMs,
      durationMs,
      payload: f.content,
      formulaType,
    };
  });
};

export default detectFormulas;
