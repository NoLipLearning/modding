import { describe, expect, test } from 'vitest';
import { HOOKS, PERSONALITIES } from '../src/driver/personality';

/**
 * The line bible check (mic mode dialogue): flags lines that repeat across people, bland one-liners,
 * and a type whose lines all sound alike. Runs on content/dialogue/*.json.
 */
const words = (s: string) => s.toLowerCase().match(/[a-z']+/g) ?? [];
const BLAND = new Set(['ok', 'okay', 'yes', 'no', 'k']);

const poolsOf = () => {
  const out: { who: string; where: string; lines: string[] }[] = [];
  for (const p of PERSONALITIES) {
    for (const [moment, lines] of Object.entries(p.lines))
      out.push({ who: p.id, where: moment, lines: lines ?? [] });
    out.push({ who: p.id, where: 'unasked', lines: p.unasked ?? [] });
  }
  for (const h of HOOKS) {
    out.push({ who: `hook:${h.id}`, where: 'small', lines: h.small });
    out.push({ who: `hook:${h.id}`, where: 'unasked', lines: h.unasked });
  }
  return out;
};

describe('line bible', () => {
  test('no line is used twice, by anyone', () => {
    const seen = new Map<string, string>();
    const dupes: string[] = [];
    for (const p of poolsOf())
      for (const l of p.lines) {
        const key = l.toLowerCase().trim();
        const at = `${p.who}/${p.where}`;
        if (seen.has(key)) dupes.push(`"${l}" in ${seen.get(key)} and ${at}`);
        seen.set(key, at);
      }
    expect(dupes).toEqual([]);
  });

  test('every type has all four chat reactions, with at least 3 different lines each', () => {
    for (const p of PERSONALITIES)
      for (const m of ['chatInsult', 'chatThanks', 'chatSorry', 'chatSmall'] as const)
        expect(p.lines[m]?.length ?? 0, `${p.id} ${m}`).toBeGreaterThanOrEqual(3);
  });

  test('no line is just a bland single word (a bored type may use short ones, but not these)', () => {
    for (const p of poolsOf())
      for (const l of p.lines) {
        const w = words(l);
        expect(w.length > 1 || !BLAND.has(w[0] ?? ''), `${p.who}/${p.where}: ${l}`).toBe(true);
      }
  });

  test('each type has a wide vocabulary of its own: at least 150 different words, 40 of them its own', () => {
    const vocab = new Map<string, Set<string>>();
    for (const p of PERSONALITIES) {
      const set = new Set<string>();
      for (const lines of Object.values(p.lines))
        for (const l of lines ?? []) words(l).forEach((w) => set.add(w));
      for (const l of p.unasked ?? []) words(l).forEach((w) => set.add(w));
      vocab.set(p.id, set);
    }
    for (const [id, set] of vocab) {
      // The bored teen speaks in short bursts on purpose: a smaller bar.
      const need = id === 'bored' ? 90 : 150;
      expect(set.size, `${id} vocabulary`).toBeGreaterThanOrEqual(need);
      const others = new Set<string>();
      for (const [o, s] of vocab) if (o !== id) s.forEach((w) => others.add(w));
      const own = [...set].filter((w) => !others.has(w));
      expect(own.length, `${id} own words`).toBeGreaterThanOrEqual(id === 'bored' ? 20 : 40);
    }
  });
});
