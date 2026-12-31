import { goreStyle } from './goreStyle';
import * as THREE from 'three';
import { groundY } from './terrain';
import { toonUnique } from './style';
import { rng } from './sculpt/sdf';
import { elsewhere } from './elsewhere';

/** Torn lumps kept on the ground (the oldest are reused). */
const MAXLUMPS = 400;
const LUMP_FLESH =
  goreStyle() === 'comic'
    ? [0xc81414, 0xe02a2a, 0xa00808, 0xd01c1c]
    : [0x7a0a0a, 0x5a0404, 0x9a1414, 0x6a0808];
const LUMP_Y = 0.006;
/** The physics runs in fixed steps, so a lump lands in the same place however the frames fall. */
const STEP = 1 / 120;
/** How much speed a lump keeps when it bounces (it bounces once, then stays). */
const BOUNCE = 0.3;
/** One lump in this many that hits a wall sticks and slides down it, leaving a streak. */
const STICK_ONE_IN = 3;
const SLIDE_SPEED = 0.45;
const MAXSTREAKS = 60;
/** A solid thing in the level: the same boxes the rules use for walls and cars. */
export type LumpBox = { center: THREE.Vector3Like; half: THREE.Vector3Like };

export type Lumps = {
  /**
   * Throws `n` lumps out of `from` along `dir`. All randomness comes from `seed`, so a replay gives
   * the same lumps; with `fly` false (seeking) they are placed where they would have come to rest.
   * `area` is the clothing or skin colour of the part that was hit.
   */
  throw(
    from: THREE.Vector3Like,
    dir: THREE.Vector3Like,
    n: number,
    seed: number,
    area: number,
    fly: boolean,
  ): void;
  update(dt: number): void;
  reset(): void;
  count(): number;
  /** Where every lump is and whether it is still moving (for tests and the character sheet). */
  resting(): { x: number; y: number; z: number; moving: boolean }[];
  streaks(): number;
};

/**
 * Low-poly bits of flesh and clothing flung out of an exit wound. They hit the ground, walls and
 * cars, bounce once and come to rest; some stick to a wall and slide down it leaving a streak.
 * Picture only: nothing here feeds back into the rules.
 */
