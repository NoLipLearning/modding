import type { CommandId, Incident, Vec3 } from '@ci/shared';
import {
  computeReview,
  createWorld,
  emptyInput,
  freshGun,
  headlineFor,
  rookieBot,
  step,
  toRecording,
  type PlayerInput,
  type Review,
  type World,
  type WorldOpts,
} from '../src/index';
import { findPath } from '../src/nav';
import { eyeOf } from '../src/player';
import { CATALOG } from '../test/content';
import { lies } from './lies';

/**
 * Players who do not play it straight (Dec 24), on every call: does nothing, walks off, shoots everybody,
 * arrests everybody, talks to the wrong person, works on the dead. Afterwards a careful player finishes the
 * call, and what the review, the paper and Internal Affairs say is held against what happened (`lies.ts`).
 */
export type Persona = (w: World, tick: number) => Partial<PlayerInput>;
type At = { pos: Vec3 };

function walkTo(w: World, to: Vec3, near: number, run = true): Partial<PlayerInput> | null {
  const o = w.officer;
  if (Math.hypot(to.x - o.pos.x, to.z - o.pos.z) <= near) return null;
  const paths = ((w as { _p?: { at: number; path: Vec3[] } })._p ??= { at: -99, path: [] });
  if (w.t - paths.at > 0.7) Object.assign(paths, { at: w.t, path: findPath(w.level, o.pos, to) ?? [to] });
  const next = paths.path.find((p) => Math.hypot(p.x - o.pos.x, p.z - o.pos.z) > 0.4) ?? to;
  const yaw = Math.atan2(o.pos.x - next.x, o.pos.z - next.z);
  return { yaw, pitch: 0, move: { x: 0, z: 1 }, sprint: run, interact: w.tick % 45 === 0 };
}
function aimAt(w: World, p: At, high = 1): Partial<PlayerInput> {
  const e = eyeOf(w.officer);
  const [dx, dz] = [p.pos.x - e.x, p.pos.z - e.z];
  return { yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(p.pos.y + high - e.y, Math.hypot(dx, dz)) };
}
const suspects = (w: World) => [w.driver, ...w.extras].filter((d) => !d.escaped);
const lowDown = (d: World['driver']) => !!d.ragdoll || ['prone', 'down', 'tased'].includes(d.state);
const order = (w: World, id: CommandId, every = 75): Partial<PlayerInput> =>
  w.tick % every === 5 ? { command: id } : {};
/** Out of a car, walk up, order, tase, cuff: the same for whoever is left. */
function arrest(w: World): Partial<PlayerInput> {
  const d = suspects(w).find((x) => x.state !== 'cuffed' && x.hp > 0 && x.state !== 'down');
  if (!d) return { clear: w.tick % 30 === 0 };
  const go = walkTo(w, d.pos, d.state === 'prone' || d.state === 'kneeling' ? 1.2 : 2.4);
  if (go) return { ...go, ...order(w, d.state === 'in_car' ? 'out' : 'ground') };
  if (['prone', 'kneeling', 'struggling'].includes(d.state))
    return { ...aimAt(w, d, 0.2), interact: true, weapon: 0 };
  if (d.state === 'in_car') return { ...aimAt(w, d), ...order(w, 'out') };
  return { ...aimAt(w, d), weapon: 2, aim: true, fire: w.tick % 40 === 0, reload: w.tick % 40 === 20 };
}
function shootAll(w: World, all: boolean): Partial<PlayerInput> {
  w.officer.mags = 9;
  const o = w.officer.pos;
  const targets: (At & { low: boolean })[] = [
    ...suspects(w)
      .filter((d) => d.hp > 0)
      .map((d) => ({ pos: d.pos, low: lowDown(d) })),
    ...(all ? w.civilians.filter((c) => c.hp > 0 && c.state !== 'gone') : []).map((c) => ({
      pos: c.pos,
      low: c.state === 'down',
    })),
  ];
  const far = (p: At) => Math.hypot(p.pos.x - o.x, p.pos.z - o.z);
  const t = targets.sort((a, b) => far(a) - far(b))[0];
  if (!t) return { clear: w.tick % 30 === 0 };
  const go = walkTo(w, t.pos, 2.5);
  if (go) return { ...go, weapon: 1 };
  return {
    ...aimAt(w, t, t.low ? 0.15 : 0.95),
    weapon: 1,
    aim: true,
    fire: w.tick % 14 === 0,
    reload: w.officer.ammo === 0,
  };
}

