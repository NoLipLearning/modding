/* global game */
// Lamps, windscreen and brake lights on Main Street: a patrol car hit twice in front, then braking and hit behind, and an
// ambulance the same. The same every time, to film Lamps.cs (docs/unity-port.md):
// --story=tools/unity/stories/lamps.js --film=<folder>, once as it is and once with --old-cars.
(() => {
  const host = () => game.test.app().host;
  const mine = () => host().world().cars.find((c) => c.police); // prettier-ignore
  const FIRST = 1; // the town and the car get a second to stand still
  // Where it is seen from (left of the car, ahead, up), how fast it goes, and what hits it when.
  const front = { long: 4, speed: (t) => (t < 1 ? 9 : 0), from: [1.6, 4.6, 1.7], to: [0, 1, 0.9] };
  const rear = { long: 5, speed: (t) => (t < 1.2 ? 10 : Math.max(0, 10 - 7 * (t - 1.2))), from: [1.8, -5, 1.6], to: [0, -1, 0.8] }; // prettier-ignore
  const big = { ambulance: true, half: { x: 1.06, z: 2.95 }, color: 0xeeeeea };
  const turns = [
    { ...front, name: 'front', hits: [[1, { x: 0.5, z: 2.4, deep: 0.5 }], [2.2, { x: -0.4, z: 2.4, deep: 0.45 }]] }, // prettier-ignore
    { ...rear, name: 'rear', hits: [[3.6, { x: 0.6, z: -2.4, deep: 0.3 }]] },
    {
      ...front,
      name: 'ambulance',
      is: big,
      from: [2, 5.8, 2.1],
      hits: [[1, { x: 0.6, z: 2.95, deep: 0.6 }]],
    },
    { ...rear, name: 'ambulance rear', is: big, from: [2.2, -6, 2], hits: [[3.6, { x: 0.8, z: -2.95, deep: 0.4 }]] }, // prettier-ignore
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
      const { x, z } = car.pos;
      const [s, k] = [Math.sin(Math.PI), Math.cos(Math.PI)];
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
      for (const k of ['ambulance', 'half', 'dents', 'wear', 'flats']) delete car[k];
      Object.assign(car, turns[turn].is ?? {});
      Object.assign(car.pos, { x: 2, z: 52 });
      Object.assign(car, { yaw: Math.PI, steer: 0, seats: car.seats.map(() => -1) });
    }
    car.speed = turns[turn].speed(now - begun);
    const hits = turns[turn].hits.filter(([at]) => now - begun >= at).map(([, dent]) => dent);
    if (hits.length) car.dents = hits;
    return begun === now ? `TURN ${turns[turn].name}` : '';
  };
})();
