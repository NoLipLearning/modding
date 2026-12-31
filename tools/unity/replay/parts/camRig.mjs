import { pinned, put, tape } from '../kit.mjs';
import { createCameraRig } from '../../../../packages/client/src/camera/rig.ts';
import { rideOf } from '../../../../packages/client/src/camera/ride.ts';
import { frameAt } from '../../../../packages/client/src/video/frames.ts';
pinned('client/src/camera/rig.ts', 'client/src/camera/ride.ts');

// One case is one camera over a stretch of time: `steps` are the officer, the cars and the time since the last picture.
function run(name, steps) {
  const rig = createCameraRig();
  const out = steps.map(({ f, dt, comfort, reset }) => {
    if (reset) rig.reset(f.officer);
    const ride = rideOf(f, f.officer);
    const o = rig.update(f.officer, dt, comfort, ride);
    const [x, y, z, w] = o.quat;
    return { ...o, quat: { x, y, z, w }, ride: ride ? { speed: ride.speed ?? null, yaw: ride.yaw } : null };
  });
  put(name, steps, out);
}
const some = (f, officer) => ({ t: f.t, officer, ...(f.cars ? { cars: f.cars } : {}) });
const met = { seated: 0, dead: 0, lean: 0, crouch: 0, others: 0, fast: 0 };
const calls = [['traffic-stop', 1], ['traffic-stop', 7], ['traffic-stop', 11], ['bank-heist', 1], ['bank-heist', 7], ['bank-heist', 11], ['cartel-shootout', 1], ['bar-fight', 7]]; // prettier-ignore
for (const [call, seed] of calls) {
  const { rec } = tape(call, seed);
  // As the game draws it, at uneven speeds, at three comfort settings, with a jump back in the middle.
  for (const comfort of [1, 0.4, 0]) {
    const steps = [];
    let t = 0;
    for (let i = 0; t < rec.duration; i++) {
      const dt = [1 / 60, 1 / 30, 0, 1 / 144, 0.05, 0.3][(i * 7 + (i >> 3)) % 6];
      t += dt * 2;
      const f = frameAt(rec.frames, t);
      steps.push({ f: some(f, f.officer), dt, comfort, reset: i === 0 || i === 300 });
      for (const k of ['seated', 'lean', 'crouch']) if (f.officer[k]) met[k]++;
      if (!f.officer.alive) met.dead++;
    }
    run(`${call} ${seed} comfort ${comfort}`, steps);
  }
  // A seat in every kind of moving car of the recording.
  const n = Math.max(...rec.frames.map((f) => f.cars?.length ?? 0));
  for (let c = 0; c < Math.min(n, 4); c++) {
    const steps = [];
    for (let i = 0; i < rec.frames.length; i += 2) {
      const f = rec.frames[i];
      const car = f.cars?.[c];
      if (!car) continue;
      if (Math.abs(car.speed) > 6) met.fast++;
      met.seated++;
      const officer = { ...f.officer, seated: true, pos: { x: car.pos.x + 0.4, y: car.pos.y, z: car.pos.z }, yaw: car.yaw + Math.PI + Math.sin(i / 40), ...(c % 2 ? { perch: 0.2 } : {}) }; // prettier-ignore
      steps.push({ f: some(f, officer), dt: 1 / 15, comfort: c === 1 ? 0.5 : 1, reset: false });
    }
    run(`${call} ${seed} seat in car ${c}`, steps);
  }
}
// Rare ones, by hand: a chase with a crash and corners, a car without a speed, hard stops, getting out, dying at the wheel.
const base = tape('bar-fight', 1).rec.frames[0].officer;
for (const seed of [1, 2, 3]) {
  const steps = [];
  let [x, z, yaw, speed] = [0, 0, seed, 0];
  let on = 5;
  for (let i = 0; i < 1500; i++) {
    const dt = [1 / 60, 1 / 30, 0, 0.02][(i * seed) % 4];
    speed = i % 400 > 390 ? 0 : Math.min(26, speed + (10 + seed) * dt);
    // Knocks on both sides of what counts as a crash (40 m/s a second).
    if (i % 60 === 30 && dt) speed -= (30 + (i / 60) % 8 * 5) * dt; // prettier-ignore
    yaw += Math.sin(i / 50) * 1.4 * dt;
    x += Math.sin(yaw) * speed * dt;
    z += Math.cos(yaw) * speed * dt;
    const seated = i % 500 < 420;
    if (!seated) on = 5.4 * ((i >> 4) % 2);
    const cars = [
      { pos: { x: x + 1, y: 0, z }, yaw: 1, speed: 3 },
      { pos: { x, y: 0, z }, yaw, ...(i % 700 > 650 ? {} : { speed }) },
      { pos: { x: x + 9, y: 0, z }, yaw: 2, speed: 9 },
    ];
    const officer = { ...base, pos: { x: x + 0.1, y: 0.2, z }, vel: seated ? { x: 0, y: 0, z: 0 } : { x: on, y: 0, z: on / 3 }, yaw: yaw + seed * 9, pitch: Math.sin(i / 30), recoil: i % 90 < 5 ? 1 : 0, lean: Math.sin(i / 70), alive: i < 1300, crouch: i % 200 < 40, seated, ...(seed === 2 ? { perch: 0.3 } : {}) }; // prettier-ignore
    steps.push({ f: { t: i, officer, cars }, dt, comfort: 1 / seed, reset: i === 700 });
  }
  run(`chase ${seed}`, steps);
}
console.log('met: ' + JSON.stringify(met));
