/**
 * Lip sync from the recording itself.
 *
 * The words say which sounds are coming; the recording says when. Each clip is matched once, as it
 * starts, against a small sound model learned from the game's own voices (tools: see the preview
 * folder), and the mouth then reads the result off the audio clock, so it cannot drift.
 */
export type SoundModel = { phones: string[]; mean: number[][][]; inv: number[][][]; det: number[][] };
export type Phone = { p: string; from: number; to: number };
/** How the mouth moves through a line, 100 steps a second. */
export type LipTrack = {
  n: number;
  /** Jaw drop from the vowels and the loudness. */
  jaw: Float32Array;
  /** Lips apart. */
  open: Float32Array;
  wide: Float32Array;
  round: Float32Array;
  /** Lips pressed together (M, B, P). */
  shut: Float32Array;
  /** Bottom lip under the top teeth (F, V). */
  bite: Float32Array;
  /** Teeth together (S, Z, T, SH). */
  teeth: Float32Array;
  /** Tongue up behind the teeth (L, TH, N). */
  tongue: Float32Array;
  loud: Float32Array;
  phones: Phone[];
  /** The syllables leaned on: when, and how hard (0 to 1). */
  beats: { t: number; k: number }[];
};

const HZ = 16000,
  WIN = 512,
  HOP = 160,
  BANDS = 24,
  CEPS = 13;
const mel = (f: number) => 1127 * Math.log(1 + f / 700);
const filters: [number, number][][] = (() => {
  const lo = mel(100),
    hi = mel(7600),
    out: [number, number][][] = [];
  for (let b = 0; b < BANDS; b++) {
    const c = (k: number) => lo + ((hi - lo) * k) / (BANDS + 1);
    const row: [number, number][] = [];
    for (let i = 1; i < WIN / 2; i++) {
      const m = mel((i * HZ) / WIN);
      const w = Math.min((m - c(b)) / (c(b + 1) - c(b)), (c(b + 2) - m) / (c(b + 2) - c(b + 1)));
      if (w > 0) row.push([i, w]);
    }
    out.push(row);
  }
  return out;
})();
const hann = Float64Array.from({ length: 400 }, (_, i) => 0.54 - 0.46 * Math.cos((2 * Math.PI * i) / 399));
const cosines = Array.from({ length: CEPS }, (_, k) =>
  Float64Array.from({ length: BANDS }, (_, b) => Math.cos((Math.PI * k * (b + 0.5)) / BANDS)),
);
function fft(re: Float64Array, im: Float64Array) {
  const n = re.length;
  for (let i = 1, j = 0; i < n; i++) {
    let bit = n >> 1;
    for (; j & bit; bit >>= 1) j ^= bit;
    j ^= bit;
    if (i < j) {
      [re[i], re[j]] = [re[j]!, re[i]!];
      [im[i], im[j]] = [im[j]!, im[i]!];
    }
  }
  for (let len = 2; len <= n; len <<= 1) {
    const a = (-2 * Math.PI) / len;
    for (let k = 0; k < len / 2; k++) {
      const c = Math.cos(a * k),
        s = Math.sin(a * k);
      for (let i = k; i < n; i += len) {
        const j = i + len / 2;
        const x = re[j]! * c - im[j]! * s,
          y = re[j]! * s + im[j]! * c;
        re[j] = re[i]! - x;
        im[j] = im[i]! - y;
        re[i] = re[i]! + x;
        im[i] = im[i]! + y;
      }
    }
  }
}
function to16k(pcm: Float32Array, hz: number): Float32Array {
  if (hz === HZ) return pcm;
  const r = hz / HZ,
    out = new Float32Array(Math.floor(pcm.length / r));
  for (let i = 0; i < out.length; i++) {
    const a = i * r,
      b = a + r;
    let s = 0,
      w = 0;
    for (let j = Math.floor(a); j < b && j < pcm.length; j++) {
      const k = Math.min(j + 1, b) - Math.max(j, a);
      s += pcm[j]! * k;
      w += k;
    }
    out[i] = s / (w || 1);
  }
  return out;
}
/** What each hundredth of a second sounds like, evened out for the speaker, and how loud it is. */
export function features(pcm: Float32Array, hz: number) {
  const x = to16k(pcm, hz);
  const n = Math.max(1, Math.floor((x.length - 1) / HOP));
  const cep: Float64Array[] = [],
    loud = new Float32Array(n);
  const re = new Float64Array(WIN),
    im = new Float64Array(WIN);
  let peak = -99;
  for (let f = 0; f < n; f++) {
    re.fill(0);
    im.fill(0);
    let e = 0;
    const at = f * HOP - 200;
    for (let i = 0; i < 400; i++) {
      const v = x[at + i] ?? 0;
      e += v * v;
      re[i] = (v - 0.95 * (x[at + i - 1] ?? 0)) * hann[i]!;
    }
    loud[f] = Math.sqrt(e / 400);
    fft(re, im);
    const c = new Float64Array(CEPS);
    for (let b = 0; b < BANDS; b++) {
      let s = 1e-7;
      for (const [i, w] of filters[b]!) s += w * (re[i]! * re[i]! + im[i]! * im[i]!);
      const l = Math.log(s);
      for (let k = 0; k < CEPS; k++) c[k] = c[k]! + l * cosines[k]![b]!;
    }
    // The first number is plain loudness, kept against the loudest moment of the line.
    c[0] = c[0]! / BANDS;
    peak = Math.max(peak, c[0]!);
    cep.push(c);
  }
  const mean = new Float64Array(CEPS);
  let voiced = 0;
  for (const c of cep)
    if (c[0]! > peak - 5) {
      voiced++;
      for (let k = 1; k < CEPS; k++) mean[k] = mean[k]! + c[k]!;
    }
  const base = cep.map((c) => c.map((v, k) => (k ? v - mean[k]! / voiced : Math.max(-9, v - peak))));
  const rows = base.map((c, f) => {
    const r = new Float64Array(CEPS * 2);
    r.set(c);
    const a = base[Math.max(0, f - 2)]!,
      b = base[Math.min(n - 1, f + 2)]!;
    for (let k = 0; k < CEPS; k++) r[CEPS + k] = b[k]! - a[k]!;
    return r;
  });
  return { rows, loud };
}

