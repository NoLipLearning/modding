/* global game */
// A patrol car into a wall at 58 km/h and slowly back again, the same every time, to film and measure Cars.cs (docs/unity-port.md):
// --story=tools/unity/stories/crash.js --film=<folder>, once as it is and once with --old-cars. Seen from beside the wall.
(() => {
  const host = () => game.test.app().host;
  let start = -1;
  let said = '';
  let hash = '';
  // From where the picture is taken and what it looks at; what the officer holds is left out.
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(-82.5, 1.7, 45.88);
      this.lookAt(-76, 0.6, 47.38);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };
  let kicks = [];
  globalThis.story = (now) => {
    if (start < 0) {
      host().start({ shift: { length: 3600 }, seed: 2, driverMode: 'comply', twists: 'none', time: 'day' });
      start = now;
      game.keysAway();
      const s = game.test.app().host.extra.shift();
      s.nextOnViewAt = s.nextCallAt = 1e9;
      const car = host()
        .world()
        .cars.find((c) => c.police);
      Object.assign(car.pos, { x: -76.7, z: 62.78 });
      Object.assign(car, { yaw: -Math.PI, speed: 0, steer: 0, seats: car.seats.map(() => -1) });
      // Nobody drives: it rolls. In at 16 m/s, and from 3.4 s on back at 5 m/s.
      kicks = [[1, 16], ...Array.from({ length: 10 }, (_, i) => [3.4 + i * 0.2, i ? -5 : -4])];
      return '';
    }
    aside();
    const t = now - start;
    const car = host()
      .world()
      .cars.find((c) => c.police);
    while (kicks.length && t >= kicks[0][0]) car.speed = kicks.shift()[1];
    if (car.dents && !said) return (said = `HIT at ${t.toFixed(2)} ${JSON.stringify(car.dents)}`);
    if (t > 6 && !hash) return `HASH ${(hash = game.hash())}`;
    return t > 6.2 ? 'done' : '';
  };
})();
