import { allSuspects, clearView, fpvOf, type Frame, type World } from '@ci/sim';
import type { Project } from './outline';
import { H, W } from '../render/renderer';
import type { FpvMark, FpvMate } from './fpvHud';

/**
 * Who the drone can see right now, for the names over their heads. Nobody behind a car or a wall gets one, in the
 * picture or at its edge: hiding has to work (Eric, Dec 24: nothing points at people through walls).
 */
export function fpvMarks(w: World, f: NonNullable<Frame['fpv']>, project: Project): FpvMark[] {
  if (f.phase !== 'fly' || f.dead) return [];
  const out = allSuspects(w)
    .slice(0, 2)
    .flatMap((d, si): FpvMark[] => {
      if (w.fpv?.runners[si]?.out) return [];
      const down = d.state === 'prone' || d.state === 'rising';
      const at = (y: number) => ({ x: d.pos.x, y: d.pos.y + y, z: d.pos.z });
      if (![1.35, 0.8, 0.3].some((y) => (!down || y < 1) && clearView(w, f.pos, at(y)))) return [];
      const [dx, dz] = [d.pos.x - f.pos.x, d.pos.z - f.pos.z];
      const ahead = -dx * Math.sin(f.yaw) - dz * Math.cos(f.yaw) > 0;
      const p = ahead ? project(at(down ? 0.75 : 1.8)) : null;
      const inside = p && p.x > 40 && p.x < W - 40 && p.y > 0 && p.y < H - 30;
      const base = {
        name:
          (si ? w.incident.roles.extras?.[si - 1]?.label : w.incident.roles.driver.label)?.toUpperCase() ??
          '',
        bag: f.bags[si]!,
        dist: Math.hypot(dx, dz),
        ...(f.netted?.some((n) => n.si === si) ? { netted: true } : {}),
      };
      // Under the goal box, never on it.
      // Right in front of the lens there is no doubt who it is, and the name would sit on something else.
      if (inside && base.dist < 1.8) return [];
      if (inside) return [{ ...base, x: p.x, y: Math.max(264, p.y) }];
      const right = dx * Math.cos(f.yaw) - dz * Math.sin(f.yaw);
      return [{ ...base, x: 0, y: H / 2 - 70 + si * 52, edge: right < 0 ? -1 : 1 }];
    });
  // Shoulder to shoulder, the two names stand side by side instead of one over the other.
  const [a, b] = out;
  if (a && b && !a.edge && !b.edge && Math.abs(a.y - b.y) < 44) {
    const room = Math.max(96, 760 / Math.max(3, Math.min(a.dist, b.dist)));
    const push = (room - Math.abs(a.x - b.x)) / 2;
    if (push > 0) {
      const s = a.x <= b.x ? 1 : -1;
      a.x -= push * s;
      b.x += push * s;
    }
  }
  return out;
}

/** The other officers' drones in the picture, by name: they are small, and you want to know who that was. */
export function fpvMates(w: World, f: NonNullable<Frame['fpv']>, me: number, project: Project): FpvMate[] {
  const own = fpvOf(f, me)!;
  if (f.phase !== 'fly' || own.dead) return [];
  return [f, ...(f.wing ?? [])].flatMap((n, i) => {
    if (i === me || n.dead || n.off || !clearView(w, own.pos, n.pos)) return [];
    const [dx, dz] = [n.pos.x - own.pos.x, n.pos.z - own.pos.z];
    if (-dx * Math.sin(own.yaw) - dz * Math.cos(own.yaw) <= 0.3) return [];
    const p = project({ x: n.pos.x, y: n.pos.y + 0.25, z: n.pos.z });
    // Not over the goal box, nor off the picture.
    if (!p || p.x < 60 || p.x > W - 60 || p.y < 250 || p.y > H - 40) return [];
    return [{ name: (w.officers[i]?.name ?? `Unit ${i + 1}`).toUpperCase(), x: p.x, y: p.y }];
  });
}
