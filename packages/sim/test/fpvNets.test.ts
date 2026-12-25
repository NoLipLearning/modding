import { describe, expect, it } from 'vitest';
import { emptyInput, step, type PlayerInput, type World } from '../src/index';
import { fpvCall } from './fpvCall';

/** Hangs back a few metres from runner `i`, looks at them and shoots every second. */
const netter = (w: World, i: 0 | 1, shoot = true): PlayerInput => {
  const f = w.fpv!;
  const d = i ? w.extras[0]! : w.driver;
  const [dx, dy, dz] = [d.pos.x - f.pos.x, d.pos.y + 0.8 - f.pos.y, d.pos.z - f.pos.z];
  const near = Math.hypot(dx, dz);
  return {
    ...emptyInput(w),
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(dy, Math.max(near, 1)),
    move: { x: 0, z: near > 7 ? 1 : near < 4 ? -0.6 : 0 },
    jump: f.pos.y < 2.5,
    fire: shoot && near < 12 && w.tick % 30 === 0,
  };
};
const ready = (seed: number) => {
  const w = fpvCall(seed);
  while (w.fpv!.phase !== 'fly') step(w, emptyInput(w));
  return w;
};
const run = (w: World, s: number, input: () => PlayerInput, until: () => boolean) => {
  for (let k = 0; k < 30 * s && !until(); k++) step(w, input());
};

/** The catch that takes somebody down, whatever the dice said. */
const goesDown = (w: World, i: 0 | 1) => {
  const r = w.fpv!.runners[i];
  if (r.mode === 'netrun') Object.assign(r, { mode: 'tangle', at: w.t, until: w.t + 10 });
};

