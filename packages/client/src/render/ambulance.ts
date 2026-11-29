import * as THREE from 'three';
import type { CarView } from './car';
import { mesh, std } from './materials';

/**
 * The ambulance: a white box-body van with a red stripe, "MEDIC 7" down the sides and red and white
 * light bars that strobe while its lights are on. It fits the same footprint the sim gives every
 * car (4.8 m by 1.9 m), so it parks and collides like one. The light bars only glow (no real
 * lights): a light joining the scene mid-call would make every material rebuild its shader.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

function sideTex(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#f1f1ec';
  x.fillRect(0, 0, 512, 128);
  x.fillStyle = '#c81e1e';
  x.fillRect(0, 84, 512, 22);
  x.fillStyle = '#c81e1e';
  x.font = 'bold 54px sans-serif';
  x.textAlign = 'center';
  x.fillText('MEDIC 7', 300, 64);
  // A blue six-armed star, the paramedic sign.
  x.save();
  x.translate(74, 52);
  x.fillStyle = '#1f4fb4';
  for (let i = 0; i < 3; i++) {
    x.rotate(Math.PI / 3);
    x.fillRect(-9, -36, 18, 72);
  }
  x.restore();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

let sides: THREE.CanvasTexture | null = null;

export function buildAmbulance(parent: THREE.Object3D): CarView {
  const g = new THREE.Group();
  parent.add(g);
  const white = std(0xefefea, 0.4, 0.2);
  const red = std(0xb51a1a, 0.45, 0.2);
  const plastic = std(0x16171a, 0.7);
  const rubber = std(0x0c0c0c, 0.9);
  const chrome = std(0x9aa0a8, 0.25, 0.9);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x0b0e12,
    roughness: 0.06,
    metalness: 0.9,
    transparent: true,
    opacity: 0.5,
  });
  sides ??= sideTex();
  const side = new THREE.MeshStandardMaterial({ map: sides, roughness: 0.45, metalness: 0.15 });
  // Box body (the back two thirds) and cab, both on a dark chassis.
  mesh(new THREE.BoxGeometry(1.9, 0.26, 4.8), plastic, V(0, 0.42, 0), g);
  const box = mesh(new THREE.BoxGeometry(1.98, 1.95, 3.2), white, V(0, 1.53, -0.8), g);
  box.name = 'ambulanceBox';
  for (const sx of [-1, 1]) {
    const s = mesh(new THREE.PlaneGeometry(3.1, 0.78), side, V(sx * 0.995, 1.5, -0.8), g, false);
    s.rotation.y = sx * (Math.PI / 2);
    mesh(new THREE.BoxGeometry(0.02, 0.18, 4.7), red, V(sx * 0.95, 0.78, 0), g, false);
  }
  mesh(new THREE.BoxGeometry(1.86, 0.62, 1.6), white, V(0, 0.86, 1.6), g);
  mesh(new THREE.BoxGeometry(1.8, 0.62, 1.05), white, V(0, 1.45, 1.25), g);
  const wind = mesh(new THREE.BoxGeometry(1.7, 0.56, 0.06), glass, V(0, 1.45, 1.79), g, false);
  wind.rotation.x = -0.32;
  for (const sx of [-0.91, 0.91])
    mesh(new THREE.BoxGeometry(0.03, 0.46, 0.8), glass, V(sx, 1.47, 1.3), g, false);
  // Back doors: a seam, two windows, handles.
  mesh(new THREE.BoxGeometry(0.03, 1.7, 0.02), plastic, V(0, 1.45, -2.41), g, false);
  for (const sx of [-0.45, 0.45]) {
    mesh(new THREE.BoxGeometry(0.62, 0.42, 0.02), glass, V(sx, 1.95, -2.415), g, false);
    mesh(new THREE.BoxGeometry(0.14, 0.04, 0.04), chrome, V(sx * 0.3, 1.3, -2.43), g, false);
  }
  mesh(new THREE.BoxGeometry(1.9, 0.14, 0.24), plastic, V(0, 0.42, -2.45), g);
  mesh(new THREE.BoxGeometry(1.8, 0.2, 0.12), plastic, V(0, 0.5, 2.42), g);
  for (const wx of [-0.86, 0.86])
    for (const wz of [1.6, -1.5]) {
      mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.26, 16), rubber, V(wx, 0.36, wz), g).rotation.z =
        Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.27, 12), chrome, V(wx, 0.36, wz), g).rotation.z =
        Math.PI / 2;
    }
  const head = new THREE.MeshStandardMaterial({ color: 0x222222, emissive: 0xfff2d8, emissiveIntensity: 7 });
  for (const hx of [-0.66, 0.66])
    mesh(new THREE.BoxGeometry(0.34, 0.16, 0.04), head, V(hx, 0.96, 2.41), g, false);
  const tail = new THREE.MeshStandardMaterial({
    color: 0x2a0505,
    emissive: 0xff1a10,
    emissiveIntensity: 0.6,
  });
  for (const tx of [-0.8, 0.8])
    mesh(new THREE.BoxGeometry(0.2, 0.36, 0.04), tail, V(tx, 0.9, -2.42), g, false);
  // Light bars: red at the four top corners of the box and on the cab roof, white in between.
  const redLight = new THREE.MeshStandardMaterial({
    color: 0x330000,
    emissive: 0xff1010,
    emissiveIntensity: 0,
  });
  const whiteLight = new THREE.MeshStandardMaterial({
    color: 0x333333,
    emissive: 0xffffff,
    emissiveIntensity: 0,
  });
  for (const sx of [-0.86, 0.86])
    for (const sz of [0.74, -2.34])
      mesh(new THREE.BoxGeometry(0.22, 0.14, 0.12), redLight, V(sx, 2.5, sz), g, false);
  for (const sz of [0.75, -2.35])
    mesh(new THREE.BoxGeometry(0.5, 0.12, 0.1), whiteLight, V(0, 2.5, sz), g, false);
  mesh(new THREE.BoxGeometry(1.3, 0.1, 0.24), plastic, V(0, 1.8, 1.25), g);
  mesh(new THREE.BoxGeometry(0.55, 0.1, 0.22), redLight, V(0.33, 1.88, 1.25), g, false);
  mesh(new THREE.BoxGeometry(0.55, 0.1, 0.22), whiteLight, V(-0.33, 1.88, 1.25), g, false);
  return { group: g, door: null, lightMats: { red: redLight, blue: whiteLight } };
}

/** A wheeled stretcher: an aluminium frame on folding legs, a dark mattress and a white sheet. Faces +z. */
export function buildGurney(parent: THREE.Object3D): THREE.Group {
  const g = new THREE.Group();
  parent.add(g);
  const metal = std(0xb8bcc2, 0.3, 0.85);
  const pad = std(0x1d2230, 0.6, 0.05);
  const sheet = std(0xe6e6e0, 0.85, 0);
  const wheel = std(0x111111, 0.8);
  mesh(new THREE.BoxGeometry(0.58, 0.07, 1.95), pad, V(0, 0.7, 0), g);
  mesh(new THREE.BoxGeometry(0.6, 0.02, 1.2), sheet, V(0, 0.745, 0.3), g, false);
  // Raised head end (toward -z, where it's pushed from), and a pillow.
  const back = mesh(new THREE.BoxGeometry(0.58, 0.07, 0.6), pad, V(0, 0.78, -0.74), g);
  back.rotation.x = -0.25;
  mesh(new THREE.BoxGeometry(0.4, 0.07, 0.22), sheet, V(0, 0.84, -0.86), g, false);
  for (const sx of [-0.3, 0.3]) mesh(new THREE.BoxGeometry(0.03, 0.03, 2.0), metal, V(sx, 0.64, 0), g);
  mesh(new THREE.BoxGeometry(0.62, 0.03, 0.03), metal, V(0, 0.64, -1.0), g);
  mesh(new THREE.BoxGeometry(0.62, 0.03, 0.03), metal, V(0, 0.64, 1.0), g);
  // Side rails, up.
  for (const sx of [-0.32, 0.32])
    mesh(new THREE.BoxGeometry(0.02, 0.02, 1.1), metal, V(sx, 0.82, 0.1), g, false);
  // Crossed legs and a base frame on four casters.
  for (const sx of [-0.22, 0.22])
    for (const tilt of [-0.55, 0.55]) {
      const leg = mesh(new THREE.BoxGeometry(0.03, 0.03, 1.15), metal, V(sx, 0.37, 0), g, false);
      leg.rotation.x = tilt;
    }
  for (const sx of [-0.22, 0.22])
    mesh(new THREE.BoxGeometry(0.03, 0.03, 1.4), metal, V(sx, 0.1, 0), g, false);
  for (const sx of [-0.22, 0.22])
    for (const sz of [-0.68, 0.68]) {
      const caster = mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.03, 10), wheel, V(sx, 0.05, sz), g, false);
      caster.rotation.z = Math.PI / 2;
    }
  return g;
}
