/* global game */
// A car runs somebody over, seen from beside the road: --story=tools/unity/stories/runover.js --film=<folder>, once as it is and
// once with --old-bodies. `how` may go in front of this file: { who: 'suspect', 'walker' or 'officer', speed: m/s, off: m off the middle }.
(() => {
  const want = { who: 'suspect', speed: 11, off: 0.15, n: 3, ...globalThis.how };
  const host = () => game.test.app().host;
  const w = () => host().world();
  // The ball field of the patrol map, with nothing to run into; a suspect needs a call.
  const street = want.who !== 'suspect';
  const at = street ? { x: -86, z: -56 } : { x: 0.2, z: -14 };
  let start = -1;
  let hit = -1;
  let hash = false;
  let car = null;
  const them = () =>
    want.who === 'suspect' ? w().driver : want.who === 'officer' ? w().officer : w().walkers[want.n];
  const struck = () => w().events.find((e) => e.type === 'carHit' && e.kind === 'hit');
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(at.x - 6.4, 1.9, at.z - 2.2);
      this.lookAt(at.x, 0.9, at.z - 2.2);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };
  globalThis.story = (now) => {
    if (start < 0) {
      start = now;
      const on = { seed: 2, driverMode: 'comply', twists: 'none', time: 'day' };
      host().start(street ? { ...on, shift: { length: 3600 } } : { ...on, mission: 'traffic-stop' });
      game.keysAway();
      const s = street && host().extra.shift?.();
      if (s) s.nextOnViewAt = s.nextCallAt = 1e9;
      return '';
    }
    aside();
    const t = now - start;
    if (t < 0.5) return '';
    const p = them();
    if (!p) return 'nobody there';
    if (!car) {
      car = {
        id: 'runs',
        pos: { x: at.x, y: 0, z: at.z + 16 },
        yaw: Math.PI,
        speed: 0,
        steer: 0,
        lights: false,
        siren: false,
        seats: [-1, -1, -1, -1],
        police: true,
      };
      w().cars.push(car);
    }
    car = w().cars.find((c) => c.id === 'runs') ?? car;
    if (hit < 0) {
      if (struck()) return ((hit = now), `HIT ${want.who} at ${t.toFixed(2)} ${JSON.stringify(struck())}`);
      if (t > 8) return 'done';
      if (Math.hypot(car.pos.x - at.x, car.pos.z - at.z) > 4) {
        Object.assign(p.pos, { x: at.x + want.off, z: at.z });
        p.yaw = Math.PI / 2;
        if (want.who === 'suspect') Object.assign(p, { state: 'standing', compliance: 60, t: 0 });
      }
      car.speed = t < 1 ? 0 : -0 + want.speed;
      return '';
    }
    // The brakes, half a second late.
    car.speed = Math.max(0, want.speed * 0.85 - Math.max(0, now - hit - 0.5) * 8);
    if (now - hit > 4.3 && !hash) return ((hash = true), `HASH ${game.hash()}`);
    return now - hit > 4.5 ? 'done' : '';
  };
})();
