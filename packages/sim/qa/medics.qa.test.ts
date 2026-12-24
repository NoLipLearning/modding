import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, issueCommand, step, type World } from '../src/index';
import { shootMedic } from '../src/ems';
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
      if (e.gurney.visible && inBox(m.pos, e.gurney.pos, e.gurney.yaw, 0.28, 0.85))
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
});
