import * as THREE from 'three';
import { FIRE_CREW, FIRE_SEX, type CrewAct } from '@ci/sim';
import type { HumanColors } from './humanView';
import { patch, shove, strap, type BodyFit } from './bodyFit';
import { paint, PartKit, shine } from './partKit';
import { toon } from './style';

/** What the fire department carries and wears, and who they are. Used by `carryKit.ts` and `fireDepartment.ts`. */
const H = Math.PI / 2;
const RED = 0xc22a20;
const STEEL = 0xb8bec6;
const BRASS = 0xc99a3a;
const WOOD = 0xd8a24a;
/** Paint you can see the inside of. */
const both = (hex: number) => toon(hex, { side: THREE.DoubleSide, emissive: hex, emissiveIntensity: 0.15 });

/** Things in the right fist: +z points out along the arm, +y is up when the forearm is level. */
export const FIRE_HOLDS: Record<string, () => THREE.Group> = {
  /** The end of a fire hose: a brass coupling, a fat barrel with a grip, and a wide lip. */
  fireNozzle: () =>
    new PartKit()
      .tube(0xe8d9a8, [0.042, 0.042, 0.3], [0, -0.03, -0.2], [H - 0.25, 0, 0], 12)
      .add(paint(BRASS, 0.35), new THREE.CylinderGeometry(0.052, 0.052, 0.06, 12), [0, 0, -0.03], [H, 0, 0])
      .tube(0x1c1c20, [0.046, 0.05, 0.17], [0, 0, 0.08], [H, 0, 0], 12)
      .tube(RED, [0.053, 0.053, 0.03], [0, 0, 0.13], [H, 0, 0], 12)
      .add(paint(STEEL, 0.35), new THREE.CylinderGeometry(0.06, 0.044, 0.1, 14), [0, 0, 0.21], [H, 0, 0])
      .tube(0x101214, [0.046, 0.046, 0.012], [0, 0, 0.258], [H, 0, 0], 12)
      .tube(0x1c1c20, [0.024, 0.026, 0.14], [0, -0.09, 0.04], [0.25, 0, 0], 10)
      .box(0xf0c020, [0.075, 0.014, 0.014], [0, 0.065, 0.02])
      .box(0xf0c020, [0.014, 0.05, 0.014], [-0.03, 0.04, 0.02])
      .box(0xf0c020, [0.014, 0.05, 0.014], [0.03, 0.04, 0.02])
      .build('hold:fireNozzle'),
  /** A red bucket with FIRE on it in spirit: a white band, a wire handle. Hangs between both hands. */
  bucket: () => {
    const k = new PartKit();
    k.add(both(RED), new THREE.CylinderGeometry(0.17, 0.125, 0.27, 16, 1, true), [0.2, -0.13, 0.06]);
    k.tube(RED, [0.127, 0.125, 0.014], [0.2, -0.258, 0.06], [0, 0, 0], 16);
    k.add(
      paint(0xf2efe6, 0.1),
      new THREE.CylinderGeometry(0.163, 0.152, 0.07, 16, 1, true),
      [0.2, -0.1, 0.06],
    );
    k.add(paint(STEEL, 0.35), new THREE.TorusGeometry(0.172, 0.009, 6, 18), [0.2, 0.005, 0.06], [H, 0, 0]);
    k.add(paint(STEEL, 0.35), new THREE.TorusGeometry(0.172, 0.006, 5, 14, Math.PI), [0.2, 0.005, 0.06]);
    k.add(paint(0x6fb0d0, 0.3), new THREE.CircleGeometry(0.155, 16), [0.2, -0.04, 0.06], [-H, 0, 0]);
    return k.build('hold:bucket');
  },
  /** A fire axe: long yellow handle, red head with a pick on the back and a bright edge. */
  fireAxe: () =>
    new PartKit()
      .tube(WOOD, [0.017, 0.02, 0.72], [0.02, 0.17, 0], [0, 0, 0], 10)
      .tube(0x1c1c20, [0.023, 0.024, 0.2], [0.02, -0.08, 0], [0, 0, 0], 10)
      .box(RED, [0.035, 0.1, 0.12], [0.02, 0.49, 0.02])
      .add(
        paint(RED, 0.2),
        new THREE.CylinderGeometry(0.105, 0.105, 0.028, 3),
        [0.02, 0.49, 0.1],
        [0, H * 2, H],
      )
      .add(paint(0xdfe4ea, 0.4), new THREE.BoxGeometry(0.014, 0.19, 0.022), [0.02, 0.49, 0.155])
      .add(paint(STEEL, 0.35), new THREE.ConeGeometry(0.03, 0.14, 6), [0.02, 0.49, -0.1], [-H, 0, 0])
      .build('hold:fireAxe'),
  /** A megaphone, its mouth away from the holder's. */
  megaphone: () =>
    new PartKit()
      .add(both(0xf0ece0), new THREE.CylinderGeometry(0.045, 0.13, 0.25, 16, 1, true), [0.03, -0.17, 0.06])
      .add(both(RED), new THREE.CylinderGeometry(0.13, 0.142, 0.035, 16, 1, true), [0.03, -0.31, 0.06])
      .tube(RED, [0.05, 0.047, 0.09], [0.03, -0.01, 0.06], [0, 0, 0], 14)
      .tube(0x1c1c20, [0.035, 0.03, 0.03], [0.03, 0.045, 0.06], [0, 0, 0], 14)
      .tube(0x3a3c42, [0.04, 0.04, 0.02], [0.03, -0.26, 0.06], [0, 0, 0], 12)
      // Its handle, along the back of it.
      .tube(0x1c1c20, [0.018, 0.018, 0.15], [0.03, -0.045, -0.07], [0, 0, 0], 10)
      .box(0x1c1c20, [0.026, 0.02, 0.1], [0.03, 0.025, -0.03])
      .box(0x1c1c20, [0.026, 0.02, 0.1], [0.03, -0.115, -0.03])
      .add(shine(0xff4030, 1.4), new THREE.SphereGeometry(0.009, 6, 5), [0.03, 0.01, 0.112])
      .build('hold:megaphone'),
};

