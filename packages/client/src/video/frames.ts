import { lerp, wrapAngle } from '@ci/shared';
import { swing, type Frame } from '@ci/sim';

/** Index of the last frame at or before t (binary search). */
export function frameIndex(frames: readonly Frame[], t: number): number {
  let lo = 0;
  let hi = frames.length - 1;
  while (lo < hi) {
    const m = (lo + hi + 1) >> 1;
    if (frames[m]!.t <= t) lo = m;
    else hi = m - 1;
  }
  return lo;
}

const lv = (a: { x: number; y: number; z: number }, b: typeof a, k: number) => ({
  x: lerp(a.x, b.x, k),
  y: lerp(a.y, b.y, k),
  z: lerp(a.z, b.z, k),
});

type Limp = { body?: NonNullable<Frame['civilians']>[number]['body'] };
/** A limp body between two frames. In only one of them (going down, getting up): as the earlier one has it. */
const limp = ({ body: p }: Limp, q: Limp['body'], k: number): Limp =>
  p ? { body: q && q !== p ? p.map((v, j) => lerp(v, q[j] ?? v, k)) : p } : {};

function lerpOfficer(a: Frame['officer'], b: Frame['officer'], k: number): Frame['officer'] {
  return {
    ...a,
    pos: lv(a.pos, b.pos, k),
    yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k,
    pitch: lerp(a.pitch, b.pitch, k),
    aimBlend: lerp(a.aimBlend, b.aimBlend, k),
    recoil: lerp(a.recoil, b.recoil, k),
    lean: lerp(a.lean ?? 0, b.lean ?? 0, k),
    ...limp(a, b.body, k),
  };
}

/** The stride between two frames. Starting or stopping counts as a swing growing or dying away. */
function strideAt(
  a: Frame['driver']['stride'],
  b: Frame['driver']['stride'],
  k: number,
): Frame['driver']['stride'] {
  if (!a && !b) return undefined;
  const [p, q] = [a ?? { ...b!, amt: 0 }, b ?? { ...a!, amt: 0 }];
  return { ...p, phase: lerp(p.phase, q.phase, k), amt: lerp(p.amt, q.amt, k) };
}

type Posed = Pick<Frame['driver'], 'pose' | 'stride'>;
/** The pose between two frames. Legs in the middle of a stride go round with it, not straight across. */
function between(a: Posed, b: Posed, k: number): Posed {
  const still = (p: Posed) => {
    const out = p.pose.slice();
    if (p.stride) swing(out, p.stride, -1);
    return out;
  };
  const [p, q] = [still(a), still(b)];
  const pose = p.map((v, j) => lerp(v, q[j] ?? v, k));
  const stride = strideAt(a.stride, b.stride, k);
  if (stride) swing(pose, stride);
  return { pose, ...(stride ? { stride } : {}) };
}

function lerpSuspect(a: Frame['driver'], b: Frame['driver'], k: number): Frame['driver'] {
  return {
    ...a,
    pos: lv(a.pos, b.pos, k),
    yaw: a.yaw + wrapAngle(b.yaw - a.yaw) * k,
    ...between(a, b, k),
    doorAngle: lerp(a.doorAngle, b.doorAngle, k),
    ragdoll: a.ragdoll && b.ragdoll ? a.ragdoll.map((v, j) => lerp(v, b.ragdoll![j] ?? v, k)) : a.ragdoll,
  };
}

