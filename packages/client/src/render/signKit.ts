import * as THREE from 'three';

/**
 * Painted and lit signs for shop fronts: neon-style lettering on a dark board, and striped awning
 * canvas. Drawn once on a canvas each; the text is level data (`block` props' `params.text`).
 */
const cache = new Map<string, THREE.CanvasTexture>();

function canvasTex(key: string, w: number, h: number, paint: (x: CanvasRenderingContext2D) => void) {
  const hit = cache.get(key);
  if (hit) return hit;
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  paint(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  cache.set(key, t);
  return t;
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;

/** A lit sign board `aspect` times wider than tall: glowing letters (with a halo) on a dark board. */
export function signTexture(text: string, glow: number, aspect: number): THREE.CanvasTexture {
  const h = 128;
  const w = Math.min(2048, Math.max(128, Math.round(h * aspect)));
  return canvasTex(`sign:${text}:${glow}:${w}`, w, h, (x) => {
    x.fillStyle = '#14151c';
    x.fillRect(0, 0, w, h);
    x.strokeStyle = css(glow);
    x.globalAlpha = 0.55;
    x.lineWidth = 6;
    x.strokeRect(6, 6, w - 12, h - 12);
    x.globalAlpha = 1;
    const lines = text.split('\n');
    let size = Math.floor((h * 0.62) / lines.length);
    x.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    const widest = Math.max(...lines.map((l) => x.measureText(l).width));
    if (widest > w * 0.88) size = Math.floor((size * w * 0.88) / widest);
    x.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    lines.forEach((l, i) => {
      const y = h / 2 + (i - (lines.length - 1) / 2) * size * 1.08;
      x.shadowColor = css(glow);
      x.shadowBlur = 18;
      x.fillStyle = css(glow);
      x.fillText(l, w / 2, y);
      x.shadowBlur = 0;
      x.fillStyle = '#ffffff';
      x.globalAlpha = 0.55;
      x.fillText(l, w / 2, y);
      x.globalAlpha = 1;
    });
  });
}

/** Letters `aspect` times wider than tall in one flat colour on a clear background (painted on). */
export function paintTexture(text: string, color: number, aspect: number): THREE.CanvasTexture {
  const h = 128;
  const w = Math.min(2048, Math.max(128, Math.round(h * aspect)));
  return canvasTex(`paint:${text}:${color}:${w}`, w, h, (x) => {
    const lines = text.split('\n');
    let size = Math.floor((h * 0.8) / lines.length);
    x.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    const widest = Math.max(...lines.map((l) => x.measureText(l).width));
    if (widest > w * 0.96) size = Math.floor((size * w * 0.96) / widest);
    x.font = `900 ${size}px "Arial Black", Impact, sans-serif`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillStyle = css(color);
    lines.forEach((l, i) => x.fillText(l, w / 2, h / 2 + (i - (lines.length - 1) / 2) * size * 1.08));
  });
}

/** A worn spray-painted border seen from above: a dashed line up the middle, a claim on each side. */
export function yardLineTexture(left: string, right: string): THREE.CanvasTexture {
  return canvasTex(`yard:${left}:${right}`, 1024, 512, (x) => {
    x.strokeStyle = x.fillStyle = '#f4f0e0';
    x.lineWidth = 18;
    x.setLineDash([62, 28]);
    x.beginPath();
    x.moveTo(500, 500);
    x.lineTo(512, 10);
    x.stroke();
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.font = '900 120px "Arial Black", Impact, sans-serif';
    x.fillText(left, 250, 270, 420);
    right.split(' ').forEach((w, i, all) => x.fillText(w, 770, 270 + (i - (all.length - 1) / 2) * 130, 420));
    // Scuffed by fourteen hours of boots.
    x.globalCompositeOperation = 'destination-out';
    for (let i = 0; i < 500; i++) {
      const a = Math.sin(i * 12.9898) * 43758.5453;
      const c = Math.sin(i * 78.233) * 12543.123;
      const r = 1 + (i % 5);
      x.fillRect((a - Math.floor(a)) * 1024, (c - Math.floor(c)) * 512, r * 2, r);
    }
  });
}

/** Awning canvas: stripes of two colours along the width, with a scalloped edge darker. */
export function stripeTexture(a: number, b: number, stripes: number): THREE.CanvasTexture {
  return canvasTex(`stripe:${a}:${b}:${stripes}`, 256, 64, (x) => {
    const sw = 256 / stripes;
    for (let i = 0; i < stripes; i++) {
      x.fillStyle = css(i % 2 ? b : a);
      x.fillRect(i * sw, 0, sw + 1, 64);
    }
    x.fillStyle = 'rgba(0,0,0,0.25)';
    x.fillRect(0, 54, 256, 10);
  });
}

/**
 * Materials for a box (three's face order +x, -x, +y, -y, +z, -z): the sign on the two biggest
 * side faces, the plain material elsewhere.
 */
export function signFaces(
  w: number,
  h: number,
  d: number,
  sign: THREE.Material,
  plain: THREE.Material,
): THREE.Material[] {
  const xFaces = d * h >= w * h;
  return [
    xFaces ? sign : plain,
    xFaces ? sign : plain,
    plain,
    plain,
    xFaces ? plain : sign,
    xFaces ? plain : sign,
  ];
}
