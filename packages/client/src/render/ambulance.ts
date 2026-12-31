import * as THREE from 'three';
import { AMBULANCE_SIGNS, ambulanceParts, backDoor, CAB_DOOR, cabDoor, DOOR } from './ambulanceShape';
import type { CarView } from './car';
import { hangAxles } from './wheels';
import { Kit, shapesOf, type Shapes } from './carKit';
import { paneSetter } from './carPanes';
import { std } from './materials';
import { toon, toonUnique } from './style';

/**
 * Medic 7 of Paid Leave EMS, as a car view: `carViews.ts` drives it, swings its doors and runs its
 * lights. They only glow: a real light joining the scene mid-call would make every material rebuild its
 * shader.
 */
const RED = '#c4231a';
const BLUE = '#1f4fb4';

let shared: Record<string, THREE.Material> | null = null;
function mats(): Record<string, THREE.Material> {
  shared ??= {
    white: std(0xeeeee8, 0.35, 0.2),
    counter: std(0xb9c0c6, 0.5),
    trim: std(0x23262c, 0.7),
    seam: std(0x9a9d9f, 0.8),
    dark: std(0x101216, 0.9),
    chrome: std(0xb4bac4, 0.22, 0.9),
    plate: std(0x858c96, 0.5, 0.6),
    rubber: std(0x111114, 0.9),
    seat: std(0x3b414c, 0.9),
    pad: std(0x2f5fa8, 0.7),
    stripe: std(0xc4231a, 0.5),
    amber2: std(0xe6b422, 0.6),
    oxygen: std(0x3f9a5c, 0.4, 0.3),
    tint: std(0x1c2a36, 0.1),
    glint: std(0x8fb0c8, 0.1),
    glass: toon(0x9fc0d2, { transparent: true, opacity: 0.22, depthWrite: false }),
    tint2: toon(0x7fa0b2, { transparent: true, opacity: 0.25, depthWrite: false, side: THREE.DoubleSide }),
    amber: toon(0xff9a1a, { emissive: 0xff8010, emissiveIntensity: 0.5 }),
    clear: toon(0xe4ecff, { emissive: 0xcfdcff, emissiveIntensity: 0.4 }),
    lamp: toon(0xfffbef, { emissive: 0xfff3d8, emissiveIntensity: 1.6 }),
    screen: toon(0x0c2a22, { emissive: 0x1a6a50, emissiveIntensity: 0.6 }),
    trace: toon(0x60ff90, { emissive: 0x50ff80, emissiveIntensity: 2 }),
    head: toon(0xfff2d0, { emissive: 0xffe9b8, emissiveIntensity: 3 }),
    tail: toon(0x5a0a08, { emissive: 0xff1a10, emissiveIntensity: 0.5 }),
  };
  return shared;
}
const GLOWS = [
  'glass',
  'tint2',
  'glint',
  'red',
  'white2',
  'amber',
  'clear',
  'lamp',
  'head',
  'tail',
  'screen',
];

let under: THREE.Material | null = null;
/** The dark patch under it, as every car has. */
function shadow(): THREE.Material {
  if (under) return under;
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d')!;
  x.filter = 'blur(10px)';
  x.fillStyle = '#000';
  x.fillRect(26, 16, 76, 96);
  return (under = toonUnique({
    map: new THREE.CanvasTexture(c),
    raw: true,
    transparent: true,
    opacity: 0.8,
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
  }));
}

