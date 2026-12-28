/* global game */
// A big fire and the crew that puts it out, the same every time: smoke, flames, the hoses, steam. Then a fire in a room, where the smoke has
// a ceiling over it. To film once as it is and once with --old-billows, and hold the two against each other (docs/unity-port.md).
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const steps = [];
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  let [stand, spot] = [null, null];
  const press = () => {
    const o = w().officer;
    Object.assign(o.pos, { x: stand[0], z: stand[1] });
    o.hp = 100;
    const [dx, dz] = [spot[0] - stand[0], spot[2] - stand[1]];
    game.test.press({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(spot[1] - 1.38, Math.hypot(dx, dz)) });
    return '';
  };
  // As `lightFire` in packages/sim/src/fires.ts does it. The game's own test hook may not change the world, a film script may.
  const light = (x, z, size) => {
    const { fires = (w().fires = []), events, t } = w();
    fires.push({ x, y: 0, z, size, cause: 'bin', id: 1000 + fires.length, heat: 0.15, steam: 0, litAt: t });
    events.push({ t, type: 'fire', phase: 'lit', at: { x, y: 0, z }, cause: 'bin' });
    return '';
  };

  then(
    0.2,
    () => (host().start({ mission: 'traffic-stop', seed: 7, driverMode: 'comply', twists: 'none' }), ''),
  );
  then(1, () => (([stand, spot] = [[3, -9], [6, 1.6, 0]]), press(), light(6, 0, 1.4))); // prettier-ignore
  take(1, 'fire-1');
  take(5, 'fire-2');
  // The engine has come and the water is on it.
  take(16, 'fire-3');
  take(3, 'fire-4');
  take(5, 'fire-5');
  then(0.2, () => `HASH ${game.hash?.() ?? ''}`);
  then(
    0.2,
    () => (
      (stand = null),
      host().start({ mission: 'domestic-3b', seed: 5, driverMode: 'comply', twists: 'none' }),
      ''
    ),
  );
  then(1, () => (([stand, spot] = [[6.6, 3.6], [5, 1.5, 1.2]]), press(), light(5, 1.2, 0.7))); // prettier-ignore
  take(1.5, 'fire-6');
  take(3, 'fire-7');
  take(3, 'fire-8');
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
