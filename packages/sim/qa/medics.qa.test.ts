import { describe, expect, test } from 'vitest';
import { cotHalf } from '../src/emsCrew';
import { createWorld, emptyInput, issueCommand, lightFire, step, type World } from '../src/index';
import { shootMedic } from '../src/ems';
import { shootFireman } from '../src/fireCrew';
import { onFoot } from '../src/carHit';
import { punched, shoveAway, sprayPerson } from '../src/handsOn';
import { officerFalls } from '../src/officerDown';
import { carPoint, doorsOf } from '../src/vehicle';
import { CATALOG } from '../test/content';

/**
 * Eric, Dec 23: "make sure both medics handle the stuff correctly". Before, the two of them did the same
 * thing side by side, and nobody but a suspect was sure to get any help. Now one is in charge of the patient
 * and the other has the ambulance and the stretcher, whoever the patient is.
 */
type Seen = {
  a: string[];
  b: string[];
  wrong: Set<string>;
  onCot: boolean;
  doorsShut: boolean;
  sheet: boolean;
};

function scene(id: string, seed = 3): World {
  const incident = CATALOG.incidents.find((i) => i.id === id)!;
  const w = createWorld(CATALOG.levels[incident.level]!, incident, {
    seed,
    driverMode: 'comply',
    twists: 'none',
  });
  for (let i = 0; i < 45; i++) step(w, emptyInput(w));
  return w;
}
/** The traffic stop with the driver out in the road. */
function stopScene(): World {
  const w = scene('traffic-stop');
  w.driver.exitAt = 0;
  for (let i = 0; i < 300 && w.driver.state !== 'standing'; i++) step(w, emptyInput(w));
  w.driver.pos = { x: w.driver.pos.x + 2.4, y: 0, z: w.driver.pos.z - 1 };
  w.officer.pos = { x: w.driver.pos.x + 3, y: 0, z: w.driver.pos.z - 2 };
  return w;
}

const van = (w: World) => w.cars.find((c) => c.ambulance);
const inBox = (
  p: { x: number; z: number },
  o: { x: number; z: number },
  yaw: number,
  hx: number,
  hz: number,
) => {
  const [dx, dz] = [p.x - o.x, p.z - o.z];
  const [s, c] = [Math.sin(yaw), Math.cos(yaw)];
  return Math.abs(dx * c - dz * s) < hx && Math.abs(dx * s + dz * c) < hz;
};

/** Plays until they have gone, and keeps an eye on them all the way. */
function play(w: World, each?: (w: World) => void, most = 150): Seen {
  const seen: Seen = { a: [], b: [], wrong: new Set(), onCot: false, doorsShut: false, sheet: false };
  let opened = false;
  issueCommand(w, 'ems');
  for (let i = 0; i < 30 * most && w.ems?.phase !== 'gone'; i++) {
    step(w, emptyInput(w));
    each?.(w);
    const e = w.ems!;
    const car = van(w);
    e.medics.forEach((m, n) => {
      const list = n ? seen.b : seen.a;
      if (!m.gone && list.at(-1) !== m.act) list.push(m.act);
      if (m.gone || m.seat || m.up || m.busy || m.down) return;
      if (e.gurney.visible && inBox(m.pos, e.gurney.pos, e.gurney.yaw, 0.28, cotHalf(e.gurney.tilt) - 0.1))
        seen.wrong.add(`medic ${n} in the stretcher (${m.act})`);
      if (car && inBox(m.pos, car.pos, car.yaw, car.half!.x - 0.1, car.half!.z - 0.3))
        seen.wrong.add(`medic ${n} inside the ambulance (${m.act})`);
    });
    if (e.held && !e.lift) seen.onCot = true;
    if (e.covered.length) seen.sheet = true;
    if (car?.rear) opened = true;
    // The stretcher never goes through a shut door.
    if (car && e.gurney.visible && e.grip && e.gurney.up > 0.05 && !((car.rear ?? 0) > 1.2))
      seen.wrong.add('stretcher through a shut door');
    if (e.phase === 'leaving') seen.doorsShut = opened && !car?.rear;
    if (car && e.phase === 'leaving' && Math.abs(car.speed) > 0.5)
      for (const d of [w.driver, ...w.extras])
        if (
          d.state === 'down' &&
          !e.taken.includes(d === w.driver ? 'driver' : 'extra1') &&
          inBox(d.pos, car.pos, car.yaw, car.half!.x, car.half!.z)
        )
          seen.wrong.add('drives over a body');
  }
  return seen;
}
const treated = (w: World) => w.events.filter((e) => e.type === 'emsTreat');
const has = (w: World, type: string) => w.events.some((e) => e.type === type);

