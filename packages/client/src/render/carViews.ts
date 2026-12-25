import * as THREE from 'three';
import { lampLevel } from './timeOfDay';
import { trafficPlate } from '@ci/shared';
import { TRUNK_OPEN_S, type Frame } from '@ci/sim';
import { buildAmbulance } from './ambulance';
import { buildFireEngine } from './fireEngine';
import { buildRailTruck, RAIL_TOP } from './railKit';
import { buildCar, currentLivery, type CarView } from './car';
import { createDashStuff } from './dashStuff';
import { newMotion, skidding, stepMotion, type MotionState } from './carMotion';
import { carSits } from './terrain';
import { createSkidMarks } from './skidMarks';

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
    l.view.group.traverse((o) => (o as THREE.Mesh).geometry?.dispose());
    if (l.red && l.blue && l.head && l.cabin)
      park({ red: l.red, blue: l.blue, head: l.head, cabin: l.cabin });
  };

  const keyOf = (c: Car) =>
    c.ambulance
      ? c.engine
        ? 'fireEngine'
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
    if (c.ambulance) return { key, view: buildAmbulance(root) };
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
        if (live[i]?.key === keyOf(c)) return;
        if (live[i]) drop(live[i]!);
        live[i] = add(c);
      });
      const ph = (t * 1.6) % 1;
      const on = Math.sin(t * 44) > -0.2;
      list.forEach((c, i) => {
        const l = live[i]!;
        // On flat tyres the car sits on its rims, down at whichever corners have gone.
        const fl = c.flats ?? 0;
        const bit = (n: number) => (fl >> n) & 1;
        // The body pitches, leans and bobs with the driving (gentler around you in the seat, so
        // the cabin doesn't swing through the camera).
        const m = stepMotion((l.motion ??= newMotion()), c, t);
        const seated = !!eye && Math.hypot(eye.x - c.pos.x, eye.z - c.pos.z) < (c.ambulance ? 1.5 : 1.3);
        const sway = c.engine ? 0.5 : seated ? 0.45 : c.ambulance ? 0.8 : 1;
        l.dash?.update(m, t);
        l.tyres = skids.track(c, skidding(m, c.speed), l.tyres ?? null);
        const sits = carSits(c.pos, c.yaw);
        l.view.group.position.set(
          c.pos.x,
          sits.y + (fl ? -0.035 : 0) + (c.hirail ? RAIL_TOP : 0) + m.heave * sway,
          c.pos.z,
        );
        l.view.group.rotation.order = 'YXZ';
        l.view.group.rotation.set(
          (bit(0) + bit(1) - bit(2) - bit(3)) * 0.012 + m.pitch * sway - sits.nose,
          c.yaw,
          (bit(1) + bit(3) - bit(0) - bit(2)) * 0.02 + m.roll * sway + sits.left,
        );
        if (l.beacon) l.beacon.emissiveIntensity = 0.4 + 9 * Math.max(0, Math.sin(t * 7)) ** 3;
        if (l.view.rearDoor) l.view.rearDoor.rotation.y = c.rear ?? 0;
        l.view.openBack?.(c.rear ?? 0);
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
    },
    clear(): void {
      for (const l of live) drop(l);
      live = [];
      skids.clear();
    },
  };
}
export type CarViews = ReturnType<typeof createCarViews>;
