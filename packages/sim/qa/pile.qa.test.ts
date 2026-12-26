// The bar fight is a pile: close together, one swing at a time, and nobody's arm or fish goes through a head (Eric, Dec 25).
import { dist2d } from '@ci/shared';
import { expect, it } from 'vitest';
import { createWorld, emptyInput, forwardKinematics, step, type World } from '../src/index';
import { restore, snapshot } from '../src/snapshot';
import { CATALOG } from '../test/content';

const inc = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
const level = CATALOG.levels[inc.level]!;
const start = (seed = 3) => createWorld(level, inc, { seed, driverMode: 'fight' });
const MEN = ['birthdayBoy', 'fisherman', 'roadWorker'];
const run = (w: World, s: number, each?: () => void) => {
  for (let i = 0; i < s * 30; i++) {
    step(w, emptyInput(w));
    each?.();
  }
};
const man = (w: World, id: string) => w.civilians.find((c) => c.id === id)!;

type V = [number, number, number];
/** The middle of somebody's head, and points along what they swing. */
function shape(w: World, id: string): { head: V; thing: V[] } {
  const c = man(w, id);
  const s = forwardKinematics(c.pose, c.pos, c.yaw);
  const [n, h] = [s.neck, s.handR];
  const at = (j: typeof n, y: number, z: number): V => [
    j.p.x + j.R[1]! * y + j.R[2]! * z,
    j.p.y + j.R[4]! * y + j.R[5]! * z,
    j.p.z + j.R[7]! * y + j.R[8]! * z,
  ];
  return { head: at(n, 0.2, 0), thing: [0.1, 0.2, 0.3, 0.4, 0.5].map((z) => at(h, -0.08, z)) };
}
const gap = (a: V, b: V) => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);

it('five men in one pile, all of them in it, and each swing lands on somebody within reach', () => {
  for (const seed of [3, 8, 21]) {
    const w = start(seed);
    const middle = man(w, 'otherMan').pos;
    const widest = Math.max(
      ...Object.values(w.pile!.spots).map((p) => Math.hypot(p.x - middle.x, p.z - middle.z)),
    );
    let own = 9;
    const hits: number[] = [];
    let seen = 0;
    run(w, 25, () => {
      const up = MEN.filter((id) => man(w, id).state === 'idle' && !w.bodies?.[id] && !w.reels?.[id]);
      for (const id of up) {
        const { head, thing } = shape(w, id);
        if (w.t > 1 && man(w, id).t > 1.5) own = Math.min(own, ...thing.map((p) => gap(p, head)));
      }
      for (const e of w.events.slice(seen))
        if (e.type === 'brawlHit' && MEN.includes(e.by)) {
          const to = e.id === 'driver' ? w.driver.pos : man(w, e.id).pos;
          hits.push(dist2d(man(w, e.by).pos, to));
        }
      seen = w.events.length;
    });
    expect(w.driver.brawl, 'still at it').toBe('otherMan');
    expect(widest, 'metres from the middle').toBeLessThan(1.7);
    expect(own, 'metres from the thing in his hand to the middle of his own head').toBeGreaterThan(0.24);
    expect(hits.length).toBeGreaterThan(8);
    expect(Math.min(...hits)).toBeGreaterThan(0.7);
    expect(Math.max(...hits)).toBeLessThan(1.6);
    expect(new Set(w.events.flatMap((e) => (e.type === 'brawlHit' ? [e.by] : []))).size).toBeGreaterThan(3);
  }
});

it('somebody is bowled over, gets back up and into it, short a shoe and in the wrong hat', () => {
  const w = start();
  const hats = MEN.map((id) => man(w, id).stage?.wear?.join());
  let downs = 0;
  let was = 0;
  run(w, 25, () => {
    const now = MEN.filter((id) => man(w, id).state === 'down').length;
    if (now > was) downs++;
    was = now;
  });
  expect(downs).toBeGreaterThan(1);
  expect(w.litter?.some((l) => l.item === 'lostShoe')).toBe(true);
  expect(MEN.map((id) => man(w, id).stage?.wear?.join())).not.toEqual(hats);
  expect(MEN.every((id) => man(w, id).hp === 100)).toBe(true);
  expect(
    MEN.every((id) => man(w, id).stage?.hold),
    'still armed',
  ).toBe(true);
});

it('pulled apart, it is over for all of them, and the cone was a hat all along', () => {
  const w = start();
  run(w, 5);
  w.officer.pos = { x: w.driver.pos.x + 1.5, y: 0, z: w.driver.pos.z - 1.5 };
  run(w, 1);
  expect(w.driver.brawl).toBeNull();
  const n = w.events.filter((e) => e.type === 'brawlHit').length;
  run(w, 8);
  expect(w.events.filter((e) => e.type === 'brawlHit').length).toBe(n);
  const s = man(w, 'roadWorker').stage!;
  expect(s.hold).toBeUndefined();
  expect(s.wear).toContain('coneHat');
});

it('a player who joins halfway sees the same fight', () => {
  const a = start();
  run(a, 6);
  const b = restore(level, inc, JSON.parse(JSON.stringify(snapshot(a))) as ReturnType<typeof snapshot>);
  run(a, 8);
  run(b, 8);
  for (const id of MEN) expect(man(b, id).pos).toEqual(man(a, id).pos);
  expect(b.pile).toEqual(a.pile);
});

it('the men of the pile are only in the bar fight, not in the calls built on it', () => {
  // The coffee shop call had them all standing in one spot (Dec 26).
  const who = (c: typeof inc) => (c.civilians ?? []).filter((d) => d.brawls).map((d) => d.id);
  expect(who(inc)).toEqual(MEN);
  for (const c of CATALOG.incidents) if (c !== inc) expect(who(c), c.id).toEqual([]);
});