/** Interpolated frame at time t; discrete fields come from the earlier frame. */
export function frameAt(frames: readonly Frame[], t: number): Frame | null {
  if (!frames.length) return null;
  const i = frameIndex(frames, t);
  const a = frames[i]!;
  const b = frames[Math.min(i + 1, frames.length - 1)]!;
  const k = b.t > a.t ? Math.min(1, Math.max(0, (t - a.t) / (b.t - a.t))) : 0;
  return {
    t,
    ...(a.atShot && t === a.t ? { atShot: a.atShot } : {}),
    officer: lerpOfficer(a.officer, b.officer, k),
    ...(a.others ? { others: a.others.map((o, j) => lerpOfficer(o, b.others?.[j] ?? o, k)) } : {}),
    driver: lerpSuspect(a.driver, b.driver, k),
    ...(a.extras ? { extras: a.extras.map((x, j) => lerpSuspect(x, b.extras?.[j] ?? x, k)) } : {}),
    groundGun: a.groundGun,
    doors: (a.doors ?? []).map((v, j) => lerp(v, b.doors?.[j] ?? v, k)),
    // Things that lie where they are: passed through as they stand.
    ...(a.reels ? { reels: a.reels } : {}),
    ...(a.limps ? { limps: a.limps } : {}),
    ...(a.arms ? { arms: a.arms } : {}),
    ...(a.strips ? { strips: a.strips } : {}),
    ...(a.fleet ? { fleet: lerpFleet(a.fleet, b.fleet, k) } : {}),
    ...(a.crashes ? { crashes: a.crashes.map((c) => ({ ...c, age: c.age + (t - a.t) })) } : {}),
    ...(a.cars
      ? {
          cars: a.cars.map((c, j) => {
            const n = b.cars?.[j] ?? c;
            return { ...c, pos: lv(c.pos, n.pos, k), yaw: c.yaw + wrapAngle(n.yaw - c.yaw) * k };
          }),
        }
      : {}),
    ...(a.walkers
      ? {
          walkers: a.walkers.map((w, j) => {
            const n = b.walkers?.[j] ?? w;
            return {
              pos: lv(w.pos, n.pos, k),
              yaw: w.yaw + wrapAngle(n.yaw - w.yaw) * k,
              phase: lerp(w.phase, n.phase, k),
              ...(w.down ? { down: true } : {}),
              ...(w.pose ? { pose: w.pose } : {}),
              ...limp(w, n.body, k),
            };
          }),
        }
      : {}),
    ...(a.civilians
      ? {
          civilians: a.civilians.map((c, j) => {
            const n = b.civilians?.[j];
            if (!n || n.gone !== c.gone) return c;
            return {
              ...c,
              pos: lv(c.pos, n.pos, k),
              yaw: c.yaw + wrapAngle(n.yaw - c.yaw) * k,
              ...between(c, n, k),
              ...limp(c, n.body, k),
            };
          }),
        }
      : {}),
    ...(a.pieces ? { pieces: a.pieces } : {}),
    ...(a.litter ? { litter: a.litter } : {}),
    ...(a.acting ? { acting: a.acting } : {}),
    ...(a.ems ? { ems: lerpEms(a.ems, b.ems, k) } : {}),
    ...(a.k9 ? { k9: lerpK9(a.k9, b.k9, k) } : {}),
    ...(a.critters ? { critters: a.critters } : {}),
    ...(a.fires ? { fires: a.fires } : {}),
    ...(a.fireLines ? { fireLines: a.fireLines } : {}),
    ...(a.fireWays ? { fireWays: lerpWays(a.fireWays, b.fireWays, k) } : {}),
    ...(a.fireCrew ? { fireCrew: lerpCrew(a.fireCrew, b.fireCrew, k) } : {}),
  };
}

/** The handler goes between two frames; the dog stays as recorded. */
function lerpK9(a: NonNullable<Frame['k9']>, b: Frame['k9'], k: number): NonNullable<Frame['k9']> {
  if (!b) return a;
  const [p, q] = [a.handler, b.handler];
  return {
    ...a,
    handler: {
      ...p,
      pos: lv(p.pos, q.pos, k),
      yaw: p.yaw + wrapAngle(q.yaw - p.yaw) * k,
      ...limp(p, q.body, k),
    },
  };
}

