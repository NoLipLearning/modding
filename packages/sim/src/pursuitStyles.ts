import { levelGeometry, type Level } from '@ci/shared';
import { DS, poseAt, railOf, sAtTime, type Rail, type SpikePoint } from './pursuitRail';
import { pick } from './pursuitLines';
import { CAR_HALF } from './vehicle';

/**
 * How a runaway drives (Eric, Dec 25: "Runaway drivers with a style"). Each style is a small scene on
 * the last stretch before the spike point:
 *   hider   pulls in at the kerb and sits still while the patrol cars fly past, then slips out again
 *   rammer  stops dead, then backs into the first patrol car, hard
 *   polite  stops at the crossing, signals, waits his turn, and goes the other way
 *   lawn    cuts across the grass
 *   lot     cuts through a parking lot
 *   wrong   takes the wrong side of the road, with whoever is coming the other way diving for the kerb
 *   plain   just drives
 *
 * Nothing here is free physics. Every car's whole journey is worked out once as a timetable: metres
 * along the road and metres to the side of it, at any moment. So the runner still reaches the strip
 * when the countdown says, and both co-op players see the same thing.
 */
export type Style = 'plain' | 'hider' | 'rammer' | 'polite' | 'lawn' | 'lot' | 'wrong';

/** Seconds each patrol car runs behind the one in front, and their distance when stopped (m). */
export const GAP_S = 1.3;
export const STOP_GAP = 7.5;

type Spot = { s: number; v: number; side: number; lean: number };
type Seg = { dur: number; a: number; v0?: number };
/** One car's way: along `a` to a stop, some short moves from there, then on along `b`. */
type Track = {
  late: number;
  a: Rail;
  stop?: { s: number; at: number; go: number; segs: Seg[]; on: number; b: Rail };
  /** Metres off the middle of the road (its left is positive) at `s`, before and after the stop. */
  side: (s: number, after: boolean) => number;
  /** Knocked askew: from when, how far round. */
  knock?: { at: number; yaw: number };
};
export type Plan = {
  style: Style;
  /** Seconds from coming onto the map to the spike point. */
  tAt: number;
  runner: Track;
  units: Track[];
  /** When something in the scene happens (seconds from coming onto the map). */
  cues: { say1: number; say2: number; hit?: number; hitSpeed?: number; blink?: [number, number] };
  /** The stretch he is on the grass for. */
  grass?: [number, number];
};

const smooth = (k: number) => {
  const u = Math.max(0, Math.min(1, k));
  return u * u * (3 - 2 * u);
};
const none = () => 0;
/** Up from 0 to `side` over `s0`..`s1`. */
const over = (s: number, s0: number, s1: number, from: number, to: number) =>
  from + (to - from) * smooth((s - s0) / (s1 - s0));

const BRAKE = 9;
const ACCEL = 5;
/** The same road with a stop in it (or slower through a stretch). */
function limited(rail: Rail, stop?: number, slow?: { from: number; to: number; v: number }): Rail {
  const n = rail.v.length;
  const v = Float64Array.from(rail.v);
  if (slow)
    for (let i = Math.floor(slow.from / DS); i <= Math.ceil(slow.to / DS); i++)
      v[i] = Math.min(v[i]!, slow.v);
  if (stop !== undefined) v[Math.round(stop / DS)] = 0;
  for (let i = n - 2; i >= 0; i--) v[i] = Math.min(v[i]!, Math.sqrt(v[i + 1]! ** 2 + 2 * BRAKE * DS));
  for (let i = 1; i < n; i++) v[i] = Math.min(v[i]!, Math.sqrt(v[i - 1]! ** 2 + 2 * ACCEL * DS));
  const t = new Float64Array(n);
  for (let i = 1; i < n; i++) t[i] = t[i - 1]! + DS / Math.max(0.6, (v[i - 1]! + v[i]!) / 2);
  return { ...rail, v, t, tAt: t[Math.round(rail.sAt / DS)]! };
}
const timeAt = (rail: Rail, s: number) => rail.t[Math.round(s / DS)]!;
/** To the nearest point of the timetable, so a stop is a stop. */
const snap = (s: number) => Math.round(s / DS) * DS;

