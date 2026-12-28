/**
 * People with weight: shoved, hit, stopping dead, limping. Worked out in C# (Assets/Scripts/Balance.cs, `globalThis.hosts.balance`)
 * and laid on the game's own bodies by `humanView.ts`. For the eye only: the rules say where everybody is, and nothing here is
 * read by them or sent to anybody. Without `hosts.balance` (or with --old-walk) everything is drawn as ever.
 */
import type { World } from '@ci/sim';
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
let call: World | null = null;
const _in = new Float32Array(21);
/** What was last drawn, for the checks. */
const last = new Map<number, Float32Array>();

/** How long somebody is worked out after the last thing that threw him about (s). Whoever just stands or strolls costs nothing. */
const AWAKE_S = 1.6;
/** What wakes him: his speed changing by this much at once (m/s), or turning this fast (rad/s). */
const [SPEED, TURN] = [0.45, 2.5];

export function weigh(world: () => World | null): void {
  if (!host()) return;
  moves.body = (): Mover => {
    const who = ++bodies;
    const out = new Float32Array(16);
    /** The picture before, so that he wakes up where he was. */
    const was = new Float32Array(21);
    let at = -1;
    let until = -1;
    let on = false;
    let blows: Blow[] = [];
    let [vx, vz] = [0, 0];
    const sleep = () => {
      if (on) host()!.Forget(who);
      on = false;
      last.delete(who);
    };
    return {
      hit(b) {
        blows.push(b);
        // Only a push goes to everybody near, and most of them it did not touch.
        until = Math.max(until, b.t + (b.k ? AWAKE_S : 0.2));
      },
      reset() {
        sleep();
        at = until = -1;
        blows = [];
      },
      step(f, pose, g) {
        const w = world();
        // Frames of a video of the call are older than the call itself: those are drawn as ever.
        if (!w || w.frames.length < 2 || f.t < w.t - 0.2) return null;
        if (w !== call) {
          call = w;
          host()!.Clear();
          last.clear();
        }
        const locked = f.tased !== undefined;
        const up = !locked && (pose[0] ?? 0) > 0.8 && Math.abs(pose[1] ?? 0) < 0.3;
        const limp = g.limp ?? f.limp ?? '';
        const dead = f.hurtArms ?? '';
        _in[0] = f.x;
        _in[1] = f.z;
        _in[2] = f.yaw;
        _in[3] = up ? 1 : 0;
        _in[4] = g.moving ? 1 : 0;
        _in[5] = g.phase;
        _in[6] = g.speed;
        _in[7] = g.run;
        _in[8] = limp.includes('L') ? 1 : 0;
        _in[9] = limp.includes('R') ? 1 : 0;
        _in[10] = f.reel && !f.reel[2] ? Math.min(1, f.reel[1]) : 0;
        _in[11] = f.armsHeld || f.reel?.[2] ? 1 : 0;
        _in[12] = dead.includes('L') ? 1 : 0;
        _in[13] = dead.includes('R') ? 1 : 0;
        for (let i = 0; i < 6; i++) _in[14 + i] = pose[6 + i] ?? 0;
        _in[20] = pose[0] ?? 1;

        const dt = f.t - at;
        const known = at >= 0 && dt >= 0 && dt < 0.4;
        if (!known) {
          sleep();
          [vx, vz] = [0, 0];
          was.set(_in);
          at = f.t;
          if (g.moving) [vx, vz] = [Math.sin(f.yaw) * g.speed, Math.cos(f.yaw) * g.speed];
        } else if (dt > 0) {
          const [nx, nz] = [(f.x - was[0]!) / dt, (f.z - was[1]!) / dt];
          const thrown = Math.hypot(nx - vx, nz - vz);
          const spin = Math.abs(Math.atan2(Math.sin(f.yaw - was[2]!), Math.cos(f.yaw - was[2]!))) / dt;
          const k = 1 - Math.exp(-14 * dt);
          vx += (nx - vx) * k;
          vz += (nz - vz) * k;
          const hurt = (g.moving && limp) || dead || _in[10] || _in[20]! < 0.85;
          if (thrown > SPEED || spin > TURN || hurt) until = Math.max(until, f.t + AWAKE_S);
        }
        if (f.t > until) {
          sleep();
          blows = [];
          was.set(_in);
          at = f.t;
          return null;
        }
        if (!on) host()!.Step(who, at, was, out);
        on = true;
        for (const b of blows) host()!.Hit(who, b.t, b.k, b.dx, b.dz, b.up, b.side);
        blows = [];
        host()!.Step(who, f.t, _in, out);
        was.set(_in);
        at = f.t;
        last.set(who, out);
        return out;
      },
    };
  };
}

export const weighed = () => [...last].map(([who, out]) => ({ who, out: Array.from(out) }));
