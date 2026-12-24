import type { CommandId, Vec3 } from '@ci/shared';
import {
  addOfficer,
  asSuspect,
  canClear,
  createWorld,
  damageDriver,
  emptyInput,
  freshGun,
  issueCommand,
  removeOfficer,
  restore,
  setOfficerAway,
  snapshot,
  step,
  suspectSkeleton,
  type DriverState,
  type PlayerInput,
  type World,
} from '../src/index';
import { notANumber, sanity } from '../src/chaos';
import { strikePeople } from '../src/carHit';
import { setState } from '../src/driver/actions';
import { eyeOf } from '../src/player';
import { newCar } from '../src/vehicle';
import { CATALOG } from '../test/content';

/**
 * Interruption pairs: a suspect is in the middle of X and Y happens on top of it. Every pair, then
 * twenty seconds of nobody helping, and plain rules that must hold whatever X and Y were.
 * `node --import tsx tools/pairs.ts` runs them all; `pairs.qa.test.ts` keeps the ones that broke.
 */
export type Setup = { w: World; si: number };

const TICK = 1 / 30;
export const run = (w: World, s: number, input: Partial<PlayerInput> = {}): void => {
  for (let n = 0; n < s / TICK; n++) step(w, { ...emptyInput(w), ...input });
};
const until = (w: World, done: () => boolean, s: number, each?: () => Partial<PlayerInput>): void => {
  for (let n = 0; n < s * 30 && !done(); n++) step(w, { ...emptyInput(w), ...each?.() });
  if (!done()) throw new Error('never got there');
};
export const him = (s: Setup) => (s.si ? s.w.extras[s.si - 1]! : s.w.driver);

function call(id: string, opts: object = {}): World {
  const inc = { ...CATALOG.incidents.find((i) => i.id === id)!, scenes: undefined };
  const w = createWorld(CATALOG.levels[inc.level]!, inc, {
    seed: 3,
    driverMode: 'comply',
    twists: 'none',
    ...opts,
  } as never);
  w.officer.hp = 1e4;
  return w;
}

/** The officer stands `gap` metres from him on a side with a clear line, facing him. */
export function face(s: Setup, gap = 2.2): Partial<PlayerInput> {
  const o = s.w.officers[0]!;
  const d = him(s);
  if (!o.seated && o.alive && !o.down && Math.hypot(o.pos.x - d.pos.x, o.pos.z - d.pos.z) > gap + 0.1) {
    const l = Math.hypot(o.pos.x - d.pos.x, o.pos.z - d.pos.z) || 1;
    o.pos = {
      x: d.pos.x + ((o.pos.x - d.pos.x) / l) * gap,
      y: d.pos.y,
      z: d.pos.z + ((o.pos.z - d.pos.z) / l) * gap,
    };
  }
  return look(s);
}
function look(s: Setup): Partial<PlayerInput> {
  const e = eyeOf(s.w.officers[0]!);
  const d = him(s);
  const low = d.ragdoll || ['prone', 'down', 'tased', 'struggling'].includes(d.state);
  const y = d.pos.y + (low ? 0.2 : d.state === 'kneeling' ? 0.7 : d.state === 'in_car' ? 1.15 : 1.05);
  const [dx, dz] = [d.pos.x - e.x, d.pos.z - e.z];
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(y - e.y, Math.hypot(dx, dz)) };
}

/** On foot, a call with nothing else going on. */
function onFoot(mode = 'comply'): Setup {
  const s = { w: call('drunk-disorderly', { driverMode: mode }), si: 0 };
  run(s.w, 0.5);
  face(s);
  return s;
}
function inCar(mode = 'comply'): Setup {
  const s = { w: call('traffic-stop', { driverMode: mode }), si: 0 };
  s.w.officer.pos = { x: -2.6, y: 0, z: 1 };
  run(s.w, 0.5);
  return s;
}
const put =
  (state: DriverState, wait = 0.6, mode = 'comply') =>
  (): Setup => {
    const s = onFoot(mode);
    setState(s.w, state);
    run(s.w, wait, look(s));
    return s;
  };