/** How far the short moves take it, and how fast it is going, `t` seconds into them. */
function moves(segs: Seg[], t: number): { ds: number; v: number } {
  let ds = 0;
  let v = 0;
  let left = t;
  for (const g of segs) {
    if (left <= 0) break;
    if (g.v0 !== undefined) v = g.v0;
    const d = Math.min(left, g.dur);
    ds += v * d + 0.5 * g.a * d * d;
    v += g.a * d;
    left -= g.dur;
  }
  return { ds, v: left > 0 ? 0 : v };
}

/** A track that stops at `s`, does its moves from `late + arrival`, and is off again at `go`. */
function stopping(
  rail: Rail,
  late: number,
  s: number,
  segs: Seg[],
  go: number,
  side: Track['side'] = none,
): Track {
  const at = snap(s);
  const a = limited(rail, at);
  const on = snap(at + moves(segs, 99).ds);
  return { late, a, side, stop: { s: at, at: late + timeAt(a, at), go, segs, on, b: limited(rail, on) } };
}
const arrival = (rail: Rail, s: number) => timeAt(limited(rail, snap(s)), snap(s));

/** Where a car is on its track `tau` seconds after the runner came onto the map. */
export function spotAt(track: Track, tau: number): Spot {
  const st = track.stop;
  let s: number;
  let v = 0;
  let after = false;
  if (!st || tau < st.at) s = sAtTime(track.a, tau - track.late);
  else if (tau >= st.go) {
    after = true;
    s = sAtTime(st.b, timeAt(st.b, st.on) + tau - st.go);
  } else {
    // The moves end on `on` to the nearest half metre: ease the odd bit in.
    const m = moves(st.segs, tau - st.at);
    const all = moves(st.segs, 99).ds;
    s = st.s + (all ? (m.ds / all) * (st.on - st.s) : 0);
    v = m.v;
    after = tau > (st.at + st.go) / 2;
  }
  const side = track.side(s, after);
  const slope = track.side(s + 0.5, after) - track.side(s - 0.5, after);
  let lean = Math.atan(slope);
  if (track.knock && tau >= track.knock.at) {
    const k = track.knock;
    const back = after && st ? smooth((s - st.on) / 9) : 0;
    lean += k.yaw * smooth((tau - k.at) / 0.4) * (1 - back);
  }
  return { s, v, side, lean };
}

/** How far off the middle it is at `s`, and how it is turned for that, once under way again. */
export function sideAt(track: Track, s: number): { side: number; lean: number } {
  return {
    side: track.side(s, true),
    lean: Math.atan(track.side(s + 0.5, true) - track.side(s - 0.5, true)),
  };
}

/** Where that is in the world. */
export function placeOf(rail: Rail, at: Spot): { x: number; z: number; yaw: number } {
  const p = poseAt(rail, at.s);
  return {
    x: p.x + Math.cos(p.yaw) * at.side,
    z: p.z - Math.sin(p.yaw) * at.side,
    yaw: p.yaw + at.lean,
  };
}

/** The last corner before the strip (m along the road). */
const cornerBefore = (rail: Rail) =>
  Math.max(0, ...rail.legs.map((l) => l.s).filter((s) => s < rail.sAt - 5));

/** Where the road he is on runs into another one, the last time before `upTo` (m along). */
function crossingBefore(level: Level, rail: Rail, upTo: number): number | null {
  const roads = (level.surfaces ?? []).filter((r) => r.kind === 'road').map((r) => r.area);
  const inside = (s: number) => {
    const p = poseAt(rail, s);
    return roads.filter((a) => p.x >= a.minX && p.x <= a.maxX && p.z >= a.minZ && p.z <= a.maxZ).length;
  };
  for (let s = upTo; s > cornerBefore(rail) + 18; s -= 1) if (inside(s) > inside(s - 1)) return s;
  return null;
}

