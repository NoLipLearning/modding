import { findPath } from '../src/nav';
import { placeOf } from '../src/stage';
import {
  createWorld,
  emptyInput,
  sceneChoices,
  step,
  type DriverMode,
  type World,
  type WorldOpts,
} from '../src/index';
import { CATALOG } from '../test/content';

const town = CATALOG.levels['neighborhood']!;
export const callOf = (id: string) => CATALOG.incidents.find((i) => i.id === id)!;

/** Walks up, stays near the driver, and takes a choice labelled `want` whenever one is offered (else the first). */
export function talkAt(
  id: string,
  /** Labels to take when they are offered (else the first), or a way of picking one of what is open. */
  want: string | string[] | ((open: ReturnType<typeof sceneChoices>, w: World) => string),
  mode: DriverMode = 'comply',
  record = 'clean',
  site: string | undefined = 'elm-motel',
  more: Partial<WorldOpts> = {},
  /** Every door on the way is already open (kicked in, or a shop's). */
  doorsOpen = false,
  /** Things already picked up on the way in (their flags). */
  found: readonly string[] = [],
  /** Stops as soon as someone has said this. */
  until?: string,
): World {
  const wants = typeof want === 'function' ? [] : [want].flat();
  const w = createWorld(town, callOf(id), {
    seed: 2,
    driverMode: mode,
    ...(site ? { site } : {}),
    storyVars: { record },
    ...more,
  });
  w.mission.flags.push(...found);
  if (doorsOpen) for (const d of Object.values(w.doors)) Object.assign(d, { open: true, locked: false });
  // Until a scene with the main person is over (a word with a bystander on the way in doesn't count).
  const scenes = callOf(id).scenes ?? [];
  const met = () => w.scene?.done.some((d) => (scenes[d.i]?.with ?? 'driver') === 'driver');
  let heardUpTo = 0;
  let next = w.driver.pos;
  for (let i = 0; i < 30 * 280 && !w.mission.ended && !met(); i++) {
    for (; until && heardUpTo < w.events.length; heardUpTo++) {
      const e = w.events[heardUpTo]!;
      if ('text' in e && e.text === until) return w;
    }
    const input = emptyInput(w);
    const dx = w.driver.pos.x - w.officer.pos.x;
    const dz = w.driver.pos.z - w.officer.pos.z;
    input.yaw = Math.atan2(-dx, -dz);
    // Someone in the car: up along its side to the window, not into the bumper.
    const window = w.driver.state === 'in_car' ? w.site?.points?.driverStand : undefined;
    if (window) {
      const [wx, wz] = [window.x + 0.5 - w.officer.pos.x, window.z - w.officer.pos.z];
      if (Math.hypot(wx, wz) > 0.5) {
        input.yaw = Math.atan2(-wx, -wz);
        input.move = { x: 0, z: 1 };
      }
    } else if (Math.hypot(dx, dz) > 1.9) {
      // Round the walls and through the door, like anyone.
      if (i % 6 === 0 || Math.hypot(next.x - w.officer.pos.x, next.z - w.officer.pos.z) < 0.3)
        next = findPath(w.level, w.officer.pos, w.driver.pos)?.[0] ?? w.driver.pos;
      input.yaw = Math.atan2(w.officer.pos.x - next.x, w.officer.pos.z - next.z);
      input.move = { x: 0, z: 1 };
    }
    const open = sceneChoices(w);
    // The first thing wanted that is on offer.
    const pick = wants.map((x) => open.find((o) => o.choice.label === x)).find((o) => o);
    if (open.length) input.ask = typeof want === 'function' ? want(open, w) : (pick ?? open[0]!).id;
    // Something to get hold of over there: he goes to it.
    const hands = open.find((o) => o.id === input.ask)?.choice;
    const spot = hands?.use && hands.at !== undefined ? placeOf(w, hands.at) : undefined;
    if (spot) w.officer.pos = { x: spot.x + 1.5, y: w.officer.pos.y, z: spot.z };
    step(w, input);
  }
  for (let i = 0; i < 30 * 10 && !w.mission.ended; i++) step(w, emptyInput(w));
  return w;
}

/** Every choice of a scene, as `node:number` and the officer's words. */
const allChoices = (id: string, scene: number) =>
  callOf(id).scenes![scene]!.nodes.flatMap((n) =>
    (n.fork?.choices ?? []).map((c, i) => ({ c, key: `scene:${n.id}:${i}` })),
  );