/** How well a scream fits any loud sound: worse than a clear word, better than a wrong one. */
const YELL = -60;
const VOWEL = /^(AA|AE|AH|AO|AW|AY|EH|ER|EY|IH|IY|OW|OY|UH|UW)$/;
/** Spelling to sounds for a word the word list does not have. Rough, but the mouth only needs the shape. */
export function spell(w: string): string[] {
  const out: string[] = [];
  const RULES: [RegExp, string][] = [
    [/^tch/, 'CH'],
    [/^(ch)/, 'CH'],
    [/^sh/, 'SH'],
    [/^th/, 'TH'],
    [/^ph/, 'F'],
    [/^wh/, 'W'],
    [/^ck/, 'K'],
    [/^ng/, 'NG'],
    [/^igh/, 'AY'],
    [/^kn/, 'N'],
    [/^wr/, 'R'],
    [/^qu/, 'K W'],
    [/^oo/, 'UW'],
    [/^(ee|ea|ie)/, 'IY'],
    [/^(ay|ai|ey)/, 'EY'],
    [/^(oi|oy)/, 'OY'],
    [/^(ou|ow)/, 'AW'],
    [/^(oa)/, 'OW'],
    [/^(au|aw)/, 'AO'],
    [/^(er|ir|ur)/, 'ER'],
    [/^ar/, 'AA R'],
    [/^or/, 'AO R'],
    [/^([bcdfglmnprstz])\1/, '='],
    [/^a+(?=h)/, 'AA'],
    [/^a(?=[^aeiou]e$)/, 'EY'],
    [/^i(?=[^aeiou]e$)/, 'AY'],
    [/^o(?=[^aeiou]e$)/, 'OW'],
    [/^u(?=[^aeiou]e$)/, 'UW'],
    [/^e$/, ''],
    [/^y$/, 'IY'],
    [/^o$/, 'OW'],
    [/^i$/, 'AY'],
    [/^c(?=[eiy])/, 'S'],
    [/^a+/, 'AE'],
    [/^e+/, 'EH'],
    [/^i/, 'IH'],
    [/^o+/, 'AA'],
    [/^u+/, 'AH'],
    [/^b/, 'B'],
    [/^c/, 'K'],
    [/^d/, 'D'],
    [/^f/, 'F'],
    [/^g/, 'G'],
    [/^h(?=[aeiou])/, 'HH'],
    [/^h/, ''],
    [/^j/, 'JH'],
    [/^k/, 'K'],
    [/^l/, 'L'],
    [/^m/, 'M'],
    [/^n/, 'N'],
    [/^p/, 'P'],
    [/^q/, 'K'],
    [/^r/, 'R'],
    [/^s/, 'S'],
    [/^t/, 'T'],
    [/^v/, 'V'],
    [/^w/, 'W'],
    [/^x/, 'K S'],
    [/^y/, 'Y'],
    [/^z/, 'Z'],
    [/^./, ''],
  ];
  for (let s = w; s;) {
    const [re, to] = RULES.find(([r]) => r.test(s))!;
    const len = re.exec(s)![0].length;
    if (to === '=') s = s.slice(1);
    else {
      if (to) out.push(...to.split(' '));
      s = s.slice(len);
    }
  }
  return out;
}
export const wordsOf = (text: string) =>
  (
    text
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/\*[^*]*\*/g, ' ')
      .match(/[a-z']+/g) ?? []
  )
    .map((w) => w.replace(/^'+|'+$/g, ''))
    .filter(Boolean);
export function soundsOf(text: string, dict: Record<string, string>): string[][] {
  return wordsOf(text).map((w) => {
    // "AAAAGH", "nooooo": a vowel that is screamed, marked "!" because it can last and sound like anything.
    if (/([aeiou])\1\1/.test(w)) {
      const short = w.replace(/([a-z])\1+/g, '$1').replace(/g+h*$/, '');
      const said = /^a+$/.test(short) ? ['AA'] : (dict[short]?.split(' ') ?? spell(short));
      // The longer it is spelled, the longer it is held: at least 0.15 s for each letter.
      const held = Math.max(...w.match(/([aeiou])\1+/g)!.map((v) => v.length)) * 5;
      return said.flatMap((p) => (VOWEL.test(p) ? Array<string>(held).fill(p + '!') : [p]));
    }
    return dict[w] ? dict[w]!.split(' ') : spell(w);
  });
}

/** Lays the sounds of the words along the recording: the best path through every hundredth of a second. */
export function align(
  rows: Float64Array[],
  words: string[][],
  m: SoundModel,
  loud?: Float32Array,
): { phones: Phone[]; states: number[]; seq: number[] } {
  const id = new Map(m.phones.map((p, i) => [p, i]));
  const SIL = id.get('SIL')!;
  // A held scream that does not fit in the clip is not held.
  if (words.flat().length * 3 > rows.length * 0.8)
    words = words.map((w) => w.filter((p, i) => !p.endsWith('!') || p !== w[i - 1]));
  // Every sound is three states; a pause may sit between words or be skipped.
  const seq: number[] = [],
    st: number[] = [],
    from: number[][] = [],
    yell: boolean[] = [];
  let ends: number[] = [];
  const add = (p: number, enter: number[], yelled = false) => {
    for (let s = 0; s < 3; s++) {
      yell.push(yelled);
      from.push(s ? [seq.length - 1] : enter);
      seq.push(p);
      st.push(s);
    }
    return seq.length - 1;
  };
  ends = [add(SIL, [])];
  const starts = [0];
  words.forEach((w, i) => {
    w.forEach((p, j) => {
      if (!i && !j) starts.push(seq.length);
      ends = [add(id.get(p.replace('!', '')) ?? SIL, ends, p.endsWith('!'))];
    });
    ends = [ends[0]!, add(SIL, ends)];
  });
  const S = seq.length,
    T = rows.length;
  const back = new Int32Array(S * T);
  let a = new Float64Array(S).fill(-1e30);
  // A word cannot be said in silence, and a pause is not loud: both keep a sentence break in its place.
  const top = loud ? [...loud].sort((x, y) => y - x)[Math.floor(loud.length * 0.08)] || 1 : 1;
  const hush = m.phones.map((p) => (p === 'SIL' ? 0 : /^(P|B|T|D|K|G|CH|JH|HH|F|TH)$/.test(p) ? 1 : 2));
  const score = (s: number, r: Float64Array, t: number) => {
    const mu = m.mean[seq[s]!]![st[s]!]!,
      iv = m.inv[seq[s]!]![st[s]!]!;
    let d = m.det[seq[s]!]![st[s]!]!;
    for (let k = 0; k < r.length; k++) {
      const z = r[k]! - mu[k]!;
      d -= z * z * iv[k]!;
    }
    d = Math.max(d, yell[s] ? YELL : -140);
    if (loud) {
      const l = loud[t]! / top,
        kind = hush[seq[s]!]!;
      if (!kind) d -= l > 0.2 ? 30 : 0;
      else if (l < 0.03) d -= kind * 14;
    }
    return d;
  };
  // Nobody holds a T for half a second: a long scream belongs to its vowel.
  const hold = seq.map((p) => (/^(P|B|T|D|K|G|CH|JH)$/.test(m.phones[p]!) ? 4 : 0.35));
  for (const s of starts) a[s] = score(s, rows[0]!, 0);
  for (let t = 1; t < T; t++) {
    const b = new Float64Array(S);
    for (let s = 0; s < S; s++) {
      let best = a[s]! - hold[s]!,
        w = s;
      for (const f of from[s]!)
        if (a[f]! - 1.2 > best) {
          best = a[f]! - 1.2;
          w = f;
        }
      b[s] = best < -1e29 ? -1e30 : best + score(s, rows[t]!, t);
      back[t * S + s] = w;
    }
    a = b;
  }
  let s = ends.reduce((x, y) => (a[y]! > a[x]! ? y : x));
  const states = new Array<number>(T);
  for (let t = T - 1; t >= 0; t--) {
    states[t] = s;
    if (t) s = back[t * S + s]!;
  }
  const phones: Phone[] = [];
  let last = -1;
  states.forEach((s, t) => {
    const u = Math.floor(s / 3);
    if (u !== last) phones.push({ p: m.phones[seq[s]!]!, from: t / 100, to: t / 100 });
    phones.at(-1)!.to = (t + 1) / 100;
    last = u;
  });
  return { phones, states, seq };
}

/** The mouth for each sound: jaw, lips apart, wide, round, and how firmly it insists on them. */
type Shape = [jaw: number, open: number, wide: number, round: number, firm: number];
const V: Record<string, Shape> = {
  SIL: [0, 0, 0, 0, 0.5],
  AA: [1, 1, 0, 0, 1],
  AE: [0.85, 0.9, 0.55, 0, 1],
  AH: [0.55, 0.62, 0.05, 0, 0.7],
  AO: [0.8, 0.85, 0, 0.6, 1],
  EH: [0.55, 0.65, 0.45, 0, 0.9],
  ER: [0.32, 0.45, 0, 0.5, 0.9],
  IH: [0.3, 0.45, 0.5, 0, 0.7],
  IY: [0.18, 0.42, 1, 0, 1],
  UH: [0.3, 0.42, 0, 0.6, 0.8],
  UW: [0.18, 0.32, 0, 1, 1.1],
  B: [0.1, 0, 0, 0, 1],
  P: [0.1, 0, 0, 0, 1],
  M: [0.1, 0, 0, 0, 1],
  F: [0.12, 0.22, 0.15, 0, 1],
  V: [0.12, 0.22, 0.15, 0, 1],
  W: [0.12, 0.2, 0, 1, 1.2],
  R: [0.2, 0.32, 0, 0.55, 0.7],
  L: [0.35, 0.45, 0.2, 0, 0.45],
  TH: [0.22, 0.35, 0.2, 0, 0.7],
  DH: [0.22, 0.35, 0.15, 0, 0.5],
  S: [0.06, 0.3, 0.55, 0, 0.8],
  Z: [0.06, 0.3, 0.55, 0, 0.8],
  SH: [0.08, 0.36, 0, 0.75, 1],
  ZH: [0.08, 0.36, 0, 0.75, 1],
  CH: [0.08, 0.36, 0, 0.7, 1],
  JH: [0.08, 0.36, 0, 0.6, 1],
  T: [0.14, 0.32, 0.3, 0, 0.4],
  D: [0.16, 0.32, 0.25, 0, 0.4],
  N: [0.18, 0.32, 0.25, 0, 0.4],
  K: [0.25, 0.4, 0.1, 0, 0.25],
  G: [0.25, 0.4, 0.1, 0, 0.25],
  NG: [0.25, 0.38, 0.1, 0, 0.3],
  HH: [0.35, 0.45, 0, 0, 0.12],
  Y: [0.18, 0.36, 0.8, 0, 0.8],
};
/** Vowels that slide from one shape to another. */
const GLIDE: Record<string, [string, string]> = {
  AY: ['AA', 'IY'],
  AW: ['AA', 'UW'],
  OY: ['AO', 'IY'],
  EY: ['EH', 'IY'],
  OW: ['AO', 'UW'],
};
function blur(a: Float32Array, sigma: number) {
  const r = Math.ceil(sigma * 3),
    w = Array.from({ length: 2 * r + 1 }, (_, i) => Math.exp(-(((i - r) / sigma) ** 2) / 2));
  const sum = w.reduce((x, y) => x + y);
  const out = new Float32Array(a.length);
  for (let i = 0; i < a.length; i++) {
    let s = 0;
    for (let j = -r; j <= r; j++) s += (a[Math.max(0, Math.min(a.length - 1, i + j))] ?? 0) * w[j + r]!;
    out[i] = s / sum;
  }
  return out;
}
export function shapeTrack(phones: Phone[], loudIn: Float32Array): LipTrack {
  const n = loudIn.length + 25; // room to close after the last word
  const raw = new Float32Array(n);
  raw.set(loudIn);
  const loud = blur(raw, 2.5);
  const top = [...loud].sort((a, b) => b - a)[Math.floor(loudIn.length * 0.08)] || 1;
  const num = [0, 1, 2, 3].map(() => new Float32Array(n)),
    den = new Float32Array(n).fill(0.02);
  const lay = (s: Shape, a: number, b: number) => {
    const mid = (a + b) / 2,
      half = Math.max(0.025, (b - a) / 2);
    // Lips start for a sound before it is heard and linger less after it.
    for (let f = Math.max(0, Math.floor((a - 0.16) * 100)); f < Math.min(n, (b + 0.13) * 100); f++) {
      const d = f / 100 - mid;
      const over = Math.max(0, Math.abs(d) - half * 0.55) / (d < 0 ? 0.052 : 0.04);
      const w = s[4] * Math.exp(-over * over);
      den[f] = den[f]! + w;
      for (let k = 0; k < 4; k++) num[k]![f] = num[k]![f]! + w * s[k]!;
    }
  };
  for (const { p, from, to } of phones) {
    const g = GLIDE[p];
    if (g) {
      const cut = from + (to - from) * 0.55;
      lay(V[g[0]]!, from, cut);
      const e = V[g[1]]!;
      lay([e[0], e[1], e[2] * 0.8, e[3] * 0.8, 0.8], cut, to);
    } else lay(V[p] ?? V.AH!, from, p === 'SIL' ? to : to);
  }
  const [jaw, open, wide, round] = num.map((a, k) =>
    blur(
      a.map((v, i) => v / den[i]!),
      k ? 2.2 : 3,
    ),
  ) as [Float32Array, Float32Array, Float32Array, Float32Array];
  const gate = (test: (p: string) => boolean, lead: number, lag: number, soft: number) => {
    const a = new Float32Array(n);
    for (const { p, from, to } of phones)
      if (test(p))
        for (
          let f = Math.max(0, Math.round((from - lead) * 100));
          f <= Math.min(n - 1, Math.round((to + lag) * 100));
          f++
        )
          a[f] = 1;
    return blur(a, soft);
  };
  const shut = gate((p) => p === 'M' || p === 'B' || p === 'P', 0.03, 0.008, 2.5).map((v) =>
    Math.min(1, v * 1.25),
  );
  const bite = gate((p) => p === 'F' || p === 'V', 0.025, 0.01, 2.4).map((v) => Math.min(1, v * 1.2));
  const teeth = gate((p) => /^(S|Z|SH|ZH|CH|JH|T)$/.test(p), 0, 0, 2);
  const tongue = gate((p) => /^(L|TH|DH|N)$/.test(p), 0.01, 0.01, 2);
  for (let i = 0; i < n; i++) {
    const l = Math.min(1.25, loud[i]! / top);
    // Loud vowels swing the jaw; quiet ones barely move it.
    jaw[i] = jaw[i]! * (0.35 + 0.75 * l) * (1 - 0.75 * shut[i]!);
    open[i] = open[i]! * (0.55 + 0.5 * l) * (1 - shut[i]!);
  }
  // The jaw is heavy: it is on its way before the sound and never stops dead.
  jaw.set(blur(jaw, 2.4));
  open.set(blur(open, 1.3));
  const beats: LipTrack['beats'] = [];
  const vow = phones
    .filter((p) => VOWEL.test(p.p))
    .map((p) => {
      let e = 0;
      for (let f = Math.round(p.from * 100); f < p.to * 100; f++) e = Math.max(e, loud[f] ?? 0);
      return {
        t: (p.from + p.to) / 2 - (p.to - p.from) * 0.2,
        k: Math.min(1, (e / top) * (0.55 + Math.min(0.3, p.to - p.from) * 2.2)),
      };
    });
  for (const v of vow) {
    const near = vow.filter((o) => Math.abs(o.t - v.t) < 0.42);
    if (v.k > 0.55 && near.every((o) => o.k <= v.k)) beats.push(v);
  }
  return {
    n,
    jaw,
    open,
    wide,
    round,
    shut,
    bite,
    teeth,
    tongue,
    loud: loud.map((v) => Math.min(1.25, v / top)),
    phones,
    beats,
  };
}
export function lipTrack(
  pcm: Float32Array,
  hz: number,
  text: string,
  m: SoundModel,
  dict: Record<string, string>,
): LipTrack {
  const { rows, loud } = features(pcm, hz);
  const words = soundsOf(text, dict);
  const phones = words.length ? align(rows, words, m, loud).phones : [];
  return shapeTrack(phones, loud);
}
/** One control at a moment, slid between the steps so 144 pictures a second are as smooth as 60. */
export function readLip(a: Float32Array, t: number) {
  const x = t * 100,
    i = Math.floor(x);
  if (x < 0 || i >= a.length - 1) return 0;
  return a[i]! + (a[i + 1]! - a[i]!) * (x - i);
}
