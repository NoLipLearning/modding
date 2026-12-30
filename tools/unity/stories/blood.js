/* global game */
// One round into a man with his back to a wall, the same every time: the burst, the drops in the air, and the marks where they come down.
// To film once as it is and once with --old-flecks, and hold the two against each other (docs/unity-port.md).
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
  /** He stands with his back to the wall and looks at the officer, until the first round. */
  let him = null;
  const pose = () => {
    const d = w().driver;
    for (const c of w().civilians) Object.assign(c.pos, { x: 12, z: 7 });
    if (him) Object.assign(d.pos, { x: him[0], z: him[1] });
    if (him) d.yaw = Math.atan2(stand[0] - him[0], stand[1] - him[1]);
  };

  const cam = [3.5, 1.35, 2.1, 5.2, 0.85, 0.4];
  // From the side: the picture is taken from `cam` (from, to), and what the officer holds is left out.
  // (Only in Unity: the browser runner cannot reach the camera and shows it through his eyes.)
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const [x, y, z, tx, ty, tz] = cam;
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(x, y, z);
      this.lookAt(tx, ty, tz);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };

  then(
    0.2,
    () => (host().start({ mission: 'domestic-3b', seed: 5, driverMode: 'comply', twists: 'none' }), ''),
  );
  then(1, () => (([stand, him, spot] = [[6, 3.2], [5.3, 0.9], [5.3, 1.1, 0.9]]), press())); // prettier-ignore
  then(1.2, () => press({ aim: true }));
  take(0.1, 'blood-0');
  then(0.3, () => press({ aim: true, fire: true }));
  then(0.03, () => ((him = null), press({ aim: true })));
  take(0.02, 'blood-1');
  take(0.1, 'blood-2');
  take(0.15, 'blood-3');
  // The wall behind him and the floor, when everything has come down.
  take(1, 'blood-4');
  then(1.5, () => ((spot = [5.3, 0.3, 0.5]), press({})));
  take(0.8, 'blood-5');
  then(0.2, () => `HASH ${game.hash?.() ?? ''}`);
  then(0.2, () => 'done');

  let at = null;
  let n = 0;
  globalThis.story = (now) => {
    at ??= now;
    if (stand && spot) {
      aside();
      pose();
      press();
    }
    if (n >= steps.length) return 'done';
    if (now - at < steps[n].s) return '';
    at = now;
    return steps[n++].f() ?? '';
  };
})();
