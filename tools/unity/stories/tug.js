/* global game, how */
// He grabs the officer's gun and both haul on it, or somebody ducks from shots, the same every time (docs/unity-port.md, "Hands"
// and "Weight"). `how` goes in front of this file: { what: 'gun', 'taser' or 'bang', win: does the officer fight for it (yes) }.
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const bang = how.what === 'bang';
  const tool = how.what === 'taser' ? 2 : 1;
  let start = -1;
  let begun = -1;
  let mark = -1;
  let hash = false;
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
    o.weapon = tool;
    if (t < 3) {
      Object.assign(d.pos, { x: o.pos.x + (bang ? 1.6 : 0), y: 0, z: o.pos.z - (bang ? 2.6 : 0.95) });
      Object.assign(d, { state: 'standing', yaw: 0, t: 0, gunOut: false, knifeOut: false });
      if (bang) d.compliance = 60;
      else Object.assign(d, { compliance: 5, intent: 'fight' });
    } else if (begun < 0) {
      begun = now;
      if (!bang) {
        w().grab = { phase: 'tell', at: w().t, bar: 0.6, tool, oi: 0, held: false, len: 0.6 };
        w().events.push({ t: w().t, type: 'grab', phase: 'tell' });
      }
    }
    const since = begun < 0 ? -1 : now - begun;
    game.test.press({
      yaw: bang ? -0.15 : Math.atan2(-(d.pos.x - o.pos.x), -(d.pos.z - o.pos.z)),
      pitch: bang ? 0.2 : -0.1,
      // One shot, and three close together: he gets used to it.
      fire: bang && [0, 2, 2.4, 2.8].some((s) => since >= s && since < s + 0.1),
      interact: how.win !== false && w().grab?.phase === 'struggle' && now % 0.26 < 0.1,
    });
    if (since > 5) {
      hash = !hash;
      return hash ? `HASH ${game.hash()}` : 'done';
    }
    const m = Math.floor(t * 4);
    if (m === mark) return '';
    mark = m;
    const g = game.test.tugged();
    const duck = game.test.weighed().map((x) => x.out[2].toFixed(2));
    const off = g
      ? `his wrists ${g.off.map((x) => x.toFixed(2)).join(' and ')} m off the gun`
      : 'nobody on the gun';
    return `${t.toFixed(2)} ${d.state}, ${w().grab?.phase ?? 'no grab'} ${w().grab?.bar?.toFixed(2) ?? ''}, ${off}; sunk ${duck.join(' ') || 'nobody'}`;
  };
})();
