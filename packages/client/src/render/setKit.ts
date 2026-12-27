import * as THREE from 'three';
import { THIRD_TIME_PIECES } from './thirdTimeKit';
import { DATA_CENTER_PIECES } from './dataCenterPlace';
import { buildCar } from './car';
import type { CarType } from './carShapes';
import { paint, PartKit, shine } from './partKit';
import { ANCHOR_PIECES } from './anchorKit';
import { BANK_PIECES } from './bankKit';
import { BROTHER_PIECES } from './brotherKit';
import { ROBBERY_PIECES } from './robberyKit';
import { BANK_ROOM } from './bankRoom';
import { COURT_PIECES } from './courtKit';
import { JAIL_PIECES } from './jailKit';
import { STATION_PIECES } from './stationLot';
import { POND_PIECES } from './pondKit';
import { QUIK_FUEL_PIECES } from './quikFuelKit';
import { CRASH_PIECES } from './crashKit';
import { DIAPER_PIECES } from './diaperKit';
import { FIRE_PIECES } from './fireKit';
import { FUEL_PIECES } from './fuelPlace';
import { PLAZA_PIECES } from './plazaPlace';
import { ODDBALL_PIECES } from './setOddball';
import { PUMP_PIECES } from './pumpCallKit';
import { DONUT_PIECES } from './donutKit';
import { HOME_PIECES } from './homeKit';
import { HILL_PIECES } from './hillPlace';
import { RACCOON_PIECES } from './raccoonPlace';
import { RAIL_PIECES } from './railKit';
import { SLUMP_PIECES } from './slumpKit';
import { TICKET_PIECES } from './ticketPlace';
import { YARD_PIECES } from './yardKit';

/**
 * The pieces a call's scene is dressed with (`stage.pieces` in an incident; the names are in
 * docs/staging.md). One function per piece, built standing on the ground at the origin, facing +z.
 * They are there only during the call. No lights: a real light slows the whole town, so anything
 * that shines uses `shine`.
 */
export type SetParams = Record<string, unknown>;
export type SetView = {
  group: THREE.Group;
  /** Called every frame: the state an act put it in (undefined at first), how long ago, and the time. */
  update?(set: string | undefined, since: number, t: number): void;
};
type Make = (p: SetParams) => THREE.Group | SetView;

/** The same small spread every time for the same piece. */
const jitter = (i: number, k: number) => {
  const v = Math.sin(i * 127.1 + k * 311.7) * 43758.5453;
  return v - Math.floor(v);
};
const H = Math.PI / 2;

function stool(k: PartKit, lying: boolean): PartKit {
  // Lying down, the whole thing is turned onto its side about the seat's rim.
  const put = (hex: number, dims: [number, number, number], x: number, y: number, z: number, tilt = 0) =>
    lying
      ? k.tube(hex, dims, [0.17 - x, z + 0.19, y - 0.35], [H, 0, tilt], 12)
      : k.tube(hex, dims, [x, y, z], [0, 0, tilt], 12);
  put(0x8a2a22, [0.18, 0.18, 0.07], 0, 0.72, 0);
  put(0xb8bcc8, [0.185, 0.185, 0.02], 0, 0.68, 0);
  put(0x9aa0a8, [0.03, 0.03, 0.66], 0, 0.34, 0);
  put(0x9aa0a8, [0.15, 0.17, 0.03], 0, 0.015, 0);
  put(0x9aa0a8, [0.13, 0.13, 0.015], 0, 0.26, 0);
  return k;
}

