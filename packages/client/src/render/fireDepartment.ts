import * as THREE from 'three';
import type { SimEvent, Level } from '@ci/shared';
import {
  crewPose,
  ENGINE_HALF,
  FIRE_CREW,
  fireWho,
  jetAt,
  layBeat,
  ON_COT,
  smokeReach,
  THROW_AT,
  type Face,
  type Frame,
} from '@ci/sim';
import { fireSlot } from '../audio/voiceTone';
import { buildHold } from './carryKit';
import { drawOther } from './otherPeople';
import { CREW_LOOKS, hasTank, HOSE_MEN, toolOf } from './fireCrewKit';
import { DIE_S, fire, type FireDraw, type Seat } from './fireKit';
import type { Look } from './gaze';
import { createHumanView, type HumanView } from './humanView';
import { createBloodSplats } from './bloodSplats';
import { LIQUID, liquidMaterial, splashBlobs, splashStreak } from './liquid';
import { createFireTrail } from './fireTrail';
import { createWaysView } from './fireWaysView';
import { createPuffs } from './smokePuffs';
import { cutsOf, type Cut } from './waterCuts';
import { paint } from './partKit';
import { toon } from './style';
import { groundY } from './terrain';
import { createDrops } from './water/waterDrops';
import { WaterGrid } from './water/waterGrid';
import { createWaterSurface } from './water/waterSurface';

/**
 * What a fire and the people putting it out look like: flames, twelve firefighters, their hoses, the
 * water in the air and on the ground, and the smoke it all leaves behind. Everything it needs is in
 * the frame (`fires`, `fireCrew`), so co-op players and the incident video see the same thing. Water
 * and smoke move on by themselves between frames, and start again when a replay jumps.
 */
const SMOKE = 0x3a3634;
const STEAM = 0xe6e9ec;
const DIRTY = 0xa3a2a2;
const SOOT = 0x6d6a69;
/** Drops each jet throws a second, and the litres in one when it lands. */
const RATE = 75;
const LITRES = 0.3;
/** How long a cough's pose and face last. */
const COUGH_S = 1.7;
const MAX_FIRES = 8;
const MAX_PUFFS = 300;
const MAX_DROPS = 520;

const HOSE_SEG = 46;
const HOSE_SIDES = 6;
const HOSE_R = 0.045;

/** A hose lying on the ground: a tube bent afresh every frame, never rebuilt. */
function createHose(scene: THREE.Object3D) {
  const count = (HOSE_SEG + 1) * HOSE_SIDES;
  const geo = new THREE.BufferGeometry();
  const pos = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  const nor = new THREE.BufferAttribute(new Float32Array(count * 3), 3).setUsage(THREE.DynamicDrawUsage);
  geo.setAttribute('position', pos);
  geo.setAttribute('normal', nor);
  const index: number[] = [];
  for (let i = 0; i < HOSE_SEG; i++)
    for (let j = 0; j < HOSE_SIDES; j++) {
      const a = i * HOSE_SIDES + j;
      const b = i * HOSE_SIDES + ((j + 1) % HOSE_SIDES);
      index.push(a, b, a + HOSE_SIDES, b, b + HOSE_SIDES, a + HOSE_SIDES);
    }
  geo.setIndex(index);
  const mesh = new THREE.Mesh(geo, paint(0xe8d9a8));
  mesh.name = 'fireHose';
  mesh.frustumCulled = false;
  mesh.castShadow = true;
  mesh.visible = false;
  scene.add(mesh);
  const curve = new THREE.CatmullRomCurve3([], false, 'centripetal');
  const [p, d, side, up] = [0, 1, 2, 3].map(() => new THREE.Vector3()) as [
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
    THREE.Vector3,
  ];
  return {
    mesh,
    lay(points: THREE.Vector3[]) {
      curve.points = points;
      for (let i = 0; i <= HOSE_SEG; i++) {
        curve.getPoint(i / HOSE_SEG, p);
        curve.getTangent(i / HOSE_SEG, d);
        side.set(d.z, 0, -d.x);
        if (side.lengthSq() < 1e-6) side.set(1, 0, 0);
        side.normalize();
        up.crossVectors(d, side).normalize();
        p.y = Math.max(HOSE_R, p.y);
        for (let j = 0; j < HOSE_SIDES; j++) {
          const a = (j / HOSE_SIDES) * Math.PI * 2;
          const [c, s] = [Math.cos(a), Math.sin(a)];
          const n = i * HOSE_SIDES + j;
          nor.setXYZ(n, side.x * c + up.x * s, side.y * c + up.y * s, side.z * c + up.z * s);
          pos.setXYZ(n, p.x + nor.getX(n) * HOSE_R, p.y + nor.getY(n) * HOSE_R, p.z + nor.getZ(n) * HOSE_R);
        }
      }
      pos.needsUpdate = nor.needsUpdate = true;
    },
  };
}

