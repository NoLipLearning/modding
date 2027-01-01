/* global game */
// The police dog, the same every time: he comes, sniffs round the car, is petted, then is shot at and falls or limps off.
(() => {
  const host = () => game.test.app().host, w = () => host().world();
  let t0;
  globalThis.story = (now) => {
    if (t0 === undefined) {
      t0 = now;
      host().start({ mission: 'traffic-stop', seed: 3, driverMode: 'comply', twists: 'none', time: 'day' });
      w().opts.k9 = true;
      game.keysAway();
      return '';
    }
    const t = now - t0, k = w().k9, o = w().officer;
    if (!k) return t > 5 ? 'NO DOG' : '';
    const d = k.dog.pos;
    o.hp = 100;
    if (t > 3) {
      // Two and a half metres from him, always on the road's side.
      Object.assign(o.pos, { x: d.x + 1.9, z: d.z + 1.2 });
    }
    const [dx, dz] = [d.x - o.pos.x, d.z - o.pos.z];
    const shoot = t > 26;
    game.test.press({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(0.35 - 1.38, Math.hypot(dx, dz)), weapon: shoot ? 1 : 0, aim: shoot, fire: t > 28 && t < 31 && (t % 0.6) < 0.05 });
    return t > 38 ? 'done' : '';
  };
})();
