// Grapheme-to-phoneme: lexicon first, spelling rules for everything else.
// English spelling is irregular, so the rules are a practical approximation.
// Words that matter most for the content should go in lexicon.ts.

import { LEXICON_SRC } from './lexicon';

const LEX = new Map<string, string[]>();
for (const line of LEXICON_SRC.trim().split('\n')) {
  const [word, ...phones] = line.trim().split(/\s+/);
  if (word) LEX.set(word, phones);
}

const CONSONANTS: Record<string, string> = {
  b: 'B', d: 'D', f: 'F', h: 'HH', j: 'JH', k: 'K', l: 'L', m: 'M', n: 'N',
  p: 'P', q: 'K', r: 'R', t: 'T', v: 'V', w: 'W', z: 'Z',
};

// Longest patterns first. Order matters.
const DIGRAPHS: [string, string[]][] = [
  ['tch', ['CH']], ['dge', ['JH']], ['eigh', ['EY']], ['igh', ['AY']], ['ough', ['AO']],
  ['ch', ['CH']], ['sh', ['SH']], ['th', ['TH']], ['ph', ['F']], ['wh', ['W']],
  ['ck', ['K']], ['ng', ['NG']], ['qu', ['K', 'W']], ['gh', []],
  ['ea', ['IY']], ['ee', ['IY']], ['oo', ['UW']], ['ai', ['EY']], ['ay', ['EY']],
  ['ei', ['EY']], ['ey', ['EY']], ['oa', ['OW']], ['ou', ['AW']], ['ow', ['AW']],
  ['oi', ['OY']], ['oy', ['OY']], ['au', ['AO']], ['aw', ['AO']], ['ie', ['IY']], ['ue', ['UW']],
];

const SHORT_VOWELS: Record<string, string> = { a: 'AE', e: 'EH', i: 'IH', o: 'AA', u: 'AH' };
const LONG_VOWELS: Record<string, string> = { a: 'EY', e: 'IY', i: 'AY', o: 'OW', u: 'UW' };

const isVowel = (c: string | undefined): boolean => c !== undefined && 'aeiou'.includes(c);

function rulesToPhones(word: string): string[] {
  const n = word.length;
  // A final silent "e" after a consonant (make, bike) is skipped, and the vowel before it is long.
  const silentE = n > 3 && word.endsWith('e') && !isVowel(word[n - 2]);
  const end = silentE ? n - 1 : n;
  const out: string[] = [];
  let i = 0;

  while (i < end) {
    const c = word[i];
    const rest = word.slice(i, end);

    if (i === 0 && c === 'k' && word[1] === 'n') { out.push('N'); i += 2; continue; }
    if (i === 0 && c === 'w' && word[1] === 'r') { out.push('R'); i += 2; continue; }

    const digraph = DIGRAPHS.find(([g]) => rest.startsWith(g));
    if (digraph) {
      const [g, phones] = digraph;
      // Word-final "ow" is usually "oh" (show, know, below).
      out.push(...(g === 'ow' && i + 2 === end ? ['OW'] : phones));
      i += g.length;
      continue;
    }

    if (c === 'y') {
      out.push(i === 0 ? 'Y' : 'IY');
      i++;
      continue;
    }

    if (isVowel(c)) {
      const next = word[i + 1];
      if (next === 'r') {
        if (c === 'a') out.push('AA', 'R');
        else if (c === 'o') out.push('AO', 'R');
        else out.push('ER');
        i += 2;
        continue;
      }
      const openSyllable = i === n - 1;
      const vce = i + 2 === n - 1 && word[n - 1] === 'e' && next !== undefined && !isVowel(next);
      out.push((openSyllable || vce ? LONG_VOWELS : SHORT_VOWELS)[c]);
      i++;
      continue;
    }

    const next = word[i + 1] ?? '';
    if (c === 'c') out.push(/[eiy]/.test(next) ? 'S' : 'K');
    else if (c === 'g') out.push(/[eiy]/.test(next) ? 'JH' : 'G');
    else if (c === 's') out.push(isVowel(word[i - 1]) && isVowel(next) ? 'Z' : 'S');
    else if (c === 'x') out.push(...(i === 0 ? ['Z'] : ['K', 'S']));
    else if (c !== next && CONSONANTS[c]) out.push(CONSONANTS[c]); // doubled letters sound once
    i++;
  }

  return out.length ? out : ['AH'];
}

export function wordToPhones(word: string): string[] {
  return [...(LEX.get(word) ?? rulesToPhones(word))];
}
