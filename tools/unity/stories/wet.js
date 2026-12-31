/* global game */
// Everything that sprays, tears and falls: pepper spray into a face and at a wall, powder, a shotgun close by (torn lumps), an ambulance that
// blows up beside a house, and rain, out in the road and under a roof. To film once as it is and once with --old-billows, and hold the
// two against each other (docs/unity-flecks.md).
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

  start({ mission: 'domestic-3b', seed: 5 });
  then(1, () => (([stand, him, spot] = [[6, 3.2], [5.3, 0.9], [5.3, 1.3, 0.9]]), press({ weapon: 3 }))); // prettier-ignore
  then(1.2, () => press({ weapon: 3, aim: true, fire: true }));
  then(0.05, () => ((him = null), press({ weapon: 3, aim: true })));
  take(0.12, 'spray-1');
  take(0.3, 'spray-2');
  take(0.8, 'spray-3');
  // Close to a wall: nothing of it may come out behind.
  then(1.5, () => ((spot = [7, 1.4, 0.05]), (stand = [6.6, 1.6]), press({ weapon: 3 })));
  then(1, () => press({ weapon: 3, aim: true, fire: true }));
  then(0.05, () => press({ weapon: 3, aim: true }));
  take(0.3, 'wall-1');
  take(0.7, 'wall-2');
  then(1.2, () => {
    w().officer.ext = { left: 5, held: true, next: 0 };
    stand = [6.4, 3.4];
    return press({ weapon: 0, fire: true });
  });
  take(0.4, 'powder-1');
  take(0.8, 'powder-2');
  then(0.1, () => press({ weapon: 0 }));
  take(0.8, 'powder-3');
  hash();

  start({ mission: 'domestic-3b', seed: 5 });
  then(1, () => {
    [stand, him, spot] = [[6, 3.2], [5.3, 0.9], [5.3, 1.1, 0.9]]; // prettier-ignore
    w().officer.longGun = { id: 'shotgun', mag: 8, spare: 8 };
    return press({ weapon: 4 });
  });
  then(1.6, () => press({ weapon: 4, aim: true, fire: true }));
  then(0.03, () => ((him = null), press({ weapon: 4, aim: true })));
  take(0.05, 'torn-1');
  take(0.15, 'torn-2');
  take(0.4, 'torn-3');
  take(2, 'torn-4');
  hash();

  start({ shift: { length: 3600 }, seed: 2, time: 'day' });
  then(1, () => {
    [stand, spot] = [[-76, 60], [-73, 2, 47]]; // prettier-ignore
    const s = host().extra.shift();
    s.nextOnViewAt = s.nextCallAt = 1e9;
    const like = w().cars.find((c) => c.police);
    const car = JSON.parse(JSON.stringify(like));
    Object.assign(car, {
      id: 'story',
      kind: 'ambulance',
      police: false,
      yaw: 0.4,
      speed: 0,
      seats: car.seats.map(() => -1),
    });
    Object.assign(car.pos, { x: -73, z: 47 });
    car.fuse = { at: w().t + 1, from: { x: 900, z: 900 }, call: -1, patient: 'nobody', say: 0 };
    w().cars.push(car);
    return press({ weapon: 0 });
  });
  take(1.2, 'boom-1');
  take(0.2, 'boom-2');
  take(0.6, 'boom-3');
  take(2, 'boom-4');
  take(5, 'boom-5');
  hash();

  start({ shift: { length: 3600 }, mods: ['rain'], seed: 2, time: 'night' });
  then(1.5, () => {
    const s = host().extra.shift();
    s.nextOnViewAt = s.nextCallAt = 1e9;
    [stand, spot] = [[-76, 56], [-76, 0.9, 46]]; // prettier-ignore
    return press({ weapon: 0 });
  });
  take(2, 'rain-1');
  take(0.1, 'rain-2');
  then(0.1, () => ((spot = [stand[0], 0, stand[1] - 1.6]), press()));
  take(0.6, 'rain-3');
  // Into the middle of the first room there is, looking out along it.
  then(0.1, () => {
    const { area: a } = w().level.interior.floors[0];
    const [x, z] = [(a.minX + a.maxX) / 2, (a.minZ + a.maxZ) / 2];
    [stand, spot] = [[x, z], [x + 3, 1.3, z + 3]]; // prettier-ignore
    return press();
  });
  take(1.5, 'rain-4');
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
