import * as THREE from 'three';
import { Batch, type Frame } from './batch';
import { carGeometry, type CarType } from './carShapes';
import { toon, toonUnique } from './style';

/**
 * Cars that never drive: the car lot, the carports, the police yard, the wrecks. They have the same bodies as the
 * traffic, poured into the town's own batch, because a full car model costs about 70 draws. The glass is dark, so
 * the inside is left out.
 */
let shared: Record<string, THREE.Material> | null = null;
function mats(): Record<string, THREE.Material> {
  if (shared) return shared;
  const black = toon(0x1a1b22);
  const metal = toon(0x9ca2ac);
  const glass = toonUnique({ color: 0x1c2630, raw: true });
  shared = {
    dark: black,
    trim: black,
    sill: black,
    rubber: black,
    push: black,
    bumper: toon(0x2b2d33),
    chrome: metal,
    rim: metal,
    clear: metal,
    glass,
    glassDoor: glass,
    tint: glass,
    head: toon(0xb8bfc4),
    tail: toon(0x8a1410),
    amber: toon(0xc8741a),
    red: toon(0xd02a2a),
    blue: toon(0x2a52d0),
    headOn: toonUnique({ color: 0xfff6d8, emissive: 0xfff2c0, emissiveIntensity: 2, raw: true }),
    blocks: toon(0x8a8478),
  };
  return shared;
}

export type StillCar = {
  color: number;
  type?: Exclude<CarType, 'workTruck' | 'patrolSuv'>;
  police?: boolean;
  /** Its front wheels are gone and it stands on blocks. */
  wreck?: boolean;
  headOn?: boolean;
};

/** From afar one plain roller does for the two tyres of an axle; the car's dark belly hides its middle. */
const tyres = (a?: { r: number; z: number }) =>
  a && new THREE.CylinderGeometry(0.34, 0.34, 1.96, 10).rotateZ(Math.PI / 2).translate(0, a.r, a.z);
/** And one straight bar, front to back, for the two bumpers with their angled corners. */
const bumpers = () => new THREE.BoxGeometry(1.72, 0.23, 4.78).translate(0, 0.46, 0);

export function stillCar(b: Batch, f: Frame, car: StillCar): void {
  const m = mats();
  const paint = toon(car.color);
  const one = new Batch();
  /** What a car still shows from across the town; the rest of it is thinner than a pixel there. */
  const bold = new Set(['paint', 'door', 'glass', 'glassDoor', 'bumper', 'rubber', 'tail', 'red', 'blue']);
  const { body, axles } = carGeometry(car.type ?? 'sedan', !!car.police);
  for (const [key, geo] of Object.entries(body)) {
    if (car.wreck && key.startsWith('F:')) continue;
    const part = key.replace(/^[LRFB]:/, '');
    // The cabin's own walls and dashboard: nobody sees them through dark glass.
    if (part === 'lining') continue;
    const mat =
      part === 'paint'
        ? paint
        : part === 'door'
          ? car.police
            ? toon(0xf2f2ee)
            : paint
          : part === 'head' && car.headOn
            ? m.headOn
            : m[part];
    const far = part === 'bumper' ? bumpers() : tyres(axles.find((a) => key === `${a.key}:rubber`));
    if (mat) one.add(mat, geo, 0, 0, 0, { small: !bold.has(part), far });
  }
  // The traffic's wheel faces are a picture; here a hub with three bars does (one piece through both wheels).
  if (!car.police)
    for (const a of axles) {
      if (car.wreck && a.key === 'F') continue;
      one.add(m.rim!, new THREE.CylinderGeometry(0.21, 0.21, 1.985, 12), 0, a.r, a.z, {
        rz: Math.PI / 2,
        far: new THREE.CylinderGeometry(0.21, 0.21, 1.985, 8),
      });
      for (let i = 0; i < 3; i++)
        one.add(m.dark!, new THREE.BoxGeometry(1.995, 0.36, 0.04), 0, a.r, a.z, {
          rx: (i * Math.PI) / 3,
          small: true,
        });
    }
  one.box(m.dark!, 1.62, 0.2, 4.1, 0, 0.27, 0);
  if (car.wreck) for (const s of [-1, 1]) one.box(m.blocks!, 0.4, 0.26, 0.45, s * 0.62, 0.13, 1.45);
  one.moveInto(b, new THREE.Matrix4().makeRotationY(f.ry).setPosition(f.x, f.y, f.z));
}