const armedWith =
  (what: 'gun' | 'knife', mode = 'fight') =>
  (): Setup => {
    const s = onFoot(mode);
    if (what === 'gun') s.w.driver.gunOut = true;
    else s.w.driver.knifeOut = true;
    setState(s.w, 'armed');
    s.w.events.push({ t: s.w.t, type: 'reveal', item: what } as never);
    run(s.w, 0.2, look(s));
    return s;
  };
function fireAt(s: Setup, weapon: 1 | 2 | 3 | 4, gun?: 'shotgun' | 'beanbag' | 'rifle'): void {
  const o = s.w.officers[0]!;
  if (gun) o.longGun = freshGun(gun, s.w.equipment);
  o.weapon = weapon;
  o.aimBlend = 1;
  o.reloadUntil = 0;
  o.nextShot = 0;
  if (weapon === 2) o.taser = 1;
  step(s.w, { ...emptyInput(s.w), ...face(s), weapon, aim: true });
  step(s.w, { ...emptyInput(s.w), ...face(s), weapon, aim: true, fire: true });
}
const wounded = (s: Setup, zone: 'head' | 'torso' | 'leg' | 'arm', n = 1) => {
  for (let k = 0; k < n; k++)
    asSuspect(s.w, s.si, () =>
      damageDriver(s.w, zone, {
        part: { head: 0, torso: 1, arm: 5, leg: 7 }[zone],
        dir: { x: 0, y: 0, z: 1 },
      }),
    );
};
function cuffing(state: DriverState): Setup {
  const s = put(state)();
  until(
    s.w,
    () => s.w.officer.cuffProg > 0.4,
    3,
    () => ({ ...face(s, 1), interact: true }),
  );
  return s;
}
function cuffed(state: DriverState = 'kneeling'): Setup {
  const s = put(state)();
  until(
    s.w,
    () => s.w.driver.state === 'cuffed',
    5,
    () => ({ ...face(s, 1), interact: true }),
  );
  run(s.w, 1);
  return s;
}
function medics(phase: string, state: DriverState = 'cuffed'): Setup {
  const s = state === 'cuffed' ? cuffed() : put('down', 1)();
  Object.assign(s.w.driver, { wounded: true, hp: 60 });
  if (state === 'down') setState(s.w, 'down');
  issueCommand(s.w, 'ems');
  until(s.w, () => s.w.ems?.phase === phase, 150);
  run(s.w, 0.7);
  return s;
}
export const DOING: Record<string, () => Setup> = {
  'sitting in his car': () => inCar(),
  'getting out of the car': () => {
    const s = inCar();
    s.w.driver.exitAt = 0;
    until(s.w, () => s.w.driver.state === 'exiting' && s.w.driver.t > 0.9, 5);
    return s;
  },
  'being pulled out of the car': () => {
    const s = inCar();
    s.w.driver.pulled = true;
    setState(s.w, 'exiting');
    run(s.w, 0.8);
    return s;
  },
  standing: () => onFoot(),
  'standing, wants to run': () => onFoot('flee'),
  'standing, wants to fight': () => onFoot('fight'),
  reaching: put('reaching', 0.3, 'fight'),
  'holding his phone': () => {
    const s = put('holding', 0)();
    s.w.driver.phoneOut = true;
    run(s.w, 0.5, look(s));
    return s;
  },
  'armed with a gun': armedWith('gun'),
  'armed with a knife': armedWith('knife'),
  'hands up': put('hands_up'),
  kneeling: put('kneeling'),
  prone: put('prone'),
  running: put('flee', 0.8, 'flee'),
  'being tased': () => {
    const s = onFoot('fight');
    until(
      s.w,
      () => s.w.driver.state === 'tased',
      4,
      () => {
        s.w.officer.taser = 1;
        s.w.officer.nextShot = 0;
        return { ...face(s), weapon: 2, aim: true, fire: s.w.tick % 6 === 0 };
      },
    );
    run(s.w, 0.7);
    return s;
  },
  'fighting on the ground': () => {
    const s = DOING['being tased']!();
    s.w.driver.compliance = 0;
    asSuspect(s.w, 0, () => setState(s.w, 'struggling'));
    run(s.w, 0.8);
    return s;
  },
  'getting back up': () => {
    const s = DOING['fighting on the ground']!();
    until(s.w, () => s.w.driver.state === 'rising', 12);
    run(s.w, 0.3);
    return s;
  },
  'being cuffed on his knees': () => cuffing('kneeling'),
  'being cuffed face down': () => cuffing('prone'),
  cuffed: () => cuffed(),
  'reeling from a shot': () => {
    const s = onFoot('fight');
    wounded(s, 'arm');
    run(s.w, 0.4);
    return s;
  },
  'blind from spray': () => {
    const s = onFoot('fight');
    fireAt(s, 3);
    run(s.w, 0.6);
    return s;
  },
  'shot and down': () => {
    const s = onFoot('fight');
    wounded(s, 'torso', 2);
    run(s.w, 2);
    return s;
  },
  'being treated, cuffed': () => medics('treat'),
  'being treated, down': () => medics('treat', 'down'),
  'lifted onto the stretcher': () => medics('load'),
  'wheeled on the stretcher': () => medics('wheel'),
};