describe('both medics do their own job', () => {
  test('someone bleeding: one bandages while the other fetches the stretcher, then off together', () => {
    const w = stopScene();
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    let early = false;
    const s = play(w, (x) => {
      if (x.ems!.phase === 'treat' && !x.ems!.out && x.ems!.medics[0]!.act === 'check') early = true;
    });
    expect([...s.wrong]).toEqual([]);
    // Straight over to them: the first look does not wait for the stretcher.
    expect(early).toBe(true);
    for (const act of ['check', 'press', 'wrap', 'mask', 'lift', 'strap', 'drip', 'climb', 'attend'])
      expect(s.a).toContain(act);
    for (const act of ['doors', 'pull', 'push', 'lift', 'shut', 'drive']) expect(s.b).toContain(act);
    expect(s.onCot && s.doorsShut).toBe(true);
    expect(has(w, 'emsTransport') && has(w, 'emsLeft')).toBe(true);
  });

  test('no pulse: compressions, a shock and a sheet, and the ambulance does not leave over the body', () => {
    const w = stopScene();
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 0 });
    const s = play(w);
    expect([...s.wrong]).toEqual([]);
    for (const act of ['cpr', 'clear', 'check']) expect(s.a).toContain(act);
    for (const act of ['pads', 'mask', 'sheet']) expect(s.b).toContain(act);
    expect(s.sheet).toBe(true);
    expect(has(w, 'emsTransport')).toBe(false);
    expect(has(w, 'emsLeft')).toBe(true);
  });

  test('nothing wrong with them: they are looked at from the front, and the other one writes it down', () => {
    const w = stopScene();
    let facing = 0;
    const s = play(w, (x) => {
      const a = x.ems!.medics[0];
      if (a?.act !== 'light') return;
      const to = Math.atan2(a.pos.x - x.driver.pos.x, a.pos.z - x.driver.pos.z);
      facing = Math.max(facing, Math.cos(to - x.driver.yaw));
    });
    expect([...s.wrong]).toEqual([]);
    expect(s.a).toContain('light');
    expect(s.b).toContain('notes');
    expect(facing).toBeGreaterThan(0.7);
  });
});

describe('they look after everybody, not only suspects', () => {
  test('a bystander, a passer-by and a second suspect who are hurt all go to hospital', () => {
    const bystander = scene('gas-station-armed');
    Object.assign(bystander.driver, { state: 'cuffed', gunOut: false, wounded: false });
    const c = bystander.civilians[0]!;
    Object.assign(c, { state: 'down', hp: 40 });

    const passer = stopScene();
    passer.walkers.push({
      pos: { x: passer.driver.pos.x + 1, y: 0, z: passer.driver.pos.z - 7 },
      yaw: 0.6,
      walk: passer.walkers[0]?.walk ?? '',
      next: 0,
      speed: 1.2,
      phase: 0,
      down: true,
    });
    const walkerId = `walker:${passer.walkers.length - 1}`;

    const second = scene('shoplifter');
    Object.assign(second.driver, { state: 'cuffed', gunOut: false });
    Object.assign(second.extras[0]!, { state: 'down', wounded: true, hp: 60, gunOut: false });

    for (const [w, id] of [
      [bystander, c.id],
      [passer, walkerId],
      [second, 'extra1'],
    ] as const) {
      const s = play(w);
      expect(treated(w)[0], id).toMatchObject({ patient: id, outcome: 'transport' });
      expect(
        w.events.find((e) => e.type === 'emsTransport'),
        id,
      ).toMatchObject({ patient: id });
      expect([...s.wrong], id).toEqual([]);
    }
  });

  test('a firefighter who is shot goes to hospital too', () => {
    const w = scene('drunk-disorderly');
    const o = w.officer.pos;
    lightFire(w, { x: o.x + 5, y: 0, z: o.z + 5, size: 1.2, cause: 'bin' } as never);
    const up = () => w.fireCrew?.men.findIndex((m) => !m.gone && (m.act as string) !== 'ride') ?? -1;
    for (let i = 0; i < 30 * 90 && (w.t < 30 || up() < 0); i++) step(w, emptyInput(w));
    const id = up();
    Object.assign(w.driver, { state: 'cuffed' });
    shootFireman(w, id, 'torso', 40, 'officer', 'pistol');
    let shown = false;
    play(w, (x) => {
      if (x.ems!.held) shown ||= x.frames.at(-1)!.fireCrew!.men.some((m) => (m.ride ?? 0) > 0.3);
    });
    expect(treated(w).map((e) => e.type === 'emsTreat' && e.patient)).toContain(`fire:${id}`);
    expect(shown).toBe(true);
    expect(w.fireCrew!.men[id]!.gone).toBe(true);
  });

  test('an officer who is down is patched up and back on their feet', () => {
    const w = stopScene();
    const e0 = { ...w.officer.pos };
    issueCommand(w, 'ems');
    for (let i = 0; i < 30 * 20; i++) step(w, emptyInput(w));
    w.officer.hp = 0;
    officerFalls(w, w.officer);
    w.officer.pos = e0;
    for (let i = 0; i < 30 * 60 && w.officer.down; i++) step(w, emptyInput(w));
    expect(w.officer.alive).toBe(true);
    expect(treated(w)[0]).toMatchObject({ patient: 'officer:0' });
  });
});