describe("the drone's nets", () => {
  it('mostly leaves them running in it, and off it comes over the head in one go (Eric, Dec 25)', () => {
    let ran = 0;
    const N = 40;
    for (let seed = 1; seed <= N; seed++) {
      const w = ready(seed);
      const f = w.fpv!;
      const p = w.driver.pos;
      f.nets.push({ pos: { ...p, y: p.y + 0.8 }, vel: { x: 0, y: -0.1, z: 0 }, at: w.t - 1 });
      run(w, 0.3, () => emptyInput(w), () => f.runners.some((r) => r.net)); // prettier-ignore
      const i = f.runners[0].net ? 0 : 1;
      const r = f.runners[i]!;
      const d = i ? w.extras[0]! : w.driver;
      if (r.mode !== 'netrun') continue;
      ran++;
      const at = w.t;
      let went = 0;
      let peeled = false;
      for (let k = 0; k < 30 * 6 && r.net; k++) {
        const was = { ...d.pos };
        step(w, emptyInput(w));
        went += Math.hypot(d.pos.x - was.x, d.pos.z - was.z);
        peeled ||= (r.mode as string) === 'peel';
        expect(d.ragdoll, `seed ${seed}`).toBeNull();
      }
      expect(peeled).toBe(true);
      expect(w.t - at).toBeLessThan(4.2);
      expect(went, `seed ${seed}`).toBeGreaterThan(4);
      run(w, 2, () => emptyInput(w), () => !f.shed); // prettier-ignore
      expect(w.litter!.some((l) => l.item === 'droneNet')).toBe(true);
    }
    expect(ran / N).toBeGreaterThan(0.6);
    expect(ran / N).toBeLessThan(0.9);
  });

  it('takes somebody down unhurt, and the other one comes back and gets them out', () => {
    let freed = 0;
    for (const seed of [1, 2, 3, 4]) {
      const w = ready(seed);
      const f = w.fpv!;
      // Shoulder to shoulder, either of them can be the one who gets it.
      run(w, 40, () => netter(w, 0), () => f.runners.some((r) => r.net)); // prettier-ignore
      const i = f.runners[0].net ? 0 : 1;
      const [a, b] = [f.runners[i]!, f.runners[1 - i]!];
      const d = i ? w.extras[0]! : w.driver;
      expect(a.net, `seed ${seed}`).toBeGreaterThan(0);
      expect(b.net, 'one net, one of them').toBe(0);
      const at = a.net;
      goesDown(w, i);
      // On their feet in it for a moment, then down.
      run(w, 2, () => emptyInput(w), () => !!d.ragdoll); // prettier-ignore
      expect(d.ragdoll).toBeTruthy();
      let helped = false;
      run(w, 18, () => emptyInput(w), () => { helped ||= b.mode === 'help'; return !a.net; }); // prettier-ignore
      if (helped && w.t - at < 9.5) freed++;
      run(w, 6, () => emptyInput(w), () => d.state === 'flee'); // prettier-ignore
      expect(d.state).toBe('flee');
      expect(d.hp).toBe(100);
      run(w, 4, () => emptyInput(w), () => !f.shed); // prettier-ignore
      expect(w.litter!.some((l) => l.item === 'droneNet')).toBe(true);
    }
    expect(freed).toBeGreaterThan(1);
  });

  it('is a show: in it on their feet, four ways of being helped, and it lands on the helper', () => {
    const ways = new Set<number>();
    const ends = new Set<string>();
    let inside = 0;
    let ticks = 0;
    for (const seed of [1, 2, 3, 4, 5, 6]) {
      const w = ready(seed);
      const f = w.fpv!;
      f.runners[seed % 2]!.bag.length = 6;
      // Shoulder to shoulder, either of them can be the one who gets it.
      const p = (seed % 2 ? w.extras[0]! : w.driver).pos;
      f.nets.push({ pos: { ...p, y: p.y + 0.8 }, vel: { x: 0, y: -0.1, z: 0 }, at: w.t - 1 });
      run(w, 0.3, () => emptyInput(w), () => f.runners.some((r) => r.net)); // prettier-ignore
      const i = f.runners[0].net ? 0 : 1;
      const [a, b] = [f.runners[i]!, f.runners[1 - i]!];
      const [d, h] = i ? [w.extras[0]!, w.driver] : [w.driver, w.extras[0]!];
      goesDown(w, i);
      expect([a.mode, d.ragdoll]).toEqual(['tangle', null]);
      let down = 0;
      for (let k = 0; k < 30 * 20 && (a.net || f.shed); k++) {
        step(w, emptyInput(w));
        if (d.ragdoll && a.net) down++;
        if (b.mode === 'help') {
          ways.add(b.v);
          if (w.t - b.at < 0.5 || !d.ragdoll) continue;
          ticks++;
          // Not standing in the one they are helping.
          const at = (p: number) => Math.hypot(d.ragdoll!.pos[p * 3]! - h.pos.x, d.ragdoll!.pos[p * 3 + 2]! - h.pos.z); // prettier-ignore
          if (Math.min(at(0), at(1), at(2)) < 0.24) inside++;
        }
        if (f.shed) ends.add(b.mode);
      }
      expect(down, `seed ${seed}`).toBeGreaterThan(60);
      expect(a.net).toBe(0);
      expect(d.hp).toBe(100);
    }
    expect([...ways].sort()).toEqual([0, 1, 2, 3]);
    expect(ends.has('hood') && ends.has('fallen'), [...ends].join()).toBe(true);
    expect(inside / ticks).toBeLessThan(0.05);
  });

  it('ends the chase when both are under one', () => {
    let both = 0;
    for (const seed of [1, 2, 3, 4, 5]) {
      const w = ready(seed);
      const f = w.fpv!;
      f.ammo = 9;
      run(w, 100, () => netter(w, f.runners[0].net ? 1 : 0), () => f.phase !== 'fly'); // prettier-ignore
      if (!w.mission.flags.includes('bothNetted')) continue;
      both++;
      run(w, 20, () => emptyInput(w), () => f.phase === 'done'); // prettier-ignore
      expect([w.driver.state, w.extras[0]!.state]).toEqual(['hands_up', 'hands_up']);
      expect(f.runners.some((r) => r.net)).toBe(false);
    }
    expect(both).toBeGreaterThan(2);
  });

  it('runs dry, and close passes load it again', () => {
    const w = ready(9);
    const f = w.fpv!;
    for (let k = 0; k < 150; k++) step(w, { ...emptyInput(w), pitch: 1, fire: k % 30 === 0 });
    expect(f.ammo).toBe(0);
    expect(w.events.filter((e) => e.type === 'fpvNet' && e.left === -1).length).toBeGreaterThan(0);
    f.swipes = 2;
    const chase = () => ({ ...netter(w, 0, false), move: { x: 0, z: 1 }, jump: false });
    run(w, 25, chase, () => f.swipes > 2);
    expect(f.ammo).toBe(1);
  });

  it('has five ways to run, duck and swat, and never the same duck twice running', () => {
    const seen: Record<string, Set<number>> = { run: new Set(), duck: new Set(), swat: new Set() };
    for (const seed of [1, 2, 3, 4]) {
      const w = ready(seed);
      const f = w.fpv!;
      let was = '';
      let last = -1;
      for (let k = 0; k < 30 * 100 && f.phase === 'fly'; k++) {
        const hang = Math.floor(w.t / 9) % 2 === 1;
        const i = netter(w, 0, false);
        f.runners[0].bag.length = 4;
        f.runners[0].bag.fill('towelRoll');
        const d = w.driver.pos;
        const near = Math.hypot(d.x - f.pos.x, d.z - f.pos.z);
        step(w, { ...i, move: { x: 0, z: hang ? (near > 1.6 ? 0.45 : 0) : 1 }, jump: hang && f.pos.y < 1.6 });
        const r = f.runners[0];
        const now = `${r.mode}${r.at}`;
        if (now === was) continue;
        was = now;
        seen[r.mode]?.add(r.v);
        if (r.mode === 'duck') {
          expect(r.v).not.toBe(last);
          last = r.v;
        }
      }
    }
    expect([seen.run!.size, seen.duck!.size, seen.swat!.size].every((n) => n >= 4), JSON.stringify([...seen.run!, '|', ...seen.duck!, '|', ...seen.swat!])).toBe(true); // prettier-ignore
  });

  /** A net put right on runner `i`. */
  const drape = (w: World, i: 0 | 1) => {
    const p = (i ? w.extras[0]! : w.driver).pos;
    w.fpv!.nets.push({ pos: { ...p, y: p.y + 0.8 }, vel: { x: 0, y: -0.1, z: 0 }, at: w.t - 0.4 });
    for (let k = 0; k < 5 && !w.fpv!.runners[i].net; k++) step(w, emptyInput(w));
    expect(w.fpv!.runners[i].net).toBeGreaterThan(0);
    goesDown(w, i);
  };

  it('holds somebody who was just getting up', () => {
    const w = ready(2);
    const f = w.fpv!;
    drape(w, 0);
    run(w, 3, () => emptyInput(w), () => w.driver.state === 'prone'); // prettier-ignore
    f.runners[0].until = w.t;
    run(w, 10, () => emptyInput(w), () => w.driver.state === 'rising'); // prettier-ignore
    f.runners[0].net = 0;
    f.runners[1].bag = [];
    drape(w, 0);
    expect(w.driver.state).toBe('prone');
    expect(f.runners[0].until - w.t).toBeGreaterThan(8);
  });

  it('gives the picture back when a net wins it after a crash', () => {
    const w = ready(3);
    const f = w.fpv!;
    drape(w, 0);
    f.spareAt = w.t + 3;
    drape(w, 1);
    expect(f.phase).toBe('fall');
    expect(f.spareAt).toBe(0);
  });

  it('does not say both when the other one was already caught on foot', () => {
    const w = ready(4);
    w.fpv!.runners[1].out = true;
    drape(w, 0);
    expect(w.fpv!.phase).toBe('fall');
    expect(w.mission.flags).not.toContain('bothNetted');
  });
});
