import * as THREE from 'three';
import { tyresSlide } from '../audio/carAudio';
import { lampLevel } from './timeOfDay';
import { trafficPlate } from '@ci/shared';
import { AMBULANCE_HALF, ENGINE_HALF, PIT_TILT, TRUNK_OPEN_S, type Frame } from '@ci/sim';
import { buildAmbulance } from './ambulance';
import { char, wreckPose } from './boomFx';
import { buildFireEngine } from './fireEngine';
import { buildRailTruck, RAIL_TOP } from './railKit';
import { buildCar, currentLivery, type CarView } from './car';
import { createDashStuff } from './dashStuff';
import { newMotion, skidding, stepMotion, type MotionState } from './carMotion';
import { carSits } from './terrain';
import { createSkidMarks } from './skidMarks';
import { dentCar } from './dents';
import { createTyreSmoke } from './tyreSmoke';
import { createClods } from './clods';
import { drove, steered } from './wheels';
import { elsewhere } from './elsewhere';

type Car = NonNullable<Frame['cars']>[number];
/** Police cars a call can have at once: yours and Unit 14's. */
const POLICE_CARS = 2;
type Live = {
  key: string;
  view: CarView;
  red?: THREE.PointLight;
  blue?: THREE.PointLight;
  head?: THREE.SpotLight;
  cabin?: THREE.PointLight;
  /** The rail truck's orange light. */
  beacon?: THREE.MeshToonMaterial;
  /** Body lean and bounce (drawn only), and where the rear tyres were while skidding. */
  motion?: MotionState;
  tyres?: { x: number; z: number }[] | null;
  ruts?: { x: number; z: number }[] | null;
  /** Where it was in the last picture, so its wheels turn by what it drove. */
  at?: { x: number; z: number; yaw: number };
  /** How far its front wheels are turned (rad). */
  steer?: number;
  /** Dents already in its panels, and its indicator lamps (made when first used). */
  dented?: number;
  flat?: boolean;
  blinkers?: THREE.Mesh[];
  /** What lies loose on a patrol car's dashboard. */
  dash?: ReturnType<typeof createDashStuff>;
};

/**
 * The cars of a world, drawn from each frame. Police cars get a light bar that strobes while the
 * lights are on and real headlights; ambient traffic is plain paint with glowing lamps only (a
 * dozen spotlights would cost more than they show).
 */
