export type Rng = {
  next(): number;
  range(a: number, b: number): number;
  pick<T>(items: readonly T[]): T;
  /** Internal state, so a snapshot can resume the exact same sequence. */
  state(): number;
  setState(s: number): void;
};

/** mulberry32: small, fast, deterministic PRNG. Every random choice in the sim goes through this. */
export function createRng(seed: number): Rng {
  let s = seed >>> 0;
  const next = (): number => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return {
    next,
    range: (a, b) => a + next() * (b - a),
    pick: <T>(items: readonly T[]): T => {
      const item = items[Math.floor(next() * items.length)];
      if (item === undefined) throw new Error('pick from empty list');
      return item;
    },
    state: () => s,
    setState: (v) => {
      s = v >>> 0;
    },
  };
}
