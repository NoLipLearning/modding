/* global ci, console */
// Unfinished: two officers each go for a man in the bar fight, for film.mjs (--partner --js). The grab does not take yet: w.pull stays empty.
let n = 0;
const ids = globalThis.__men ?? ['driver', 'fisherman'];
const pos = (w, id) => (id === 'driver' ? w.driver.pos : w.civilians.find((c) => c.id === id).pos);
ci.crew((w) => {
  n++;
  const out = [];
  const mid = pos(w, 'otherMan');
  for (const oi of [0, 1]) {
    const o = w.officers[oi];
    const id = ids[oi];
    const h = w.pull?.held?.[id];
    const p = pos(w, id);
    o.weapon = 0;
    let it = false;
    if (!h && n < 200) {
      const a = oi ? -0.5 : 0.7;
      const dx = p.x - mid.x,
        dz = p.z - mid.z,
        l = Math.hypot(dx, dz) || 1;
      const ux = l > 0.3 ? dx / l : Math.sin(a),
        uz = l > 0.3 ? dz / l : Math.cos(a);
      if (n < 60) Object.assign(o.pos, { x: p.x + ux * 1.1, z: p.z + uz * 1.1 });
      it = n >= 66 + oi * 24 && n % 20 < 4;
    }
    const yaw = Math.atan2(-(p.x - o.pos.x), -(p.z - o.pos.z));
    o.yaw = yaw;
    out.push({ yaw, pitch: -0.08, interact: it });
  }
  if (n % 30 === 0)
    console.error(
      n,
      w.t.toFixed(1),
      JSON.stringify(w.officers.map((o) => [o.ai ?? 0, o.away ?? 0])),
      JSON.stringify(w.officers.map((o) => [o.pos.x.toFixed(2), o.pos.z.toFixed(2)])),
      JSON.stringify(
        Object.entries(w.pull?.held ?? {}).map(([k, h]) => [
          k,
          h.oi,
          h.back,
          pos(w, k).x.toFixed(2),
          pos(w, k).z.toFixed(2),
          h.at.x.toFixed(2),
          h.at.z.toFixed(2),
        ]),
      ),
      w.driver.brawl,
      !!w.incident.crew?.pull,
      !!w.horde,
      w.officers.map((o) => o.alive),
      w.driver.state,
      JSON.stringify(ids.map((i) => [pos(w, i).x.toFixed(2), pos(w, i).z.toFixed(2)])),
      w.pull,
      w.events
        .slice(-4)
        .map((e) => e.type)
        .join(),
    );
  return out;
});
