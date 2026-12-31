import * as THREE from 'three';
import type { CarView } from './car';
import { hangAxles } from './wheels';
import { shapesOf } from './carKit';
import { ENGINE_SIGNS, engineParts } from './fireEngineShape';
import { std } from './materials';
import { toon, toonUnique } from './style';

/**
 * Engine 1 of the Paid Leave Fire Department, as a car view: `carViews.ts` drives it and runs its
 * lights like the ambulance's (they only glow: a real light joining the scene mid-call would make every
 * material rebuild its shader).
 */
const RED = 0xb81f18;

let shared: Record<string, THREE.Material> | null = null;
function mats(): Record<string, THREE.Material> {
  shared ??= {
    paint: std(RED, 0.3, 0.4),
    white: std(0xf1efe6, 0.4, 0.2),
    gold: std(0xd9a531, 0.3, 0.7),
    trim: std(0x23262c, 0.7),
    dark: std(0x0a0b0d, 0.9),
    chrome: std(0xb4bac4, 0.22, 0.9),
    slat: std(0x9aa1ab, 0.4, 0.7),
    plate: std(0x858c96, 0.5, 0.6),
    rubber: std(0x111114, 0.9),
    tint: std(0x15202b, 0.1),
    glint: std(0x6f8ea8, 0.1),
    hose: std(0xd9cda6, 0.9),
    hose2: std(0xc9a53a, 0.9),
    wood: std(0x9a6a38, 0.8),
    red2: std(0xd02a1c, 0.5),
    amber: toon(0xff9a1a, { emissive: 0xff8010, emissiveIntensity: 0.5 }),
    clear: toon(0xe4ecff, { emissive: 0xcfdcff, emissiveIntensity: 0.4 }),
    head: toon(0xfff2d0, { emissive: 0xffe9b8, emissiveIntensity: 3 }),
    tail: toon(0x5a0a08, { emissive: 0xff1a10, emissiveIntensity: 0.5 }),
  };
  return shared;
}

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
const words = (
  x: CanvasRenderingContext2D,
  t: string,
  cx: number,
  cy: number,
  size: number,
  face = 'sans-serif',
) => {
  x.font = `900 ${size}px ${face}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.lineWidth = size * 0.12;
  x.strokeText(t, cx, cy);
  x.fillText(t, cx, cy);
};

let signs: { band: THREE.Material; door: THREE.Material; back: THREE.Material; nose: THREE.Material } | null =
  null;
function lettering() {
  const paint = `#${RED.toString(16).padStart(6, '0')}`;
  signs ??= {
    band: sign(1024, 72, (x, w, h) => {
      x.fillStyle = '#f1efe6';
      x.fillRect(0, 0, w, h);
      x.fillStyle = paint;
      x.strokeStyle = '#f1efe6';
      words(x, 'PAID LEAVE FIRE DEPARTMENT', w / 2, h / 2 + 2, 56);
    }),
    // A gold badge with the number in it, and what they promise.
    door: sign(256, 256, (x, w) => {
      x.translate(w / 2, 104);
      x.fillStyle = '#e2ad35';
      for (let i = 0; i < 4; i++) {
        x.rotate(Math.PI / 2);
        x.beginPath();
        x.moveTo(-16, -20);
        x.lineTo(-46, -88);
        x.quadraticCurveTo(0, -72, 46, -88);
        x.lineTo(16, -20);
        x.fill();
      }
      x.beginPath();
      x.arc(0, 0, 44, 0, 7);
      x.fill();
      x.fillStyle = '#f1efe6';
      x.beginPath();
      x.arc(0, 0, 35, 0, 7);
      x.fill();
      x.fillStyle = paint;
      x.strokeStyle = '#f1efe6';
      words(x, '1', 0, 3, 60);
      x.setTransform(1, 0, 0, 1, 0, 0);
      x.fillStyle = '#e2ad35';
      x.strokeStyle = '#5a0f0b';
      words(x, 'ENGINE 1', w / 2, 220, 40);
    }),
    // The back: chevrons, and the only sign on it anybody reads.
    back: sign(512, 384, (x, w, h) => {
      x.fillStyle = '#e7c21f';
      x.fillRect(0, 0, w, h);
      x.strokeStyle = '#c4231a';
      x.lineWidth = 34;
      for (let i = -1; i < 9; i++) {
        const y = i * 84;
        x.beginPath();
        x.moveTo(-20, y + w / 2 + 20);
        x.lineTo(w / 2, y);
        x.lineTo(w + 20, y + w / 2 + 20);
        x.stroke();
      }
      x.fillStyle = '#f1efe6';
      x.fillRect(96, 108, 320, 150);
      x.strokeStyle = '#17181b';
      x.lineWidth = 6;
      x.strokeRect(96, 108, 320, 150);
      x.fillStyle = '#17181b';
      x.strokeStyle = '#f1efe6';
      words(x, 'KEEP BACK', 256, 150, 46);
      words(x, 'WE ROLL', 256, 210, 56);
    }),
    nose: sign(512, 64, (x, w, h) => {
      x.fillStyle = '#e2ad35';
      x.strokeStyle = '#5a0f0b';
      words(x, 'PAID LEAVE', w / 2, h / 2 + 2, 48);
    }),
  };
  return signs;
}

