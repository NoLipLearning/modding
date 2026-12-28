/**
 * People with weight: shoved, hit, stopping dead, limping. Worked out in C# (Assets/Scripts/Balance.cs, `globalThis.hosts.balance`)
 * and laid on the game's own bodies by `humanView.ts`. For the eye only: the rules say where everybody is, and nothing here is
 * read by them or sent to anybody. Without `hosts.balance` (or with --old-walk) everything is drawn as ever.
 */
import { walkerId, type Frame, type World } from '@ci/sim';
import { moves, type Blow, type Mover } from '../../client/src/render/moves';

export type BalanceHost = {
  Clear(): void;
  Forget(who: number): void;
  Hit(who: number, t: number, k: number, dx: number, dz: number, up: number, side: number): void;
  /** What goes in and comes out is written down at `Step` in Balance.cs. */
  Step(who: number, t: number, from: Float32Array, to: Float32Array): void;
};
const host = () => (globalThis as unknown as { hosts?: { balance?: BalanceHost } }).hosts?.balance;

let bodies = 0;
/** The call's film: a copy put right by the server is another world, with the same film. */
let film: readonly Frame[] | null = null;
const IN = 21;
/** What was last drawn, for the checks. */
const last = new Map<number, Float32Array>();

/** How long somebody is worked out after the last thing that threw him about (s). Whoever just stands or strolls costs nothing. */
const AWAKE_S = 2.2;
/** What wakes him: his speed changing by this much at once (m/s), or turning this fast (rad/s). */
const [SPEED, TURN] = [0.45, 2.5];
/** Changing speed by this much in the very tick somebody shoves: it was him who was shoved (m/s). */
const PUSHED = 3;
/** As long as anybody could be behind: further back it starts afresh (s). */
const LATE = 0.5;
const SAME = 1e-4;

/** Every shove and every punch that landed, from the rules' own list, so that a copy that missed a few ticks has them too. */
type Told = { t: number; punch?: { who: string; side: number; oi: number } };
let told: Told[] = [];
let heard = -1;
function listen(w: World): void {
  const now = w.frames[w.frames.length - 1]!.t;
  if (now <= heard) return;
  for (let i = w.events.length - 1; i >= 0; i--) {
    const e = w.events[i]!;
    if (e.t <= heard + SAME) break;
    if (e.type === 'shove' && e.hit) told.push({ t: e.t });
    if (e.type === 'punch' && e.phase === 'land' && e.hit && e.by === 'officer' && e.target)
      told.push({ t: e.t, punch: { who: e.target === 'driver' ? `suspect:${e.si ?? 0}` : e.target, side: e.hand === 'L' ? -0.1 : 0.1, oi: e.oi ?? 0 } }); // prettier-ignore
  }
  heard = now;
  told = told.filter((x) => x.t > now - LATE);
}

type Spot = { x: number; z: number; yaw: number; pose?: readonly number[] };
/** Where the film has somebody in one tick, or null: then the picture has to do. */
function spot(w: World, f: Frame, who: string | undefined): Spot | null {
  if (!who) return null;
  const n = who.startsWith('suspect:') ? Number(who.slice(8)) : -1;
  if (n >= 0) {
    const d = n ? f.extras?.[n - 1] : f.driver;
    return d ? { x: d.pos.x, z: d.pos.z, yaw: d.yaw, pose: d.pose } : null;
  }
  const c = f.civilians?.[w.civilians.findIndex((x) => x.id === who)];
  if (c) return { x: c.pos.x, z: c.pos.z, yaw: c.yaw, pose: c.pose };
  const p = f.walkers?.find((_, i) => walkerId(i) === who);
  return p ? { x: p.pos.x, z: p.pos.z, yaw: p.yaw } : null;
}

/**
 * Everybody is worked out once a tick, from the film, and a picture between two ticks shows what is between them. So it comes
 * out the same for both players, however many pictures a second each of them sees.
 */
