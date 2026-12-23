import { describe, expect, it } from 'vitest';
import { buildCatalog, dist2d, readActing } from '@ci/shared';
import { createWorld, emptyInput, sceneChoices, stateHash, step, type World } from '../src/index';
import { faceUntil, personOf } from '../src/stage';
import { contentFolder } from './content';

/** The acting written for the ordinary calls (docs/staging.md, "Acting"). */
const GAME = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
const calls = Object.values(GAME.incidents).filter((i) => i.scenes?.length);

type Line = { id: string; who: string; says: string[]; acting?: string | undefined };
const lines: Line[] = calls.flatMap((c) =>
  c.scenes!.flatMap((s) =>
    s.nodes.flatMap((n) => [
      ...n.steps.flatMap((p) =>
        'say' in p && p.say !== undefined
          ? [{ id: c.id, who: p.who, says: [p.say].flat(), acting: p.acting }]
          : [],
      ),
      ...(n.fork?.choices ?? []).flatMap((o) =>
        o.say ? [{ id: c.id, who: 'officer', says: [o.say], acting: o.acting }] : [],
      ),
    ]),
  ),
);
const written = lines.filter((l) => l.acting);

/** Stand by whoever talks and answer at once, taking a different answer each time. */
export function play(id: string, seed: number, look: (w: World) => void, seconds = 40, talk = true): World {
  const inc = calls.find((i) => i.id === id)!;
  const w = createWorld(GAME.levels[inc.level]!, inc, { seed, driverMode: 'comply' });
  let n = 0;
  for (let i = 0; i < seconds * 30 && !w.mission.ended; i++) {
    if (i === 30) w.officer.pos = { x: w.driver.pos.x - 1.3, y: w.driver.pos.y, z: w.driver.pos.z + 0.3 };
    const open = talk ? sceneChoices(w) : [];
    step(w, { ...emptyInput(w), ...(open.length ? { ask: open[n++ % open.length]!.id } : {}) });
    look(w);
  }
  return w;
}
const people = (w: World) => [
  'driver',
  ...w.extras.map((_, i) => `extra${i + 1}`),
  ...w.civilians.map((c) => c.id),
];

describe('acting written on the lines', () => {
  it('nearly every line has some', () => {
    expect(written.length / lines.length).toBeGreaterThan(0.95);
  });

  it('every word a face or gesture waits for is in its line', () => {
    const lost = written.flatMap((l) =>
      readActing(l.acting!)!
        .filter((b) => b.on && !l.says.some((s) => s.toLowerCase().includes(b.on!.toLowerCase())))
        .map((b) => `${l.id}: "${b.on}" in "${l.says[0]}"`),
    );
    expect(lost).toEqual([]);
  });

  it('only people of that call act, and nobody has more than three things to do on a line', () => {
    const wrong: string[] = [];
    for (const l of written) {
      const inc = calls.find((c) => c.id === l.id)!;
      const names = new Set([
        'driver',
        ...(inc.roles.extras ?? []).map((_, i) => `extra${i + 1}`),
        ...(inc.civilians ?? []).map((c) => (typeof c === 'string' ? c : c.id)),
      ]);
      const beats = readActing(l.acting!)!;
      const moves = new Map<string, number>();
      for (const b of beats) {
        const by = b.who ?? l.who;
        if (!names.has(by)) wrong.push(`${l.id}: ${by} in "${l.says[0]}"`);
        if (b.do) moves.set(by, (moves.get(by) ?? 0) + 1);
      }
      if (Math.max(0, ...moves.values()) > 3) wrong.push(`${l.id}: busy "${l.says[0]}"`);
    }
    expect(wrong).toEqual([]);
  });
});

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
void [dist2d, stateHash, faceUntil];