/** How a call is set up for `neverReached`: by itself, or one of these after the other. */
interface Way {
  site?: string;
  more?: Partial<WorldOpts>[];
  doorsOpen?: boolean;
  /** Choices that only come up when something outside the talk happens first. */
  except?: string[];
  /** Things to pick up that give choices of their own: what has been found already, a different set in each play. */
  found?: string[][];
  /** Plays in a row that find nothing new before it gives up (more where somebody only sometimes turns up). */
  patience?: number;
}
/**
 * Plays a call again and again, each time heading for the nearest choice nobody has made yet, and returns
 * what is still left: choices that never came up, were never said, or ended the call another way than written.
 */
export function neverReached(id: string, sceneId: string, how: Way = {}): string[] {
  const at = callOf(id).scenes!.findIndex((s) => s.id === sceneId);
  const nodes = new Map(callOf(id).scenes![at]!.nodes.map((n) => [n.id, n]));
  const all = allChoices(id, at);
  const left = new Map(all.filter((x) => !how.except?.includes(x.c.label)).map((x) => [x.key, x.c]));
  const taken = new Map<string, number>();
  const wrong: string[] = [];
  /** How many choices away the nearest one still left is, from a part. */
  const away = (from: string): number => {
    const seen = new Set([from]);
    for (let now = [from], far = 1; now.length; far++) {
      const next: string[] = [];
      // Parts that follow by themselves are no choice further on.
      for (const p of now) {
        const n = nodes.get(p)!;
        const goOn = (to: string, list: string[]) => {
          if (!seen.has(to)) list.push(to);
          seen.add(to);
        };
        for (const on of [n.next, ...(n.random ?? []), ...(n.branch ?? []).map((b) => b.next)])
          if (on) goOn(on, now);
        for (const [i, c] of (n.fork?.choices ?? []).entries()) {
          if (left.has(`scene:${p}:${i}`)) return far;
          goOn(c.next, next);
        }
      }
      now = next;
    }
    return 99;
  };
  const records = [
    ...new Set([...JSON.stringify(callOf(id).scenes).matchAll(/var:record=(\w+)/g)].map((m) => m[1]!)),
  ];
  const modes = ['comply', 'flee', 'fight'] as const;
  for (let run = 0, idle = 0; left.size && idle < (how.patience ?? 24); run++, idle++) {
    const said: string[] = [];
    const w = talkAt(
      id,
      (open, now) => {
        if (now.scene!.on !== at) {
          // Another talk first (at the door, say): a new way through it each time.
          const o = open.reduce((a, b) =>
            (taken.get(`on ${b.id}`) ?? 0) < (taken.get(`on ${a.id}`) ?? 0) ? b : a,
          );
          taken.set(`on ${o.id}`, (taken.get(`on ${o.id}`) ?? 0) + 1);
          return o.id;
        }
        const score = (o: (typeof open)[number]) =>
          (left.has(o.id) ? 0 : away(o.choice.next)) * 100 + (taken.get(o.id) ?? 0);
        const best = open.reduce((a, b) => (score(b) < score(a) ? b : a));
        said.push(best.id);
        taken.set(best.id, (taken.get(best.id) ?? 0) + 1);
        return best.id;
      },
      modes[run % 5 < 3 ? 0 : (run % 5) - 2],
      records[run % (records.length || 1)] ?? 'clean',
      how.site,
      {
        seed: run + 2,
        ...(run % 2 ? { twists: 'random' as const } : {}),
        ...how.more?.[run % how.more.length],
      },
      how.doorsOpen,
      how.found?.[run % how.found.length],
    );
    const heard = new Set(w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : [])));
    for (const key of said) {
      const c = left.get(key);
      if (!c || (c.say && !heard.has(c.say))) continue;
      left.delete(key);
      idle = 0;
    }
    const last = all.find((x) => x.key === said.at(-1));
    const end = last && nodes.get(last.c.next)!;
    if (end?.end && end.reason && w.mission.endReason !== end.reason)
      wrong.push(`${last!.c.label}: ended ${w.mission.endReason}, not ${end.reason}`);
  }
  return [...[...left].map(([key, c]) => `${key} "${c.label}"`), ...wrong];
}