const order = (id: CommandId) => (s: Setup) => {
  s.w.mission.cmdReadyAt = 0;
  step(s.w, { ...emptyInput(s.w), ...look(s), command: id });
};
export const HAPPENS: Record<string, (s: Setup) => void> = {
  nothing: () => {},
  taser: (s) => fireAt(s, 2),
  spray: (s) => fireAt(s, 3),
  beanbag: (s) => fireAt(s, 4, 'beanbag'),
  shotgun: (s) => fireAt(s, 4, 'shotgun'),
  pistol: (s) => fireAt(s, 1),
  'shot in the leg': (s) => wounded(s, 'leg'),
  'shot in the arm': (s) => wounded(s, 'arm'),
  'shot dead': (s) => wounded(s, 'head', 4),
  punch: (s) => {
    s.w.officer.weapon = 0;
    for (let n = 0; n < 45; n++)
      step(s.w, { ...emptyInput(s.w), ...face(s, 0.8), weapon: 0, fire: n % 15 === 0 });
  },
  shove: (s) => step(s.w, { ...emptyInput(s.w), ...face(s, 0.8), weapon: 0, shove: true }),
  'use key': (s) => {
    run(s.w, 0.1, face(s, 1));
    step(s.w, { ...emptyInput(s.w), ...face(s, 1), interact: true });
  },
  'use key held': (s) => {
    for (let n = 0; n < 90; n++) step(s.w, { ...emptyInput(s.w), ...face(s, 1), interact: true });
  },
  'first aid': (s) => step(s.w, { ...emptyInput(s.w), ...face(s, 1), aid: true }),
  'a car': (s) => {
    const d = him(s);
    const o = s.w.officers[0]!;
    const yaw = Math.atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z);
    const car = newCar(
      'test',
      { x: d.pos.x - Math.sin(yaw) * 2.6, y: 0, z: d.pos.z - Math.cos(yaw) * 2.6 } as Vec3,
      yaw,
    );
    car.speed = 9;
    s.w.cars.push(car);
    strikePeople(s.w, car);
    s.w.cars.pop();
  },
  'order: hands': order('hands'),
  'order: knees': order('knees'),
  'order: ground': order('ground'),
  'order: turn': order('turn'),
  'order: step out': order('out'),
  'order: walk back': order('walkback'),
  'order: come here': order('comeHere'),
  'order: leave': order('leave'),
  'order: behind back': order('behind'),
  'order: drop it': order('drop'),
  'order: search': (s) => {
    face(s, 1);
    order('search')(s);
  },
  'order: cuff': (s) => {
    face(s, 1);
    order('cuff')(s);
  },
  sobriety: order('sobriety'),
  license: order('license'),
  warning: order('warn'),
  ticket: order('ticket'),
  medics: order('ems'),
  backup: order('backup'),
  'code 4': (s) => step(s.w, { ...emptyInput(s.w), clear: true }),
  'partner joins': (s) => void addOfficer(s.w, 'B'),
  'partner joins and leaves': (s) => {
    addOfficer(s.w, 'B');
    run(s.w, 0.5);
    removeOfficer(s.w, s.w.officers.length - 1);
  },
  'officer goes away': (s) => {
    setOfficerAway(s.w, 0, true);
    run(s.w, 2);
    setOfficerAway(s.w, 0, false);
  },
  'saved and loaded': (s) => {
    s.w = restore(s.w.level, s.w.incident, JSON.parse(JSON.stringify(snapshot(s.w))));
  },
  'officer walks off': (s) => {
    s.w.officer.pos = { ...s.w.level.points.playerStart! };
  },
};

