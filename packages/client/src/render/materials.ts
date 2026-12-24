import * as THREE from 'three';
import { toon, type ToonOpts } from './style';

/** A shared toon material in the game's style (roughness and metalness no longer matter). */
export const std = (hex: number, roughness = 0.8, metalness = 0, extra: ToonOpts = {}) => {
  void roughness;
  void metalness;
  return toon(hex, extra);
};

export function noiseTex(
  r: number,
  g: number,
  b: number,
  amt: number,
  size: number,
  cracks = 0,
  maxAniso = 4,
): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d')!;
  const img = x.createImageData(size, size);
  for (let i = 0; i < size * size; i++) {
    const n = (Math.random() - 0.5) * amt;
    img.data[i * 4] = r + n;
    img.data[i * 4 + 1] = g + n;
    img.data[i * 4 + 2] = b + n;
    img.data[i * 4 + 3] = 255;
  }
  x.putImageData(img, 0, 0);
  if (cracks) {
    x.strokeStyle = 'rgba(10,10,10,.55)';
    x.lineWidth = 1.2;
    for (let i = 0; i < cracks; i++) {
      x.beginPath();
      let px = Math.random() * size;
      let py = Math.random() * size;
      x.moveTo(px, py);
      for (let j = 0; j < 6; j++) {
        px += (Math.random() - 0.5) * 50;
        py += (Math.random() - 0.5) * 50;
        x.lineTo(px, py);
      }
      x.stroke();
    }
    for (let i = 0; i < 14; i++) {
      x.fillStyle = `rgba(0,0,0,${0.05 + Math.random() * 0.13})`;
      x.beginPath();
      x.ellipse(
        Math.random() * size,
        Math.random() * size,
        10 + Math.random() * 40,
        6 + Math.random() * 24,
        Math.random() * 3,
        0,
        7,
      );
      x.fill();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  // The style drops fine noise: a material using this swaps it for the mean colour.
  const mean = new THREE.Color().setRGB(r / 255, g / 255, b / 255, THREE.SRGBColorSpace);
  t.userData.flatMean = [mean.r, mean.g, mean.b]; // plain data: texture clones copy userData as JSON
  return t;
}

export function plateTex(text: string): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 128;
  const x = c.getContext('2d')!;
  x.fillStyle = '#e8e6dc';
  x.fillRect(0, 0, 256, 128);
  x.strokeStyle = '#223';
  x.lineWidth = 6;
  x.strokeRect(4, 4, 248, 120);
  x.fillStyle = '#1d2a5a';
  x.font = 'bold 20px sans-serif';
  x.textAlign = 'center';
  x.fillText('HARLOW STATE', 128, 30);
  x.fillStyle = '#111';
  // Inside the border, whatever the font's width.
  x.font = 'bold 58px monospace';
  x.fillText(text, 128, 97, 222);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** The level's own ground is drawn first of all; layers on it follow (`flat` in ticketPlace.ts), then the rest. */
export const GROUND_ORDER = -60;

/** Adds a mesh with shadow flags. */
export function mesh(
  geo: THREE.BufferGeometry,
  mat: THREE.Material,
  pos: THREE.Vector3Like,
  parent: THREE.Object3D,
  cast = true,
): THREE.Mesh {
  const m = new THREE.Mesh(geo, mat);
  m.position.set(pos.x, pos.y, pos.z);
  m.castShadow = cast;
  m.receiveShadow = true;
  parent.add(m);
  return m;
}
