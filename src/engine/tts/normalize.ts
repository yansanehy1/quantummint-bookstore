// Text normalization: turns raw book text into words the engine can pronounce.
// Math spans become spoken formulas, numbers become words, symbols and
// abbreviations are expanded. Then the text is split into clauses so the
// prosody planner knows where the pauses and intonation boundaries are.

import { latexToSpeech } from './latex';

export type Clause = { words: string[]; end: string };

const MATH = /\$\$([\s\S]+?)\$\$|\\\[([\s\S]+?)\\\]|\\\(([\s\S]+?)\\\)|\$([^$\n]+?)\$/g;

const ONES = [
  'zero', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine',
  'ten', 'eleven', 'twelve', 'thirteen', 'fourteen', 'fifteen', 'sixteen',
  'seventeen', 'eighteen', 'nineteen',
];
const TENS = ['', '', 'twenty', 'thirty', 'forty', 'fifty', 'sixty', 'seventy', 'eighty', 'ninety'];

const ABBREVIATIONS: [RegExp, string][] = [
  [/\be\.g\./gi, 'for example'],
  [/\bi\.e\./gi, 'that is'],
  [/\betc\./gi, 'et cetera'],
  [/\bvs\./gi, 'versus'],
  [/\bapprox\./gi, 'approximately'],
  [/\bDr\./g, 'doctor'],
  [/\bMr\./g, 'mister'],
  [/\bMrs\./g, 'missus'],
  [/\bkm\/h\b/gi, 'kilometers per hour'],
  [/\bm\/s\^?2\b/g, 'meters per second squared'],
  [/\bm\/s\b/g, 'meters per second'],
  [/\bkg\b/g, 'kilograms'],
  [/\bN\b/g, 'newtons'],
];

function below1000(n: number): string {
  const parts: string[] = [];
  const hundreds = Math.floor(n / 100);
  const rest = n % 100;
  if (hundreds) parts.push(`${ONES[hundreds]} hundred`);
  if (rest) {
    if (rest < 20) {
      parts.push(ONES[rest]);
    } else {
      const tens = Math.floor(rest / 10);
      const ones = rest % 10;
      parts.push(ones ? `${TENS[tens]} ${ONES[ones]}` : TENS[tens]);
    }
  }
  return parts.join(' ');
}

// Handles integers below one trillion.
export function numberToWords(n: number): string {
  if (n === 0) return 'zero';
  const scales: [number, string][] = [
    [1e9, 'billion'],
    [1e6, 'million'],
    [1e3, 'thousand'],
  ];
  const parts: string[] = [];
  let rest = n;
  for (const [value, name] of scales) {
    if (rest >= value) {
      parts.push(`${below1000(Math.floor(rest / value))} ${name}`);
      rest %= value;
    }
  }
  if (rest) parts.push(below1000(rest));
  return parts.join(' ');
}

function spokenNumber(token: string): string {
  const negative = token.startsWith('-');
  const [intPart, fraction] = token.replace('-', '').replace(/,/g, '').split('.');
  const digitsOnly = (s: string) => s.split('').map((d) => ONES[Number(d)]).join(' ');
  let words = intPart.length > 12 ? digitsOnly(intPart) : numberToWords(Number(intPart));
  if (fraction) words += ` point ${digitsOnly(fraction)}`;
  return `${negative ? 'minus ' : ''}${words}`;
}

// Expands math and symbols into words. Returns text with punctuation kept,
// because punctuation drives pauses.
export function normalizeText(raw: string): string {
  let s = raw.replace(/\r\n?/g, '\n');

  s = s.replace(MATH, (_m: string, a?: string, b?: string, c?: string, d?: string) =>
    `, formula, ${latexToSpeech((a ?? b ?? c ?? d ?? '').trim())}, `,
  );

  for (const [pattern, replacement] of ABBREVIATIONS) s = s.replace(pattern, replacement);

  s = s
    .replace(/%/g, ' percent ')
    .replace(/&/g, ' and ')
    .replace(/[×*]/g, ' times ')
    .replace(/÷/g, ' divided by ')
    .replace(/\+/g, ' plus ')
    .replace(/=/g, ' equals ')
    .replace(/\s-\s/g, ' minus ')
    .replace(/\//g, ' or ');

  // Numbers: 1,000  3.14  -5. The lookarounds keep "1st" and "x2y" unchanged.
  s = s.replace(/(?<![A-Za-z])-?\d+(?:,\d{3})*(?:\.\d+)?(?![A-Za-z])/g, (tok) => spokenNumber(tok));
  return s;
}

// Splits normalized text into clauses. Each clause ends at a punctuation mark,
// which sets the pause length and the pitch movement.
export function toClauses(text: string): Clause[] {
  const clauses: Clause[] = [];
  let words: string[] = [];
  for (const m of text.matchAll(/[^,.;:!?\n]+|[,.;:!?\n]/g)) {
    const token = m[0];
    if (/^[,.;:!?\n]$/.test(token)) {
      clauses.push({ words, end: token });
      words = [];
    } else {
      for (const w of token.split(/\s+/)) {
        const clean = w.toLowerCase().replace(/[^a-z]/g, '');
        if (clean) words.push(clean);
      }
    }
  }
  if (words.length) clauses.push({ words, end: '' });
  return clauses.filter((c) => c.words.length > 0 || c.end !== '');
}