export function weigh(world: () => World | null): void {
  if (!host()) return;
  moves.body = (): Mover => {
    const who = ++bodies;
    /** After the tick before this picture, after the one it is on its way to, and what it shows. */
    let [a, b] = [new Float32Array(16), new Float32Array(16)];
    const out = new Float32Array(16);
    const now = new Float32Array(IN);
    /** The tick before, so that he wakes up where he was. */
    const was = new Float32Array(IN);
    /** The tick he is worked out to, and the one before it. */
    let [at, before] = [-1, -1];
    let until = -1;
    let on = false;
    let blows: Blow[] = [];
    let [vx, vz] = [0, 0];
    const sleep = () => {
      if (on) host()!.Forget(who);
      on = false;
      last.delete(who);
      a.fill(0);
      b.fill(0);
    };
    /** Everything `fill` can say of him in the tick at `t`; what only the drawing knows is as in this picture. */
    const fill: (w: World, tick: Frame, ...of: Parameters<Mover['step']>) => void = (
      w,
      tick,
      f,
      drawn,
      g,
    ) => {
      let p = spot(w, tick, f.who);
      if (!p || Math.hypot(p.x - f.x, p.z - f.z) > 1.5) p = f;
      const pose = p.pose ?? drawn;
      const up = f.tased === undefined && (pose[0] ?? 0) > 0.8 && Math.abs(pose[1] ?? 0) < 0.3;
      const limp = g.limp ?? f.limp ?? '';
      const dead = f.hurtArms ?? '';
      now[0] = p.x;
      now[1] = p.z;
      now[2] = p.yaw;
      now[3] = up ? 1 : 0;
      now[4] = g.moving ? 1 : 0;
      now[5] = g.phase;
      now[6] = g.speed;
      now[7] = g.run;
      now[8] = limp.includes('L') ? 1 : 0;
      now[9] = limp.includes('R') ? 1 : 0;
      now[10] = f.reel && !f.reel[2] ? Math.min(1, f.reel[1]) : 0;
      now[11] = f.armsHeld || f.reel?.[2] ? 1 : 0;
      now[12] = dead.includes('L') ? 1 : 0;
      now[13] = dead.includes('R') ? 1 : 0;
      for (let i = 0; i < 6; i++) now[14 + i] = pose[6 + i] ?? 0;
      now[20] = pose[0] ?? 1;
    };
    /** One tick on. */
    const tick = (w: World, frame: Frame, name: string | undefined): void => {
      const t = frame.t;
      const dt = t - at;
      [a, b] = [b, a];
      const [nx, nz] = [(now[0]! - was[0]!) / dt, (now[1]! - was[1]!) / dt];
      const thrown = Math.hypot(nx - vx, nz - vz);
      const turned = now[2]! - was[2]!;
      const spin = Math.abs(Math.atan2(Math.sin(turned), Math.cos(turned))) / dt;
      const k = 1 - Math.exp(-14 * dt);
      vx += (nx - vx) * k;
      vz += (nz - vz) * k;
      for (const e of told) {
        if (e.t <= at + SAME || e.t > t + SAME) continue;
        const p = e.punch;
        if (!p && thrown > PUSHED) blows.push({ t: e.t, k: 0, dx: 0, dz: 0, up: 1, side: 0 });
        if (p && p.who === name) {
          // Told by the picture as well (`jolt`): the rules' own word counts.
          blows = blows.filter((x) => Math.abs(x.t - e.t) > SAME);
          const o = p.oi ? frame.others?.[p.oi - 1] : frame.officer;
          const [dx, dz] = o ? [now[0]! - o.pos.x, now[1]! - o.pos.z] : [0, 0];
          const l = Math.hypot(dx, dz) || 1;
          blows.push({ t: e.t, k: 1.3, dx: dx / l, dz: dz / l, up: 1.5, side: p.side });
        }
      }
      for (const x of blows) until = Math.max(until, x.t + AWAKE_S);
      const hurt = (now[4] && (now[8] || now[9])) || now[12] || now[13] || now[10] || now[20]! < 0.85;
      if (thrown > SPEED || spin > TURN || hurt) until = Math.max(until, t + AWAKE_S);
      if (t > until) {
        sleep();
        blows = [];
      } else {
        if (!on) host()!.Step(who, at, was, b);
        on = true;
        for (const x of blows) host()!.Hit(who, x.t, x.k, x.dx, x.dz, x.up, x.side);
        blows = [];
        host()!.Step(who, t, now, b);
      }
      was.set(now);
      [before, at] = [at, t];
    };
    return {
      hit(x) {
        blows.push(x);
      },
      reset() {
        sleep();
        at = before = until = -1;
        blows = [];
      },
      step(f, pose, g) {
        const w = world();
        // Frames of a video of the call are older than the call itself: those are drawn as ever.
        if (!w || w.frames.length < 2 || f.t < w.t - 0.2) return null;
        const { frames } = w;
        if (frames !== film) {
          film = frames;
          host()!.Clear();
          last.clear();
          told = [];
          heard = f.t - LATE;
        }
        listen(w);
        if (at < 0 || f.t < before - SAME || f.t > at + LATE) {
          sleep();
          let i = frames.length - 1;
          while (i > 0 && frames[i]!.t > f.t + SAME) i--;
          fill(w, frames[i]!, f, pose, g);
          was.set(now);
          at = before = frames[i]!.t;
          [vx, vz] = g.moving ? [Math.sin(f.yaw) * g.speed, Math.cos(f.yaw) * g.speed] : [0, 0];
        }
        if (at < f.t - SAME) {
          let i = frames.length;
          while (i > 0 && frames[i - 1]!.t > at + SAME) i--;
          for (; i < frames.length && at < f.t - SAME; i++) {
            fill(w, frames[i]!, f, pose, g);
            tick(w, frames[i]!, f.who);
          }
        }
        if (!on) return null;
        const u = at > before ? Math.min(1, Math.max(0, (f.t - before) / (at - before))) : 1;
        for (let i = 0; i < 16; i++) out[i] = a[i]! + (b[i]! - a[i]!) * u;
        last.set(who, out);
        return out;
      },
    };
  };
}

export const weighed = () => [...last].map(([who, out]) => ({ who, out: Array.from(out) }));