describe('when it goes wrong', () => {
  test('one of them shot in the middle of the lift: the patient is put down and the partner helps', () => {
    const w = stopScene();
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    issueCommand(w, 'ems');
    for (let i = 0; i < 30 * 120 && !w.ems?.lift; i++) step(w, emptyInput(w));
    for (let i = 0; i < 45; i++) step(w, emptyInput(w));
    expect(w.ems!.lift).not.toBeNull();
    shootMedic(w, 1, 'torso', 40, 'officer', 'pistol');
    for (let i = 0; i < 30 * 12; i++) step(w, emptyInput(w));
    expect(w.ems!.lift).toBeNull();
    expect(w.ems!.medics[0]!.act).toBe('press');
  });

  test('an officer can take the ambulance, drive it, and the crew has something to say', () => {
    const w = stopScene();
    Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    issueCommand(w, 'ems');
    for (let i = 0; i < 30 * 60 && !w.ems?.out; i++) step(w, emptyInput(w));
    const car = van(w)!;
    w.officer.pos = carPoint(car, doorsOf(car)[0]!);
    step(w, emptyInput(w));
    step(w, { ...emptyInput(w), interact: true });
    expect(car.seats[0]).toBe(0);
    const from = { ...car.pos };
    for (let i = 0; i < 90; i++) step(w, { ...emptyInput(w), move: { x: 0, z: -1 } });
    expect(Math.hypot(car.pos.x - from.x, car.pos.z - from.z)).toBeGreaterThan(3);
    expect(w.events.some((e) => e.type === 'speak' && /our ambulance/.test(e.text))).toBe(true);
    for (let i = 0; i < 30 * 5; i++) step(w, emptyInput(w));
    for (const m of w.ems!.medics)
      for (const v of [m.pos.x, m.pos.z, ...m.pose]) expect(Number.isFinite(v)).toBe(true);
  });

  /** The hurt driver, the crew at work, until this is true. */
  function until(when: (w: World) => boolean, w = stopScene()): World {
    if (w.driver.state !== 'down') Object.assign(w.driver, { state: 'down', wounded: true, hp: 70 });
    if (!w.ems) issueCommand(w, 'ems');
    for (let i = 0; i < 30 * 120 && !when(w); i++) step(w, emptyInput(w));
    expect(when(w)).toBe(true);
    return w;
  }
  const getIn = (w: World, seat: number) => {
    w.officer.pos = carPoint(van(w)!, doorsOf(van(w)!)[seat]!);
    step(w, emptyInput(w));
    step(w, { ...emptyInput(w), interact: true });
    expect(van(w)!.seats[seat]).toBe(0);
  };
  const run = (w: World, s: number, z = 0) => {
    for (let i = 0; i < 30 * s; i++) step(w, { ...emptyInput(w), move: { x: 0, z } });
  };

  test('an officer sat in the other seat is put out before it leaves, and can walk again', () => {
    const w = until((x) => x.ems!.phase === 'treat');
    getIn(w, 1);
    for (let i = 0; i < 30 * 100 && w.ems!.phase !== 'gone'; i++) step(w, emptyInput(w));
    expect(w.ems!.phase).toBe('gone');
    expect(van(w)).toBeUndefined();
    expect(w.officer.seated).toBeFalsy();
    const from = { ...w.officer.pos };
    run(w, 1, 1);
    expect(Math.hypot(w.officer.pos.x - from.x, w.officer.pos.z - from.z)).toBeGreaterThan(1);
  });

  test('getting out with a foot on the pedal does not send the ambulance off on its own', () => {
    const w = until((x) => !!x.ems!.out);
    getIn(w, 0);
    step(w, { ...emptyInput(w), move: { x: 0, z: 1 } });
    step(w, { ...emptyInput(w), move: { x: 0, z: 1 }, interact: true });
    expect(van(w)!.seats[0]).toBe(-1);
    const at = { ...van(w)!.pos };
    run(w, 3);
    expect(Math.hypot(van(w)!.pos.x - at.x, van(w)!.pos.z - at.z)).toBeLessThan(0.5);
  });

  test('a patient who gets up and runs is not pulled back onto the stretcher', () => {
    const w = until((x) => x.ems!.phase === 'treat' && !!x.ems!.out);
    w.driver.ragdoll = null;
    Object.assign(w.driver, { state: 'flee', pos: { ...w.driver.pos, x: w.driver.pos.x + 6 } });
    for (let i = 0; i < 30 * 40; i++) {
      step(w, emptyInput(w));
      expect(w.ems!.held && w.driver.state === 'flee').toBe(false);
    }
  });

  test('it does not move while they are at its back doors, and they walk home if it is stolen', () => {
    const w = until((x) => x.ems!.phase === 'board');
    getIn(w, 0);
    const at = { ...van(w)!.pos };
    for (let i = 0; i < 300 && w.ems!.held; i++) step(w, { ...emptyInput(w), move: { x: 0, z: -1 } });
    expect(Math.hypot(van(w)!.pos.x - at.x, van(w)!.pos.z - at.z)).toBeLessThan(0.5);
    expect(has(w, 'emsTransport')).toBe(true);
    // Round and round: they give up on it in the end, and another one can be sent for.
    for (let i = 0; i < 30 * 90 && w.ems!.phase !== 'gone'; i++)
      step(w, { ...emptyInput(w), move: { x: 1, z: i % 300 < 150 ? 1 : -1 } });
    expect(w.ems!.phase).toBe('gone');
    expect(w.ems!.medics.every((m) => m.gone)).toBe(true);
  });

  test('another one asked for as the first pulls away: the first still leaves', () => {
    const w = until((x) => x.ems!.phase === 'leaving');
    issueCommand(w, 'ems');
    for (let i = 0; i < 30 * 30 && w.ems!.phase === 'leaving'; i++) step(w, emptyInput(w));
    expect(w.ems!.phase).toBe('enRoute');
    expect(van(w)).toBeUndefined();
    run(w, 24);
    expect(w.cars.filter((c) => c.ambulance).length).toBe(1);
  });

  test('the one at the back shot while the other is climbing in: the other gets down and helps', () => {
    const w = until((x) => x.ems!.medics[0]?.act === 'climb');
    shootMedic(w, 1, 'torso', 40, 'officer', 'pistol');
    run(w, 10);
    const a = w.ems!.medics[0]!;
    expect(a.up ?? 0).toBe(0);
    expect(a.seat).toBeUndefined();
    expect(a.act).toBe('press');
    expect(w.ems!.gurney.up).toBeLessThan(0.05);
  });

  test.each(['approach', 'treat', 'load', 'wheel', 'board'] as const)(
    'either of them knocked down by a car (%s) gets up and they finish the job',
    (phase) => {
      for (const i of [0, 1])
        for (const wait of [0.7, 3]) {
          const w = until((x) => x.ems!.phase === phase);
          run(w, wait);
          shootMedic(w, i, 'torso', 10, 'officer', 'car');
          for (let n = 0; n < 30 * 120 && w.ems!.phase !== 'gone'; n++) step(w, emptyInput(w));
          expect(`${i} at ${wait}: ${w.ems!.phase}`).toBe(`${i} at ${wait}: gone`);
          expect(has(w, 'emsTransport')).toBe(true);
          expect(van(w)).toBeUndefined();
        }
    },
  );

  /** Everything else that can happen to them at the wrong moment (PR 442). */
  const DONE_TO = {
    'shoved over': (w: World, i: number) => {
      for (let n = 0; n < 2; n++) {
        const p = onFoot(w).find((q) => q.id === `medic:${i}`);
        if (p) shoveAway(w, w.officer, p);
        run(w, 0.8);
      }
    },
    'punched twice': (w: World, i: number) => {
      for (let n = 0; n < 2; n++) {
        const p = onFoot(w).find((q) => q.id === `medic:${i}`);
        if (p) punched(w, w.officer, p);
        run(w, 0.5);
      }
    },
    'pepper-sprayed': (w: World, i: number) => void sprayPerson(w, `medic:${i}`, 'officer', w.officer.pos),
    'shot in the leg': (w: World, i: number) => shootMedic(w, i, 'leg', 20, 'officer', 'pistol'),
  };
  const PHASES = ['approach', 'treat', 'load', 'wheel', 'board'] as const;
  test.each(Object.keys(DONE_TO).flatMap((how) => PHASES.map((phase) => [how, phase] as const)))(
    'either of them %s (%s): they finish the job',
    (how, phase) => {
      for (const i of [0, 1])
        for (const wait of [0.7, 3]) {
          const w = until((x) => x.ems!.phase === phase);
          run(w, wait);
          DONE_TO[how as keyof typeof DONE_TO](w, i);
          for (let n = 0; n < 30 * 120 && w.ems!.phase !== 'gone'; n++) step(w, emptyInput(w));
          expect(`${i} at ${wait}: ${w.ems!.phase}`).toBe(`${i} at ${wait}: gone`);
          expect(has(w, 'emsTransport')).toBe(true);
          expect(van(w)).toBeUndefined();
        }
    },
  );
});
