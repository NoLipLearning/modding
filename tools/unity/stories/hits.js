/* global game */
// Bullets into things, the same every time: a wall and a stove in the apartment, then the door of the car on the road and the window of
// the officer's own cruiser. To film once as it is and once with --old-flecks, and hold the two against each other (docs/unity-port.md).
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const steps = [];
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  let [stand, spot] = [null, null];
  let held = {};
  const press = (more = held) => {
    held = more;
    const o = w().officer;
    Object.assign(o.pos, { x: stand[0], z: stand[1] });
    o.hp = 100;
    const [dx, dz] = [spot[0] - stand[0], spot[2] - stand[1]];
    game.test.press({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(spot[1] - 1.38, Math.hypot(dx, dz)), weapon: 1, ...more }); // prettier-ignore
    return '';
  };
  /** Looks there, shoots `n` times, and has a picture taken just after, a moment later and when everything lies still. */
  const shoot = (name, at, n = 1) => {
    then(0, () => ((spot = at()), press()));
    then(0.9, () => press({ aim: true }));
    for (let i = 0; i < n; i++) {
      then(0.35, () => press({ aim: true, fire: true }));
      then(0.05, () => press({ aim: true }));
    }
    take(0.02, `${name}-1`);
    take(0.25, `${name}-2`);
    then(1.6, () => ((spot = [spot[0], 0.2, spot[2]]), press({})));
    take(0.8, `${name}-3`);
  };
  const away = () => {
    for (const p of [w().driver, ...w().civilians])
      if (p) Object.assign(p.pos, { x: 3 + stand[0], z: 6 + stand[1] });
  };

  then(
    0.2,
    () => (host().start({ mission: 'domestic-3b', seed: 5, driverMode: 'comply', twists: 'none' }), ''),
  );
  then(1, () => ((stand = [6.4, 3.4]), away(), ''));
  shoot('1-wall', () => [5.3, 1.5, 0.05]);
  shoot('2-stove', () => [8, 0.6, 0.6]);
  then(
    0.2,
    () => (host().start({ mission: 'traffic-stop', seed: 7, driverMode: 'comply', twists: 'none' }), ''),
  );
  // Beside his car, where the rounds go past him.
  then(1, () => ((stand = [-1.3, 6.4]), ''));
  shoot('3-door', () => [-3.7, 0.7, 6.3]);
  // His own cruiser, for the window.
  then(0, () => ((stand = [-1.6, -3.4]), ''));
  // His own cruiser, for the window.
  then(0, () => ((stand = [-1.6, -3.4]), ''));
  shoot('4-glass', () => [-3.6, 1.25, -3.4], 3);
  then(0.2, () => `HASH ${game.hash?.() ?? ''}`);
  then(0.2, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (stand && spot) press();
    if (n >= steps.length) return 'done';
    if (now - at < steps[n].s) return '';
    at = now;
    return steps[n++].f() ?? '';
  };
})();