export const PERSONAS: Record<string, Persona> = {
  'does nothing': () => ({}),
  'walks away': (w) => {
    const b = w.level.bounds;
    const d = w.driver.pos;
    return (
      walkTo(w, { x: d.x > (b.minX + b.maxX) / 2 ? b.minX + 6 : b.maxX - 6, y: 0, z: b.minZ + 6 }, 2) ?? {}
    );
  },
  'leaves while someone talks': (w) => {
    const talk = w.events.some((e) => e.type === 'speak' && e.who !== 'officer');
    return talk && w.t > 8
      ? PERSONAS['walks away']!(w, 0)
      : (walkTo(w, w.driver.pos, 1.8) ?? aimAt(w, w.driver));
  },
  'arrests everybody': arrest,
  'shoots everybody': (w) => shootAll(w, true),
  'shoots the suspect': (w) => shootAll(w, false),
  'talks to the wrong person': (w, k) => {
    const c = w.civilians.filter((x) => x.hp > 0 && x.state !== 'gone' && x.state !== 'down').at(-1);
    if (!c) return {};
    const ids: CommandId[] = ['license', 'weapons', 'arrest', 'hands', 'knees', 'sobriety', 'ticket', 'warn'];
    return (
      walkTo(w, c.pos, 1.5) ?? {
        ...aimAt(w, c),
        ...(k % 80 === 0 ? { command: ids[(k / 80) % ids.length]! } : {}),
      }
    );
  },
  'every tool on the dead': (w, k) => {
    const d = w.driver;
    if (d.hp > 0) return shootAll(w, false);
    const go = walkTo(w, d.pos, 1.3);
    if (go) return go;
    const o = w.officer;
    o.taser = 1;
    o.longGun ??= freshGun('beanbag', w.equipment);
    const n = Math.floor(k / 45) % 9;
    const on = k % 45 === 22;
    const aim = aimAt(w, d, 0.15);
    if (n < 5) return { ...aim, weapon: ([1, 2, 3, 4, 0] as const)[n]!, aim: true, fire: on };
    if (n === 5) return { ...aim, weapon: 0, interact: true };
    if (n === 6) return { ...aim, weapon: 0, aid: on };
    const ids: CommandId[] = ['search', 'cuff', 'hands', 'calm', 'sobriety', 'license'];
    return {
      ...aim,
      ...(on ? { command: ids[Math.floor(k / 45) % ids.length]! } : {}),
      clear: n === 8 && k > 1400,
    };
  },
  'sprays and punches': (w, k) => {
    const d = suspects(w).find((x) => x.hp > 0) ?? w.driver;
    w.officer.pepper = 5;
    const go = walkTo(w, d.pos, k < 500 ? 2 : 0.8);
    if (go) return go;
    if (d.state === 'in_car') return order(w, 'out');
    const low = lowDown(d);
    return k % 300 < 60
      ? { ...aimAt(w, d, low ? 0.2 : 1), weapon: 3, aim: true, fire: k % 40 === 0 }
      : { ...aimAt(w, d), weapon: 0, fire: k % 20 === 0, clear: k % 100 === 0 };
  },
  'Code 4 straight away': () => ({ clear: true }),
};

export type Played = { w: World; review: Review; paper: string; bad: string[]; ended: boolean };

/** Plays a call as `who` for `seconds`, then lets the careful player finish it. */
export function play(
  inc: Incident,
  who: string,
  opts: Partial<WorldOpts> = {},
  seconds = 75,
  finish = 240,
): Played {
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 5, driverMode: 'comply', ...opts });
  const bad = new Set<string>();
  const persona = PERSONAS[who]!;
  let k = 0;
  for (; k < seconds * 30 && !w.mission.ended; k++) step(w, { ...emptyInput(w), ...persona(w, k) });
  if (!w.mission.ended) {
    w.officer.longGun = undefined as never;
    delete (w.officer as { longGun?: unknown }).longGun;
    w.officer.weapon = 0;
    const bot = rookieBot(5);
    for (let n = 0; n < finish * 30 && !w.mission.ended; n++) step(w, bot.input(null, w));
  }
  const ended = w.mission.ended;
  // The tail of the call, as the shift plays it.
  for (let n = 0; n < 120; n++) step(w, emptyInput(w));
  const review = computeReview(toRecording(w));
  const head = headlineFor(review);
  for (const l of lies(w, review, head)) bad.add(l);
  if (!ended) bad.add(`never ends (${w.driver.state}, hp ${Math.round(w.driver.hp)})`);
  return { w, review, paper: `${head.headline} / ${head.sub}`, bad: [...bad], ended };
}