export function createCarViews(scene: THREE.Scene) {
  const root = new THREE.Group();
  root.name = 'cars';
  scene.add(root);
  let live: Live[] = [];
  const skids = createSkidMarks(root);
  const ruts = createSkidMarks(root, true);
  const smoke = createTyreSmoke(root);
  const clods = createClods(root);
  const amber = new THREE.MeshBasicMaterial({ color: 0xff9a1f });
  const lampGeo = new THREE.BoxGeometry(0.16, 0.13, 0.08);
  const blinkersOn = (g: THREE.Object3D) =>
    [-1, 1].flatMap((x) =>
      [-2.36, 2.3].map((z) => {
        const m = new THREE.Mesh(lampGeo, amber);
        m.position.set(x * 0.82, 0.72, z);
        m.userData.side = x;
        g.add(m);
        return m;
      }),
    );

  type Rig = {
    red: THREE.PointLight;
    blue: THREE.PointLight;
    head: THREE.SpotLight;
    cabin: THREE.PointLight;
  };
  const lightRig = (): Rig => {
    const red = new THREE.PointLight(0xff2014, 0, 15, 2);
    red.position.set(0.3, 1.9, -0.2);
    const blue = new THREE.PointLight(0x2a50ff, 0, 15, 2);
    blue.position.set(-0.3, 1.9, -0.2);
    const head = new THREE.SpotLight(0xfff4e0, 0, 40, 0.5, 0.6, 2);
    head.position.set(0, 0.8, 2.2);
    head.target.position.set(0, 0, 14);
    // A dim warm dome light, on only while you sit inside: without it the cabin is lit by the night
    // sky alone and the white door frames turn purple.
    const cabin = new THREE.PointLight(0xffdfb4, 0, 2.6, 2);
    cabin.position.set(0, 1.32, 0.15);
    return { red, blue, head, cabin };
  };
  /**
   * Light bars for every police car a call can have (yours and Unit 14's), in the scene from the
   * start at zero brightness. A light joining the scene mid-call changes the light count, which
   * makes every material rebuild its shader: the freeze when backup pulled up.
   */
  const spare: Rig[] = [];
  const park = (r: Rig) => {
    r.red.intensity = r.blue.intensity = r.head.intensity = r.cabin.intensity = 0;
    root.add(r.red, r.blue, r.head, r.head.target, r.cabin);
    spare.push(r);
  };
  for (let i = 0; i < POLICE_CARS; i++) park(lightRig());
  const drop = (l: Live) => {
    root.remove(l.view.group);
    // Free what the car held on the graphics card (plan W15): cars are rebuilt for every call.
    l.view.group.traverse((o) => {
      const g = (o as THREE.Mesh).geometry as THREE.BufferGeometry | undefined;
      if (g && g !== lampGeo) g.dispose();
    });
    if (l.red && l.blue && l.head && l.cabin)
      park({ red: l.red, blue: l.blue, head: l.head, cabin: l.cabin });
  };

  const keyOf = (c: Car) =>
    c.ambulance
      ? c.engine
        ? 'fireEngine'
        : c.wreck !== undefined
          ? 'ambulanceWreck'
          : 'ambulance'
      : c.hirail
        ? 'railTruck'
        : c.police
          ? c.suv
            ? 'suv'
            : `police:${currentLivery()}`
          : `car${c.color ?? 0x6e7378}`;

  function add(c: Car): Live {
    const key = keyOf(c);
    if (c.engine) return { key, view: buildFireEngine(root) };
    if (c.ambulance) {
      const view = buildAmbulance(root);
      if (c.wreck !== undefined) char(view.group);
      return { key, view };
    }
    if (c.hirail) {
      const view = buildRailTruck(root);
      return { key, view, beacon: view.beacon };
    }
    if (!c.police) {
      const view = buildCar(
        { x: 0, y: 0, z: 0 },
        {
          color: c.color ?? 0x6e7378,
          police: false,
          headOn: true,
          plate: trafficPlate(c.color),
        },
        root,
      );
      return { key, view };
    }
    const view = buildCar(
      { x: 0, y: 0, z: 0 },
      {
        color: 0x101216,
        police: true,
        headOn: true,
        plate: 'HC-0012',
        ...(c.suv ? { type: 'patrolSuv' as const } : {}),
      },
      root,
    );
    // More police cars than light rigs (the line of cars in a pursuit): the extra ones make do with
    // glowing bars. A new light mid-scene would rebuild every shader, which is a freeze.
    const rig = spare.pop();
    const dash = createDashStuff(view.group);
    if (!rig) return { key, view, dash };
    rig.head.intensity = 120 * lampLevel();
    view.group.add(rig.red, rig.blue, rig.head, rig.head.target, rig.cabin);
    const { red, blue, head, cabin } = rig;
    return { key, view, red, blue, head, cabin, dash };
  }

  return {
    /** Places the cars from a frame and runs their light bars at time `t`. */
    apply(cars: readonly Car[] | undefined, t: number, eye?: { x: number; z: number }): void {
      const list = cars ?? [];
      while (live.length > list.length) drop(live.pop()!);
      list.forEach((c, i) => {
        // (Fewer dents than are drawn: a replay went back to before the crash.)
        // (New tyres in place of flat ones: `elsewhere.cars` took the rubber off those.)
        const same = live[i]?.key === keyOf(c) && !(elsewhere.cars && live[i]!.flat && !c.flats);
        if (same && (live[i]!.dented ?? 0) <= (c.dents?.length ?? 0)) return;
        if (live[i]) drop(live[i]!);
        live[i] = add(c);
      });
      const ph = (t * 1.6) % 1;
      const on = Math.sin(t * 44) > -0.2;
      const lent = elsewhere.cars;
      lent?.picture(list as Car[], t);
      lent?.marks((ax, az, bx, bz, dark, wide) => (dark < 0 ? ruts : skids).lay(ax, az, bx, bz, dark, wide));
      list.forEach((c, i) => {
        const l = live[i]!;
        // On flat tyres the car sits on its rims, down at whichever corners have gone.
        // (In Unity each wheel goes down by itself.)
        const fl = lent ? 0 : (c.flats ?? 0);
        l.flat = !!c.flats;
        const bit = (n: number) => (fl >> n) & 1;
        // The body pitches, leans and bobs with the driving (gentler around you in the seat, so
        // the cabin doesn't swing through the camera).
        const m = stepMotion((l.motion ??= newMotion()), c, t);
        const seated = !!eye && Math.hypot(eye.x - c.pos.x, eye.z - c.pos.z) < (c.ambulance ? 1.5 : 1.3);
        // (In Unity the springs are its own; `m` then only tells how hard it brakes and turns.)
        const body = lent?.sits(i) ?? m;
        const sway = c.engine ? 0.5 : seated ? 0.45 : c.ambulance ? 0.8 : 1;
        const slid = l.dash && lent?.dash?.(i);
        if (slid) l.dash!.put(slid);
        else l.dash?.update(m, t);
        const slides = tyresSlide(c);
        l.tyres = skids.track(c, !lent && !c.mud && (slides || skidding(m, c.speed)), l.tyres ?? null);
        if (slides) smoke.from(c, t);
        l.ruts = ruts.track(c, !lent && !!c.mud, l.ruts ?? null);
        if (c.mud) clods.throw(c, t);
        const went = drove(l.at, c.pos, c.yaw);
        l.steer = steered(l.steer ?? 0, went, c.yaw - (l.at?.yaw ?? c.yaw), c.engine ? 4.2 : undefined);
        l.view.roll?.(went, l.steer);
        l.at = { x: c.pos.x, z: c.pos.z, yaw: c.yaw };
        const hurt = c.dents?.length ?? 0;
        if (hurt > (l.dented ?? 0)) {
          dentCar(
            l.view.group,
            c.dents!.slice(l.dented ?? 0),
            c.engine ? ENGINE_HALF : c.ambulance ? AMBULANCE_HALF : undefined,
          );
          l.dented = hurt;
        }
        if (c.blink) l.blinkers ??= blinkersOn(l.view.group);
        for (const b of l.blinkers ?? [])
          b.visible = !!c.blink && b.userData.side === c.blink && (t * 1.5) % 1 < 0.55;
        const sits = carSits(c.pos, c.yaw);
        // Blown up: off the ground with it, and down again.
        const w = c.wreck === undefined ? null : wreckPose(t - c.wreck);
        l.view.group.position.set(
          c.pos.x,
          sits.y +
            (fl ? -0.035 : 0) +
            (c.hirail ? RAIL_TOP : 0) +
            body.heave * sway -
            Math.abs(c.pit ?? 0) * 0.45 +
            (w?.up ?? 0),
          c.pos.z,
        );
        l.view.group.rotation.order = 'YXZ';
        l.view.group.rotation.set(
          (bit(0) + bit(1) - bit(2) - bit(3)) * 0.012 +
            body.pitch * sway -
            sits.nose +
            (c.pit ?? 0) * PIT_TILT +
            (w?.nose ?? 0),
          c.yaw,
          (bit(1) + bit(3) - bit(0) - bit(2)) * 0.02 + body.roll * sway + sits.left + (w?.lean ?? 0),
        );
        lent?.placed(i, l.view.group, sway);
        if (w) return;
        if (l.beacon) l.beacon.emissiveIntensity = 0.4 + 9 * Math.max(0, Math.sin(t * 7)) ** 3;
        if (l.view.rearDoor) l.view.rearDoor.rotation.y = c.rear ?? 0;
        l.view.openBack?.(c.leaves?.[0] ?? c.rear ?? 0, c.leaves?.[1] ?? c.rear ?? 0);
        l.view.openCab?.(c.leaves?.[2] ?? 0, c.leaves?.[3] ?? 0);
        l.view.setGlass?.(c.glass ?? 0);
        const tr = l.view.trunk;
        if (tr) {
          // Up fast, a moment's hold, then down (TRUNK_OPEN_S seconds in all, as the sim has it).
          const since = c.trunkAt === undefined ? Infinity : t - c.trunkAt;
          const k =
            since < 0 || since >= TRUNK_OPEN_S ? 0 : Math.min(1, since / 0.35, (TRUNK_OPEN_S - since) / 0.5);
          tr.lid.rotation.x = -k * 1.25;
          tr.inside.visible = k > 0.05;
          tr.strips.forEach((s, n) => (s.visible = n < (c.strips ?? 0)));
        }
        const r = c.lights && ph < 0.5 && on ? 1 : 0;
        const b = c.lights && ph >= 0.5 && on ? 1 : 0;
        // Seen from the driver's seat the bar is on the roof above you: it tints the cabin, it
        // doesn't flood it.
        // Stood at the SUV's open door, the bar mustn't paint the face you are talking to.
        const atDoor = !!c.rear && !!eye && Math.hypot(eye.x - c.pos.x, eye.z - c.pos.z) < 4;
        const k = seated ? 0.2 : atDoor ? 0.12 : 1;
        if (l.red) l.red.intensity = r * 80 * k;
        if (l.blue) l.blue.intensity = b * 95 * k;
        if (l.cabin) l.cabin.intensity = seated ? 1.3 : 0;
        if (l.view.lightMats && c.ambulance) {
          // Red and white, out of step with the police bars.
          const fast = Math.sin(t * 31) > 0;
          l.view.lightMats.red.emissiveIntensity = c.lights && fast ? 9 : 0;
          l.view.lightMats.blue.emissiveIntensity = c.lights && !fast && on ? 6 : 0;
        } else if (l.view.lightMats) {
          l.view.lightMats.red.emissiveIntensity = r * 9;
          l.view.lightMats.blue.emissiveIntensity = b * 11;
        }
      });
      clods.apply(t);
      smoke.apply(t, eye);
    },
    clear(): void {
      for (const l of live) drop(l);
      live = [];
      elsewhere.cars?.clear();
      skids.clear();
      ruts.clear();
      smoke.clear();
    },
  };
}
export type CarViews = ReturnType<typeof createCarViews>;
