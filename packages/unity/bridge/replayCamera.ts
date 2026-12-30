import { levelGeometry, heightAt, type Level, type Vec3 } from '@ci/shared';
import { LEAN_OFFSET, ragdollSkeleton } from '@ci/sim';
import { crewSpots } from '../../client/src/fpvCam';
import { replayLens } from '../../client/src/video/replayLens';
import { frameIndex } from '../../client/src/video/frames';

type Host = { Room(a: Float32Array): void; Place(a: Float32Array, n: number): void };
const host = (globalThis as unknown as { hosts?: { replayCamera?: Host } }).hosts?.replayCamera;
let room: Level | undefined;
let data = new Float32Array(256);
const put = (i: number, p: Vec3) => {
  data[i] = p.x;
  data[i + 1] = p.y;
  data[i + 2] = p.z;
};

// ReplayCamera.cs uses the game's right-handed space throughout. No live scene transforms.
if (host)
  replayLens.place = ({
    cam,
    level,
    f,
    frames,
    camOf,
    t,
    bullet,
    orbit,
    screen,
    dog,
    dash,
    drone,
    camOff,
  }) => {
    if (room !== level) {
      host.Room(
        new Float32Array(
          [...levelGeometry(level).colliders, ...levelGeometry(level).glass].flatMap(
            ({ center: p, half: h }) => [p.x, p.y, p.z, h.x, h.y, h.z],
          ),
        ),
      );
      room = level;
    }
    const o = camOf(f);
    data.fill(0, 0, 32);
    data[1] = t;
    if (bullet) {
      data[0] = 9;
      put(2, bullet.look);
      put(5, bullet.eye);
      data[8] = bullet.fov;
    } else if (orbit) {
      data[0] = 1;
      put(2, orbit.origin);
      put(5, orbit.impact);
      data[8] = orbit.u;
    } else if (screen) {
      data[0] = 2;
      put(2, screen.pos);
      put(5, screen.look);
    } else if (dash) {
      data[0] = 3;
      put(2, dash);
      data[5] = dash.yaw;
    } else if (dog) {
      data[0] = 4;
      data.set([dog.x, 0, dog.z, dog.look, dog.yaw, dog.run], 2);
    } else if (drone) {
      if (drone.phase === 'open') {
        const crew = crewSpots(f);
        const z = crew.reduce((s, p) => s + p.z, 0) / crew.length;
        data[0] = 6;
        put(2, { ...crew[0]!, z });
        data[5] = Math.max(...crew.map((p) => Math.abs(p.z - z)));
        data[6] = t - drone.at;
      } else {
        data[0] = 5;
        put(2, drone.pos);
        data.set([drone.pitch, drone.yaw, drone.roll, drone.throttle, drone.snow, drone.speed], 5);
      }
    } else if (!o.alive || o.lying) {
      data[0] = 7;
      put(2, o.pos);
      data[5] = o.yaw;
      if (o.body) {
        const spine = ragdollSkeleton(o.body).spine;
        data[0] = 8;
        put(2, spine.p);
        data.set(spine.R, 5);
      }
    } else {
      put(2, o.pos);
      data.set(
        [o.yaw, o.pitch, o.recoil, o.lean ?? 0, LEAN_OFFSET, camOff?.pitch ?? 0, camOff?.roll ?? 0],
        5,
      );
      // Two time-local samples. Unwrap angles and reproduce chest lag in C# even on a direct seek.
      const index = frameIndex(frames, t);
      const height = (p: typeof o) => (p.seated ? 1.22 + (p.perch ?? 0) : p.crouch ? 0.92 : 1.35);
      for (let k = 0; k < 2; k++) {
        const frame = frames[Math.max(0, index - 1 + k)]!;
        const p = camOf(frame);
        data.set([frame.t, p.yaw, p.pitch, p.vel.x, p.vel.z, height(p)], 12 + 6 * k);
      }
      const next = camOf(frames[Math.min(frames.length - 1, index + 1)]!);
      data.set([next.vel.x, next.vel.z, frames[index + 1]?.t ?? t, +!!o.seated, height(next)], 24);
    }
    data[29] = heightAt(level, data[2]!, data[4]!);
    let n = 32;
    const body = (p: Vec3, half: number, radius = 0.36) => {
      if (n + 6 > data.length) {
        const bigger = new Float32Array(data.length * 2);
        bigger.set(data);
        data = bigger;
      }
      data.set([p.x, p.y + half, p.z, radius, half, radius], n);
      n += 6;
    };
    for (const p of [
      f.officer,
      ...(f.others ?? []),
      f.driver,
      ...(f.extras ?? []),
      ...(f.civilians ?? []),
      ...(f.walkers ?? []),
      ...(f.ems?.medics ?? []),
    ]) {
      if ((p === o && (data[0] === 0 || data[0]! >= 7)) || ('gone' in p && p.gone)) continue;
      if ('body' in p && p.body) {
        for (let j = 0; j < p.body.length; j += 3)
          body({ x: p.body[j]!, y: p.body[j + 1]! - 0.18, z: p.body[j + 2]! }, 0.18, 0.21);
      } else body(p.pos, 0.98);
    }
    for (const p of f.fireCrew?.men ?? []) body({ ...p, y: p.y ?? 0 }, 0.98);
    host.Place(data, n);
    cam.position.fromArray(data);
    cam.rotation.set(data[3]!, data[4]!, data[5]!, 'YXZ');
    return data[6]!;
  };
