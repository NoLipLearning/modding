/* global game */
// The SUV, the ambulance and the fire engine, one after the other, into a wall at 76 km/h and slowly back again: bumpers hang,
// hubcaps roll off, the SUV's door swings. The same every time, to film Cars.cs (docs/unity-port.md):
// --story=tools/unity/stories/big.js --film=<folder>, once as it is and once with --old-cars.
(() => {
  const host = () => game.test.app().host;
  const mine = () => host().world().cars.find((c) => c.police); // prettier-ignore
  const EACH = 6;
  const kinds = [
    ['suv', { suv: true }],
    ['ambulance', { ambulance: true, half: { x: 1.06, z: 2.95 }, color: 0xeeeeea }],
    ['engine', { ambulance: true, engine: true, half: { x: 1.15, z: 3.6 }, color: 0xb0221c }],
  ];
  let start = -1;
  let turn = -1;
  let kicks = [];
  let said = false;
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(-85.5, 2.1, 46.5);
      this.lookAt(-76, 0.9, 49);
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
      return '';
    }
    aside();
    const n = Math.floor((now - start) / EACH);
    const car = mine();
    if (n >= kinds.length) return turn < 99 ? ((turn = 99), `HASH ${game.hash()}`) : 'done';
    const t = now - start - n * EACH;
    if (n !== turn) {
      turn = n;
      said = false;
      for (const k of ['suv', 'ambulance', 'engine', 'half', 'dents', 'wear', 'stuck', 'drift'])
        delete car[k];
      Object.assign(car, kinds[n][1]);
      Object.assign(car.pos, { x: -76.7, z: 62.78 });
      Object.assign(car, { yaw: -Math.PI, speed: 0, steer: 0, seats: car.seats.map(() => -1) });
      // Nobody drives: it rolls.
      kicks = [[1, 21], ...Array.from({ length: 10 }, (_, i) => [3.4 + i * 0.2, i ? -5 : -4])];
    }
    while (kicks.length && t >= kicks[0][0]) car.speed = kicks.shift()[1];
    if (!car.dents || said) return '';
    said = true;
    return `HIT ${kinds[n][0]} ${JSON.stringify(car.dents)}`;
  };
})();