function lerpFleet(
  a: NonNullable<Frame['fleet']>,
  b: Frame['fleet'],
  k: number,
): NonNullable<Frame['fleet']> {
  return {
    ...a,
    drones: a.drones.map((d) => {
      const n = b?.drones.find((x) => x.kind === d.kind);
      return n ? { ...d, pos: lv(d.pos, n.pos, k), yaw: d.yaw + wrapAngle(n.yaw - d.yaw) * k } : d;
    }),
  };
}

/** What flies, rolls and gets carried moves between two frames; the rest stays as recorded. */
function lerpWays(
  a: NonNullable<Frame['fireWays']>,
  b: Frame['fireWays'],
  k: number,
): NonNullable<Frame['fireWays']> {
  if (!b) return a;
  const s = b.sheet;
  return {
    ...a,
    embers: a.embers.map((e) => {
      const n = b.embers.find((x) => x.n === e.n);
      return n ? { ...e, x: lerp(e.x, n.x, k), y: lerp(e.y, n.y, k), z: lerp(e.z, n.z, k) } : e;
    }),
    tyres: a.tyres.map((o) => {
      const n = b.tyres.find((x) => x.n === o.n);
      return n ? { ...o, x: lerp(o.x, n.x, k), z: lerp(o.z, n.z, k), roll: lerp(o.roll, n.roll, k) } : o;
    }),
    ...(a.sheet && s
      ? {
          sheet: {
            ...a.sheet,
            x: lerp(a.sheet.x, s.x, k),
            z: lerp(a.sheet.z, s.z, k),
            y: lerp(a.sheet.y, s.y, k),
            down: lerp(a.sheet.down, s.down, k),
            open: lerp(a.sheet.open, s.open, k),
          },
        }
      : {}),
  };
}

function lerpCrew(
  a: NonNullable<Frame['fireCrew']>,
  b: Frame['fireCrew'],
  k: number,
): NonNullable<Frame['fireCrew']> {
  return {
    ...a,
    men: a.men.map((m) => {
      const n = b?.men.find((x) => x.i === m.i);
      if (!n) return m;
      return {
        ...m,
        x: lerp(m.x, n.x, k),
        z: lerp(m.z, n.z, k),
        yaw: m.yaw + wrapAngle(n.yaw - m.yaw) * k,
        for: n.act === m.act ? lerp(m.for, n.for, k) : m.for,
        ...limp(m, n.body, k),
      };
    }),
  };
}

function lerpEms(a: NonNullable<Frame['ems']>, b: Frame['ems'], k: number): NonNullable<Frame['ems']> {
  return {
    ...a,
    medics: a.medics.map((m) => {
      const n = b?.medics.find((x) => x.i === m.i) ?? m;
      return {
        ...m,
        pos: lv(m.pos, n.pos, k),
        yaw: m.yaw + wrapAngle(n.yaw - m.yaw) * k,
        pose: m.pose.map((v, q) => lerp(v, n.pose[q] ?? v, k)),
        ...(m.up || n.up ? { up: lerp(m.up ?? 0, n.up ?? 0, k) } : {}),
        ...(m.down ? { down: true } : {}),
        ...limp(m, n.body, k),
      };
    }),
    gurney:
      a.gurney && b?.gurney
        ? {
            up: lerp(a.gurney.up ?? 0, b.gurney.up ?? 0, k),
            deck: lerp(a.gurney.deck, b.gurney.deck, k),
            pos: lv(a.gurney.pos, b.gurney.pos, k),
            yaw: a.gurney.yaw + wrapAngle(b.gurney.yaw - a.gurney.yaw) * k,
          }
        : a.gurney,
  };
}

// Preserve ordinary post-impact playback, even when seeking back across the hold.
export function shotFrame(f: Frame): Frame {
  const s = f.atShot;
  if (!s) return f;
  if (!s.si) return { ...f, driver: s.driver, groundGun: s.groundGun };
  if (!f.extras?.[s.si - 1]) return f;
  return { ...f, extras: f.extras.map((d, i) => (i === s.si - 1 ? s.driver : d)), groundGun: s.groundGun };
}
