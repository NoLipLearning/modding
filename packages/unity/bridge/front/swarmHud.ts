import { clearView, SWARM_STRIDE, type Frame, type World } from '@ci/sim';

/** The drones that get a mark on the display (Hud/SwarmHud.cs): of the first wave every one, later those that dive, and none through a wall. */
export function swarmFacts(w: World, f: Frame, eye: { x: number; y: number; z: number }) {
  const k = f.swarm;
  if (!k || k.phase === 'open') return undefined;
  const list: number[][] = [];
  for (let i = 0; i < k.list.length; i += SWARM_STRIDE) {
    const [id, kind, x, y, z, vx, vy, vz, st] = k.list.slice(i, i + 9) as [number, number, number, number, number, number, number, number, number]; // prettier-ignore
    if (st >= 6) continue;
    const hot = st === 3 || st === 4 || kind === 3;
    if (k.n > 1 && !hot) continue;
    if (clearView(w, eye, { x, y, z })) list.push([id, kind, x, y, z, vx, vy, vz, hot ? 1 : 0]);
  }
  return { t: f.t, phase: k.phase, at: k.at, n: k.n, of: k.of, left: k.left, hp: k.hp, list };
}
