/* global game */
// Somebody in the street is shot and goes down, seen from the side. To film once as it is and once with --old-falls. Then a hydrant and a
// fruit stand are run down (--old-breakables). `how` may go in front: { what: 'shot', 'partner' or 'mess', n: which walker, weapon }.
(() => {
  const want = { what: 'shot', n: 3, weapon: 1, ...globalThis.how };
  const host = () => game.test.app().host;
  const w = () => host().world();
  const at = { x: -86, z: -56 };
  let [start, down, hash, car, stop, look] = [-1, -1, false, null, null, null];
  const aside = () => {
    const c = game.test.app().views?.camera;
    if (!c || c.aside) return;
    c.aside = true;
    const own = Object.getPrototypeOf(c).updateMatrixWorld;
    c.updateMatrixWorld = function (force) {
      const kept = [this.position.clone(), this.quaternion.clone()];
      this.position.set(look.x + look.dx, look.y, look.z + look.dz);
      this.lookAt(look.x, 0.6, look.z);
      own.call(this, force);
      this.position.copy(kept[0]);
      this.quaternion.copy(kept[1]);
      for (const k of this.children) k.visible = false;
    };
  };
  const shoot = (t, now) => {
    const [o, p] = [w().officer, w().walkers[want.n]];
    look = { ...at, dx: 3.6, y: 1.3, dz: -1 };
    aside();
    if (down < 0) {
      Object.assign(p.pos, at);
      Object.assign(o.pos, { x: at.x, z: at.z + 4 });
    }
    o.weapon = want.weapon;
    if (down < 0 && p.down) down = now;
    game.test.press({ yaw: 0, pitch: -0.09, fire: t > 2 && down < 0 && t % 0.4 < 0.1 });
    if (t > 9 && down < 0) return 'NOBODY FELL';
    return down >= 0 && now - down > 4;
  };
  const partner = (t, now) => {
    look = { ...at, dx: 3.6, y: 1.3, dz: -1 };
    aside();
    if (w().officers.length < 2) game.test.addOfficer(w(), 'B');
    const [o, p] = w().officers;
    if (down < 0) {
      Object.assign(p.pos, at);
      Object.assign(o.pos, { x: at.x, z: at.z + 6 });
      p.yaw = 0;
    }
    if (down < 0 && t > 2) {
      down = now;
      game.test.officerFalls(w(), p, { x: at.x, y: 0, z: at.z + 3 }, 3);
    }
    return down >= 0 && now - down > 5;
  };
  const mess = (t) => {
    const { list, i } = (stop ??= { list: game.test.kerbsides?.(w().level) ?? [], i: 0 });
    const it = list.find((k) => k.kind === (i ? 'stand' : 'hydrant'));
    if (!it) return 'NOTHING THERE';
    const [s, c] = [Math.sin(it.yaw), Math.cos(it.yaw)];
    look = { x: it.x, z: it.z, dx: c * 6 + s * 3, y: 2.2, dz: -s * 6 + c * 3 };
    aside();
    Object.assign(w().officer.pos, { x: it.x + c * 9 + s * 3, z: it.z - s * 9 + c * 3 });
    if (!car) {
      car = { id: 'runs', pos: { x: it.x + s * 8, y: 0, z: it.z + c * 8 }, yaw: Math.atan2(-s, -c), speed: 0, steer: 0, lights: false, siren: false, seats: [-1, -1, -1, -1], police: true };
      w().cars.push(car);
      stop.t = t;
    }
    car = w().cars.find((x) => x.id === 'runs') ?? car;
    const age = t - stop.t;
    car.speed = age < 1 ? 0 : age < 2.4 ? 10 : Math.max(0, car.speed * 0.9);
    if (age < 5) return false;
    w().cars.splice(w().cars.indexOf(car), 1);
    car = null;
    if (!w().mess?.knocked.some((k) => k.kind === it.kind)) return `MISSED ${it.kind}`;
    stop.i++;
    return stop.i > 1;
  }; // prettier-ignore
  globalThis.story = (now) => {
    if (start < 0) {
      start = now;
      host().start({ seed: 2, driverMode: 'comply', twists: 'none', time: 'day', shift: { length: 3600 } });
      game.keysAway();
      const s = host().extra.shift?.();
      if (s) s.nextOnViewAt = s.nextCallAt = 1e9;
      return '';
    }
    const t = now - start;
    if (t < 0.5) return '';
    if (hash) return 'done';
    const over = { mess, shot: shoot, partner }[want.what](t, now);
    if (!over) return '';
    hash = true;
    return `${over === true ? '' : over} HASH ${game.hash()}`;
  };
})();
