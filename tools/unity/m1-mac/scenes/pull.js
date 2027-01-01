/* global game, how */
// Two officers each pull a man out of the bar fight (after tools/unity/grip/scenes/pull.js). `how.eye`: whose bodycam; `how.goes`: who walks off with his.
(() => {
  const app = () => game.test.app(), w = () => app().host.world();
  const crewOf = () => { const h = app().host; const c = globalThis.__ci?.crew ?? h.crew ?? h.extra?.crew; if (!c) throw new Error("no crew: " + Object.keys(h) + " | " + Object.keys(h.extra ?? {})); return c; };
  const ids = ['driver', 'fisherman'];
  const pos = (id) => (id === 'driver' ? w().driver.pos : w().civilians.find((c) => c.id === id).pos);
  let t0, n = 0, on = false;
  globalThis.story = (now) => {
    if (t0 === undefined) {
      t0 = now;
      app().host.start({ mission: 'bar-fight', seed: 12, driverMode: 'comply', twists: 'none', officers: ['Sam'] });
      game.keysAway();
      return '';
    }
    if (!w() || now - t0 < 1) return '';
    if (!on) {
      on = true;
      crewOf()((_w, oi) => {
        if (!oi) n++;
        const o = w().officers[oi], mid = pos('otherMan'), p = pos(ids[oi]);
        const held = w().pull?.held?.[ids[oi]];
        o.weapon = 0;
        if (n < 60) {
          const [x, z] = [p.x - mid.x, p.z - mid.z], l = Math.hypot(x, z);
          const [ux, uz] = l > 0.3 ? [x / l, z / l] : [0.64, 0.77];
          Object.assign(o.pos, { x: p.x + ux * 1.05, z: p.z + uz * 1.05 });
        }
        const [dx, dz] = [p.x - o.pos.x, p.z - o.pos.z], d = Math.hypot(dx, dz);
        if (held && oi === how.goes && d > 1.05) {
          o.pos.x += (dx / d) * Math.min(0.09, d - 1.05);
          o.pos.z += (dz / d) * Math.min(0.09, d - 1.05);
        }
        const q = how.watch && oi === 0 ? w().officers[1].pos : p;
        return { yaw: Math.atan2(-(q.x - o.pos.x), -(q.z - o.pos.z)), pitch: -0.12, interact: !held && n >= 66 && n % 20 < 4 };
      });
    }
    return n > 210 ? 'done' : '';
  };
})();
