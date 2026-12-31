/* global game */
// The patrol car's wheels on Main Street: a hard stop (rubber on the road), up a kerb at an angle, and two flat tyres until
// the bare rims spark. The same every time, to film Wheels.cs (docs/unity-port.md):
// --story=tools/unity/stories/wheels.js --film=<folder>, once as it is and once with --old-cars.
(() => {
  const host = () => game.test.app().host;
  const mine = () => host().world().cars.find((c) => c.police); // prettier-ignore
  const FIRST = 1; // the town and the car get a second to stand still
  // Where it starts, how fast it goes, and where it is seen from: left of the car, ahead, up; `still`: from that spot.
  const turns = [
    { name: 'stop', long: 4, at: [2, 50, Math.PI], speed: (t) => (t < 0.8 ? 18 : Math.max(0, 18 - 14 * (t - 0.8))), from: [-4, -6, 3.4], to: [0, 2, 0.2], still: [2, 25] }, // prettier-ignore
    { name: 'kerb', long: 3.5, at: [2.5, 52, Math.PI - 0.3], speed: (t) => (t < 1.9 ? 9 : 0), from: [3.6, 1.2, 1.1], to: [0, 0.8, 0.5] }, // prettier-ignore
    { name: 'flat', long: 7, at: [2, 55, Math.PI], speed: (t) => (t < 6 ? 8 : 0), flats: 5, from: [2.6, 0.2, 0.6], to: [0.8, 1.2, 0.3] }, // prettier-ignore
  ];
  let start = -1;
  let turn = -1;
  let begun = 0;
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      const now = turns[Math.min(turns.length - 1, Math.max(0, turn))];
      const car = mine();
      const [x, z] = now.still ?? [car.pos.x, car.pos.z];
      const [s, k] = [Math.sin(now.at[2]), Math.cos(now.at[2])];
      const spot = ([left, ahead, up]) => [x + s * ahead + k * left, up, z + k * ahead - s * left];
      this.position.set(...spot(now.from));
      this.lookAt(...spot(now.to));
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const child of this.children) child.visible = false;
    };
  };
  globalThis.story = (now) => {
    if (start < 0) {
      host().start({ shift: { length: 3600 }, seed: 2, driverMode: 'comply', twists: 'none', time: 'day' });
      start = now;
      game.keysAway();
      const s = host().extra.shift();
      s.nextOnViewAt = s.nextCallAt = 1e9;
      return '';
    }
    aside();
    if (now - start < FIRST) return '';
    const car = mine();
    if (turn >= turns.length) return 'done';
    if (turn < 0 || now - begun >= turns[turn].long) {
      if (++turn >= turns.length) return `HASH ${game.hash()}`;
      begun = now;
      // Only this car on the street, so nothing is in its way.
      const cars = host().world().cars;
      for (const c of [...cars]) if (c !== car) cars.splice(cars.indexOf(c), 1);
      host().world().traffic = undefined;
      const [x, z, yaw] = turns[turn].at;
      delete car.flats;
      if (turns[turn].flats) car.flats = turns[turn].flats;
      Object.assign(car.pos, { x, z });
      Object.assign(car, { yaw, steer: 0, seats: car.seats.map(() => -1) });
    }
    car.speed = turns[turn].speed(now - begun);
    return begun === now ? `TURN ${turns[turn].name}` : '';
  };
})();
