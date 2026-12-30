/* global game */
// A patrol car stands across the way of another, which drives into its door at 47 km/h and backs off; then the patrol car pulls
// away and brakes: the door swings, hubcaps come off. The same every time, to film and measure Cars.cs (docs/unity-port.md):
// --story=tools/unity/stories/ram.js --film=<folder>, once as it is and once with --old-cars. Seen from beside the door.
(() => {
  const host = () => game.test.app().host;
  const world = () => host().world();
  const mine = () => world().cars.find((c) => c.police);
  let start = -1;
  let said = '';
  let hash = '';
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      const { x, z } = mine().pos;
      this.position.set(x + 3.4, 1.9, z + 4.4);
      this.lookAt(x, 0.7, z);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };
  globalThis.story = (now) => {
    if (start < 0) {
      host().start({ shift: { length: 3600 }, seed: 2, driverMode: 'comply', twists: 'none', time: 'day' });
      start = now;
      game.keysAway();
      const s = host().extra.shift();
      s.nextOnViewAt = s.nextCallAt = 1e9;
      const car = mine();
      Object.assign(car.pos, { x: -76.7, z: 51.7 });
      Object.assign(car, { yaw: Math.PI / 2, speed: 0, steer: 0, seats: car.seats.map(() => -1) });
      const other = JSON.parse(JSON.stringify(car));
      Object.assign(other, { id: 'ram', police: false, color: 0xb03a2e, plate: 'HC-7', yaw: -Math.PI });
      Object.assign(other.pos, { x: -76.4, z: 61.7 });
      world().cars.push(other);
      return '';
    }
    aside();
    const t = now - start;
    const car = mine();
    const other = world().cars.find((c) => c.id === 'ram');
    // Nobody drives either of them.
    if (t < 1) other.speed = 0;
    else if (!car.dents && t < 2.4) other.speed = 13;
    else if (t > 2.4) other.speed = t < 3.1 ? -5 : 0;
    if (t > 3.3) car.speed = t < 5 ? Math.min(10, (t - 3.3) * 7) : Math.max(0, 10 - (t - 5) * 13);
    if (car.dents && !said) return (said = `HIT at ${t.toFixed(2)} ${JSON.stringify(car.dents)}`);
    if (t > 7.5 && !hash) return `HASH ${(hash = game.hash())}`;
    return t > 7.7 ? 'done' : '';
  };
})();
