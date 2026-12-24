import { buildCatalog, type Incident } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  restore,
  sceneChoices,
  snapshot,
  stateHash,
  stepAll,
  type DriverMode,
  type PlayerInput,
  type World,
} from '../src/index';
import { fromWire, toWire } from '../src/net';
import { CATALOG, contentFolder } from '../test/content';

/**
 * Two players on one of the newer calls (the powder, the gas station fire, the raccoons, the $80
 * ticket), checked the way a real co-op game would go wrong: the server's world, a second copy fed the
 * same wire inputs, and a third that is thrown away and rebuilt from a snapshot over and over (a late
 * join or a resync). All three have to stay the same, down to every field, not only in the hash.
 */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
export const NEW_CALLS = [
  'grill-incident',
  'real-ten-dollars-of-regular',
  'real-raccoon-flood',
  'real-eighty-dollar-ticket',
  'real-drone-shoplifters',
] as const;

export function twoOnCall(id: string, seed: number, driverMode?: DriverMode, flags: string[] = []): World {
  const real = REAL.incidents.find((i) => i.id === id);
  const call: Incident = real ?? CATALOG.incidents.find((i) => i.id === id)!;
  const cat = real ? REAL : CATALOG;
  const w = createWorld(cat.levels[call.level]!, call, {
    seed,
    driverMode: driverMode ?? (real ? 'asHappened' : 'comply'),
  });
  addOfficer(w, 'Partner');
  w.mission.flags.push(...flags);
  return w;
}

/** Everything a world holds (its recording aside), with the keys in one order. */
export const whole = (w: World): Record<string, unknown> => {
  const s = snapshot(w);
  const o = JSON.parse(s.state) as Record<string, unknown>;
  return { ...o, rng: s.rng, rngFx: s.rngFx };
};
/** The first few places two worlds differ. */
export function differences(a: unknown, b: unknown, at = '', out: string[] = []): string[] {
  if (out.length > 5 || Object.is(a, b)) return out;
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    for (const k of new Set([...Object.keys(a), ...Object.keys(b)]))
      differences((a as never)[k], (b as never)[k], `${at}.${k}`, out);
  } else out.push(`${at}: ${JSON.stringify(a)} / ${JSON.stringify(b)}`);
  return out;
}

export type Bot = (w: World, oi: number, tick: number) => Partial<PlayerInput>;

/** A player who does a bit of everything, different for each officer and seed. */
export function busyBot(seed: number, wild = true): Bot {
  const cmds = ['hands', 'ground', 'turn', 'comeHere', 'behind', 'calm', 'backup', 'ems', 'ticket', 'warn'];
  return (w, oi, tick) => {
    const r = (n: number, salt = 0) => {
      let h = Math.imul(seed * 31 + oi * 977 + salt * 7 + Math.floor(tick / 6) * 131 + 1, 0x9e3779b1) >>> 0;
      h = Math.imul(h ^ (h >>> 15), 0x85ebca6b) >>> 0;
      return ((h ^ (h >>> 13)) >>> 0) % n;
    };
    const o = w.officers[oi]!;
    const d = w.driver.pos;
    const far = Math.hypot(d.x - o.pos.x, d.z - o.pos.z);
    const out: Partial<PlayerInput> = {
      yaw: Math.atan2(-(d.x - o.pos.x), -(d.z - o.pos.z)) + (r(5) === 0 ? 0.4 : 0),
      pitch: -0.1,
      move: { x: r(7, 1) === 0 ? 1 : 0, z: far > 1.6 ? 1 : r(9, 2) === 0 ? -1 : 0 },
      ...(tick % 6 === 0 && r(4, 3) === 0 ? { interact: true } : {}),
    };
    const open = sceneChoices(w);
    // Both of them answer on the same tick, and not always the same thing.
    if (open.length && tick % 45 === 0) out.ask = open[(oi + r(3, 4)) % open.length]!.id;
    if (tick % 210 === 30) out.command = cmds[r(cmds.length, 5)] as never;
    if (wild && w.t > 25) {
      if (tick % 90 === 0) out.weapon = r(4, 6) as never;
      if (r(3, 7) === 0) out.aim = true;
      if (tick % 6 === 0 && r(6, 8) === 0) out.fire = true;
      if (tick % 6 === 0 && r(9, 9) === 0) out.shove = true;
      if (tick % 6 === 0 && r(12, 10) === 0) out.reload = true;
    }
    return out;
  };
}

/** Plays `w` for `seconds`, with two shadow copies, and throws at the first difference. */
export function shadowed(
  w: World,
  seconds: number,
  bot: Bot,
  opts: {
    rebuild?: number;
    each?: (w: World, tick: number, both: (fn: (w: World) => void) => void) => void;
  } = {},
): { rebuilt: number; checks: number } {
  // The level and the call are named in a snapshot; hand over the undressed ones, as the client does.
  const { level, incident } = baseOf(w);
  const fresh = (x: World) => restore(level, incident, JSON.parse(JSON.stringify(snapshot(x))));
  const b = fresh(w);
  let c = fresh(w);
  let rebuilt = 0;
  let checks = 0;
  const every = opts.rebuild ?? 113;
  for (let i = 1; i <= seconds * 30 && !w.mission.ended; i++) {
    opts.each?.(w, i, (fn) => [w, b, c].forEach(fn));
    const wire = w.officers.map((_o, oi) => toWire({ ...emptyInput(w, oi), ...bot(w, oi, i) }));
    for (const x of [w, b, c]) stepAll(x, wire.map(fromWire));
    if (i % 30 === 0 || i % every === 0) {
      checks++;
      const [ha, hb, hc] = [w, b, c].map(stateHash);
      if (ha !== hb || ha !== hc)
        throw new Error(
          `${incident.id} at ${w.t.toFixed(1)} s: hash ${ha} / ${hb} / ${hc}\n${differences(whole(w), whole(ha !== hb ? b : c)).join('\n')}`,
        );
    }
    if (i % every === 0) {
      const diff = differences(whole(w), whole(c));
      if (diff.length)
        throw new Error(`${incident.id} at ${w.t.toFixed(1)} s, hidden from the hash:\n${diff.join('\n')}`);
      c = fresh(w);
      rebuilt++;
    }
  }
  return { rebuilt, checks };
}
const baseOf = (w: World) => {
  const cat = REAL.incidents.some((i) => i.id === w.incident.id) ? REAL : CATALOG;
  return { level: cat.levels[w.level.id]!, incident: cat.incidents.find((i) => i.id === w.incident.id)! };
};
