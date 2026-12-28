/* global game, how */
// Somebody being handcuffed, the same every time, to film and measure it (docs/unity-port.md, "Hands").
// `how` goes in front of this file: { rule: is he turned round for it (WorldOpts.handsOn), how: 'kneeling', 'prone' or
// 'struggling', temper: how willing he is (0 to 100), torn: he rips himself loose half way (from kneeling unless told), call: another call }.
(() => {
  how.how ??= 'kneeling';
  const host = () => game.test.app().host;
  const w = () => host().world();
  let start = -1;
  let begun = false;
  let done = 0;
  let mark = -1;
  let furthest = 0;
  const put = () => {
    const [o, d] = [w().officer, w().driver];
    // Out on the road, with nothing in the way.
    Object.assign(o.pos, { x: how.from?.[0] ?? o.pos.x, z: how.from?.[1] ?? o.pos.z });
    Object.assign(d.pos, { x: o.pos.x, y: 0, z: o.pos.z - 1.15 });
    d.yaw = how.how === 'kneeling' ? 0 : 1.2;
    d.state = how.how;
    d.stayKneel = true;
    d.compliance = how.temper ?? 90;
    d.t = 0;
  };
  globalThis.story = (now) => {
    if (start < 0) {
      host().start({
        mission: how.call ?? 'traffic-stop',
        seed: 2,
        driverMode: 'comply',
        twists: how.torn ? ['pullAway'] : 'none',
        time: 'day',
      });
      if (how.rule) w().opts.handsOn = true;
      start = now;
      game.keysAway();
      return '';
    }
    const t = now - start;
    const [o, d] = [w().officer, w().driver];
    if (t < 3) {
      put();
      game.test.press({ yaw: 0, pitch: -0.45 });
      return '';
    }
    begun ||= o.cuffProg > 0;
    game.test.press({ yaw: 0, pitch: -0.45, interact: !done });
    if (begun && !done && !o.cuffProg) done = now;
    for (const g of game.test.held()) {
      // How far a closed hand is from the arm it holds (m): must stay 0.
      const f = g.out;
      for (let i = 0; i < 2; i++) {
        if (f[21 + i] < 1 || g.over) continue;
        const on = (k) => f[i * 6 + 3 + k] + (f[i * 6 + k] - f[i * 6 + 3 + k]) * 0.32 - f[15 + i * 3 + k];
        furthest = Math.max(furthest, Math.hypot(on(0), on(1), on(2)));
      }
    }
    if (done && now - done > 2) return 'done';
    const m = Math.floor(t * 4);
    if (m === mark) return t > 14 ? 'done' : '';
    mark = m;
    return `${t.toFixed(2)} ${d.state} cuffs ${o.cuffProg.toFixed(2)} hand off the arm at most ${furthest.toFixed(4)} m`;
  };
})();
