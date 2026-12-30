/* global game, how */
// Somebody shoved, punched, limping or getting up, the same every time (docs/unity-port.md, "Weight").
// `how` goes in front of this file: { what: 'shove', 'punch', 'limp' or 'rise', call: another call }.
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const near = how.what === 'shove' || how.what === 'punch';
  let start = -1;
  let begun = -1;
  let mark = -1;
  globalThis.story = (now) => {
    if (start < 0) {
      host().start({
        mission: how.call ?? 'traffic-stop',
        seed: 2,
        driverMode: 'comply',
        twists: 'none',
        time: 'day',
      });
      start = now;
      game.keysAway();
      return '';
    }
    const t = now - start;
    const [o, d] = [w().officer, w().driver];
    if (near) o.weapon = 0;
    if (t < 3) {
      const [x, z] = near ? [0, -1.05] : [3, -4];
      Object.assign(d.pos, { x: o.pos.x + x, y: 0, z: o.pos.z + z });
      d.yaw = near ? 0 : 1.9;
      d.state = how.what === 'rise' ? 'struggling' : 'standing';
      d.compliance = near ? 60 : 0;
      d.t = 0;
      if (!near) d.intent = 'flee';
    } else if (begun < 0) {
      begun = now;
      if (how.what === 'limp') Object.assign(d, { sore: 'L', legHits: 0.5, state: 'flee', t: 0 });
      if (how.what === 'rise') Object.assign(d, { state: 'rising', t: 0 });
    }
    // Two of them, the second when he has just found his feet again.
    const go = begun >= 0 && [0, 2].some((s) => now - begun >= s && now - begun < s + 0.1);
    game.test.press({
      yaw: Math.atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z)),
      pitch: near ? -0.05 : -0.12,
      shove: how.what === 'shove' && go,
      fire: how.what === 'punch' && go,
    });
    if (begun >= 0 && now - begun > (how.what === 'limp' ? 5 : 4)) return 'done';
    const m = Math.floor(t * 4);
    if (m === mark) return '';
    mark = m;
    const off = game.test.weighed().map((x) => Math.hypot(x.out[0], x.out[1]).toFixed(2));
    return `${t.toFixed(2)} ${d.state} at ${d.pos.x.toFixed(2)} ${d.pos.z.toFixed(2)}, drawn this far from there: ${off.join(' ') || 'on the spot'}`;
  };
})();