/** How long (s) somebody may stay in a state that is only a step on the way to another. */
const PASSING: Partial<Record<DriverState, number>> = {
  exiting: 4,
  reaching: 6,
  tased: 9,
  rising: 12,
  struggling: 14,
};
const LYING: readonly DriverState[] = ['prone', 'down', 'tased', 'struggling', 'cuffed'];

/** Everything wrong with him this tick, in words. */
export function wrongWith(s: Setup): string[] {
  const { w } = s;
  const d = him(s);
  const out: string[] = [];
  const nan = notANumber(w);
  if (nan) out.push(`not a number: ${nan}`);
  for (const [k, text] of sanity(w)) out.push(`${k}: ${text.replace(/[-\d.]+/g, '#')}`);
  const most = PASSING[d.state];
  if (most && d.t > most) out.push(`stuck ${d.state}`);
  const dead = d.hp <= 0 || d.bledOut;
  if (dead && d.t > 0.2 && !['down', 'in_car', 'cuffed'].includes(d.state)) out.push(`dead but ${d.state}`);
  if (dead && (d.gunOut || d.knifeOut || d.phoneOut)) out.push('the dead man holds something');
  if (d.state === 'cuffed' && (d.gunOut || d.knifeOut || d.phoneOut)) out.push('cuffed, holding something');
  if (
    (d.gunOut || d.knifeOut) &&
    ['hands_up', 'kneeling', 'prone', 'down', 'tased'].includes(d.state) &&
    d.t > 1.5
  )
    out.push(`${d.state} with a weapon in his hand`);
  if (d.phoneOut && !['holding', 'reaching', 'standing', 'in_car'].includes(d.state) && d.t > 1.5)
    out.push(`${d.state} with his phone in his hand`);
  if (d.ragdoll && !LYING.includes(d.state) && d.t > 0.3) out.push(`limp body while ${d.state}`);
  if (d.ragdolled !== !!d.ragdoll && d.t > 0.3 && !w.ems)
    out.push(`ragdolled flag ${d.ragdolled}, body ${!!d.ragdoll}`);
  if (d.fight?.hurt && d.state !== 'standing' && d.t > 0.3) out.push(`still reeling while ${d.state}`);
  // Lying down means the head is down there too (a limp body may lean on something; the medics lift theirs).
  if (['prone', 'down', 'tased'].includes(d.state) && d.t > 2 && !d.ragdoll && !w.ems) {
    const head = suspectSkeleton(d).neck.p.y - d.pos.y;
    if (head > 0.8) out.push(`${d.state} with his head ${head > 1.1 ? 'as high as standing' : 'up'}`);
  }
  if (w.officers[0]!.cuffProg > 0 && ['cuffed', 'flee'].includes(d.state))
    out.push(`cuffing somebody ${d.state}`);
  return out;
}