export function buildFireEngine(parent: THREE.Object3D): CarView {
  const group = new THREE.Group();
  group.name = 'fireEngine';
  parent.add(group);
  const { parts, axles } = shapesOf('fire engine', engineParts);
  const red = toonUnique({ color: 0x8c0d0a, emissive: 0xff1010, emissiveIntensity: 0 });
  const blue = toonUnique({ color: 0xc9ced6, emissive: 0xffffff, emissiveIntensity: 0 });
  const m: Record<string, THREE.Material> = { ...mats(), red, white2: blue };
  const built = Object.entries(parts);
  const put = (into: THREE.Object3D, k: string, geo: THREE.BufferGeometry) => {
    const key = k.replace(/^N:/, '');
    const o = new THREE.Mesh(geo, m[key] ?? m.trim!);
    o.name = `engine:${key}`;
    if (key !== k) o.userData.bumper = true;
    o.castShadow = !['glint', 'red', 'white2', 'amber', 'clear', 'head', 'tail'].includes(key);
    o.receiveShadow = true;
    into.add(o);
  };
  for (const [key, geo] of built) if (!/^[FB]:/.test(key)) put(group, key, geo);
  const roll = hangAxles(group, axles, (into, at) => {
    for (const [key, geo] of built) if (key.startsWith(`${at}:`)) put(into, key.slice(2), geo);
  });
  const s = lettering();
  const shade = new THREE.Mesh(new THREE.PlaneGeometry(3.6, 8.6), shadow());
  shade.name = 'shade';
  shade.rotation.x = -Math.PI / 2;
  shade.position.y = 0.012;
  shade.userData.noDent = true;
  group.add(shade);
  const plane = (
    mat: THREE.Material,
    w: number,
    h: number,
    x: number,
    y: number,
    z: number,
    ry: number,
    rx = 0,
  ) => {
    const o = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
    o.position.set(x, y, z);
    o.rotation.set(rx, ry, 0);
    o.receiveShadow = true;
    group.add(o);
  };
  for (const side of [-1, 1]) {
    plane(s.band, 1.85, 0.13, side * ENGINE_SIGNS.x, 1.74, -1.83, (side * Math.PI) / 2);
    plane(s.door, 0.5, 0.5, side * ENGINE_SIGNS.x, 0.88, 1.12, (side * Math.PI) / 2);
  }
  plane(s.back, 1.3, 1.1, 0, 1.28, ENGINE_SIGNS.back, Math.PI);
  plane(s.nose, 0.7, 0.088, 0, 1.385, 3.425, 0);
  return { group, door: null, lightMats: { red, blue }, roll };
}
