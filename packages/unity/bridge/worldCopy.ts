/**
 * The world copy: what the rules know, for everything in C# that draws, plays or shows it. The rules run here; after a picture's
 * ticks Assets/Scripts/Core/WorldCopy.cs gets the state as one text and has the same `World`. Unity's side is
 * `globalThis.hosts.world`; without one nothing happens.
 *
 * What never changes during a call (level, site, incident) goes over when the call starts, and not even then if C# has it. Of the
 * rest only what is new since the last tick: a third or more of it (doors, equipment, somebody who stands still) stays as it is.
 */
import { siteLevel } from '@ci/shared';
import { DT, shiftWorld, type Frame, type Shift, type World } from '@ci/sim';
import { CATALOG, levelById } from '../../client/src/content';
import { sameScene } from '../../client/src/net/sameScene';

export type WorldHost = {
  /** Has it this level or incident, from the content or from an earlier start? */
  Knows(kind: 'level' | 'incident', id: string): boolean;
  /** Another world: a call, the town, or either of them anew after a co-op resync. */
  Start(json: string): void;
  /** What changed since the last text. */
  Tick(json: string): void;
  /** How far the picture is from the last tick but one to the last: 0 to 1. For a picture without a new tick. */
  Blend: number;
};
const host = () => (globalThis as unknown as { hosts?: { world?: WorldHost } }).hosts?.world;

/** Not part of a tick's text: what stays, what has its own place in it, and `officer`, which is the first of `officers`. */
const APART = new Set(['level', 'site', 'incident', 'rng', 'rngFx', 'officer', 'frames', 'events']);
const SHIFT_APART = new Set(['level', 'rng', 'patrol', 'call', 'opts']);

/** The text of every part, as it was sent last. */
type Sent = Map<string, string>;
let world: World | null = null;
let shift: Shift | null = null;
let parts: Sent = new Map();
let shiftParts: Sent = new Map();
let tick = -1;
/** How many of its events were sent; kept for a world that waits, as the town does during a call. */
const told = new WeakMap<World, number>();
let last: Frame | undefined;
let blend = 1;
let blendSent = 1;
/** Who has it: another one starts from nothing. */
let to: WorldHost | undefined;
/** Levels and incidents that are in no file (made up on the spot, or tried out in the editor) and went over whole, by id. */
const whole = new Map<string, object>();

/** The parts of `x` that are not as they were. One that is gone is null. */
function changed(x: object, apart: ReadonlySet<string>, was: Sent): string {
  let out = '';
  const put = (k: string, text: string) => {
    if (was.get(k) === text) return;
    was.set(k, text);
    out += `${out ? ',' : ''}${JSON.stringify(k)}:${text}`;
  };
  for (const [k, v] of Object.entries(x)) if (!apart.has(k)) put(k, JSON.stringify(v) ?? 'null');
  for (const k of was.keys()) if (!(k in x)) put(k, 'null');
  return `{${out}}`;
}

/** Its id if C# has it, else all of it. `own`: the one in the content, if this is that one. */
function named(kind: 'level' | 'incident', x: { id: string }, own: boolean): string {
  const key = `${kind} ${x.id}`;
  const same = own ? !whole.has(key) || whole.get(key) === x : whole.get(key) === x;
  if (same && to!.Knows(kind, x.id)) return JSON.stringify(x.id);
  whole.set(key, x);
  return JSON.stringify(x);
}

function place(w: World): string {
  // A call's level is the map with a few things added for its site: C# adds them itself.
  const map = CATALOG.levels[w.level.id] && levelById(w.level.id);
  const added = !!map && siteLevel(map, w.site) === w.level;
  const level = added ? map : w.level;
  const incident = CATALOG.incidents.includes(w.incident);
  return (
    `"level":${named('level', level, level === CATALOG.levels[level.id])},"added":${added},` +
    `"site":${JSON.stringify(w.site)},"incident":${named('incident', w.incident, incident)}`
  );
}

/** How many of its events are over already for whoever comes to this world now: the same as in play.ts. */
function past(w: World): number {
  const had = told.get(w) ?? (sameScene(world, w) ? told.get(world!) : undefined);
  return Math.min(w.events.length, had ?? (w.t > 2 ? w.events.length : 0));
}

function start(w: World, s: Shift | null): string {
  const heard = past(w);
  const fresh = s !== shift;
  if (fresh) shiftParts = new Map();
  [world, shift, parts, last] = [w, s, new Map(), undefined];
  told.set(w, 0);
  // (Not every call dispatch could send: those are in the content, and a view only needs the ones it did send.)
  const opts = s && { ...s.opts, incidents: undefined };
  return `${place(w)},"past":${heard},"newShift":${fresh}${s && fresh ? `,"shiftOpts":${JSON.stringify(opts)}` : ''},`;
}

function state(w: World, s: Shift | null): string {
  const { frames, events } = w;
  // Ticks blend from one frame to the next: the two newest are all a picture needs.
  const seen = last ? frames.lastIndexOf(last) : -1;
  const news = frames.slice(Math.max(seen + 1, frames.length - 2));
  last = frames[frames.length - 1];
  const from = Math.min(told.get(w) ?? 0, events.length);
  told.set(w, events.length);
  let out =
    `"world":${changed(w, APART, parts)},"rng":[${w.rng.state()},${w.rngFx.state()}],` +
    `"frames":${JSON.stringify(news)},"from":${from},"events":${JSON.stringify(events.slice(from))}`;
  if (s) {
    // A finished call keeps its whole recording: that stays here.
    const calls = s.calls.map((c) => ({ ...c, recording: undefined }));
    out += `,"shift":${changed({ ...s, calls }, SHIFT_APART, shiftParts)},"shiftRng":${s.rng.state()},"onCall":${s.call === w}`;
  }
  return out;
}

/** Rows of plain numbers are written as lists for as long as this takes. Otherwise it is `{"0":…,"1":…}`. */
function asLists<T>(act: () => T): T {
  const rows = [Float64Array.prototype, Uint8Array.prototype] as { toJSON?: () => number[] }[];
  for (const r of rows)
    r.toJSON = function (this: ArrayLike<number>) {
      return Array.from(this);
    };
  try {
    return act();
  } finally {
    for (const r of rows) delete r.toJSON;
  }
}

/** Once: play.ts keeps to itself how far a picture is between two ticks, but the frame it draws says so. */
export function watch(views: { applyFrame(f: Frame): void }): void {
  const draw = views.applyFrame.bind(views);
  views.applyFrame = (f) => {
    const before = world?.frames[world.frames.length - 2];
    if (before) blend = Math.max(0, Math.min(1, (f.t - before.t) / DT));
    draw(f);
  };
}

/** Every picture, after the game's own `frame`: one call into C#. `s`: the shift, if there is one. */
export function send(w: World | null, s: Shift | null = null): void {
  const now = host();
  if (!now || !w) return;
  if (now !== to) {
    [to, world, shift] = [now, null, null];
    whole.clear();
  }
  const on = s && shiftWorld(s) === w ? s : null;
  if (w === world && on === shift && w.tick === tick) {
    if (blend !== blendSent) now.Blend = blendSent = blend;
    return;
  }
  const anew = w !== world || on !== shift;
  // Not half a text after a fault: the next picture starts over.
  try {
    const text = asLists(() => `{${anew ? start(w, on) : ''}${state(w, on)},"blend":${blend}}`);
    if (anew) now.Start(text);
    else now.Tick(text);
    [tick, blendSent] = [w.tick, blend];
  } catch (e) {
    world = null;
    throw e;
  }
}
