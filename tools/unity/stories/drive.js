/* global game */
// A drive through town at night with the lights on, for a film: --story=tools/unity/stories/drive.js --moving=1 --film=<folder>
(() => {
  const host = () => game.test.app().host;
  const car = () => host().world().cars[0];
  let t0 = null;
  let step = 0;
  const at = [];
  const when = (t, f) => at.push([t, f]);
  const drive = (z, x = 0) => game.test.press({ yaw: Math.PI, pitch: -0.05, move: { x, z } });
  when(0, () => {
    host().start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', twists: 'none', firstShift: false, time: 'night' });
    const s = host().extra.shift();
    s.nextOnViewAt = 1e9;
    s.nextCallAt = s.t + 5;
    game.test.hands.key('Tab', true);
  });
  when(0.1, () => game.test.hands.key('Tab', false));
  when(1, () => {
    const o = host().world().officer;
    [o.pos.x, o.pos.z] = [4.45, -93.15];
    game.test.press({ yaw: Math.PI, pitch: -0.05, interact: true });
  });
  when(1.1, () => game.test.press({ yaw: Math.PI, pitch: -0.05, flashlightToggle: true }));
  when(1.2, () => drive(0));
  when(2, () => drive(1));
  when(6.5, () => game.test.hands.key('KeyY', true));
  when(6.7, () => game.test.hands.key('KeyY', false));
  when(11, () => drive(-1));
  when(14, () => JSON.stringify(car().pos));
  globalThis.story = (now) => {
    t0 ??= now;
    if (step >= at.length) return now - t0 > 14.5 ? 'done' : '';
    if (now - t0 < at[step][0]) return '';
    return String(at[step++][1]() ?? '');
  };
})();
