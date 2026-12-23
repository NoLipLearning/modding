import { describe, expect, it } from 'vitest';
import { personOf } from '../src/stage';
import { calls, lines, people, play } from './actingPlay';

describe('how it plays', () => {
  it.each(calls.filter((c) => lines.some((l) => l.id === c.id)).map((c) => c.id))(
    '%s: people act while they talk, and no face flickers',
    (id) => {
      let talking = 0;
      let faced = 0;
      const flicker: string[] = [];
      const bare = new Set<string>();
      const last = new Map<string, { name: string; since: number }>();
      play(id, 2, (w) => {
        const now = w.floor.now.talk;
        const [kind, civ, si] = (now?.who ?? '').split(':');
        const who =
          kind === 'civilian' ? civ! : kind === 'driver' ? (si && si !== '0' ? `extra${si}` : 'driver') : '';
        const p = who ? personOf(w, who) : undefined;
        if (p && w.t - now!.from > 0.5 && now!.until > w.t && p.hp > 0) {
          talking++;
          const own = p.stage?.face ?? ('reaction' in p ? p.reaction : undefined);
          if (own && (own.release ?? own.until) > w.t) faced++;
          else
            bare.add(
              `${who} ${p.state}: ${w.events.flatMap((e) => (e.type === 'speak' ? [e.text] : [])).at(-1)}`,
            );
        }
        for (const q of people(w)) {
          const f = personOf(w, q)?.stage?.face;
          const old = last.get(q);
          if (!f || old?.name === f.name) continue;
          if (old && w.t - old.since < 0.3)
            flicker.push(`${q} ${old.name} to ${f.name} at ${w.t.toFixed(1)}`);
          last.set(q, { name: f.name, since: w.t });
        }
      });
      if (process.env.ACTING)
        console.log(
          id,
          talking,
          (faced / Math.max(1, talking)).toFixed(2),
          flicker.join('; '),
          [...bare].join(' | '),
        );
      expect(talking).toBeGreaterThan(60);
      expect(faced / talking).toBeGreaterThan(0.75);
      expect(flicker).toEqual([]);
    },
  );
});
