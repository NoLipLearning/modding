import { describe, expect, it } from 'vitest';
import { personOf } from '../src/stage';
import { speakerNow } from '../src/dialogue/attention';
import { holdStill, TAKE_GAP } from '../src/dialogue/takes';
import { calls, people, play } from './actingPlay';

/** Every take in a call: who, when, and whether they were the one talking. */
function takesIn(id: string, seed: number) {
  const out: { t: number; who: string; talking: boolean }[] = [];
  const seen = new Set<string>();
  play(id, seed, (w) => {
    for (const who of people(w)) {
      const f = personOf(w, who)?.stage?.face;
      const key = `${who}@${f?.from}`;
      if (!f?.take || seen.has(key)) continue;
      seen.add(key);
      const n = w.floor.now.talk;
      const [kind, civ, si] = (n && n.until > w.t ? n.who : '').split(':');
      const now =
        kind === 'civilian' ? civ : kind === 'driver' ? (si && si !== '0' ? `extra${si}` : 'driver') : '';
      out.push({ t: f.from, who, talking: now === who });
    }
  });
  return out;
}

describe('big reactions', () => {
  const all = calls.filter((c) => !c.real).map((c) => ({ id: c.id, takes: takesIn(c.id, 2) }));

  it('most calls get one, from somebody listening, and never two close together', () => {
    if (process.env.ACTING) console.log(all.map((c) => `${c.id} ${c.takes.map((t) => `${t.who}@${t.t.toFixed(1)}`)}`).join('\n')); // prettier-ignore
    expect(all.filter((c) => c.takes.length).length / all.length).toBeGreaterThan(0.6);
    for (const { id, takes } of all) {
      expect(
        takes.filter((t) => t.talking),
        id,
      ).toEqual([]);
      for (let i = 1; i < takes.length; i++)
        expect(takes[i]!.t - takes[i - 1]!.t, id).toBeGreaterThanOrEqual(TAKE_GAP);
    }
  });

  it('nobody clowns about in the calls that are no joke', () => {
    for (const id of ['person-in-crisis', 'slumped-driver', 'welfare-check'])
      expect(all.find((c) => c.id === id)?.takes ?? [], id).toEqual([]);
  });

  it('while one is held, nobody but the one talking starts moving their hands', () => {
    const moved: string[] = [];
    let held = 0;
    for (const id of ['donut-heist', 'pump-dispute', 'domestic-3b', 'bake-sale']) {
      const had = new Map<string, unknown>();
      play(id, 2, (w) => {
        const still = holdStill(w) && !w.scene?.acts?.length;
        if (still) held++;
        for (const who of people(w)) {
          const b = personOf(w, who)?.stage?.beats;
          if (
            b &&
            b !== had.get(who) &&
            !had.get(who) &&
            still &&
            who !== speakerNow(w) &&
            who !== w.scene?.took?.who
          )
            moved.push(`${id} ${who} ${w.t.toFixed(1)}`);
          had.set(who, b);
        }
      });
    }
    expect(held).toBeGreaterThan(30);
    expect(moved).toEqual([]);
  });
});