/** How long one of the crew takes to change from one stance to another (s). */
const CHANGE_S = 0.25;

export type FireDepartment = {
  /** The ground they will be standing on: its walls hold the water in. */
  setLevel(level: Level): void;
  /** `eye` is where the picture is seen from. */
  apply(
    f: Frame,
    eye: { x: number; y: number; z: number },
    lying?: (id: string) => Face | undefined,
    up?: (id: string) => Face | undefined,
    /** Somebody talking near man `i`: worth a look away from the fire. */
    hears?: (i: number) => Look | null,
  ): void;
  /** Whose eyes the picture is seen through (an officer's number, null for nobody's): their nozzle is in their hands. */
  mine(oi: number | null): void;
  /** Yells open mouths; a soaking splashes. */
  note(e: SimEvent): void;
  /** The bodies there are so far, by their number in the crew (`fire:<i>`). */
  crew: readonly HumanView[];
};

export function createFireDepartment(scene: THREE.Scene): FireDepartment {
  const crew: HumanView[] = [];
  let level: Level | null = null;
  let last = -1;
  /** How somebody who was hit looks, lying there; nothing when it was the smoke. */
  let hurt: ((id: string) => Face | undefined) | undefined;
  /** The same for one who was shot and is up again. */
  let sore: ((id: string) => Face | undefined) | undefined;
  let hearing: ((i: number) => Look | null) | undefined;
  let grid: WaterGrid | null = null;
  let surface: ReturnType<typeof createWaterSurface> | null = null;
  /** Where the grid lies. */
  let laid = '';
  const puffs = createPuffs(MAX_PUFFS);
  // Where it lands on dry ground it splashes, as blood does; the pool then runs over the splashes.
  const splashes = createBloodSplats(scene, {
    max: 90,
    blobs: splashBlobs(),
    streak: splashStreak(),
    blood: liquidMaterial(LIQUID.water.pool),
  });
  const drops = createDrops(MAX_DROPS, (x, y, z, r) => {
    // On something: it bounces off. On the ground: it stays.
    if (y < 0.1 && grid && grid.depthAt(x, z) < 0.004 && rnd() < 0.3)
      splashes.add(x, z, 0.05 + rnd() * 0.13, rnd() < 0.25 ? rnd() * 6.3 : undefined);
    grid?.add(x, z, LITRES * (r / 0.045) ** 2, 0.18);
    if (rnd() < 0.55) drops.burst(x, y, z, 2, 1.3, 0.022);
    if (hot && rnd() < 0.05 && Math.hypot(x - hot.x, z - hot.z) < hot.size + 0.6)
      puffs.add(x, 0.3, z, { up: 1.5, r: 0.2, grow: 0.9, life: 4, color: STEAM });
  });
  scene.add(puffs.mesh, drops.mesh);
  const hoses = HOSE_MEN.map(() => ({ ...createHose(scene), nozzle: buildHold('fireNozzle')! }));
  for (const h of hoses) {
    h.nozzle.visible = false;
    h.nozzle.rotation.order = 'YXZ';
    scene.add(h.nozzle);
  }
  let me: number | null = 0;
  let hot: { x: number; z: number; size: number } | null = null;
  let seed = 7;
  const rnd = () => {
    seed = (seed * 16807) % 2147483647;
    return seed / 2147483647;
  };
  const spread = (r: number) => (rnd() - 0.5) * 2 * r;

  // The flames, made once and moved to wherever something is burning.
  const seats = Array.from({ length: 22 }, (_, i): Seat => {
    const r = Math.sqrt((i + 0.5) / 22);
    const a = i * 2.4;
    return {
      x: Math.cos(a) * r,
      y: 0,
      z: Math.sin(a) * r,
      h: (0.8 + 0.5 * ((i * 37) % 10) * 0.1) * (1.2 - r * 0.6),
    };
  });
  const flames: { draw: FireDraw; scorch: THREE.Mesh }[] = Array.from({ length: MAX_FIRES }, () => {
    const draw = fire('fire', seats, 1.4, 1);
    draw.group.visible = false;
    const scorch = new THREE.Mesh(
      new THREE.CircleGeometry(1, 20).rotateX(-Math.PI / 2),
      toon(0x17120f, { transparent: true, opacity: 0.8, depthWrite: false }),
    );
    scorch.visible = false;
    scene.add(draw.group, scorch);
    return { draw, scorch };
  });

  const trail = createFireTrail(scene);
  const ways = createWaysView(scene);
  let cuts: Cut[] = [];

  /** Foam smothers it: less smoke to see through. */
  let thin = 1;
  const owed: Record<string, number> = {};
  /** How many of something to make now, at `rate` a second. */
  const due = (key: string, rate: number, dt: number): number => {
    const n = (owed[key] ?? 0) + rate * dt * (/^[swh]\d|trail/.test(key) ? thin : 1);
    const whole = Math.floor(n);
    owed[key] = n - whole;
    return whole;
  };
  const threw = new Map<number, number>();
  const yelling = new Map<number, { from: number; until: number }>();
  /** When each of them last coughed. */
  const coughs = new Map<number, number>();
  let now = 0;

  const restart = () => {
    grid?.place(0, 0);
    surface?.draw();
    puffs.clear();
    drops.clear();
    splashes.reset();
    trail.clear();
    laid = '';
    threw.clear();
    yelling.clear();
    coughs.clear();
  };
  const layGrid = (x: number, z: number) => {
    const key = `${x}|${z}`;
    if (laid === key) return;
    laid = key;
    if (!grid) {
      grid = new WaterGrid();
      surface = createWaterSurface(grid);
      scene.add(surface.mesh);
    }
    const solid = (level?.colliders ?? []).filter(
      (b) => b.center.y - b.half.y < 0.2 && b.center.y + b.half.y > 0.3 && b.half.x + b.half.z > 0.8,
    );
    grid.place(
      x,
      z,
      // Nowhere is dead flat: shallow dips, so it lies in puddles.
      (px, pz) => 0.012 * (Math.sin(px * 1.1 + pz * 0.4) + Math.sin(pz * 1.4 - px * 0.5) + 2) * 0.5,
      (px, pz) =>
        solid.some((b) => Math.abs(px - b.center.x) < b.half.x && Math.abs(pz - b.center.z) < b.half.z),
    );
  };

  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  /** The same, `y` metres above the ground there. */
  const over = (x: number, y: number, z: number) => v(x, y + groundY(x, z), z);

  function drawFires(f: Frame, dt: number, eye: { x: number; z: number }): void {
    const fires = f.fires ?? [];
    hot = null;
    // Several fires share the smoke of about one and a half, or it hides the whole fight.
    const share = 1.4 / Math.max(1.4, fires.filter((x) => smokeReach(x.size, x.age, x.out) > 1).length);
    flames.forEach(({ draw, scorch }, i) => {
      const x = fires[i];
      scorch.visible = !!x && !x.own;
      if (!x) {
        draw.group.visible = false;
        return;
      }
      const near = Math.hypot(x.x - eye.x, x.z - eye.z) < 60;
      const alight = x.out === undefined ? 1 : Math.max(0, 1 - x.out / (DIE_S * 0.5));
      if (x.out === undefined || x.out < 20) hot ??= x;
      const b = f.fireWays?.sheet;
      if (x.own || (b && b.down > 0.6 && Math.hypot(x.x - b.x, x.z - b.z) < 1.9)) draw.group.visible = false;
      else {
        const size = x.size * 0.8;
        scorch.position.set(x.x, 0.014 + groundY(x.x, x.z), x.z);
        scorch.scale.setScalar(size * 1.25 * Math.min(1, x.age / 3));
        draw.group.position.set(x.x, x.y + groundY(x.x, x.z), x.z);
        draw.group.scale.set(size, Math.max(0.7, size), size);
        const whoomp = Math.max(0, 1 - Math.abs(x.age - 0.35) / 0.4);
        draw.draw(
          f.t + i * 3,
          alight * (0.35 + 0.75 * x.heat) * Math.min(1, x.age / 0.3) + whoomp * 0.8,
          0,
          cuts,
        );
      }
      if (!near || dt <= 0) return;
      const base = x.y + groundY(x.x, x.z);
      const r = x.size * 0.7;
      if (alight > 0.2)
        for (let n = due(`s${i}`, x.own ? 1 : 2.4 + x.heat * 2, dt); n > 0; n--)
          puffs.add(x.x + spread(r), base + 1.1 + x.heat, x.z + spread(r), {
            up: 2.3,
            vx: spread(0.7),
            vz: spread(0.7),
            r: 0.4,
            grow: 0.9 + x.size * 0.35,
            life: 5,
            color: SMOKE,
          });
      // Water on it: great rolls of steam that go sideways, at everybody.
      for (let n = due(`w${i}`, x.steam * 9 * Math.sqrt(share), dt); n > 0; n--) {
        const a = rnd() * Math.PI * 2;
        puffs.add(x.x + spread(r), base + 0.4, x.z + spread(r), {
          up: 0.9,
          vx: Math.cos(a) * 3.2,
          vz: Math.sin(a) * 3.2,
          r: 0.35,
          grow: 0.7 + rnd() * 0.6,
          life: 6,
          color: rnd() < 0.7 ? STEAM : DIRTY,
        });
      }
      // And all of it rolls out along the ground, over the road and everybody on it, and stays there.
      const reach = smokeReach(x.size, x.age, x.out);
      if (reach > 1) {
        const wet = x.out !== undefined || x.steam > 0.1;
        for (
          let n = due(`h${i}`, (x.own ? 0.5 : share) * Math.min(20, reach * reach * 0.11), dt);
          n > 0;
          n--
        ) {
          const a = rnd() * Math.PI * 2;
          const d = Math.sqrt(rnd()) * reach;
          const shade = rnd();
          const [px, pz] = [x.x + Math.cos(a) * d, x.z + Math.sin(a) * d];
          puffs.add(px, groundY(px, pz) + 0.05 + rnd() * rnd() * 1.9, pz, {
            up: 0.16,
            vx: Math.cos(a) * 0.7,
            vz: Math.sin(a) * 0.7,
            r: 0.3,
            // Fat in the middle, wisps at the edge.
            grow: (0.7 + rnd() * rnd() * 0.9) * (1.1 - (d / reach) * 0.3),
            life: 7 + rnd() * 3,
            color: wet ? (shade < 0.45 ? DIRTY : shade < 0.9 ? STEAM : SOOT) : shade < 0.5 ? SOOT : DIRTY,
          });
        }
      }
    });
  }

  /** The fire that runs: flames all along it, and smoke coming off it. */
  function drawTrail(f: Frame, dt: number, eye: { x: number; z: number }): void {
    const line = [...(f.fireLines ?? []), ...(f.fireWays?.bits ?? [])];
    trail.draw(line, f.t, cuts);
    ways.draw(f, eye);
    const bits = line.length / 3;
    for (let n = bits ? due('trail', Math.min(7, bits * 0.5), dt) : 0; n > 0; n--) {
      const k = Math.floor(rnd() * bits) * 3;
      puffs.add(line[k]! + spread(0.2), 0.7, line[k + 1]! + spread(0.2), {
        up: 1.6,
        vx: spread(0.4),
        vz: spread(0.4),
        r: 0.16,
        grow: 0.5,
        life: 2.6,
        color: SMOKE,
      });
    }
  }

  /** What each of them was last shown doing, to ease from it into the next thing. */
  const posed: { act: string; from: number[]; at: number; shown: number[] }[] = [];
  function drawCrew(f: Frame, dt: number): void {
    const c = f.fireCrew;
    // One body a frame, while the engine is still on its way.
    if (c && crew.length < FIRE_CREW) {
      const i = crew.length;
      const h = createHumanView(CREW_LOOKS[i]!, scene);
      h.gun.visible = h.phone.visible = h.knife.visible = false;
      h.root.visible = false;
      if (hasTank(i)) h.carry.wear(['airTank']);
      crew.push(h);
    }
    crew.forEach((h, i) => {
      const m = c?.men.find((x) => x.i === i);
      h.root.visible = !!m;
      if (!m) return;
      h.root.position.set(m.x, groundY(m.x, m.z) + (m.ride ?? 0), m.z);
      h.root.rotation.set(0, m.yaw, 0);
      h.carry.hold(toolOf(i, m.act));
      const legs = m.act === 'walk' || m.act === 'run' || m.act === 'panic' || m.act === 'bucketRun';
      const pose = (m.ride ? ON_COT : crewPose(m.act, m.for, i)).slice();
      // From one thing to the next in a quarter of a second, instead of between two pictures.
      const p = (posed[i] ??= { act: m.act, from: pose, at: -9, shown: pose });
      if (p.act !== m.act) {
        const fresh = m.for < 0.5 && !m.body && !m.ride && f.t >= p.at;
        Object.assign(p, { act: m.act, from: p.shown, at: fresh ? f.t - m.for : -9 });
      }
      const into = (f.t - p.at) / CHANGE_S;
      if (into >= 0 && into < 1) {
        const k = into * into * (3 - 2 * into);
        for (let n = 0; n < pose.length; n++) pose[n] = p.from[n]! + (pose[n]! - p.from[n]!) * k;
      }
      p.shown = pose.slice();
      const hack = f.t - (coughs.get(i) ?? -9);
      const choking = hack >= 0 && hack < COUGH_S;
      // A Real Call: the sim leaves faces and gestures to the video, so only the cough and the yell show.
      const plain = !f.acting?.[fireWho(i)];
      if (choking && plain)
        layBeat(pose, 'cough', hack, { arms: m.act === 'stand' ? 'both' : 'none', size: 1.25 });
      const y = yelling.get(i);
      const loud = y && f.t >= y.from && f.t < y.until;
      // Lips on the recording where there is one; a scream or a line without one flaps.
      const open = loud ? 2 + (Math.sin((f.t - y.from) * 19) > -0.3 ? 1 : 0) : choking ? 2 : 0;
      drawOther(h, fireWho(i), f, 501 + i, {
        pose,
        limp: m.body,
        x: m.x,
        z: m.z,
        yaw: m.yaw,
        eyes: null,
        heard: m.act === 'stand' || m.act === 'walk' ? hearing?.(i) : null,
        tall: 1.4,
        armsHeld: m.act !== 'stand' && m.act !== 'run',
        face:
          m.act === 'down'
            ? (hurt?.(fireWho(i)) ?? 'out')
            : m.body || (plain && (m.act === 'panic' || loud || choking))
              ? 'pain'
              : sore?.(fireWho(i)),
        slot: fireSlot(i),
        open,
      });
      if (m.y) h.root.position.y += m.y;
      if (dt <= 0) return;
      if (legs && grid && !grid.dry && grid.depthAt(m.x, m.z) > 0.006)
        for (let n = due(`f${i}`, 5, dt); n > 0; n--) {
          grid.push(m.x, m.z, 1.6);
          drops.burst(m.x, 0.05, m.z, 2, 1.1, 0.022);
        }
      if (m.act === 'extinguish')
        for (let n = due('can', 5, dt); n > 0; n--)
          puffs.add(m.x + Math.sin(m.yaw) * 0.8, 0.95, m.z + Math.cos(m.yaw) * 0.8, {
            up: 0.1,
            vx: Math.sin(m.yaw) * 3 + spread(0.4),
            vz: Math.cos(m.yaw) * 3 + spread(0.4),
            r: 0.09,
            grow: 0.5,
            life: 2.4,
            color: 0xf4f6f8,
          });
      const before = threw.get(i) ?? 9;
      const at = m.act === 'throw' ? m.for : 9;
      threw.set(i, at);
      if (at >= THROW_AT && at < 9 && before < THROW_AT)
        for (let n = 0; n < 26; n++) {
          const a = m.yaw + spread(0.22);
          const s = 3.6 + rnd() * 2.8;
          drops.throw(
            m.x + Math.sin(m.yaw) * 0.6,
            1.1 + spread(0.12),
            m.z + Math.cos(m.yaw) * 0.6,
            Math.sin(a) * s,
            1.6 + rnd(),
            Math.cos(a) * s,
            0.04 + rnd() * 0.05,
          );
        }
    });
    drawHoses(f);
  }

  function drawHoses(f: Frame): void {
    const car = f.cars?.find((x) => x.engine);
    hoses.forEach((hose, n) => {
      const man = f.fireCrew?.men.find((x) => x.i === HOSE_MEN[n]);
      // In an officer's hands, or on the ground by itself?
      const held = f.fireCrew?.held?.find((x) => x.man === HOSE_MEN[n]);
      const loose = !!held && held.oi === undefined;
      const m = held ? { ...held, i: held.man, act: loose ? 'fallen' : 'hose' } : man;
      hose.mesh.visible =
        !!held ||
        (!!m && m.act !== 'down' && !f.fireWays?.sheet && !f.fireCrew?.jets.some((x) => x.man >= 20));
      hose.nozzle.visible = hose.mesh.visible && !(held?.oi !== undefined && held.oi === me);
      if (!m || !hose.mesh.visible) return;
      const [s, c] = [Math.sin(m.yaw), Math.cos(m.yaw)];
      const low = m.act === 'fallen' || m.act === 'tased' || m.act === 'getUp';
      const high = m.act === 'whip' ? 1.2 : 0.8;
      // The nozzle points where the water goes, and the hands are on it.
      const j = f.fireCrew?.jets.find((x) => x.man === m.i);
      const flat = j ? Math.hypot(j.vx, j.vz) : 1;
      hose.nozzle.position.set(m.x + s * 0.42, (low ? 0.35 : high) + groundY(m.x, m.z), m.z + c * 0.42);
      hose.nozzle.rotation.set(j ? -Math.atan2(j.vy, flat) : 0.2, j ? Math.atan2(j.vx, j.vz) : m.yaw, 0);
      if (loose && j) hose.nozzle.position.set(j.x, j.y, j.z);
      const back = hose.nozzle.localToWorld(v(0, -0.05, -0.3));
      const pts = [
        back,
        over(m.x - s * 0.05 - c * 0.26, low ? 0.2 : high * 0.85, m.z - c * 0.05 + s * 0.26),
        over(m.x - s * 0.75 - c * 0.2, low ? 0.05 : 0.34, m.z - c * 0.75 + s * 0.2),
        over(m.x - s * 1.35, 0.05, m.z - c * 1.35),
      ];
      const from = pts[3]!;
      // The pump panel is in the middle of whichever side of the engine faces them.
      let to = over(m.x - s * 7, 0.05, m.z - c * 7);
      if (car) {
        const [cs, cc] = [Math.sin(car.yaw), Math.cos(car.yaw)];
        const sd = (m.x - car.pos.x) * cc - (m.z - car.pos.z) * cs > 0 ? 1 : -1;
        const along = 0.55 - n * 0.35;
        const spot = (out: number, y: number) =>
          over(car.pos.x + cc * sd * out + cs * along, y, car.pos.z - cs * sd * out + cc * along);
        to = spot(ENGINE_HALF.x + 0.75, 0.05);
        const wall = spot(ENGINE_HALF.x - 0.02, 0.92);
        wind(pts, from, to, n);
        pts.push(to, spot(ENGINE_HALF.x + 0.32, 0.6), wall);
      } else {
        wind(pts, from, to, n);
        pts.push(to);
      }
      hose.lay(pts);
    });
  }
  /** Loops on the ground between two places, always the same ones for the same hose. */
  function wind(pts: THREE.Vector3[], a: THREE.Vector3, b: THREE.Vector3, n: number): void {
    const d = Math.hypot(b.x - a.x, b.z - a.z);
    if (d < 0.8) return;
    const [ux, uz] = [(b.x - a.x) / d, (b.z - a.z) / d];
    const w = Math.min(0.9, d * 0.12) * (n % 2 ? -1 : 1);
    for (const [k, off] of [
      [0.25, 1],
      [0.5, -0.8],
      [0.75, 0.7],
    ] as const)
      pts.push(over(a.x + (b.x - a.x) * k + uz * w * off, 0.05, a.z + (b.z - a.z) * k - ux * w * off));
  }

  function drawWater(f: Frame, dt: number, eye: { x: number; y: number; z: number }): void {
    const c = f.fireCrew;
    const spot = hot ?? f.fires?.[0];
    if (c?.jets.length && spot) layGrid(spot.x, spot.z);
    for (const j of c?.jets ?? []) {
      const gun = j.man >= 20;
      if (f.fireWays?.foamy || (!HOSE_MEN.includes(j.man) && !gun)) continue;
      // An officer's comes from their eye's height in the rules; anybody else sees it leave the nozzle at their hip.
      const lift = j.by !== undefined && j.by !== me && j.t > 0.12 ? Math.max(0, j.y - 0.95) : 0;
      const count = due(`j${j.man}`, gun ? 60 : RATE, dt);
      for (let n = 0; n < count; n++) {
        // Spread over the frame, so the stream is even at any frame rate.
        const back = ((n + rnd()) / count) * dt;
        const p = jetAt(j, back);
        if (lift) p.y -= lift * (1 - back / j.t);
        const w = 1 + spread(0.045);
        drops.throw(
          p.x,
          p.y,
          p.z,
          j.vx * w + spread(0.25),
          (j.vy + lift / j.t) * w - 9.8 * back + spread(0.25),
          j.vz * w + spread(0.25),
          gun ? 0.085 + rnd() * 0.05 : (j.by === undefined ? 0.034 : 0.044) + rnd() * 0.022,
          j.hit ? j.t - back : undefined,
        );
      }
    }
    drops.update(dt, eye);
    if (grid && surface && grid.update(dt)) surface.draw();
  }

  return {
    crew,
    mine(oi) {
      me = oi;
    },
    setLevel(next) {
      level = next;
      // The same men come to the next fire: whole again, helmets on.
      for (const h of crew) h.heal();
      restart();
    },
    note(e) {
      if (e.type === 'yell') yelling.set(e.man, { from: e.t, until: e.t + e.dur });
      else if (e.type === 'cough' && e.who.startsWith('fire:')) coughs.set(Number(e.who.slice(5)), e.t);
      else if (e.type === 'soaked' && Math.abs(e.t - now) < 0.5)
        drops.burst(e.at.x, 1, e.at.z, e.man === undefined ? 8 : 22, 2.4, 0.035);
    },
    apply(f, eye, lying, up, hears) {
      hearing = hears;
      hurt = lying;
      sore = up;
      now = f.t;
      const gap = f.t - last;
      last = f.t;
      if (gap < 0 || gap > 0.6) restart();
      const dt = gap > 0 && gap <= 0.6 ? Math.min(gap, 0.1) : 0;
      const busy =
        f.fires ||
        f.fireLines ||
        f.fireWays ||
        f.fireCrew ||
        drops.count() ||
        puffs.count() ||
        (grid && !grid.dry);
      if (!busy && !crew.some((h) => h.root.visible)) {
        for (const x of flames) x.draw.group.visible = x.scorch.visible = false;
        ways.draw(f, eye);
        return;
      }
      cuts = cutsOf(f);
      thin = f.fireWays?.foamy ? 0.45 : 1;
      drawFires(f, dt, eye);
      drawTrail(f, dt, eye);
      drawCrew(f, dt);
      drawWater(f, dt, eye);
      puffs.update(dt, eye, cuts);
    },
  };
}
