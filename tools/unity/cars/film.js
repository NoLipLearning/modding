/* global XMLHttpRequest, ci, w, VEHICLE */
// For `npm run film -- patrol --js "$(cat tools/unity/cars/film.js)"`: a browser whose cars rock on the C# springs of the
// Unity version, lent by `dotnet run --project tools/unity/cars serve 8123`. `globalThis.OLD = 1` in front: as the browser has it.
// Then a car stands `run` metres from a wall, facing it. (`ci` and `w` are what film.mjs hands to every --js.)
const at = (p) => `/@fs/home/user/modding/${p}`; // where the repository is on the cloud machine
if (!globalThis.OLD) {
  const ask = (...a) => {
    const x = new XMLHttpRequest();
    x.open('POST', 'http://127.0.0.1:8123/', false);
    x.send(
      a.map((v) => (typeof v === 'object' ? Array.from(v).join(',') : String(+v === +v ? +v : v))).join(' '),
    );
    return x.responseText;
  };
  const cars = {};
  for (const n of ['Room', 'Come', 'Shape', 'Go', 'Hurt', 'Under', 'Put', 'Kerbs', 'Tyres'])
    cars[n] = (...a) => void ask(n, ...a);
  cars.Next = (...a) => !!ask('Next', ...a);
  cars.Picture = (k, to) => to.set(ask('Picture', k).split(',').map(Number));
  for (const n of ['Loose', 'Keep'])
    cars[n] = (...a) => {
      const to = a.pop();
      const back = ask(n, ...a).split(',').filter(Boolean).map(Number); // prettier-ignore
      to.set(back);
      return back.length / 2;
    };
  cars.Marks = (to) => {
    const back = ask('Marks').split(',').filter(Boolean).map(Number);
    to.set(back.slice(0, to.length));
    return back.length > to.length ? 0 : back.length / 6;
  };
  cars.Seat = (id, end) => +ask('Seat', id, end);
  (globalThis.hosts ??= {}).cars = cars;
  const { springs } = await import(at('packages/unity/bridge/cars.ts'));
  springs(() => ci.world());
}
const { levelGeometry } = await import(at('packages/shared/src/index.ts'));
const boxes = levelGeometry(w.level).colliders;
const run = globalThis.RUN ?? 16;
const free = (x, z) =>
  !boxes.some(
    (b) =>
      b.center.y - b.half.y < 1.5 &&
      b.center.y + b.half.y > 0.1 &&
      Math.abs(b.center.x - x) < b.half.x + 1.6 &&
      Math.abs(b.center.z - z) < b.half.z + 1.6,
  );
const spots = [];
for (const b of boxes) {
  if (b.half.y < 1.2 || b.center.y - b.half.y > 0.3 || Math.max(b.half.x, b.half.z) < 2.5) continue;
  for (const [dx, dz] of [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ]) {
    if ((dx ? b.half.z : b.half.x) < 2.5) continue;
    const [x, z] = [b.center.x + dx * (b.half.x + 2.4), b.center.z + dz * (b.half.z + 2.4)];
    let ok = true;
    for (let d = 0; d < run + 5 && ok; d++)
      for (const s of [-6, -3, 0, 3, 6])
        ok &&= free(x + dx * d + dz * s, z + dz * d + dx * s) || (d < 2 && s !== 0);
    if (ok) spots.push({ x: x + dx * run, z: z + dz * run, yaw: Math.atan2(-dx, -dz), tag: b.tag });
  }
}
const car = w.cars.find((c) => c.police) ?? w.cars[0];
// `VEHICLE = 'ambulance'`, `'engine'` or `'suv'`: the patrol car becomes one.
if (globalThis.VEHICLE === 'suv') car.suv = true;
else if (globalThis.VEHICLE)
  Object.assign(car, {
    ambulance: true,
    half: VEHICLE === 'engine' ? { x: 1.15, z: 3.6 } : { x: 1.06, z: 2.95 },
    color: VEHICLE === 'engine' ? 0xb0221c : 0xeeeeea,
    ...(VEHICLE === 'engine' ? { engine: true } : {}),
  });
const off = globalThis.OFF ?? 0.7;
const put = (s) => {
  Object.assign(car.pos, { x: s.x + Math.cos(s.yaw) * off, z: s.z - Math.sin(s.yaw) * off });
  Object.assign(car, { yaw: s.yaw, speed: 0, steer: 0, seats: car.seats.map(() => -1) });
  for (const k of ['dents', 'wear', 'stuck', 'drift']) delete car[k];
};
// Trees and lamp posts are not among the boxes: drive there once and see.
const good = spots.filter((s) => {
  put(s);
  car.speed = 15;
  for (let i = 0; i < 60 && !car.dents; i++) ci.advance(1 / 30);
  s.went = Math.hypot(car.pos.x - s.x, car.pos.z - s.z);
  return car.dents && s.went > run - 1.5;
});
globalThis.CAR = car;
const s = good[globalThis.SPOT ?? 0];
put(s);
// The picture stands still: `CAM` is how far to the left of the car and before the wall it is taken from, how high, and how
// far before the wall it looks.
const [side, back, high, look] = globalThis.CAM ?? [6.5, 1.5, 1.7, 3];
const spot = (l, b, y) => {
  const d = run - b + 2.4;
  const [f, c] = [Math.sin(s.yaw), Math.cos(s.yaw)];
  return { x: s.x + f * d + c * l, y, z: s.z + c * d - f * l };
};
const shot = { from: spot(side, back, high), at: spot(0, look, 0.6) };
const { shoot, settle } = ci;
ci.shoot = (_, dt) => shoot.call(ci, shot, dt);
ci.settle = () => settle.call(ci, shot);
if (globalThis.TELL) throw new Error(JSON.stringify(good));
