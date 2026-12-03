import * as THREE from 'three';
import { rng } from './sculpt/sdf';

/** The decal pictures for bullet impacts, drawn once on canvases. */
// ---- Decal art (drawn once) -----------------------------------------------------------------

function canvas(size: number, paint: (g: CanvasRenderingContext2D, s: number) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  paint(c.getContext('2d')!, size);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

/** A ragged blob: `n` points round the centre at about `r`, each pushed in or out by up to `j`. */
function blob(
  g: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  r: number,
  j: number,
  n: number,
  rand: () => number,
) {
  g.beginPath();
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const k = r * (1 - j + rand() * j * 2);
    g.lineTo(cx + Math.cos(a) * k, cy + Math.sin(a) * k);
  }
  g.closePath();
}

/** A chipped crater: pale scar round a charred dent with a black core and cracks running out. */
export function craterTex(): THREE.CanvasTexture {
  const rand = rng(11);
  return canvas(128, (g, s) => {
    const c = s / 2;
    g.fillStyle = 'rgba(214,206,190,0.6)';
    blob(g, c, c, s * 0.47, 0.16, 11, rand);
    g.fill();
    g.fillStyle = 'rgba(40,34,34,0.94)';
    blob(g, c, c, s * 0.34, 0.2, 9, rand);
    g.fill();
    g.strokeStyle = 'rgba(18,16,18,0.85)';
    g.lineCap = 'round';
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + rand() * 0.5;
      const l0 = s * 0.28;
      const l1 = s * (0.4 + rand() * 0.08);
      g.lineWidth = 2 + rand() * 2;
      g.beginPath();
      g.moveTo(c + Math.cos(a) * l0, c + Math.sin(a) * l0);
      g.lineTo(c + Math.cos(a + 0.2) * l1, c + Math.sin(a + 0.2) * l1);
      g.stroke();
    }
    g.fillStyle = '#050507';
    blob(g, c, c, s * 0.2, 0.25, 7, rand);
    g.fill();
  });
}

/** A hole punched through sheet metal or plastic: black core, bright torn ring, a dark scuff round it. */
export function dentTex(): THREE.CanvasTexture {
  const rand = rng(23);
  return canvas(128, (g, s) => {
    const c = s / 2;
    const halo = g.createRadialGradient(c, c, s * 0.2, c, c, s * 0.5);
    halo.addColorStop(0, 'rgba(10,10,14,0.5)');
    halo.addColorStop(1, 'rgba(10,10,14,0)');
    g.fillStyle = halo;
    g.fillRect(0, 0, s, s);
    // The torn ring of bare metal round a black core.
    g.fillStyle = '#c4c9d2';
    blob(g, c, c, s * 0.27, 0.2, 10, rand);
    g.fill();
    g.fillStyle = '#4a4f5a';
    blob(g, c, c, s * 0.2, 0.15, 10, rand);
    g.fill();
    g.fillStyle = '#050507';
    blob(g, c, c, s * 0.16, 0.18, 8, rand);
    g.fill();
    // Flecks of paint flaked away round it.
    g.fillStyle = 'rgba(226,230,238,0.85)';
    for (let i = 0; i < 7; i++) {
      const a = rand() * Math.PI * 2;
      const d = s * (0.32 + rand() * 0.13);
      blob(g, c + Math.cos(a) * d, c + Math.sin(a) * d, s * (0.025 + rand() * 0.03), 0.3, 4, rand);
      g.fill();
    }
  });
}

/** A starred crack in glass: spokes from the hit joined by rings of fractures. */
export function webTex(): THREE.CanvasTexture {
  const rand = rng(37);
  return canvas(256, (g, s) => {
    const c = s / 2;
    const spokes = 11;
    const rings = [0.1, 0.2, 0.32, 0.45];
    const tip: number[] = [];
    for (let i = 0; i < spokes; i++) tip.push(0.9 + rand() * 0.1);
    const ang = (i: number) => (i / spokes) * Math.PI * 2 + (rand() - 0.5) * 0.18;
    const spokeA = Array.from({ length: spokes }, (_, i) => ang(i));
    const draw = (width: number, style: string, off: number) => {
      g.strokeStyle = style;
      g.lineWidth = width;
      g.lineCap = 'round';
      g.lineJoin = 'round';
      spokeA.forEach((a, i) => {
        g.beginPath();
        g.moveTo(c + off, c + off);
        g.lineTo(c + off + Math.cos(a) * s * 0.48 * tip[i]!, c + off + Math.sin(a) * s * 0.48 * tip[i]!);
        g.stroke();
      });
      for (const r of rings) {
        g.beginPath();
        spokeA.forEach((a, i) => {
          const k = r * s * (0.92 + ((i * 7919) % 13) / 80);
          const x = c + off + Math.cos(a) * k;
          const y = c + off + Math.sin(a) * k;
          if (i === 0) g.moveTo(x, y);
          else g.lineTo(x, y);
        });
        g.closePath();
        g.stroke();
      }
    };
    draw(5, 'rgba(0,0,0,0.45)', 2);
    draw(2.6, 'rgba(236,246,252,0.95)', 0);
    g.fillStyle = 'rgba(236,246,252,0.9)';
    blob(g, c, c, s * 0.05, 0.4, 7, rand);
    g.fill();
    g.fillStyle = '#05080c';
    blob(g, c, c, s * 0.022, 0.3, 6, rand);
    g.fill();
  });
}