type Draw = (x: CanvasRenderingContext2D, w: number, h: number) => void;
function sign(w: number, h: number, draw: Draw): THREE.Material {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!, w, h);
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  map.anisotropy = 4;
  return toonUnique({ map, transparent: true, alphaTest: 0.3 });
}
const words = (x: CanvasRenderingContext2D, t: string, cx: number, cy: number, size: number) => {
  x.font = `900 ${size}px sans-serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(t, cx, cy);
};
/** Six arms: they help everybody, eventually. */
function star(x: CanvasRenderingContext2D, cx: number, cy: number, r: number): void {
  x.save();
  x.translate(cx, cy);
  for (const [fill, k] of [
    ['#ffffff', 1.12],
    [BLUE, 1],
  ] as const) {
    x.fillStyle = fill;
    for (let i = 0; i < 3; i++) {
      x.rotate(Math.PI / 3);
      x.fillRect(-r * 0.27 * k, -r * k, r * 0.54 * k, r * 2 * k);
    }
  }
  x.restore();
}
/** Yellow and red stripes, rising to the middle of the van, with a plate of words on them. */
const chevrons =
  (text: string, up: 1 | -1): Draw =>
  (x, w, h) => {
    x.fillStyle = '#e7c21f';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = RED;
    x.lineWidth = 38;
    for (let i = -6; i < 9; i++) {
      x.beginPath();
      x.moveTo(-30, i * 92 + (up > 0 ? w : 0));
      x.lineTo(w + 30, i * 92 + (up > 0 ? 0 : w));
      x.stroke();
    }
    x.fillStyle = '#f4f2ea';
    x.fillRect(28, h * 0.36, w - 56, h * 0.3);
    x.strokeStyle = '#17181b';
    x.lineWidth = 6;
    x.strokeRect(28, h * 0.36, w - 56, h * 0.3);
    x.fillStyle = '#17181b';
    words(x, text, w / 2, h * 0.52, text.length > 6 ? 56 : 70);
  };

type Signs = Record<'side' | 'nose' | 'over' | 'cab' | 'left' | 'right' | 'inside', THREE.Material>;
const signs: { plain?: Signs; funny?: Signs } = {};
/** `plain`: only what a real one says, for a real call that is played straight. */
function lettering(plain: boolean): Signs {
  return (signs[plain ? 'plain' : 'funny'] ??= {
    side: sign(1024, 400, (x, w) => {
      x.fillStyle = RED;
      x.fillRect(0, 246, w, 62);
      x.fillStyle = BLUE;
      x.fillRect(0, 316, w, 16);
      star(x, 150, 124, 104);
      x.fillStyle = RED;
      words(x, plain ? 'EMERGENCY' : 'PAID LEAVE EMS', 640, 76, 88);
      x.fillStyle = BLUE;
      words(x, plain ? 'MEDICAL SERVICES' : 'YOU CALLED. WE WERE AT LUNCH.', 640, 146, 37);
      words(x, 'MEDIC 7', 640, 204, 52);
      x.fillStyle = '#ffffff';
      words(x, plain ? 'AMBULANCE' : 'EMERGENCY  ·  AMBULANCE  ·  $4,800 PER MILE', w / 2, 279, 36);
    }),
    // Back to front, for whoever is looking in their mirror.
    nose: sign(512, 96, (x, w, h) => {
      x.translate(w, 0);
      x.scale(-1, 1);
      x.fillStyle = RED;
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffffff';
      words(x, 'AMBULANCE', w / 2, h / 2 + 4, 74);
    }),
    over: sign(768, 110, (x, w, h) => {
      x.fillStyle = RED;
      x.fillRect(0, 0, w, h);
      x.fillStyle = '#ffffff';
      words(x, 'AMBULANCE', w / 2, h / 2 + 5, 92);
    }),
    cab: sign(256, 256, (x, w) => {
      star(x, w / 2, 96, 78);
      x.fillStyle = RED;
      words(x, 'MEDIC 7', w / 2, 220, 52);
    }),
    left: sign(384, 344, chevrons(plain ? 'KEEP' : 'OUT OF', 1)),
    right: sign(384, 344, chevrons(plain ? 'BACK' : 'NETWORK', -1)),
    inside: sign(512, 128, (x, w, h) => {
      x.fillStyle = '#e7c21f';
      x.fillRect(0, 0, w, h);
      x.strokeStyle = x.fillStyle = '#17181b';
      x.lineWidth = 8;
      x.strokeRect(8, 8, w - 16, h - 16);
      words(x, plain ? 'SEAT BELTS ON' : 'TIPS APPRECIATED', w / 2, h / 2 + 3, 46);
    }),
  });
}

export function buildAmbulance(parent: THREE.Object3D, plain = false): CarView {
  const group = new THREE.Group();
  group.name = 'ambulance';
  parent.add(group);
  const red = toonUnique({ color: 0x8c0d0a, emissive: 0xff1010, emissiveIntensity: 0 });
  const blue = toonUnique({ color: 0xc9ced6, emissive: 0xffffff, emissiveIntensity: 0 });
  const m: Record<string, THREE.Material> = { ...mats(), red, white2: blue };
  const fill = ({ parts, axles }: Shapes, into: THREE.Object3D) => {
    const built = Object.entries(parts);
    const put = (to: THREE.Object3D, k: string, geo: THREE.BufferGeometry) => {
      const key = k.replace(/^N:/, '');
      const o = new THREE.Mesh(geo, m[key] ?? m.trim!);
      o.name = key === 'white' && into === group ? 'ambulanceBox' : `ambulance:${key}`;
      if (key === 'glass' || key === 'tint2') o.userData.part = key;
      if (key !== k) o.userData.bumper = true;
      o.castShadow = !GLOWS.includes(key);
      o.receiveShadow = !m[key]?.transparent;
      to.add(o);
    };
    for (const [key, geo] of built) if (!/^[FB]:/.test(key)) put(into, key, geo);
    return hangAxles(into, axles, (to, at) => {
      for (const [key, geo] of built) if (key.startsWith(`${at}:`)) put(to, key.slice(2), geo);
    });
  };
  const roll = fill(shapesOf('ambulance', ambulanceParts), group);
  const plane = (
    into: THREE.Object3D,
    mat: THREE.Material,
    [w, h]: [number, number],
    [x, y, z]: [number, number, number],
    ry: number,
    rx = 0,
  ) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, 0, 'YXZ');
    o.receiveShadow = true;
    Object.assign(o.userData, { w, h });
    into.add(o);
  };
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.4, 7.2), shadow());
  shade.name = 'shade';
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.012;
  shade.userData.noDent = true;
  group.add(shade);
  const s = lettering(plain);
  for (const side of [-1, 1]) {
    plane(group, s.side, [3.2, 1.25], [side * AMBULANCE_SIGNS.x, 1.6, -1.17], (side * Math.PI) / 2);
  }
  plane(group, s.nose, [1.3, 0.244], [0, 1.322, 2.42], 0, -1.32);
  plane(group, s.over, [1.26, 0.18], [0, 2.29, 0.558], 0);
  plane(group, s.inside, [0.6, 0.15], [0, 2.25, 0.485], Math.PI);
  const doors = ([1, -1] as const).map((side) => {
    const hinge = new THREE.Group();
    hinge.name = 'ambulanceDoor';
    hinge.position.set(side * DOOR.x, 0, DOOR.z);
    fill(
      shapesOf(`ambulance back ${side}`, (k) => backDoor(k, side)),
      hinge,
    );
    const at = AMBULANCE_SIGNS.door;
    plane(hinge, side > 0 ? s.left : s.right, [at.w, at.h], [-side * (DOOR.w / 2), at.y, at.z], Math.PI);
    group.add(hinge);
    return hinge;
  });
  const cabs = ([1, -1] as const).map((side) => {
    const hinge = new THREE.Group();
    hinge.name = 'ambulanceCabDoor';
    hinge.position.set(side * CAB_DOOR.x, 0, CAB_DOOR.z);
    fill(
      shapesOf(`ambulance cab ${side}`, (k) => cabDoor(k, side)),
      hinge,
    );
    plane(hinge, s.cab, [0.5, 0.5], [side * 0.008, 0.93, -0.42], (side * Math.PI) / 2);
    group.add(hinge);
    return hinge;
  });
  return {
    group,
    door: null,
    lightMats: { red, blue },
    roll,
    setGlass: paneSetter(group, 'ambulance'),
    openBack: (l, r = l) => {
      doors[0]!.rotation.y = -l;
      doors[1]!.rotation.y = r;
    },
    openCab: (l, r) => {
      cabs[0]!.rotation.y = -l;
      cabs[1]!.rotation.y = r;
    },
  };
}

export type GurneyView = {
  group: THREE.Group;
  /** How high its mattress is over its wheels (m): the legs fold. Whether somebody is belted onto it, and has their drip on its pole. */
  set(deck: number, load: boolean, drip: boolean): void;
};
const GURNEY = { hw: 0.29, half: 0.95, leg: 1.18 };

const { hw, half, leg } = GURNEY;
export const GURNEY_PARTS = {
  // On the ground: a bright frame on four big casters, red brakes on two of them.
  base(k: Kit): void {
    for (const s of [-1, 1]) {
      k.cyl('chrome', 0.018, 1.36, 8, s * 0.23, 0.15, 0, Math.PI / 2, 0, 0);
      for (const z of [-0.68, 0.68]) {
        k.cyl('rubber', 0.075, 0.035, 14, s * 0.25, 0.075, z);
        k.cyl('chrome', 0.035, 0.045, 10, s * 0.25, 0.075, z);
        k.box('trim', 0.055, 0.07, 0.03, s * 0.245, 0.145, z);
      }
      k.box('stripe', 0.05, 0.015, 0.09, s * 0.25, 0.16, -0.76, 0.3);
    }
    for (const z of [-0.62, 0.62]) k.cyl('chrome', 0.016, 0.46, 8, 0, 0.15, z);
  },
  // The bed: a yellow frame, a thick mattress with a sheet over the middle of it, the head end raised a
  // touch, a pillow, rails, a push bar, a pocket with the paperwork, and a pole for the drip.
  bed(k: Kit): void {
    for (const s of [-1, 1]) {
      k.cyl('amber2', 0.02, half * 2 - 0.06, 8, s * hw, -0.08, 0, Math.PI / 2, 0, 0);
      k.cyl('chrome', 0.013, 0.86, 8, s * (hw + 0.035), 0.12, 0.02, Math.PI / 2, 0, 0);
      for (const z of [-0.38, 0.02, 0.42]) k.cyl('chrome', 0.011, 0.2, 6, s * (hw + 0.035), 0.02, z, 0, 0, 0);
      k.strut(
        'trim',
        new THREE.Vector3(s * 0.24, -0.08, -0.85),
        new THREE.Vector3(s * 0.24, 0.1, -1.0),
        0.03,
        0.03,
      );
    }
    for (const z of [-half + 0.06, half - 0.04]) k.cyl('amber2', 0.02, hw * 2, 8, 0, -0.08, z);
    k.cyl('trim', 0.022, 0.52, 10, 0, 0.1, -1.0);
    k.box('pad', 0.56, 0.09, 1.28, 0, -0.045, -0.28);
    k.box('pad', 0.56, 0.09, 0.62, 0, -0.012, 0.62, -0.12);
    k.box('white', 0.575, 0.012, 1.0, 0, 0.003, -0.24);
    k.box('white', 0.578, 0.07, 0.98, 0, -0.035, -0.24);
    k.box('white', 0.4, 0.06, 0.24, 0, 0.05, 0.78, -0.12);
    k.box('trim', 0.4, 0.14, 0.05, 0, -0.17, -0.86);
    k.box('white', 0.3, 0.1, 0.03, 0.02, -0.11, -0.87, 0, 0, 0.06);
    k.cyl('chrome', 0.011, 0.95, 6, hw + 0.03, 0.42, 0.84, 0, 0, 0);
    k.box('chrome', 0.16, 0.014, 0.014, hw + 0.03, 0.89, 0.84);
  },
  // The drip, on its pole whenever nobody is holding it up.
  drip(k: Kit): void {
    k.box('glint', 0.09, 0.15, 0.03, hw - 0.03, 0.8, 0.84);
    k.box('white', 0.06, 0.06, 0.032, hw - 0.03, 0.8, 0.84);
    k.cyl('glint', 0.005, 0.72, 5, hw - 0.03, 0.4, 0.8, 0.09, 0, 0.12);
  },
  // Two belts, over the chest and over the knees.
  belts(k: Kit): void {
    for (const [z, h] of [
      [0.3, 0.3],
      [-0.42, 0.22],
    ] as const) {
      const pts = [-1, -0.92, -0.62, 0, 0.62, 0.92, 1].map((x) => new THREE.Vector3(x * hw, h * (1 - Math.abs(x) ** 3.2) - 0.06, z)); // prettier-ignore
      for (let i = 1; i < pts.length; i++) k.strut('stripe', pts[i - 1]!, pts[i]!, 0.012, 0.012);
      for (let i = 1; i < pts.length; i++) {
        const [a, b] = [pts[i - 1]!, pts[i]!];
        k.quad('stripe', a.clone().setZ(z - 0.03), b.clone().setZ(z - 0.03), b.clone().setZ(z + 0.03), a.clone().setZ(z + 0.03), new THREE.Vector3(0, 1, 0)); // prettier-ignore
      }
      k.box('chrome', 0.07, 0.014, 0.075, 0.03, h - 0.055, z);
    }
  },
  leg(k: Kit): void {
    k.put('chrome', new THREE.BoxGeometry(0.028, 0.028, leg));
  },
};

/** The stretcher. It is pushed from -z; the head end, with its pillow, goes first (+z). */
export function buildGurney(parent: THREE.Object3D): GurneyView {
  const group = new THREE.Group();
  group.name = 'gurney';
  parent.add(group);
  const m = mats();
  const fill = (name: keyof typeof GURNEY_PARTS) => {
    const g = new THREE.Group();
    g.name = `gurney:${name}`;
    for (const [key, geo] of Object.entries(shapesOf(`gurney ${name}`, GURNEY_PARTS[name]).parts)) {
      const o = new THREE.Mesh(geo, m[key]!);
      o.castShadow = o.receiveShadow = true;
      g.add(o);
    }
    group.add(g);
    return g;
  };
  fill('base');
  const bed = fill('bed');
  const drip = fill('drip');
  bed.add(drip);
  const belts = fill('belts');
  bed.add(belts);
  // Two pairs of crossed legs.
  const one = shapesOf('gurney leg', GURNEY_PARTS.leg).parts.chrome!;
  const legs = [1, -1].flatMap((t) =>
    [-1, 1].map((s) => {
      const o = new THREE.Mesh(one, m.chrome!);
      o.position.x = s * (t > 0 ? 0.21 : 0.18);
      o.castShadow = true;
      group.add(o);
      return { o, t };
    }),
  );
  const set = (deck: number, load: boolean, hung: boolean) => {
    bed.position.y = deck;
    belts.visible = load;
    drip.visible = hung;
    const h = Math.max(0.02, deck - 0.09 - 0.15);
    const tilt = Math.asin(Math.min(0.95, h / leg));
    for (const { o, t } of legs) {
      o.position.y = 0.15 + h / 2;
      o.rotation.x = t * tilt;
    }
  };
  set(0.74, false, false);
  return { group, set };
}