/** Runs a pair and says everything that went wrong, each once, with the time after Y. */
export function pair(
  x: string,
  y: string | string[],
  seconds = 20,
): { bad: Map<string, number>; path: string; end: string } {
  const s = DOING[x]!();
  const bad = new Map<string, number>();
  const note = (text: string, t: number) => void (bad.has(text) || bad.set(text, Math.round(t * 10) / 10));
  const from = s.w.t;
  let was = him(s).state;
  const path: string[] = [was];
  let cuffedOnce = was === 'cuffed';
  const deadAt = { t: -1 };
  const check = () => {
    const d = him(s);
    if (d.state !== was) path.push(`${(s.w.t - from).toFixed(1)} ${(was = d.state)}`);
    if (cuffedOnce && d.state !== 'cuffed') note(`cuffs came off: ${d.state}`, s.w.t - from);
    cuffedOnce ||= d.state === 'cuffed';
    if (d.hp <= 0 && deadAt.t < 0) deadAt.t = s.w.t;
    for (const b of wrongWith(s)) note(b, s.w.t - from);
  };
  for (const one of [y].flat()) {
    HAPPENS[one]!(s);
    check();
    // Several things in a row: a moment between them.
    if (Array.isArray(y))
      for (let n = 0; n < 20; n++) {
        step(s.w, emptyInput(s.w));
        check();
      }
  }
  for (let n = 0; n < seconds * 30; n++) {
    step(s.w, emptyInput(s.w));
    check();
  }
  if (deadAt.t >= 0) {
    const late = s.w.events.find(
      (e) => e.type === 'speak' && e.who === 'driver' && (e.si ?? 0) === s.si && e.t > deadAt.t + 0.1,
    );
    if (late && 'text' in late) note(`the dead man says "${late.text}"`, late.t - from);
  }
  if (!s.w.mission.ended) {
    const o = s.w.officers[0]!;
    if (o.alive && !o.down && !o.seated && !s.w.grab) {
      // Control is back with the player: the officer can walk one way or another.
      const at = { ...o.pos };
      let far = 0;
      for (const yaw of [0, 1.57, 3.14, 4.71]) {
        run(s.w, 0.4, { yaw, move: { x: 0, z: 1 } });
        far = Math.max(far, Math.hypot(o.pos.x - at.x, o.pos.z - at.z));
      }
      if (far < 0.4) note('the officer cannot walk', seconds);
    }
    if (!endsIt(s)) note(`the call cannot be ended (${him(s).state})`, seconds);
  }
  return { bad, path: path.join(' > '), end: him(s).state };
}

/** A player who does the plain thing: goes up to him, orders him down, cuffs him, helps him, Code 4. */
export function endsIt(s: Setup, tries = 25): boolean {
  const { w } = s;
  w.officers[0]!.weapon = 0;
  for (let k = 0; k < tries && !w.mission.ended; k++) {
    if (canClear(w)) {
      step(w, { ...emptyInput(w), clear: true });
      continue;
    }
    const d = him(s);
    if (d.state === 'in_car') issueCommand(w, 'out');
    else if (d.state === 'standing' || d.state === 'hands_up' || d.state === 'holding')
      issueCommand(w, 'knees');
    else if (d.state === 'armed') wounded(s, 'torso', 2);
    if (k % 4 === 3 && ['standing', 'flee', 'rising', 'holding'].includes(d.state)) fireAt(s, 2);
    w.officers[0]!.weapon = 0;
    for (let n = 0; n < 95 && !w.mission.ended && !canClear(w); n++)
      step(w, { ...emptyInput(w), ...face(s, 1), interact: n > 2, aid: n === 3, weapon: 0 });
  }
  return w.mission.ended;
}
