import * as THREE from 'three';
import type { Livery } from '../cosmetics';

/** Canvas pictures for the patrol car's doors, roof and trunk, drawn once and shared. */

function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

const HEAVY = 'Impact, "Arial Black", "Helvetica Neue", sans-serif';

/** The front door: the shield and the department's name, on the livery's door colour. */
export function doorFrontTex(l: Livery): THREE.CanvasTexture {
  return canvasTex(512, 256, (x) => drawDoorFront(x, l));
}

export function drawDoorFront(x: CanvasRenderingContext2D, l: Livery): void {
  x.fillStyle = l.ground;
  x.fillRect(0, 0, 512, 256);
  // Shield badge: navy edge, a little pause symbol on it.
  x.beginPath();
  x.moveTo(30, 36);
  x.lineTo(150, 36);
  x.lineTo(150, 120);
  x.quadraticCurveTo(150, 190, 90, 222);
  x.quadraticCurveTo(30, 190, 30, 120);
  x.closePath();
  x.fillStyle = l.badge;
  x.fill();
  x.lineWidth = 9;
  x.strokeStyle = l.accent;
  x.stroke();
  x.fillStyle = l.accent;
  x.fillRect(66, 80, 20, 78);
  x.fillRect(96, 80, 20, 78);
  x.textAlign = 'left';
  x.fillStyle = l.ink;
  x.font = `54px ${HEAVY}`;
  x.fillText(l.name1, 170, 98, 330);
  x.font = `44px ${HEAVY}`;
  x.fillStyle = l.accent;
  x.fillText(l.name2, 172, 154, 330);
  x.fillStyle = l.ink;
  x.fillRect(170, 174, 320, 5);
  x.font = 'bold 24px "Arial Black", sans-serif';
  x.fillText(l.tag, 170, 212, 330);
}

/** The rear door: the motto. */
export function doorRearTex(l: Livery): THREE.CanvasTexture {
  return canvasTex(512, 256, (x) => {
    x.fillStyle = l.ground;
    x.fillRect(0, 0, 512, 256);
    x.textAlign = 'center';
    x.fillStyle = l.ink;
    x.font = `italic bold 58px Georgia, "Times New Roman", serif`;
    x.fillText(l.motto[0], 256, 84, 480);
    x.fillStyle = l.accent;
    x.fillText(l.motto[1], 256, 150, 480);
    x.fillStyle = l.ink;
    x.font = 'bold 24px "Arial Black", sans-serif';
    x.fillText(l.footer, 256, 214, 480);
  });
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

/** A side-on picture of the car for the locker (2D, no GPU). */
export function drawLiveryPreview(c: HTMLCanvasElement, l: Livery): void {
  const x = c.getContext('2d');
  if (!x) return;
  const W = c.width;
  const H = c.height;
  x.clearRect(0, 0, W, H);
  const g = x.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, '#202733');
  g.addColorStop(1, '#10141b');
  x.fillStyle = g;
  x.fillRect(0, 0, W, H);
  x.fillStyle = '#0a0c10';
  x.fillRect(0, H * 0.8, W, H * 0.2);
  const base = H * 0.78;
  const paint = css(l.paint);
  // Body and cabin.
  x.fillStyle = paint;
  x.beginPath();
  x.roundRect(W * 0.07, H * 0.46, W * 0.86, H * 0.26, 14);
  x.fill();
  x.beginPath();
  x.moveTo(W * 0.24, H * 0.46);
  x.lineTo(W * 0.34, H * 0.24);
  x.lineTo(W * 0.64, H * 0.24);
  x.lineTo(W * 0.76, H * 0.46);
  x.closePath();
  x.fill();
  // Windows.
  x.fillStyle = '#0b0e12';
  x.beginPath();
  x.moveTo(W * 0.275, H * 0.455);
  x.lineTo(W * 0.35, H * 0.275);
  x.lineTo(W * 0.49, H * 0.275);
  x.lineTo(W * 0.49, H * 0.455);
  x.closePath();
  x.fill();
  x.beginPath();
  x.moveTo(W * 0.51, H * 0.455);
  x.lineTo(W * 0.51, H * 0.275);
  x.lineTo(W * 0.63, H * 0.275);
  x.lineTo(W * 0.725, H * 0.455);
  x.closePath();
  x.fill();
  // Door panels in the door colour, with the door lettering squeezed in.
  x.fillStyle = css(l.door);
  x.fillRect(W * 0.2, H * 0.5, W * 0.36, H * 0.16);
  x.fillRect(W * 0.58, H * 0.5, W * 0.2, H * 0.16);
  const door = document.createElement('canvas');
  door.width = 512;
  door.height = 256;
  drawDoorFront(door.getContext('2d')!, l);
  x.drawImage(door, W * 0.2, H * 0.5, W * 0.36, H * 0.16);
  // Light bar, wheels, lamps.
  x.fillStyle = '#ff2a2a';
  x.fillRect(W * 0.43, H * 0.2, W * 0.07, H * 0.045);
  x.fillStyle = '#2a5aff';
  x.fillRect(W * 0.5, H * 0.2, W * 0.07, H * 0.045);
  for (const wx of [0.24, 0.76]) {
    x.fillStyle = '#07080a';
    x.beginPath();
    x.arc(W * wx, base, H * 0.095, 0, Math.PI * 2);
    x.fill();
    x.fillStyle = '#9ca2ac';
    x.beginPath();
    x.arc(W * wx, base, H * 0.045, 0, Math.PI * 2);
    x.fill();
  }
  x.fillStyle = '#fff2d8';
  x.fillRect(W * 0.905, H * 0.52, W * 0.03, H * 0.05);
  x.fillStyle = '#ff2a1a';
  x.fillRect(W * 0.065, H * 0.52, W * 0.025, H * 0.05);
}

const unitCache = new Map<string, THREE.CanvasTexture>();
/** The unit number, big and white on black, for the roof and the trunk lid. */
export function unitTex(unit: string): THREE.CanvasTexture {
  let t = unitCache.get(unit);
  if (!t) {
    t = canvasTex(256, 256, (x) => {
      x.fillStyle = '#101216';
      x.fillRect(0, 0, 256, 256);
      x.fillStyle = '#ffffff';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.font = `200px ${HEAVY}`;
      x.fillText(unit, 128, 138, 240);
    });
    unitCache.set(unit, t);
  }
  return t;
}
