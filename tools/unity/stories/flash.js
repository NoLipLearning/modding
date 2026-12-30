/* global game */
// The flame out of a gun: the officer's pistol, shotgun and rifle at night, through the officer's own camera, then a
// suspect who shoots back. To film once as it is and once with --old-flash, and hold the two against each other (docs/unity-port.md).
(() => {
  const host = () => game.test.app().host;
  const w = () => host().world();
  const steps = [];
  const then = (s, f, until) => steps.push({ s, f, until });
  const take = (s, name) => then(s, () => `take ${name}`);
  let [stand, spot] = [null, null];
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
  const shots = (by) => w().events.filter((e) => e.type === 'shot' && e.by === by).length;
  let before = 0;

  /** The picture is taken from here instead (Unity only: the browser runner cannot reach the camera). */
  let cam = null;
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      if (!cam) return own.call(this, force);
      const [x, y, z, tx, ty, tz] = cam();
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(x, y, z);
      this.lookAt(tx, ty, tz);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
    };
  };

  then(
    0.2,
    () => (host().start({ mission: 'traffic-stop', seed: 7, driverMode: 'comply', twists: 'none' }), ''),
  );
  then(1, () => (([stand, spot] = [[3, -9], [6, 1.3, 0]]), press())); // prettier-ignore
  const fire = (name, weapon, id) => {
    then(0.2, () => {
      if (id) w().officer.longGun = { id, mag: 8, spare: 8 };
      return press({ weapon });
    });
    then(1.6, () => press({ weapon, aim: true }));
    for (let i = 1; i <= 3; i++) {
      then(1, () => ((before = shots('officer')), press({ weapon, aim: true, fire: true })));
      // The picture right after the shot.
      then(
        0,
        () => (press({ weapon, aim: true }), `take ${name}-${i}`),
        () => shots('officer') > before,
      );
    }
  };
  fire('flash-pistol', 1);
  fire('flash-shotgun', 4, 'shotgun');
  fire('flash-rifle', 4, 'rifle');
  then(0.2, () => `HASH ${game.hash?.() ?? ''}`);

  then(
    0.2,
    () => (
      (stand = null),
      host().start({ mission: 'traffic-stop', seed: 3, driverMode: 'fight', twists: 'none' }),
      ''
    ),
  );
  then(1, () => {
    [stand, spot] = [[2, 0], [-3.15, 1.2, 7.45]]; // prettier-ignore
    // From his side, two metres off.
    cam = () => {
      const { pos, yaw } = w().driver;
      return [pos.x - Math.cos(yaw) * 2, 1.4, pos.z + Math.sin(yaw) * 2, pos.x + Math.sin(yaw) * 0.6, 1.1, pos.z + Math.cos(yaw) * 0.6]; // prettier-ignore
    };
    return (aside(), press({}));
  });
  // He is told to step out; half a minute later he has had enough of it.
  then(1, () => press({ command: 'out' }));
  then(0.3, () => press({}));
  for (let i = 1; i <= 3; i++)
    then(
      0,
      () => ((before = shots('driver')), `take flash-suspect-${i}`),
      () => shots('driver') > before,
    );
  take(0.5, 'flash-suspect-after');
  then(0.2, () => `HASH ${game.hash?.() ?? ''}`);
  then(0.2, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (stand && spot) press();
    if (n >= steps.length) return 'done';
    const { s, f, until } = steps[n];
    // A shot that never comes must not hold up the film.
    if (now - at < s || (until && !until() && now - at < 60)) return '';
    at = now;
    n++;
    return f() ?? '';
  };
})();
