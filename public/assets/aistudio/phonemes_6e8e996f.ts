// Acoustic targets for each phoneme. Values are typical adult-voice formant
// frequencies (Hz) and source levels. The renderer blends between neighbours
// so sounds glide into each other instead of clicking.

export type Target = {
  f: number[];      // formant centre frequencies F1, F2, F3 (Hz)
  bw: number[];     // formant bandwidths (Hz)
  voice: number;    // level of the voiced source through the formant filters (0..1)
  noiseC: number;   // centre frequency of the noise source (Hz)
  noiseBw: number;  // bandwidth of the noise source (Hz)
  noise: number;    // level of the noise source (0..1)
  stop?: { closure: number }; // stops: fraction of the sound that is silent closure before the burst
  dur: number;      // base duration (ms), before speed and phrase-final lengthening
};

const vowel = (f1: number, f2: number, f3: number, dur: number): Target => ({
  f: [f1, f2, f3], bw: [60, 90, 120], voice: 1, noiseC: 3000, noiseBw: 2000, noise: 0, dur,
});

const sonorant = (f1: number, f2: number, f3: number, dur: number, voice = 0.7): Target => ({
  f: [f1, f2, f3], bw: [50, 80, 130], voice, noiseC: 3000, noiseBw: 2000, noise: 0, dur,
});

const fricative = (voiced: boolean, centre: number, bw: number, level: number, dur: number): Target => ({
  f: [500, 1500, 2500], bw: [80, 120, 160], voice: voiced ? 0.3 : 0,
  noiseC: centre, noiseBw: bw, noise: level, dur,
});

const stop = (voiced: boolean, centre: number, dur: number): Target => ({
  f: [400, 1200, 2400], bw: [80, 120, 160], voice: voiced ? 0.3 : 0,
  noiseC: centre, noiseBw: 1500, noise: 0.8, stop: { closure: 0.6 }, dur,
});

// Silence. Also used as the word gap and the pauses between clauses.
export const SILENCE: Target = {
  f: [500, 1500, 2500], bw: [80, 120, 160], voice: 0, noiseC: 3000, noiseBw: 2000, noise: 0, dur: 0,
};

export const PHONES: Record<string, Target> = {
  // Vowels
  IY: vowel(270, 2290, 3010, 100),
  IH: vowel(390, 1990, 2550, 85),
  EH: vowel(530, 1840, 2480, 100),
  AE: vowel(660, 1720, 2410, 130),
  AA: vowel(730, 1090, 2440, 130),
  AO: vowel(570, 840, 2410, 130),
  UW: vowel(300, 870, 2240, 110),
  AH: vowel(640, 1190, 2390, 90),
  ER: vowel(490, 1350, 1690, 120),

  // Nasals and approximants
  M: sonorant(250, 1000, 2200, 70, 0.6),
  N: sonorant(250, 1400, 2300, 70, 0.6),
  NG: sonorant(250, 1900, 2500, 70, 0.6),
  L: sonorant(360, 1100, 2900, 70),
  R: sonorant(420, 1150, 1600, 70),
  W: sonorant(290, 610, 2150, 55),
  Y: sonorant(260, 2070, 3020, 55),

  // Fricatives
  F: fricative(false, 5000, 4000, 0.35, 95),
  V: fricative(true, 5000, 4000, 0.3, 80),
  TH: fricative(false, 6000, 5000, 0.25, 95),
  DH: fricative(true, 6000, 5000, 0.2, 70),
  S: fricative(false, 6500, 2500, 0.6, 110),
  Z: fricative(true, 6500, 2500, 0.5, 90),
  SH: fricative(false, 3200, 1800, 0.6, 110),
  ZH: fricative(true, 3200, 1800, 0.45, 90),
  HH: fricative(false, 1500, 3000, 0.25, 70),

  // Stops
  P: stop(false, 1000, 70),
  B: stop(true, 1000, 65),
  T: stop(false, 4200, 75),
  D: stop(true, 4200, 65),
  K: stop(false, 2200, 75),
  G: stop(true, 2200, 65),
};

// Sounds that are really two sounds in sequence.
export const EXPAND: Record<string, string[]> = {
  EY: ['EH', 'IY'],
  AY: ['AA', 'IY'],
  OY: ['AO', 'IY'],
  AW: ['AA', 'UW'],
  OW: ['AO', 'UW'],
  CH: ['T', 'SH'],
  JH: ['D', 'ZH'],
};
