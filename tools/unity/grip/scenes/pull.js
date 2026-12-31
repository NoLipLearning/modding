/* global ci, console */
// Two officers each pull a man out of the bar fight (film.mjs --partner --js): the first goes along with his, the second stands
// still. `__men` picks others; `__goes` 1 has the second go along instead (-1: nobody).
let n = 0;
const ids = globalThis.__men ?? ['driver', 'fisherman'];
const pos = (w, id) => (id === 'driver' ? w.driver.pos : w.civilians.find((c) => c.id === id).pos);
ci.crew((w, oi) => {
  if (!oi) n++;
  const o = w.officers[oi];
  const [mid, p] = [pos(w, 'otherMan'), pos(w, ids[oi])];
  const held = w.pull?.held?.[ids[oi]];
  o.weapon = globalThis.__armed ? 1 : 0;
  if (n < 60) {
    const [dx, dz] = [p.x - mid.x, p.z - mid.z];
    const l = Math.hypot(dx, dz);
    const [ux, uz] = l > 0.3 ? [dx / l, dz / l] : [0.64, 0.77];
    Object.assign(o.pos, { x: p.x + ux * 1.05, z: p.z + uz * 1.05 });
  }
  const [dx, dz] = [p.x - o.pos.x, p.z - o.pos.z];
  const d = Math.hypot(dx, dz);
  if (held && oi === (globalThis.__goes ?? 0) && d > 1.05) {
    o.pos.x += (dx / d) * Math.min(0.09, d - 1.05);
    o.pos.z += (dz / d) * Math.min(0.09, d - 1.05);
  }
  if (!oi && n % 15 === 0)
    console.error(w.t.toFixed(1), JSON.stringify(Object.keys(w.pull?.held ?? {})), JSON.stringify((globalThis.hauling?.() ?? []).map((m) => [m.id, m.oi, +m.out[0].toFixed(2), +m.both.toFixed(2), +m.off.toFixed(3)]))); // prettier-ignore
  return { yaw: Math.atan2(-dx, -dz), pitch: -0.12, interact: !held && n >= 66 && n % 20 < 4 };
});
