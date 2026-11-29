import * as THREE from 'three';
import { buildInterior } from './carInterior';
import { mesh, plateTex, std } from './materials';

export type CarParams = {
  color: number;
  police?: boolean;
  plate?: string;
  door?: boolean;
  headOn?: boolean;
  tailOn?: boolean;
};
export type CarView = {
  group: THREE.Group;
  door: THREE.Group | null;
  lightMats: { red: THREE.MeshStandardMaterial; blue: THREE.MeshStandardMaterial } | null;
};

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

export function buildCar(pos: THREE.Vector3Like, p: CarParams, parent: THREE.Object3D): CarView {
  const g = new THREE.Group();
  g.position.set(pos.x, pos.y, pos.z);
  parent.add(g);
  const paint = std(p.color, 0.32, 0.55);
  const plastic = std(0x141518, 0.7);
  const glass = new THREE.MeshStandardMaterial({
    color: 0x0b0e12,
    roughness: 0.06,
    metalness: 0.9,
    transparent: true,
    opacity: 0.42,
  });
  const rubber = std(0x0c0c0c, 0.9);
  const chrome = std(0x9aa0a8, 0.25, 0.9);
  mesh(new THREE.BoxGeometry(1.82, 0.6, 4.7), paint, V(0, 0.66, 0), g);
  mesh(new THREE.BoxGeometry(1.84, 0.24, 4.62), plastic, V(0, 0.36, 0), g);
  mesh(new THREE.BoxGeometry(1.6, 0.56, 2.3), glass, V(0, 1.24, -0.25), g, false);
  mesh(new THREE.BoxGeometry(1.56, 0.06, 1.95), paint, V(0, 1.53, -0.3), g);
  for (const px of [-0.77, 0.77])
    for (const pz of [0.85, -0.25, -1.35])
      mesh(new THREE.BoxGeometry(0.06, 0.56, 0.08), paint, V(px, 1.24, pz), g);
  for (const wx of [-0.86, 0.86])
    for (const wz of [1.45, -1.45]) {
      mesh(new THREE.CylinderGeometry(0.34, 0.34, 0.24, 16), rubber, V(wx, 0.34, wz), g).rotation.z =
        Math.PI / 2;
      mesh(new THREE.CylinderGeometry(0.2, 0.2, 0.25, 12), chrome, V(wx, 0.34, wz), g).rotation.z =
        Math.PI / 2;
    }
  const head = new THREE.MeshStandardMaterial({
    color: 0x222222,
    emissive: 0xfff2d8,
    emissiveIntensity: p.headOn ? 7 : 0,
  });
  for (const hx of [-0.62, 0.62])
    mesh(new THREE.BoxGeometry(0.38, 0.14, 0.04), head, V(hx, 0.78, 2.36), g, false);
  const tail = new THREE.MeshStandardMaterial({
    color: 0x2a0505,
    emissive: 0xff1a10,
    emissiveIntensity: p.tailOn ? 3.5 : 0.3,
  });
  for (const tx of [-0.66, 0.66])
    mesh(new THREE.BoxGeometry(0.34, 0.16, 0.04), tail, V(tx, 0.84, -2.36), g, false);
  const plate = mesh(
    new THREE.PlaneGeometry(0.52, 0.26),
    new THREE.MeshStandardMaterial({ map: plateTex(p.plate ?? 'HC-0000'), roughness: 0.5 }),
    V(0, 0.55, -2.371),
    g,
    false,
  );
  plate.rotation.y = Math.PI;
  buildInterior(g, { police: p.police, key: `${p.plate ?? ''}:${p.color}` });
  const view: CarView = { group: g, door: null, lightMats: null };
  if (p.police) {
    const white = std(0xdedfe2, 0.35, 0.4);
    for (const sx of [-0.915, 0.915]) mesh(new THREE.BoxGeometry(0.02, 0.5, 2.2), white, V(sx, 0.7, -0.2), g);
    mesh(new THREE.BoxGeometry(1.2, 0.12, 0.28), plastic, V(0, 1.62, -0.2), g);
    const red = new THREE.MeshStandardMaterial({ color: 0x330000, emissive: 0xff1010, emissiveIntensity: 0 });
    const blue = new THREE.MeshStandardMaterial({
      color: 0x000033,
      emissive: 0x1a40ff,
      emissiveIntensity: 0,
    });
    mesh(new THREE.BoxGeometry(0.55, 0.1, 0.24), red, V(0.3, 1.69, -0.2), g, false);
    mesh(new THREE.BoxGeometry(0.55, 0.1, 0.24), blue, V(-0.3, 1.69, -0.2), g, false);
    mesh(new THREE.BoxGeometry(1.5, 0.5, 0.1), plastic, V(0, 0.6, 2.45), g);
    view.lightMats = { red, blue };
  }
  if (p.door) {
    const pivot = new THREE.Group();
    pivot.position.set(0.93, 0.62, 0.85);
    g.add(pivot);
    mesh(new THREE.BoxGeometry(0.06, 0.6, 1.15), paint, V(0, 0.04, -0.575), pivot);
    mesh(new THREE.BoxGeometry(0.04, 0.5, 1.0), glass, V(0, 0.6, -0.55), pivot, false);
    view.door = pivot;
  }
  return view;
}
