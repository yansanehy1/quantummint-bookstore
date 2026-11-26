// Converts a practical subset of LaTeX into words a TTS engine can read aloud.
// Covers the expressions that appear in intro physics, chemistry and algebra.
// Deeply nested structures are not handled; they fall back to a generic reading.

const SYMBOLS: [string, string][] = [
  ['\\leq', ' less than or equal to '],
  ['\\geq', ' greater than or equal to '],
  ['\\le', ' less than or equal to '],
  ['\\ge', ' greater than or equal to '],
  ['\\neq', ' not equal to '],
  ['\\approx', ' approximately equal to '],
  ['\\pm', ' plus or minus '],
  ['\\times', ' times '],
  ['\\cdot', ' times '],
  ['\\div', ' divided by '],
  ['\\infty', ' infinity '],
  ['\\Rightarrow', ' implies '],
  ['\\rightarrow', ' goes to '],
  ['\\to', ' goes to '],
  ['\\sum', ' the sum of '],
  ['\\int', ' the integral of '],
  ['\\sqrt', ' the square root of '],
  ['\\Delta', ' delta '],
  ['\\delta', ' delta '],
  ['\\theta', ' theta '],
  ['\\lambda', ' lambda '],
  ['\\alpha', ' alpha '],
  ['\\beta', ' beta '],
  ['\\gamma', ' gamma '],
  ['\\mu', ' mu '],
  ['\\omega', ' omega '],
  ['\\sigma', ' sigma '],
  ['\\pi', ' pi '],
  ['\\hbar', ' h bar '],
  ['\\partial', ' partial '],
  ['\\Psi', ' psi '],
  ['\\psi', ' psi '],
];

export function latexToSpeech(latex: string): string {
  let s = latex;
  s = s.replace(/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 over $2 ');
  s = s.replace(/\\sqrt\{([^{}]*)\}/g, ' the square root of $1 ');
  // Exponents: match ^2 and ^{2} but not ^{2n} or ^23
  s = s.replace(/\^(?:\{2\}|2(?![0-9A-Za-z]))/g, ' squared ');
  s = s.replace(/\^(?:\{3\}|3(?![0-9A-Za-z]))/g, ' cubed ');
  s = s.replace(/\^\{([^{}]*)\}/g, ' to the power of $1 ');
  s = s.replace(/\^(\w)/g, ' to the power of $1 ');
  s = s.replace(/_\{([^{}]*)\}/g, ' sub $1 ');
  s = s.replace(/_(\w)/g, ' sub $1 ');
  for (const [tex, words] of SYMBOLS) s = s.split(tex).join(words);
  s = s.replace(/\+/g, ' plus ').replace(/=/g, ' equals ').replace(/\*/g, ' times ');
  s = s.replace(/\//g, ' over ').replace(/\s-\s/g, ' minus ');
  s = s.replace(/[{}\\]/g, ' ');
  return s.replace(/\s+/g, ' ').trim();
}
