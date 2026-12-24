import * as THREE from 'three';
import { FOOTWELL, PEDALS } from './footwell';
import type { Kit } from './carKit';
import { CAR_ROOF, CAR_SEAT } from '@ci/sim';
import type { CarType } from './carShapes';
import { std } from './materials';
import { toonUnique } from './style';

// The badges, dials, vents and wheel spokes share one small sheet for the whole fleet.
let sheet: THREE.Material | undefined;
export function trimSheet() {
  if (sheet) return sheet;
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 512;
  const x = c.getContext('2d')!;
  const ink = '#101821',
    metal = '#bac6cd',
    white = '#edf6ff';
  function circle(cx: number, cy: number, r: number, color: string) {
    x.fillStyle = color;
    x.beginPath();
    x.arc(cx, cy, r, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = ink;
  x.fillRect(0, 0, 512, 512);
  for (let j = 0; j < 3; j++) {
    x.save();
    x.translate(84 + 170 * j, 85);
    circle(0, 0, 81, metal);
    circle(0, 0, 75, ink);
    circle(0, 0, 61, '#495056');
    circle(0, 0, 56, '#30383f');
    x.fillStyle = '#ac4325';
    x.fillRect(38, -24, 21, 48);
    const n = [5, 8, 6][j]!;
    for (let i = 0; i < n; i++) {
      x.rotate((2 * Math.PI) / n);
      x.fillStyle = j === 2 ? '#89959d' : metal;
      x.fillRect(-7, -78, j === 2 ? 22 : 14, 74);
      x.fillStyle = '#62717a';
      x.fillRect(-7, -74, 4, 62);
    }
    circle(0, 0, 24, metal);
    circle(0, 0, 10, ink);
    for (let i = 0; i < 5; i++) {
      x.rotate((2 * Math.PI) / 5);
      circle(0, 16, 3, ink);
    }
    x.restore();
  }
  for (const cx of [64, 192]) {
    circle(cx, 235, 59, metal);
    circle(cx, 235, 54, ink);
    x.save();
    x.translate(cx, 235);
    x.rotate(-2.2);
    for (let i = 0; i <= 20; i++) {
      x.fillStyle = i > 16 ? '#f66' : white;
      x.fillRect(-1, -50, 2, i % 5 ? 5 : 12);
      x.rotate(0.22);
    }
    x.restore();
    x.save();
    x.translate(cx, 235);
    x.rotate(cx === 64 ? -0.85 : 0.4);
    x.fillStyle = '#ff6039';
    x.fillRect(-2, -39, 4, 43);
    x.restore();
    circle(cx, 235, 6, metal);
  }
  x.fillStyle = '#91dfee';
  x.font = 'bold 16px monospace';
  x.fillText('FM 1', 276, 201);
  x.fillText('STEREO', 432, 201);
  x.fillStyle = white;
  x.font = 'bold 45px monospace';
  x.fillText('98.7', 329, 248);
  for (let i = 0; i < 33; i++) x.fillRect(275 + i * 6.8, 262, 2, i % 4 ? 6 : 14);
  x.fillStyle = metal;
  for (let i = 0; i < 5; i++) x.fillRect(12, 318 + i * 14, 230, 4);
  for (let i = 0; i < 3; i++) {
    const cx = 304 + i * 80;
    circle(cx, 350, 33, metal);
    circle(cx, 350, 27, ink);
    x.fillStyle = white;
    x.fillRect(cx - 2, 325, 4, 13);
  }
  for (let i = 0; i < 2; i++) {
    x.fillStyle = metal;
    if (i) for (let j = 0; j < 9; j++) x.fillRect(i * 256 + 12 + j * 27, 416, 10, 78);
    if (!i) {
      x.fillStyle = ink;
      x.fillRect(0, 403, 256, 109);
      x.fillStyle = metal;
      for (let j = 0; j < 4; j++) x.fillRect(8, 415 + 23 * j, 240, 5);
    }
    circle(128 + i * 256, 453, 29, ink);
    x.save();
    x.translate(128 + i * 256, 453);
    x.rotate(Math.PI / 4);
    x.fillStyle = metal;
    x.fillRect(-13, -13, 26, 26);
    x.restore();
  }
  const map = new THREE.CanvasTexture(c);
  map.colorSpace = THREE.SRGBColorSpace;
  sheet = toonUnique({ map, roughness: 0.55 });
  return sheet;
}
const seats = [0xa56b42, 0x546d80, 0x817b70];
export function upholstery(i: number) {
  return std(seats[i % seats.length]!, 0.9);
}
export function face(
  k: Kit,
  geo: THREE.BufferGeometry,
  x: number,
  y: number,
  z: number,
  angle: number,
  u: number,
  v: number,
  w: number,
  h: number,
) {
  const uv = geo.getAttribute('uv');
  for (let i = 0; i < uv.count; i++)
    uv.setXY(i, (u + w * uv.getX(i)) / 512, 1 - (v + h * (1 - uv.getY(i))) / 512);
  k.put('details', geo, new THREE.Matrix4().makeRotationY(angle).setPosition(x, y, z));
}
export function wheelFace(k: Kit, type: CarType, s: number, z: number) {
  const u = type === 'sedan' ? 0 : type === 'hatch' ? 170 : 340;
  face(k, new THREE.CircleGeometry(0.22, 16), s * 0.982, 0.34, z, (s * Math.PI) / 2, u + 3, 4, 162, 162);
}
/** The middle of an ordinary car's steering wheel: well under the chin and within reach of the hands. */
export const WHEEL = { x: 0.42, y: 0.89, z: 0.46 };

export function civilianTrim(k: Kit, type: CarType) {
  const truck = type === 'pickup';
  /** The face of the tail lamps (carShapes.ts). */
  const back = truck ? -2.385 : -2.36;
  face(k, new THREE.PlaneGeometry(0.85, 0.17), 0, 0.676, 2.395, 0, truck ? 256 : 0, 403, 256, 109);
  for (const s of [-1, 1]) {
    k.box('chrome', 0.33, 0.013, 0.015, s * 0.62, 0.802, 2.36);
    k.box('dark', 0.015, 0.117, 0.012, s * 0.617, 0.742, 2.362);
    k.box('dark', 0.3, 0.087, 0.018, s * 0.55, 0.46, 2.405);
    k.box('chrome', 0.21, 0.016, 0.01, s * 0.55, 0.463, 2.418);
    k.box('clear', 0.132, 0.044, 0.01, s * 0.504, 0.8, back - 0.002);
    k.box('dark', 0.012, 0.117, 0.01, s * 0.657, 0.84, back - 0.003);
    k.box('trim', 0.64, 0.015, 0.021, s * 0.393, 1.001, 1.013, 0, s * 0.095);
    if (truck) k.box('trim', 0.154, 0.056, 1.84, s * 0.988, 0.338, -0.06);
    if (type === 'hatch') {
      k.box('trim', 0.045, 0.055, 2.1, s * 0.57, CAR_ROOF + 0.027, -0.56);
      k.box('trim', 1.32, 0.045, 0.064, 0, CAR_ROOF + 0.07, s * 0.62 - 0.56);
    }
  }
  // The front footwell ends before either wheel arch. Leave the back bench on the rear shelf.
  // Only ever seen from inside, so flat sheets: front wall, sides, pedals, shelf, step, floor.
  const sheet = (w: number, h: number, x: number, y: number, z: number, rx: number, ry = 0) =>
    k.put('lining', new THREE.PlaneGeometry(w, h), k.xf(x, y, z, rx, ry, 0));
  sheet(1.72, 0.53, 0, 0.575, 0.84, 0, Math.PI);
  for (const s of [-1, 1]) sheet(0.96, 0.2, s * 0.868, 0.415, 0.38, 0, (-s * Math.PI) / 2);
  for (const p of PEDALS) sheet(0.1, 0.13, 0.42 + p.x, p.y + 0.007, 0.14 + p.z, Math.PI + p.tilt);
  sheet(1.86, 0.82, 0, 0.4275, -0.33, -Math.PI / 2);
  sheet(1.86, 0.11, 0, 0.375, FOOTWELL.back + 0.005, 0);
  sheet(1.77, 0.8, 0, FOOTWELL.top, 0.46, -Math.PI / 2);
  k.box('lining', 1.47, 0.38, 0.12, 0, 1.15, -1.24, -0.15);
  k.box('fabric', 1.45, 0.07, 0.51, 0, 0.994, -0.94);
  // Its face stays a hand's width ahead of the wheel, or the fingers sink into it.
  k.box('lining', 1.54, 0.25, 0.21, 0, 0.937, 0.775);
  k.box('fabric', 1.48, 0.028, 0.022, 0, 0.954, 0.665);
  k.box('lining', 0.42, 0.13, 0.12, 0.4, 1.09, 0.76);
  face(k, new THREE.PlaneGeometry(0.35, 0.12), 0.4, 1.088, 0.698, Math.PI, 0, 170, 256, 132);
  k.box('lining', 0.31, 0.225, 0.2, 0, 1.01, 0.58);
  face(k, new THREE.PlaneGeometry(0.274, 0.131), 0, 1.041, 0.479, Math.PI, 256, 170, 256, 132);
  face(k, new THREE.PlaneGeometry(0.234, 0.071), 0, 0.937, 0.479, Math.PI, 256, 302, 256, 95);
  for (const x of [-0.57, -0.257, 0.683])
    face(k, new THREE.PlaneGeometry(0.147, 0.058), x, 1.015, 0.666, Math.PI, 0, 302, 256, 95);
  for (const s of [-1, 1]) {
    const x = s * 0.4;
    k.box('lining', 0.061, 0.448, 0.067, s * 0.806, 0.75, -0.3);
    k.box('lining', 0.5, 0.18, 0.51, x, CAR_SEAT - 0.1, 0.09);
    k.box('fabric', 0.35, 0.03, 0.445, x, CAR_SEAT - 0.012, 0.1);
    k.box('lining', 0.49, 0.74, 0.132, x, 0.83, -0.18, -0.12);
    k.box('fabric', 0.329, 0.62, 0.048, x, 0.84, -0.1, -0.12);
    for (let j = 0; j < 4; j++) {
      const y = 0.72 + 0.09 * j;
      k.put(
        'lining',
        new THREE.PlaneGeometry(0.286, 0.005),
        new THREE.Matrix4().makeRotationY(Math.PI).setPosition(x, y, -0.072 - (y - 0.84) * 0.121),
      );
    }
    k.box('lining', 0.264, 0.16, 0.1, x, 1.27, -0.25);
    k.box('lining', 0.235, 0.11, 0.102, s * 0.45, 1.368, -1.283);
    k.box('buckle', 0.044, 0.065, 0.06, s * 0.125, CAR_SEAT + 0.03, -0.02);
    k.box('lining', 0.39, 0.022, 0.155, x, CAR_ROOF - 0.08, 0.58);
  }
  k.box('lining', 0.228, 0.44, 0.807, 0, 0.644, 0.057);
  k.box('fabric', 0.203, 0.058, 0.249, 0, 0.89, -0.196);
  k.box('chrome', 0.14, 0.015, 0.2, 0, 0.87, 0.244);
  k.box('lining', 0.033, 0.146, 0.033, 0, 0.94, 0.244);
  k.box('lining', 0.066, 0.05, 0.08, 0, 1.024, 0.244);
  k.cyl('lining', 0.046, 0.009, 10, 0, 0.868, 0.051, 0, 0, 0);
  k.put(
    'lining',
    new THREE.TorusGeometry(0.17, 0.018, 8, 28),
    new THREE.Matrix4().makeRotationX(0.42).setPosition(WHEEL.x, WHEEL.y, WHEEL.z),
  );
  k.box('lining', 0.32, 0.03, 0.028, WHEEL.x, WHEEL.y, WHEEL.z);
  k.box('lining', 0.128, 0.086, 0.088, WHEEL.x, WHEEL.y, WHEEL.z, 0.39);
  k.box('chrome', 0.035, 0.035, 0.014, WHEEL.x, WHEEL.y + 0.017, WHEEL.z - 0.045, 0.39, 0, 0.785);
  k.box('lining', 0.064, 0.064, 0.24, WHEEL.x, WHEEL.y - 0.047, WHEEL.z + 0.11, 0.39);
  k.box('lining', 0.244, 0.074, 0.035, 0, CAR_ROOF - 0.19, 0.69);
  k.box('chrome', 0.21, 0.052, 0.007, 0, CAR_ROOF - 0.19, 0.67);
}
