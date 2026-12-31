/* global game */
// What hits and fire leave behind: a shotgun's streaks, dents, blood on the lens, water that runs along the ground, burning ground and foam. To film
// once as it is and once with --old-water --old-hits --old-fireFX, and hold the two against each other (docs/unity-flecks.md).
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const steps = [];
  const then = (s, f) => steps.push({ s, f });
  const take = (s, name) => then(s, () => `take ${name}`);
  let [stand, spot, him] = [null, null, null];
  let held = {};
  const press = (more = held) => {
    held = more;
    const o = w().officer;
    Object.assign(o.pos, { x: stand[0], z: stand[1] });
    o.hp = 100;
    const [dx, dz] = [spot[0] - stand[0], spot[2] - stand[1]];
    game.test.press({ yaw: Math.atan2(-dx, -dz), pitch: Math.atan2(spot[1] - 1.38, Math.hypot(dx, dz)), ...more }); // prettier-ignore
    return '';
  };
  const pose = () => {
    if (!him) return;
    const d = w().driver;
    for (const c of w().civilians) Object.assign(c.pos, { x: 12, z: 7 });
    Object.assign(d.pos, { x: him[0], z: him[1] });
    d.yaw = Math.atan2(stand[0] - him[0], stand[1] - him[1]);
  };
  const start = (o) => then(0.2, () => (([stand, him] = [null, null]), host().start({ driverMode: 'comply', twists: 'none', ...o }), '')); // prettier-ignore
  const hash = () => then(0.2, () => `HASH ${game.hash?.() ?? ''}`);

  /** As `lightFire` in packages/sim/src/fires.ts does it. */
  const light = (x, z, size) => {
    const { fires = (w().fires = []), events, t } = w();
    fires.push({ x, y: 0, z, size, cause: 'bin', id: 1000 + fires.length, heat: 0.15, steam: 0, litAt: t });
    events.push({ t, type: 'fire', phase: 'lit', at: { x, y: 0, z }, cause: 'bin' });
  };

  // The shotgun: streaks past him and into his car, and blood on the lens from close by.
  start({ mission: 'traffic-stop', seed: 7 });
  then(1, () => {
    [stand, him, spot] = [[-1.3, 9.5], [-2.6, 6.6], [-3.3, 1.1, 5]]; // prettier-ignore
    w().officer.longGun = { id: 'shotgun', mag: 8, spare: 8 };
    return press({ weapon: 4 });
  });
  for (let i = 1; i <= 3; i++) {
    then(1.4, () => press({ weapon: 4, aim: true, fire: true }));
    then(0.03, () => press({ weapon: 4, aim: true }));
    take(0.02, `streaks-${i}`);
    take(0.5, `after-${i}`);
  }
  // A fresh start: he has to be standing.
  start({ mission: 'traffic-stop', seed: 7 });
  then(1, () => {
    [stand, him, spot] = [[-1, 9.6], [-1.7, 9], [-1.7, 1.35, 9]]; // prettier-ignore
    w().officer.longGun = { id: 'shotgun', mag: 8, spare: 8 };
    return press({ weapon: 4 });
  });
  then(1.6, () => press({ weapon: 4, aim: true, fire: true }));
  then(0.03, () => ((him = null), press({ weapon: 4, aim: true })));
  take(0.1, 'lens-1');
  take(1.5, 'lens-2');
  hash();

  // A big fire: the hoses, the water that runs off, burning ground, then foam, tyres and the blanket put there by hand.
  start({ mission: 'traffic-stop', seed: 7 });
  then(1, () => (([stand, spot] = [[3, -9], [6, 0.8, 0]]), light(6, 0, 1.4), press({ weapon: 0 }))); // prettier-ignore
  take(6, 'fire-1');
  take(17, 'fire-2');
  then(0.1, () => ((spot = [5, 0, -4]), press()));
  take(2, 'water-1');
  take(4, 'water-2');
  then(0.1, () => {
    spot = [6, 0.6, 0];
    const f = w().fireWays;
    if (!f) return 'no fire ways';
    for (let i = 0; i < 24; i++) f.foam.push({ x: 4 + (i % 6) * 0.7, z: -3 + Math.floor(i / 6) * 0.7, r: 0.3 + (i % 5) * 0.1, at: w().t }); // prettier-ignore
    return press();
  });
  take(0.6, 'foam-1');
  take(2, 'foam-2');
  hash();
  then(0.2, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (stand && spot) {
      pose();
      press();
    }
    if (n >= steps.length) return 'done';
    if (now - at < steps[n].s) return '';
    at = now;
    return steps[n++].f() ?? '';
  };
})();
