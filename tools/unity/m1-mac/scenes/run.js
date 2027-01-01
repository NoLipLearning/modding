/* global game */
// Somebody at a run, the same every time (after tools/unity/grip/scenes/run.js): straight, round a bend, right back on himself, stopping dead.
(() => {
  const w = () => game.test.app().host.world();
  let t0, at = null, last = -1;
  globalThis.story = (now) => {
    if (t0 === undefined) {
      t0 = now;
      game.test.app().host.start({ mission: 'traffic-stop', seed: 2, driverMode: 'comply', twists: 'none', time: 'day' });
      game.keysAway();
      return '';
    }
    if (!w()) return '';
    const o = w().officer, d = w().driver;
    const t = now - t0 - 3;
    at ??= { x: o.pos.x + 7, z: o.pos.z + 6, yaw: Math.PI, v: 0 };
    o.weapon = 0;
    if (now - last > 1e-4 && t > 0) {
      const want = t < 1 || t > 6.4 ? 0 : 4.6;
      at.v += Math.max(-1.2, Math.min(0.35, want - at.v));
      if (t > 2 && t < 4.05) at.yaw += at.v / 2 / 30;
      if (Math.abs(t - 5) < 0.017) at.yaw += Math.PI;
      at.x += (Math.sin(at.yaw) * at.v) / 30;
      at.z += (Math.cos(at.yaw) * at.v) / 30;
      last = now;
    }
    Object.assign(d, { state: 'standing', compliance: 60, t: 0, yaw: at.yaw });
    Object.assign(d.pos, { x: at.x, y: 0, z: at.z });
    game.test.press({ yaw: Math.atan2(-(at.x - o.pos.x), -(at.z - o.pos.z)), pitch: -0.1 });
    return t > 8 ? 'done' : '';
  };
})();
