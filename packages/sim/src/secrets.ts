import { TOWN_SECRETS, type TownSecret } from '@ci/shared';
import { DT, type World } from './types';

/** Town secrets live on the patrol map only. */
const inTown = (w: World): boolean => w.level.id === 'neighborhood';

/** Is the officer within `s.r` of it and (unless on top of it) facing it within `cone` radians? */
function near(w: World, s: TownSecret, cone: number): boolean {
  const o = w.officer;
  const dx = s.at!.x - o.pos.x;
  const dz = s.at!.z - o.pos.z;
  const d = Math.hypot(dx, dz);
  if (d > (s.r ?? 1.6)) return false;
  if (d < 0.6) return true;
  // Yaw 0 looks toward -z.
  const fx = -Math.sin(o.yaw);
  const fz = -Math.cos(o.yaw);
  return (dx * fx + dz * fz) / d >= Math.cos(cone);
}

function fire(w: World, s: TownSecret, text: string): void {
  w.events.push({ t: w.t, type: 'secret', id: s.id, who: s.who ?? '', text });
}

const DO = TOWN_SECRETS.filter((s) => s.built && s.how === 'do' && s.at && s.trigger);

/** The use key's secret here, if any (checked before doors and seats, after cuffs and guns). */
export function secretToUse(w: World): TownSecret | null {
  if (!inTown(w) || !w.officer.alive) return null;
  return DO.find((s) => s.trigger!.kind === 'use' && near(w, s, 0.9)) ?? null;
}

/** Presses the use key on a secret: one line per press; a multi-press one counts in a row. */
export function useSecret(w: World, s: TownSecret): void {
  const t = (w.secretT ??= {});
  const n = t[s.id] ?? 0;
  const lines = s.lines ?? [''];
  fire(w, s, lines[Math.min(n, lines.length - 1)]!);
  t[s.id] = (n + 1) % Math.max(1, s.trigger!.presses ?? 1);
}

/** Every tick: the standing and flashlight secrets fill while held and go off once, then reset. */
export function updateSecrets(w: World): void {
  if (!inTown(w)) return;
  for (const s of DO) {
    const k = s.trigger!.kind;
    if (k === 'use') continue;
    const on = w.officer.alive && (k === 'stand' ? near(w, s, Math.PI) : w.officer.fl && near(w, s, 0.25));
    const t = (w.secretT ??= {});
    if (!on) {
      if (t[s.id]) delete t[s.id];
      continue;
    }
    t[s.id] = (t[s.id] ?? 0) + DT;
    if (t[s.id]! >= (s.trigger!.secs ?? 1)) {
      fire(w, s, s.lines?.[0] ?? '');
      // Again only after a long wait, so standing there does not repeat it every tick.
      t[s.id] = -120;
    }
  }
}