/** On the grass at its widest (m off the middle), how long it takes to get over, and how fast. */
const LAWN = { sides: [9.5, 8.5, 11, -9.5, -8.5, -11], over: 17, hold: [16, 12, 8, 4], v: 14, clear: 1.5 };
/** The same through a parking lot: further in, slower, and tighter past what stands there. */
const LOT = {
  sides: [13, 12, 15, -12, -13, -15, -11],
  over: 11,
  hold: [20, 12, 6],
  v: 9,
  clear: 0.6,
  wide: 6,
  /** How soon before the strip he is back on the road (m; a lawn needs more, it is faster). */
  end: 6,
};
type Lawn = { from: number; to: number; side: number; over: number };
const lawns = { grass: new WeakMap<Rail, Lawn | null>(), lot: new WeakMap<Rail, Lawn | null>() };
/** A lawn (or a parking lot) beside the road before the strip with nothing in the way, all the way over and back. */
export function lawnFor(level: Level, rail: Rail, on: 'grass' | 'lot' = 'grass'): Lawn | null {
  const had = lawns[on].get(rail);
  if (had !== undefined) return had;
  // (Walls of the places people walk into are not in the level's own list, only in its geometry.)
  const boxes = [...levelGeometry(level).solids, ...(level.buildings ?? []).map((b) => b.area)];
  const things = level.props.flatMap((p) => {
    const q = (p.params ?? {}) as { w?: number; d?: number; h?: number };
    if ((p.pos.y ?? 0) > 2.2 || (q.h ?? 1) < 0.06) return [];
    return [{ x: p.pos.x, z: p.pos.z, r: Math.max(q.w ?? 0.8, q.d ?? 0.8) / 2 }];
  });
  const paved = (level.surfaces ?? []).map((s) => s.area);
  const within = (p: { x: number; z: number }) => (a: (typeof paved)[number]) =>
    p.x > a.minX && p.x < a.maxX && p.z > a.minZ && p.z < a.maxZ;
  // (Pavements are as good as concrete, but nobody parks on one. Paving with trees is a square,
  // with benches and a statue: he only cuts across that when there is no parking lot on his way.)
  const wide = (level.surfaces ?? [])
    .filter((s) => s.kind === 'concrete' || s.kind === 'gravel')
    .map((s) => s.area)
    .filter((a) => Math.min(a.maxX - a.minX, a.maxZ - a.minZ) > LOT.wide);
  const square = (a: (typeof paved)[number]) =>
    level.props.some((q) => q.kind === 'tree' && within(q.pos)(a));
  const grounds = on === 'lot' ? [wide.filter((a) => !square(a)), wide.filter(square)] : [[]];
  const { sides, over: ease, hold: holds, clear } = on === 'lot' ? LOT : LAWN;
  const pad = CAR_HALF.x + clear;
  const free = (x: number, z: number) =>
    boxes.every((b) => {
      const dx = Math.max(b.minX - x, 0, x - b.maxX);
      const dz = Math.max(b.minZ - z, 0, z - b.maxZ);
      // (Round a corner of something, a lot is tight enough to count the real distance.)
      return on === 'lot' ? Math.hypot(dx, dz) > pad : dx > pad || dz > pad;
    }) && things.every((o) => Math.hypot(x - o.x, z - o.z) > o.r + pad);
  let best: Lawn | null = null;
  look: for (const parks of grounds)
    for (const hold of holds)
      for (
        let to = rail.sAt - (on === 'lot' ? LOT.end : 14);
        to > cornerBefore(rail) + hold + ease * 2 + 4;
        to -= 2
      )
        for (const side of sides) {
          const l = { from: to - hold - ease * 2, to, side, over: ease };
          let grass = 0;
          let ok = true;
          for (let s = l.from; ok && s <= l.to; s += 1) {
            const p = placeOf(rail, { s, v: 0, side: lawnSide(l, s), lean: 0 });
            const off = Math.abs(lawnSide(l, s));
            if (off > 2.5 && !free(p.x, p.z)) ok = false;
            if (off > 2.5 && (on === 'lot' ? parks.some(within(p)) : !paved.some(within(p)))) grass += 1;
          }
          if (ok && grass >= (on === 'lot' ? 8 : 10)) {
            best = l;
            break look;
          }
        }
  lawns[on].set(rail, best);
  return best;
}
const lawnSide = (l: Lawn, s: number) =>
  s < (l.from + l.to) / 2
    ? over(s, l.from, l.from + l.over, 0, l.side)
    : over(s, l.to - l.over, l.to, l.side, 0);