/** One shoulder strap of something on the back: down the chest, over the shoulder, round the side. */
export function harness(k: PartKit, fit: BodyFit, hex: number, s: number, x: number, back: number): void {
  const add = (
    size: [number, number, number],
    at: [number, number, number],
    rot?: [number, number, number],
  ) => k.add(paint(hex), strap(fit, size, at, rot), [0, 0, 0]);
  add([0.055, 0.36, 0.02], [s * x, 0.33, 0.155]);
  const from = back - 0.18;
  add([0.055, 0.02, 0.16 - from], [s * x, 0.51, (0.16 + from) / 2]);
  add([0.02, 0.04, 0.15 - from], [s * (x + 0.06), 0.15, (0.15 + from) / 2]);
}

/** A yellow air bottle on a black frame, straps over the coat, a gauge on the chest. */
export function airTank(fit: BodyFit): THREE.Group {
  const k = new PartKit();
  const black = 0x1c1c20;
  // The bottle as one piece, clear of the back; the straps lie on the coat.
  const b = -shove(fit, patch(0, 0.3, -0.168, 0.24, 0.42), [0, 0, -1]);
  k.box(black, [0.24, 0.42, 0.035], [0, 0.3, b - 0.185]);
  k.tube(0xe8b81e, [0.08, 0.08, 0.36], [0, 0.29, b - 0.27], [0, 0, 0], 16);
  k.add(paint(0xe8b81e, 0.15), new THREE.SphereGeometry(0.08, 14, 8), [0, 0.47, b - 0.27]);
  k.add(paint(0xe8b81e, 0.15), new THREE.SphereGeometry(0.08, 14, 8), [0, 0.11, b - 0.27]);
  k.tube(0xdfe4ea, [0.082, 0.082, 0.05], [0, 0.35, b - 0.27], [0, 0, 0], 16);
  k.add(paint(STEEL, 0.35), new THREE.CylinderGeometry(0.022, 0.026, 0.06, 10), [0, 0.04, b - 0.27]);
  for (const y of [0.2, 0.4]) k.box(black, [0.19, 0.03, 0.02], [0, y, b - 0.352]);
  for (const s of [-1, 1]) {
    harness(k, fit, black, s, 0.13, b);
    k.add(paint(STEEL), strap(fit, [0.055, 0.036, 0.034], [s * 0.13, 0.27, 0.165]), [0, 0, 0]);
  }
  const g = shove(fit, patch(0.13, 0.2, 0.165, 0.05, 0.05), [0, 0, 1], 0.02);
  k.tube(black, [0.03, 0.03, 0.02], [0.13, 0.2, g + 0.178], [H, 0, 0], 12);
  k.tube(0xf4f4ee, [0.023, 0.023, 0.008], [0.13, 0.2, g + 0.19], [H, 0, 0], 12);
  return k.build('wear:airTank');
}

/** Black coat or tan: a department that buys whatever is on sale. */
const COATS = [0x2b2c33, 0xa38c68] as const;
const SKINS = [0xe3b596, 0x8a5a3c, 0xc59374, 0x6e4630, 0xd1a07e, 0xe0b896, 0x9a6a4a] as const;
const HAIRS = [0x3b2618, 0x14110f, 0x8a6a3a, 0x0f0c0a, 0x5a3a22, 0xa8522a] as const;
const BUILDS = ['heavy', 'average', 'stocky', 'slim', 'average', 'heavy', 'slim'] as const;

/** All of them, in the order `fireCrew.ts` gives out the jobs: 0 is the captain. */
export const CREW_LOOKS: readonly HumanColors[] = Array.from({ length: FIRE_CREW }, (_, i) => {
  const coat = COATS[i % 3 === 1 ? 1 : 0]!;
  return {
    skin: SKINS[(i * 3) % SKINS.length]!,
    top: coat,
    bottom: coat,
    hair: HAIRS[(i * 5) % HAIRS.length]!,
    sex: FIRE_SEX[i]!,
    build: i === 0 ? 'heavy' : BUILDS[i % BUILDS.length]!,
    gloves: true,
    outfit: 'turnout',
    hat: i === 0 ? 'chiefHelmet' : 'fireHelmet',
    ...(FIRE_SEX[i] === 'f' ? { hairdo: i % 2 ? 'bob' : 'bun' } : { hairdo: 'short' }),
  } satisfies HumanColors;
});

const TOOLS: Partial<Record<number, string>> = {
  0: 'megaphone',
  6: 'bucket',
  7: 'bucket',
  8: 'extinguisher',
  10: 'fireAxe',
};
export const toolOf = (man: number, act: CrewAct): string | undefined =>
  act === 'fallen' || act === 'tased' || act === 'down' ? undefined : TOOLS[man];
/** Who has a hose, and who wears a tank. */
export const HOSE_MEN: readonly number[] = [1, 3, 5];
export const hasTank = (man: number) => man !== 0 && man !== 9 && man % 2 === 0;