const PIECES: Record<string, Make> = {
  stool: () => stool(new PartKit(), false).build('set:stool'),
  stoolDown: () => stool(new PartKit(), true).build('set:stoolDown'),
  brokenBottle: () => {
    const k = new PartKit();
    const glass = paint(0x8a4a10, 0.35);
    // The neck, snapped off and lying down, and a scatter of pieces in a wet patch.
    k.add(
      paint(0x2c1c10, 0.05),
      new THREE.CircleGeometry(0.3, 12).scale(1, 0.7, 1),
      [0, 0.012, 0],
      [-H, 0, 0],
    );
    k.add(glass, new THREE.CylinderGeometry(0.014, 0.034, 0.13, 8, 1, true), [0.1, 0.034, 0.03], [H, 0.7, 0]);
    for (let i = 0; i < 11; i++) {
      const a = i * 2.4;
      const r = 0.06 + 0.24 * jitter(i, 1);
      const s = 0.016 + 0.026 * jitter(i, 2);
      k.add(
        glass,
        new THREE.ConeGeometry(s, s * 2, 3),
        [Math.cos(a) * r, 0.018, Math.sin(a) * r * 0.75],
        [jitter(i, 3) * 3, jitter(i, 4) * 3, jitter(i, 5) * 3],
      );
    }
    return k.build('set:brokenBottle');
  },
  /** Somebody's phone, face up on the floor, cracked and still lit. */
  lostPhone: () => {
    const k = new PartKit();
    k.add(paint(0x16181c, 0.4), new THREE.BoxGeometry(0.1, 0.014, 0.19), [0, 0.012, 0]);
    k.add(shine(0x4a90c8, 1.1), new THREE.BoxGeometry(0.086, 0.004, 0.165), [0, 0.02, 0]);
    // The picture on it: a white boat on the lake.
    k.add(shine(0xf4f2ea, 1.2), new THREE.BoxGeometry(0.05, 0.003, 0.018), [0, 0.0225, 0.015]);
    k.add(shine(0xf4f2ea, 1.2), new THREE.BoxGeometry(0.024, 0.003, 0.02), [0, 0.0225, -0.004]);
    const crack = paint(0x0c0d10, 0.6);
    for (const [x, z, l, r] of [
      [0.012, -0.04, 0.09, 0.5],
      [-0.01, -0.03, 0.07, -0.9],
      [0.02, 0.02, 0.08, 1.2],
    ] as const)
      k.add(crack, new THREE.BoxGeometry(0.003, 0.003, l), [x, 0.0235, z], [0, r, 0]);
    return k.build('set:lostPhone');
  },
  /** One back tooth, bigger than life so it can be found, on a bar napkin. */
  tooth: () => {
    const k = new PartKit();
    // A dark napkin, so the tooth shows in the flashlight.
    k.add(paint(0x23483f, 0.95), new THREE.BoxGeometry(0.2, 0.006, 0.2), [0, 0.006, 0]);
    k.add(paint(0xb03028, 0.5), new THREE.CylinderGeometry(0.045, 0.05, 0.003, 12), [0.015, 0.0105, 0.015]);
    const ivory = paint(0xe6d9ae, 0.45);
    const S = 1.5;
    k.add(ivory, new THREE.BoxGeometry(0.044 * S, 0.034 * S, 0.044 * S), [-0.02, 0.03 * S, 0]);
    for (const x of [-0.013, 0.013])
      for (const z of [-0.013, 0.013])
        k.add(ivory, new THREE.SphereGeometry(0.0125 * S, 8, 6), [-0.02 + x * S, 0.047 * S, z * S]);
    // Its roots, lying off to one side.
    for (const z of [-0.012, 0.012])
      k.add(
        ivory,
        new THREE.ConeGeometry(0.011 * S, 0.045 * S, 6),
        [-0.02 + 0.042 * S, 0.028 * S, z * S],
        [0, 0, -H],
      );
    return k.build('set:tooth');
  },
  /** Red party cups on a car seat, in two stacks and one loose, every one with a straw. */
  partyCups: () => {
    const k = new PartKit();
    const red = paint(0xc8281e, 0.45);
    const white = paint(0xf4f2ea, 0.5);
    for (const [x, z, n] of [
      [-0.07, 0, 5],
      [0.06, 0.05, 4],
      [0.03, -0.1, 2],
    ] as const) {
      for (let i = 0; i < n; i++) {
        k.add(red, new THREE.CylinderGeometry(0.047, 0.032, 0.11, 14), [x, 0.056 + i * 0.022, z]);
        k.add(white, new THREE.CylinderGeometry(0.0485, 0.0485, 0.006, 14), [x, 0.111 + i * 0.022, z]);
      }
      const top = 0.14 + (n - 1) * 0.022;
      for (let i = 0; i < n; i++)
        k.add(
          i % 2 ? white : red,
          new THREE.CylinderGeometry(0.004, 0.004, 0.13, 6),
          [x + 0.018 * Math.cos(i * 1.9), top, z + 0.018 * Math.sin(i * 1.9)],
          [0.25 * Math.sin(i * 2.3), 0, 0.25 * Math.cos(i * 1.7)],
        );
    }
    return k.build('set:partyCups');
  },
  /** A greeting card standing open on a dashboard, with a heart on it. */
  giftCard: () => {
    const k = new PartKit();
    const pink = paint(0xf2b8c6, 0.8);
    for (const side of [-1, 1])
      k.add(pink, new THREE.BoxGeometry(0.15, 0.2, 0.004), [side * 0.066, 0.1, 0.035], [0, side * 0.5, 0]);
    const heart = paint(0xc8281e, 0.6);
    for (const side of [-1, 1])
      k.add(heart, new THREE.SphereGeometry(0.02, 10, 8), [0.066 + side * 0.013, 0.12, 0.03], [0, 0.5, 0]);
    k.add(heart, new THREE.ConeGeometry(0.031, 0.045, 10), [0.066, 0.092, 0.03], [Math.PI, 0, 0]);
    return k.build('set:giftCard');
  },
  brokenPlate: () => {
    const k = new PartKit();
    const white = paint(0xf2f0e8, 0.3);
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4;
      const r = 0.05 + 0.3 * jitter(i, 6);
      const cut = 0.5 + jitter(i, 7) * 0.7;
      k.add(
        white,
        new THREE.CylinderGeometry(0.07 + 0.04 * jitter(i, 8), 0.05, 0.012, 5, 1, false, a, cut),
        [Math.cos(a) * r, 0.014, Math.sin(a) * r],
        [0.1 * jitter(i, 9), a * 2, 0],
      );
    }
    return k.build('set:brokenPlate');
  },
  mail: () => {
    const k = new PartKit();
    const COLORS = [0xf2f0e8, 0xf2f0e8, 0xe8dcb8, 0xd0dce8, 0xf2f0e8, 0xe0c8c0];
    for (let i = 0; i < 14; i++) {
      const x = (jitter(i, 1) - 0.5) * 0.7;
      const z = (jitter(i, 2) - 0.5) * 0.55;
      k.box(COLORS[i % 6]!, [0.23, 0.005, 0.11], [x, 0.01 + i * 0.004, z], [0, jitter(i, 3) * 3, 0]);
      if (i % 3 === 0)
        k.box(0xc02a22, [0.09, 0.0055, 0.02], [x, 0.0125 + i * 0.004, z], [0, jitter(i, 3) * 3, 0]);
    }
    // The local paper, rolled in its bag, twice over.
    k.tube(0xc8c4b8, [0.035, 0.035, 0.3], [0.28, 0.05, 0.2], [H, 0.5, 0]);
    k.tube(0xc8c4b8, [0.035, 0.035, 0.3], [-0.3, 0.05, -0.1], [H, -0.9, 0]);
    return k.build('set:mail');
  },
  /** The bag from a backpack call, set down. `params.look`: 'chicken' shows the grease, 'steaks' the wet patch, 'blue' is the plain blue one. */
  bagDown: (p) => {
    const k = new PartKit();
    const [hex, dark] = p.look === 'blue' ? [0x2c4a7a, 0x1a2c4c] : [0xf2f0e8, 0xb8b4a8];
    k.box(hex, [0.36, 0.4, 0.2], [0, 0.2, 0]);
    k.tube(hex, [0.18, 0.18, 0.2], [0, 0.38, 0], [H, 0, 0], 12);
    k.box(dark, [0.28, 0.17, 0.05], [0, 0.12, 0.11]);
    k.box(dark, [0.05, 0.02, 0.24], [-0.24, 0.012, 0.02], [0, 0.4, 0]);
    const stain = p.look === 'chicken' ? 0xb07a2a : p.look === 'steaks' ? 0xd8788a : null;
    if (stain) k.add(paint(stain, 0.12), new THREE.CircleGeometry(0.1, 12), [0.05, 0.3, 0.102], [0, 0, 0]);
    return k.build('set:bagDown');
  },
  /** A foil roasting tray, licked clean, and a scrap of fat. */
  tray: () => {
    const k = new PartKit();
    const foil = 0xd4d8dc;
    k.box(foil, [0.46, 0.01, 0.3], [0, 0.01, 0]);
    for (const s of [-1, 1]) {
      k.box(foil, [0.48, 0.05, 0.012], [0, 0.03, s * 0.155], [s * 0.3, 0, 0]);
      k.box(foil, [0.012, 0.05, 0.31], [s * 0.235, 0.03, 0], [0, 0, -s * 0.3]);
    }
    k.add(paint(0x5a2a14, 0.1), new THREE.CircleGeometry(0.1, 10), [-0.05, 0.017, 0.02], [-H, 0, 0]);
    k.box(0xe8d8b0, [0.05, 0.014, 0.025], [0.12, 0.022, -0.05], [0, 0.6, 0]);
    return k.build('set:tray');
  },
  /** An old brown dog flat out on his side, very full. He breathes. Head toward +x. */
  oldDog: () => {
    const coat = paint(0x8a5a34);
    const pale = paint(0xc8b8a4);
    const nose = paint(0x1c1816);
    const ball = (r: number, x: number, y: number, z: number) =>
      new THREE.SphereGeometry(r, 14, 10).scale(x, y, z);
    const group = new THREE.Group();
    const belly = new PartKit()
      .add(coat, ball(0.2, 1.35, 0.95, 1.05), [-0.02, 0.17, 0])
      .add(pale, ball(0.16, 1.2, 0.85, 0.7), [0, 0.14, 0.12])
      .build('set:oldDog:belly');
    const k = new PartKit();
    k.add(coat, ball(0.15, 1.1, 0.9, 1), [0.24, 0.14, -0.02]);
    k.add(coat, ball(0.11, 1.1, 0.8, 0.95), [0.46, 0.09, 0.02]);
    k.add(pale, ball(0.062, 1.5, 0.75, 0.85), [0.58, 0.065, 0.04]);
    k.add(nose, ball(0.022, 1, 1, 1), [0.67, 0.075, 0.045]);
    k.add(coat, ball(0.06, 0.7, 0.25, 1.4), [0.43, 0.15, 0.1], [0.5, 0, 0]);
    k.add(nose, ball(0.03, 1, 0.15, 0.3), [0.51, 0.145, 0.07], [0.4, 0, 0]);
    const legs: [number, number, number][] = [
      [0.28, 0.05, 0.25],
      [0.2, 0.12, 0.24],
      [-0.24, 0.05, 0.26],
      [-0.16, 0.12, 0.25],
    ];
    legs.forEach(([x, y, z], i) => {
      k.tube(0x8a5a34, [0.035, 0.028, 0.28], [x, y, z], [H - 0.15, 0, i % 2 ? 0.25 : -0.15]);
      k.add(pale, ball(0.04, 1, 0.8, 1.3), [x + (i % 2 ? 0.03 : -0.02), y - 0.02, z + 0.14]);
    });
    k.tube(0x8a5a34, [0.02, 0.03, 0.32], [-0.38, 0.05, -0.08], [H, 0, 0.9]);
    k.tube(0xb02a22, [0.115, 0.115, 0.03], [0.345, 0.11, 0], [0, 0, H], 14);
    group.add(belly, k.build('set:oldDog'));
    return {
      group,
      update: (_set, _since, t) => belly.scale.setScalar(1 + 0.03 * Math.sin(t * 1.7)),
    };
  },
  /** What they let you carry out on your last day: a stapler, a mug, a plant, a framed picture. */
  officeBox: () => {
    const k = new PartKit();
    const card = 0xb08a58;
    k.box(card, [0.44, 0.02, 0.32], [0, 0.012, 0]);
    for (const s of [-1, 1]) {
      k.box(card, [0.44, 0.24, 0.015], [0, 0.13, s * 0.155]);
      k.box(card, [0.015, 0.24, 0.32], [s * 0.215, 0.13, 0]);
    }
    k.tube(0x3a6ea5, [0.042, 0.042, 0.1], [-0.13, 0.25, 0.06]);
    k.box(0x2c2620, [0.17, 0.04, 0.045], [0.08, 0.255, 0.09], [0.1, 0.3, 0.12]);
    k.box(0x2c2620, [0.2, 0.25, 0.02], [0.06, 0.25, -0.08], [-0.25, 0, 0]);
    k.box(0xd8e0e4, [0.16, 0.2, 0.021], [0.06, 0.252, -0.078], [-0.25, 0, 0]);
    k.tube(0xb0603a, [0.05, 0.04, 0.08], [-0.13, 0.24, -0.08]);
    for (let i = 0; i < 5; i++)
      k.tube(0x4a8a3a, [0.003, 0.016, 0.16], [-0.13, 0.35, -0.08], [0.5, i * 1.26, 0], 5);
    return k.build('set:officeBox');
  },
  /** A heap of everybody's coats. */
  coatPile: () => {
    const k = new PartKit();
    const COLORS = [0x2c3442, 0x6a3a2a, 0x3a5a3a, 0xc0b49a, 0x7a2a3a, 0xd0a030];
    for (let i = 0; i < 26; i++) {
      const a = i * 2.4;
      const h = i / 26;
      const r = (1 - h) * (0.25 + 0.4 * jitter(i, 1));
      k.add(
        paint(COLORS[i % 6]!),
        new THREE.SphereGeometry(0.26, 9, 6).scale(1.15, 0.3, 0.8),
        [Math.cos(a) * r, 0.08 + h * 0.42, Math.sin(a) * r * 0.8],
        [0.25 * (jitter(i, 2) - 0.5), a, 0.25 * (jitter(i, 3) - 0.5)],
      );
    }
    return k.build('set:coatPile');
  },
  /** A party speaker. The music itself is played by `audio/pieceMusic.ts`; the cones move while it is on. */
  speaker: () => {
    const k = new PartKit();
    k.box(0x1c1c22, [0.42, 0.95, 0.38], [0, 0.475, 0]);
    k.box(0x34343c, [0.38, 0.9, 0.02], [0, 0.475, 0.19]);
    const group = k.build('set:speaker');
    const c = new PartKit();
    c.tube(0x6a6a74, [0.15, 0.11, 0.05], [0, 0.3, 0.21], [H, 0, 0], 16);
    c.tube(0x6a6a74, [0.09, 0.06, 0.05], [0, 0.7, 0.21], [H, 0, 0], 14);
    const cones = c.build('set:speaker:cones');
    group.add(cones);
    return {
      group,
      update: (set, _since, t) => {
        cones.position.z = set === 'off' ? 0 : 0.018 * Math.max(0, Math.sin(t * 13));
      },
    };
  },
  /** Light showing under a shut door. */
  doorLight: () => {
    const k = new PartKit();
    k.add(shine(0xffd9a0, 1.3), new THREE.BoxGeometry(0.8, 0.012, 0.03), [0, 0.008, 0]);
    k.add(shine(0x6a5030, 0.6), new THREE.BoxGeometry(0.78, 0.004, 0.2), [0, 0.004, 0.11]);
    return k.build('set:doorLight', false);
  },
  /** A plastic milk crate, upside down: a seat (h 0.3). */
  crate: () => {
    const k = new PartKit();
    const blue = 0x2f5aa0;
    k.box(blue, [0.36, 0.02, 0.36], [0, 0.3, 0]);
    for (const s of [-1, 1])
      for (const y of [0.03, 0.15, 0.27]) {
        k.box(blue, [0.36, 0.045, 0.016], [0, y, s * 0.172]);
        k.box(blue, [0.016, 0.045, 0.36], [s * 0.172, y, 0]);
      }
    for (const x of [-1, 1])
      for (const z of [-1, 1]) k.box(blue, [0.03, 0.3, 0.03], [x * 0.165, 0.15, z * 0.165]);
    return k.build('set:crate');
  },
  /**
   * A parked car. `params`: `color`, `plate`, `type`, and `open` for a driver's door standing open
   * with the inside light on. Set to `flash` it blinks its lights twice (unlocked by a key fob), set
   * to `shut` the door closes. The sounds are in `audio/pieceSounds.ts`. Give it a `solid`.
   */
  parkedCar: (p) => {
    const group = new THREE.Group();
    group.name = 'set:parkedCar';
    const view = buildCar(
      { x: 0, y: 0, z: 0 },
      {
        color: Number(p.color ?? 0x3a5f8a),
        plate: String(p.plate ?? 'KPL-4410'),
        door: !!p.open,
        ...(p.type ? { type: p.type as CarType } : {}),
      },
      group,
    );
    const inside = new PartKit()
      .add(shine(0xffe2a8, 2.2), new THREE.BoxGeometry(0.2, 0.02, 0.12), [0, 1.36, -0.1])
      .build('set:parkedCar:light', false);
    inside.visible = !!p.open;
    group.add(inside);
    const OPEN = -1.05;
    if (view.door) view.door.rotation.y = OPEN;
    const { head, tail } = view.lamps!;
    return {
      group,
      update: (set, since) => {
        const shut = set === 'shut';
        if (view.door) view.door.rotation.y = shut ? OPEN * Math.max(0, 1 - since / 0.7) : OPEN;
        inside.visible = !!p.open && !(shut && since > 1.4);
        const lit = set === 'flash' && since < 0.8 && since % 0.4 < 0.22;
        head.emissiveIntensity = lit ? 7 : 0;
        tail.emissiveIntensity = lit ? 3.5 : 0.3;
      },
    };
  },
  // The $80 ticket stop's church, yard and ground.
  ...TICKET_PIECES,
  ...YARD_PIECES,
  // The raccoon call's half acre in the woods.
  ...RACCOON_PIECES,
  // The library, the road, the clinic and the house on the hill of "Third Time Today".
  ...HILL_PIECES,
  ...THIRD_TIME_PIECES,
  ...CRASH_PIECES,
  ...FUEL_PIECES,
  ...PLAZA_PIECES,
  ...FIRE_PIECES,
  ...PUMP_PIECES,
  ...HOME_PIECES,
  ...BROTHER_PIECES,
  ...ROBBERY_PIECES,
  ...DONUT_PIECES,
  ...DIAPER_PIECES,
  ...SLUMP_PIECES,
  ...RAIL_PIECES,
  ...ANCHOR_PIECES,
  ...BANK_PIECES,
  ...BANK_ROOM,
  ...COURT_PIECES,
  ...JAIL_PIECES,
  ...STATION_PIECES,
  ...QUIK_FUEL_PIECES,
  ...POND_PIECES,
  ...ODDBALL_PIECES,
  // The data center the drones are after, and its roof.
  ...DATA_CENTER_PIECES,
};
/** Every name a piece's `kind` may use. */
export const SET_KINDS: readonly string[] = Object.keys(PIECES);

export function buildSet(kind: string, params: SetParams = {}): SetView | null {
  const made = PIECES[kind]?.(params);
  return made ? (made instanceof THREE.Group ? { group: made } : made) : null;
}