/** Every way into town crosses the railway in its first stretch (m from the start). */
const RAILWAY = 26;
/** On the wrong side: how far off the middle, how long getting there takes, and for how long (m). */
const WRONG = { side: 1.75, over: 14, least: 45, most: 110 };
const HIDE = { kerb: 2.9, past: -0.95, out: 1.35 };
/** The rammer: bumper to bumper before he backs up (m), how hard he reverses, and what it does. */
const RAM = { run: 7.2, a: 6.5, keep: 0.375, give: 0.625 };

function build(level: Level, rail: Rail, style: Style, units: number): Plan | null {
  const late = (i: number) => GAP_S * (i + 1);
  const plain = (r: Rail): Track[] =>
    Array.from({ length: units }, (_x, i) => ({ late: late(i), a: r, side: none }));
  const straight = cornerBefore(rail);

  if (style === 'plain')
    return {
      style,
      tAt: rail.tAt,
      runner: { late: 0, a: rail, side: none },
      units: plain(rail),
      cues: { say1: Infinity, say2: Infinity },
    };

  if (style === 'wrong') {
    // (Too short a stretch after the last corner: he does it before the corner.)
    const late = rail.sAt - 12 - straight - 6 >= WRONG.least;
    const to = late ? rail.sAt - 12 : straight - 12;
    const turn = Math.max(0, ...rail.legs.map((l) => l.s).filter((s) => s < to));
    // (Past the railway first: the gate across that lane is always down.)
    const from = Math.max(turn + (turn > 0 ? 12 : RAILWAY), to - WRONG.most);
    if (to - from < WRONG.least) return null;
    const side = (s: number) =>
      s < to - WRONG.over
        ? over(s, from, from + WRONG.over, 0, WRONG.side)
        : over(s, to - WRONG.over, to, WRONG.side, 0);
    return {
      style,
      tAt: rail.tAt,
      runner: { late: 0, a: rail, side },
      units: plain(rail),
      cues: { say1: timeAt(rail, snap(from + WRONG.over * 0.6)), say2: timeAt(rail, snap(to)) + 0.3 },
    };
  }

  if (style === 'lawn' || style === 'lot') {
    const l = lawnFor(level, rail, style === 'lot' ? 'lot' : 'grass');
    if (!l) return null;
    const slow = limited(rail, undefined, { from: l.from, to: l.to, v: style === 'lot' ? LOT.v : LAWN.v });
    const side = (s: number) => lawnSide(l, s);
    const t = timeAt(slow, snap(l.from));
    return {
      style,
      tAt: slow.tAt,
      runner: { late: 0, a: slow, side },
      // They stay on the road, at his pace, all but the first, who follows him over.
      units: plain(slow).map((u, i) => (i ? u : { ...u, side })),
      cues: { say1: t + 0.8, say2: t + 4.5 },
      // From the first wheels on the grass: the mud comes off it with him, not onto it before he is there.
      ...(style === 'lawn' ? { grass: [snap(l.from + l.over * 0.6), l.to - 5] as [number, number] } : {}),
    };
  }

  if (style === 'polite') {
    const x = crossingBefore(level, rail, rail.sAt - 14);
    if (x === null) return null;
    const h = x - CAR_HALF.z - 1.2;
    const at = arrival(rail, h);
    const go = at + 3.6;
    const runner = stopping(rail, 0, h, [], go);
    return {
      style,
      tAt: go + runner.stop!.b.tAt - timeAt(runner.stop!.b, runner.stop!.on),
      runner,
      units: Array.from({ length: units }, (_x, i) =>
        stopping(rail, late(i), h - STOP_GAP * (i + 1), [], go + 0.75 * (i + 1)),
      ),
      cues: { say1: at + 0.7, say2: at + 6.5, blink: [at - 1.6, go + 0.8] },
    };
  }

  if (style === 'rammer') {
    // (Too short a stretch after the last corner: he does it before the corner.)
    const near = Math.max(straight + 20, rail.sAt - 46);
    const h = near <= rail.sAt - 22 ? near : straight - 16;
    if (h < 60 && straight) return null;
    const at = arrival(rail, h);
    const lead = h - CAR_HALF.z * 2 - RAM.run;
    const wait = 0.75;
    const back = Math.sqrt((2 * RAM.run) / RAM.a);
    const v = RAM.a * back;
    const hit = at + wait + back;
    const go = hit + 1.35;
    const runner = stopping(
      rail,
      0,
      h,
      [
        { dur: wait, a: 0 },
        { dur: back, a: -RAM.a },
        { dur: (v * RAM.keep) / 8, a: 8, v0: -v * RAM.keep },
      ],
      go,
    );
    const first = arrival(rail, lead) + GAP_S;
    const shoved = (v * RAM.give) / 9;
    const cop = stopping(
      rail,
      GAP_S,
      lead,
      [
        { dur: hit - first, a: 0 },
        { dur: shoved, a: 9, v0: -v * RAM.give },
      ],
      go + 1.5,
    );
    cop.knock = { at: hit, yaw: 0.34 };
    return {
      style,
      tAt: go + runner.stop!.b.tAt - timeAt(runner.stop!.b, runner.stop!.on),
      runner,
      units: Array.from({ length: units }, (_x, i) =>
        i ? stopping(rail, late(i), lead - 1.5 - 9 * i, [], go + 1.5 + 0.8 * i) : cop,
      ),
      cues: { say1: at + 0.5, say2: hit + 0.9, hit, hitSpeed: v },
    };
  }

  // The hider.
  const h = rail.sAt - 44 - 7.5 * (units - 2);
  if (h < straight + 34) return null;
  const halt = (i: number) => h + 12 + STOP_GAP * (units - 1 - i);
  const there = Array.from({ length: units }, (_x, i) => late(i) + arrival(rail, halt(i)));
  const go = Math.max(...there) + 1.9;
  const runner = stopping(rail, 0, h, [], go, (s, after) =>
    after
      ? s < h + 14
        ? over(s, h, h + 9, HIDE.kerb, HIDE.out)
        : over(s, halt(0) + 6, halt(0) + 18, HIDE.out, 0)
      : over(s, h - 26, h - 7, 0, HIDE.kerb),
  );
  // Each is off again once he has gone by the one in front of all of them.
  const b = runner.stop!.b;
  const by = go + timeAt(b, snap(halt(0) + 9)) - timeAt(b, runner.stop!.on);
  return {
    style,
    tAt: go + b.tAt - timeAt(b, runner.stop!.on),
    runner,
    units: Array.from({ length: units }, (_x, i) =>
      stopping(rail, late(i), halt(i), [], by + 0.8 * i, (s, after) =>
        after ? over(s, halt(i) + 1, halt(i) + 13, HIDE.past, 0) : over(s, h - 38, h - 18, 0, HIDE.past),
      ),
    ),
    cues: { say1: Math.max(...there) - 0.4, say2: go + 1.2 },
  };
}

const plans = new WeakMap<Rail, Map<string, Plan | null>>();
export function planOf(level: Level, point: SpikePoint, style: Style, units: number): Plan | null {
  const rail = railOf(level, point);
  let mine = plans.get(rail);
  if (!mine) plans.set(rail, (mine = new Map()));
  const key = `${style}:${units}`;
  let plan = mine.get(key);
  if (plan === undefined) mine.set(key, (plan = build(level, rail, style, units)));
  return plan;
}

const STYLES: Style[] = [
  ...(['hider', 'rammer', 'lot', 'polite', 'wrong', 'lawn'] as const),
  ...(['hider', 'rammer', 'wrong', 'polite', 'lot', 'lawn', 'plain'] as const),
];
/** The style a chase with this seed has: the first of its own order that fits this road. */
export function styleFor(level: Level, point: SpikePoint, seed: number, units: number): Style {
  const from = pick(seed, 31, STYLES.length);
  for (let i = 0; i < 7; i++) {
    const s = STYLES[(from + i) % STYLES.length]!;
    if (planOf(level, point, s, units)) return s;
  }
  return 'plain';
}
