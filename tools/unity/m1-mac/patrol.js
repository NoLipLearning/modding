/* global game */
// Fourteen seconds at the wheel on the patrol map, no calls: for timing. --story=<this> --speed=<report> [--m1=cpu]
(() => {
  const host = () => game.test.app().host;
  const look = (yaw, pitch = -0.05) => ({ yaw, pitch });
  const at = [
    [0.2, () => {
      host().start({ shift: { length: 600 }, seed: 11, driverMode: 'comply', twists: 'none', firstShift: false, time: 'day' });
      host().extra.shift().nextOnViewAt = host().extra.shift().nextCallAt = 1e9;
    }],
    [1.3, () => {
      const o = host().world().officer;
      [o.pos.x, o.pos.z] = [4.45, -93.15];
      game.test.press({ ...look(Math.PI), interact: true });
    }],
    [1.5, () => game.test.press(look(Math.PI))],
    [2, () => game.test.press({ ...look(Math.PI), move: { x: 0, z: 1 } })],
    [6, () => game.test.press({ ...look(Math.PI), move: { x: 0, z: 0 } })],
    [15, () => 'done'],
  ];
  let from;
  globalThis.story = (t) => {
    from ??= t;
    if (at.length && t - from >= at[0][0]) return at.shift()[1]() === 'done' ? 'done' : '';
    return '';
  };
})();
