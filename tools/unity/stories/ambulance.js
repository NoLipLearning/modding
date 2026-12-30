/* global game */
// An ambulance into a wall at 58 km/h and slowly back again, the same every time, to film and measure Crumple.cs (docs/unity-port.md):
// --story=tools/unity/stories/ambulance.js, once as it is and once with --old-cars. With --film=<folder> it shows the dents, which
// must be the same. A film waits for every picture, so the freeze only shows with --speed=<file> instead: see its line LONGEST.
(() => {
  const host = () => game.test.app().host;
  let start = -1;
  let said = '';
  let hash = '';
  // How long the pictures around the crash took, by the clock on the wall (ms), and when the last one was.
  const took = [];
  let last = 0;
  let hitAt = 0;
  let from = -1;
  let told = false;
  // From where the picture is taken and what it looks at; what the officer holds is left out.
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(-84, 1.9, 45.88);
      this.lookAt(-76, 0.9, 48.4);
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
      // The patrol car becomes one: its own size, and drawn as one.
      Object.assign(car, { ambulance: true, half: { x: 1.06, z: 2.95 }, color: 0xeeeeea });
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
    const wall = Date.now();
    if (last && !told) took.push(wall - last);
    last = wall;
    if (car.dents && !said) {
      // (The picture that was just made is the one it was hit in.)
      hitAt = t;
      from = took.length - 1;
      return (said = `HIT at ${t.toFixed(2)} ${JSON.stringify(car.dents)}`);
    }
    if (said && !told && t > hitAt + 0.5) {
      told = true;
      const before = Math.max(...took.slice(0, from).slice(-60));
      return `LONGEST picture ${Math.max(...took.slice(from))} ms in the half second after the hit, ${before} ms before it`;
    }
    if (t > 6 && !hash) return `HASH ${(hash = game.hash())}`;
    return t > 6.2 ? 'done' : '';
  };
})();