export function createLumps(
  scene: THREE.Scene,
  boxes: () => readonly LumpBox[] = () => [],
  /** Where the wall that is really drawn is, looking along `dir` from `p`; null: there is none. The boxes are rougher than it. */
  wallAt: (p: THREE.Vector3, dir: THREE.Vector3) => THREE.Vector3Like | null = (p, dir) =>
    p.clone().addScaledVector(dir, 0.015),
): Lumps {
  const lumpMesh = new THREE.InstancedMesh(
    new THREE.DodecahedronGeometry(0.02, 0),
    toonUnique({ roughness: 0.45 }),
    MAXLUMPS,
  );
  lumpMesh.count = 0;
  lumpMesh.castShadow = true;
  lumpMesh.receiveShadow = true;
  lumpMesh.frustumCulled = false;
  lumpMesh.setColorAt(0, new THREE.Color(0));
  // In Unity C# moves and draws them; which are thrown, and the streaks on the walls, stay here.
  const other = elsewhere.gobs?.(MAXLUMPS);
  scene.add(other?.mesh ?? lumpMesh);
  const lp = new Float32Array(MAXLUMPS * 3);
  const lv = new Float32Array(MAXLUMPS * 3);
  const lr = new Float32Array(MAXLUMPS * 3);
  const ls = new Float32Array(MAXLUMPS * 3);
  const spin = new Float32Array(MAXLUMPS * 3);
  /** 0 at rest, 1 in the air, 2 sliding down a wall. */
  const flying = new Uint8Array(MAXLUMPS);
  const bounced = new Uint8Array(MAXLUMPS);
  const sticky = new Uint8Array(MAXLUMPS);
  /** For a sliding lump: its streak, and the height it stuck at. */
  const streakOf = new Int16Array(MAXLUMPS).fill(-1);
  const stuckY = new Float32Array(MAXLUMPS);
  /** The box a lump started inside (someone shot in a car seat): it passes out of that one freely. */
  const startBox = new Int16Array(MAXLUMPS).fill(-1);
  const within = (b: LumpBox, x: number, y: number, z: number) =>
    Math.abs(x - b.center.x) < b.half.x &&
    Math.abs(y - b.center.y) < b.half.y &&
    Math.abs(z - b.center.z) < b.half.z;
  const streakMesh = new THREE.InstancedMesh(
    new THREE.BoxGeometry(1, 1, 1),
    toonUnique({ color: 0x4a0404, raw: true, roughness: 0.3 }),
    MAXSTREAKS,
  );
  streakMesh.count = 0;
  streakMesh.frustumCulled = false;
  scene.add(streakMesh);
  // Where it hit, so that a streak starts at something: without it the line seemed to hang in the air.
  const hitMesh = new THREE.InstancedMesh(
    new THREE.SphereGeometry(1, 9, 5),
    toonUnique({ color: 0x4a0404, raw: true, roughness: 0.3 }),
    MAXSTREAKS,
  );
  hitMesh.count = 0;
  hitMesh.frustumCulled = false;
  scene.add(hitMesh);
  let streaks = 0;
  /** Which way each streak's wall faces: 0 along x, 1 along z. */
  const streakAxis = new Uint8Array(MAXSTREAKS);
  /** Where along that axis the wall is. */
  const streakWall = new Float32Array(MAXSTREAKS);
  let acc = 0;
  let lumpHead = 0;
  let lumpsUsed = 0;
  let flyingCount = 0;
  const _m = new THREE.Matrix4();
  const _q = new THREE.Quaternion();
  const _e = new THREE.Euler();
  const _p = new THREE.Vector3();
  const _s = new THREE.Vector3();
  const writeLump = (i: number) => {
    _q.setFromEuler(_e.set(lr[i * 3]!, lr[i * 3 + 1]!, lr[i * 3 + 2]!));
    _m.compose(
      _p.set(lp[i * 3]!, lp[i * 3 + 1]!, lp[i * 3 + 2]!),
      _q,
      _s.set(ls[i * 3]!, ls[i * 3 + 1]!, ls[i * 3 + 2]!),
    );
    lumpMesh.setMatrixAt(i, _m);
  };
  /**
   * Throws `n` lumps out of `from` along `dir`. All randomness comes from `seed`, so a replay gives
   * the same lumps; with `fly` false (seeking) they are placed where they would have come to rest.
   */
  const throwLumps = (
    from: THREE.Vector3Like,
    dir: THREE.Vector3Like,
    n: number,
    seed: number,
    area: number,
    fly: boolean,
  ) => {
    const r = rng(seed);
    const c = new THREE.Color();
    const world = boxes();
    for (let k = 0; k < n; k++) {
      const i = lumpHead++ % MAXLUMPS;
      lumpsUsed = Math.min(MAXLUMPS, lumpsUsed + 1);
      lumpMesh.count = lumpsUsed;
      if (flying[i]) flyingCount--;
      const speed = 0.8 + r() * 2.6;
      const vx = dir.x * speed + (r() - 0.5) * 1.6;
      const vy = dir.y * speed + 0.4 + r() * 1.8;
      const vz = dir.z * speed + (r() - 0.5) * 1.6;
      const x0 = from.x + (r() - 0.5) * 0.04;
      const y0 = Math.max(groundY(from.x, from.z) + LUMP_Y, from.y + (r() - 0.5) * 0.04);
      const z0 = from.z + (r() - 0.5) * 0.04;
      // Mostly chunks, with the odd big one (playtest: "needs to be more chunky").
      const sc = (0.5 + r() * 0.9) * (r() < 0.2 ? 1.8 : 1) * (goreStyle() === 'max' ? 1.35 : 1);
      ls[i * 3] = sc;
      ls[i * 3 + 1] = sc * (0.55 + r() * 0.35);
      ls[i * 3 + 2] = sc * (0.9 + r() * 0.5);
      lr[i * 3] = r() * 6.28;
      lr[i * 3 + 1] = r() * 6.28;
      lr[i * 3 + 2] = r() * 6.28;
      spin[i * 3] = (r() - 0.5) * 14;
      spin[i * 3 + 1] = (r() - 0.5) * 14;
      spin[i * 3 + 2] = (r() - 0.5) * 14;
      c.setHex(r() < 0.62 ? LUMP_FLESH[Math.floor(r() * LUMP_FLESH.length)]! : area);
      c.multiplyScalar(0.8 + r() * 0.3);
      if (!other) lumpMesh.setColorAt(i, c);
      lp[i * 3] = x0;
      lp[i * 3 + 1] = y0;
      lp[i * 3 + 2] = z0;
      lv[i * 3] = vx;
      lv[i * 3 + 1] = vy;
      lv[i * 3 + 2] = vz;
      bounced[i] = 0;
      sticky[i] = Math.floor(r() * STICK_ONE_IN) === 0 ? 1 : 0;
      streakOf[i] = -1;
      if (other) {
        const o = i * 3;
        other.throw(i, [x0, y0, z0, vx, vy, vz, lr[o]!, lr[o + 1]!, lr[o + 2]!, spin[o]!, spin[o + 1]!, spin[o + 2]!, ls[o]!, ls[o + 1]!, ls[o + 2]!, c.r, c.g, c.b], sticky[i] === 1); // prettier-ignore
        if (!fly) other.step(1, atWall, slidTo, i);
        continue;
      }
      startBox[i] = world.findIndex((b) => within(b, x0, y0, z0));
      flying[i] = 1;
      flyingCount++;
      // Seeking through a replay: run the same flight to its end now, so it rests in the same place.
      if (!fly) for (let n = 0; n < 6 / STEP && flying[i]; n++) stepLump(i, world);
      writeLump(i);
    }
    if (other) return;
    lumpMesh.instanceMatrix.needsUpdate = true;
    if (lumpMesh.instanceColor) lumpMesh.instanceColor.needsUpdate = true;
  };
  const rest = (i: number) => {
    flying[i] = 0;
    flyingCount--;
  };
  const writeStreak = (i: number) => {
    const k = streakOf[i]!;
    if (k < 0) return;
    const len = Math.max(0.01, stuckY[i]! - lp[i * 3 + 1]!);
    const wide = 0.016 * ls[i * 3]!;
    _m.compose(
      streakAxis[k] === 0
        ? _p.set(streakWall[k]!, lp[i * 3 + 1]! + len / 2, lp[i * 3 + 2]!)
        : _p.set(lp[i * 3]!, lp[i * 3 + 1]! + len / 2, streakWall[k]!),
      _q.identity(),
      streakAxis[k] === 0 ? _s.set(0.004, len, wide) : _s.set(wide, len, 0.004),
    );
    streakMesh.setMatrixAt(k, _m);
    streakMesh.instanceMatrix.needsUpdate = true;
  };
  /** Whether lump `i` sticks to the wall it just hit; if so it sits on it from now on, at the head of a streak. */
  function sticks(i: number, into: THREE.Vector3, alongX: boolean): boolean {
    const o = i * 3;
    const wall = streaks < MAXSTREAKS ? wallAt(_p.set(lp[o]!, lp[o + 1]!, lp[o + 2]!), into.clone()) : null;
    if (!wall) return false;
    streakWall[streaks] = alongX ? wall.x : wall.z;
    // The lump itself sits on that wall too.
    if (alongX) lp[o] = wall.x - into.x * 0.012;
    else lp[o + 2] = wall.z - into.z * 0.012;
    const wide = 0.034 * ls[o]!;
    _m.compose(
      _p.set(alongX ? wall.x : lp[o]!, lp[o + 1]!, alongX ? lp[o + 2]! : wall.z),
      _q.identity(),
      alongX ? _s.set(0.004, wide * 1.15, wide) : _s.set(wide, wide * 1.15, 0.004),
    );
    hitMesh.setMatrixAt(streaks, _m);
    hitMesh.instanceMatrix.needsUpdate = true;
    hitMesh.count = streaks + 1;
    flying[i] = 2;
    stuckY[i] = lp[o + 1]!;
    streakOf[i] = streaks;
    streakAxis[streaks] = alongX ? 0 : 1;
    streakMesh.count = ++streaks;
    return true;
  }
  /** What C# asks and tells: a lump of its own came to a wall there, or slid down one that far. */
  const atWall = (i: number, p: THREE.Vector3, into: THREE.Vector3) => {
    lp.set([p.x, p.y, p.z], i * 3);
    return sticks(i, into, into.x !== 0) ? { x: lp[i * 3]!, z: lp[i * 3 + 2]! } : null;
  };
  const slidTo = (i: number, y: number) => {
    lp[i * 3 + 1] = y;
    writeStreak(i);
  };
  /** One fixed step of one lump: gravity, the ground, and the level's boxes. */
  function stepLump(i: number, world: readonly LumpBox[]): void {
    const o = i * 3;
    const floor = groundY(lp[o]!, lp[o + 2]!) + LUMP_Y;
    if (flying[i] === 2) {
      // Sliding down a wall, slower and slower, until it has gone far enough or reaches the ground.
      lp[o + 1]! -= SLIDE_SPEED * STEP;
      writeStreak(i);
      if (lp[o + 1]! <= floor || stuckY[i]! - lp[o + 1]! > 0.25 + ls[o]! * 0.35) {
        lp[o + 1] = Math.max(floor, lp[o + 1]!);
        rest(i);
      }
      return;
    }
    lv[o + 1]! -= 9.8 * STEP;
    lp[o]! += lv[o]! * STEP;
    lp[o + 1]! += lv[o + 1]! * STEP;
    lp[o + 2]! += lv[o + 2]! * STEP;
    lr[o]! += spin[o]! * STEP;
    lr[o + 1]! += spin[o + 1]! * STEP;
    lr[o + 2]! += spin[o + 2]! * STEP;
    const land = (y: number) => {
      lp[o + 1] = y;
      if (!bounced[i] && lv[o + 1]! < -1.2) {
        bounced[i] = 1;
        lv[o + 1] = -lv[o + 1]! * BOUNCE;
        lv[o]! *= 0.5;
        lv[o + 2]! *= 0.5;
      } else rest(i);
    };
    for (let k = 0; k < world.length; k++) {
      const b = world[k]!;
      if (startBox[i] === k) {
        if (within(b, lp[o]!, lp[o + 1]!, lp[o + 2]!)) continue;
        startBox[i] = -1;
      }
      const dx = lp[o]! - b.center.x;
      const dy = lp[o + 1]! - b.center.y;
      const dz = lp[o + 2]! - b.center.z;
      const px = b.half.x + 0.015 - Math.abs(dx);
      const py = b.half.y + LUMP_Y - Math.abs(dy);
      const pz = b.half.z + 0.015 - Math.abs(dz);
      if (px <= 0 || py <= 0 || pz <= 0) continue;
      if (py < px && py < pz && dy > 0) {
        // Came down on top of it (a car roof, a counter).
        land(b.center.y + b.half.y + LUMP_Y);
        if (!flying[i]) return;
        continue;
      }
      // Hit a side: push back out through the nearer face.
      const alongX = px < pz;
      if (alongX) lp[o] = b.center.x + Math.sign(dx || 1) * (b.half.x + 0.015);
      else lp[o + 2] = b.center.z + Math.sign(dz || 1) * (b.half.z + 0.015);
      const into = _s.set(alongX ? -Math.sign(dx || 1) : 0, 0, alongX ? 0 : -Math.sign(dz || 1));
      if (sticky[i] && lp[o + 1]! > 0.3 && sticks(i, into.clone(), alongX)) return;
      if (alongX) lv[o] = -lv[o]! * BOUNCE;
      else lv[o + 2] = -lv[o + 2]! * BOUNCE;
      if (bounced[i]) {
        lv[o] = 0;
        lv[o + 2] = 0;
      }
      bounced[i] = 1;
    }
    if (flying[i] === 1 && lp[o + 1]! <= floor && lv[o + 1]! < 0) land(floor);
  }
  return {
    throw: throwLumps,
    update(dt) {
      if (other) return void (dt > 0 && other.step(dt, atWall, slidTo));
      if (flyingCount === 0 || dt <= 0) return;
      const world = boxes();
      acc = Math.min(acc + dt, 0.1);
      for (; acc >= STEP; acc -= STEP) for (let i = 0; i < lumpsUsed; i++) if (flying[i]) stepLump(i, world);
      for (let i = 0; i < lumpsUsed; i++) writeLump(i);
      lumpMesh.instanceMatrix.needsUpdate = true;
    },
    reset() {
      lumpHead = 0;
      lumpsUsed = 0;
      flyingCount = 0;
      flying.fill(0);
      streakOf.fill(-1);
      streaks = 0;
      streakMesh.count = 0;
      hitMesh.count = 0;
      acc = 0;
      lumpMesh.count = 0;
      other?.clear();
    },
    count: () => lumpsUsed,
    resting: () => {
      const out: { x: number; y: number; z: number; moving: boolean }[] = [];
      for (let i = 0; i < lumpsUsed; i++)
        out.push({ x: lp[i * 3]!, y: lp[i * 3 + 1]!, z: lp[i * 3 + 2]!, moving: flying[i] !== 0 });
      return out;
    },
    streaks: () => streaks,
  };
}
