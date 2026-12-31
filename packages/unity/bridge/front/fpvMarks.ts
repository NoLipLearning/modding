/** Who a drone could see, for Front/Hud/FpvMarks.cs: `FpvMarksFacts`. `f`: the whole picture, `me`: which officer flies. */
import { allSuspects, clearView, fpvOf, type Frame, type World } from '@ci/sim';

export function fpvMarksFacts(w: World, f: NonNullable<Frame['fpv']>, me: number) {
  const own = fpvOf(f, me)!;
  const flying = f.phase === 'fly' && !own.dead;
  const { driver, extras } = w.incident.roles;
  const runners = allSuspects(w).slice(0, 2);
  return {
    flying,
    pos: own.pos,
    yaw: own.yaw,
    runners: !flying
      ? []
      : runners.map((d, si) => {
          const down = d.state === 'prone' || d.state === 'rising';
          const sight = (y: number) => clearView(w, own.pos, { x: d.pos.x, y: d.pos.y + y, z: d.pos.z });
          return {
            name: (si ? extras?.[si - 1]?.label : driver.label)?.toUpperCase(),
            bag: own.bags[si],
            pos: d.pos,
            down,
            netted: !!own.netted?.some((n) => n.si === si),
            seen: !w.fpv?.runners[si]?.out && ((!down && sight(1.35)) || sight(0.8) || sight(0.3)),
          };
        }),
    mates: !flying
      ? []
      : [f, ...(f.wing ?? [])].flatMap((n, i) =>
          i === me || n.dead || n.off || !clearView(w, own.pos, n.pos)
            ? []
            : [{ name: w.officers[i]?.name ?? `Unit ${i + 1}`, pos: n.pos }],
        ),
  };
}
