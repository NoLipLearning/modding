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

/**
 * A bullet hole in safety glass: a small punched hole in a patch of glass crushed white, with thin
 * uneven cracks running out of it (each one kinked, some forked, none the same length) and a few
 * short cracks across between them. Nothing is evenly spaced, so it never reads as a spider's web.
 */
export function webTex(): THREE.CanvasTexture {
  const rand = rng(37);
  return canvas(512, (g, s) => {
    const c = s / 2;
    g.lineCap = 'round';
    g.lineJoin = 'round';
    // The stressed glass round the hole: a faint milky bloom.
    const haze = g.createRadialGradient(c, c, 0, c, c, s * 0.3);
    haze.addColorStop(0, 'rgba(225,238,246,0.55)');
    haze.addColorStop(0.35, 'rgba(225,238,246,0.16)');
    haze.addColorStop(1, 'rgba(225,238,246,0)');
    g.fillStyle = haze;
    g.fillRect(0, 0, s, s);
    // Long cracks: kinked lines that thin out and fade towards the tip.
    const n = 17;
    const rays: { a: number; len: number }[] = [];
    const crack = (a0: number, from: number, len: number, w: number, alpha: number) => {
      let a = a0;
      let d = from;
      let x = c + Math.cos(a) * d;
      let y = c + Math.sin(a) * d;
      const steps = 4 + Math.floor(rand() * 4);
      for (let k = 0; k < steps; k++) {
        const t = k / steps;
        a = a0 + (rand() - 0.5) * 0.34;
        d += (len - from) / steps;
        const nx = c + Math.cos(a) * d;
        const ny = c + Math.sin(a) * d;
        g.strokeStyle = `rgba(238,247,252,${(alpha * (1 - t * 0.75)).toFixed(3)})`;
        g.lineWidth = w * (1 - t * 0.6);
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        x = nx;
        y = ny;
      }
    };
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + (rand() - 0.5) * 0.3;
      // A few run long, most stop short.
      const len = s * (rand() < 0.3 ? 0.34 + rand() * 0.14 : 0.14 + rand() * 0.16);
      rays.push({ a, len });
      crack(a, s * 0.02, len, 2.6, 0.9);
      if (rand() < 0.4)
        crack(a + (rand() < 0.5 ? 0.35 : -0.35), len * 0.5, len * (0.75 + rand() * 0.3), 1.6, 0.6);
    }
    // Short cracks across, between neighbours, at uneven distances: broken arcs, never a full ring.
    g.lineWidth = 1.5;
    rays.forEach((r, i) => {
      const next = rays[(i + 1) % n]!;
      for (let k = 0; k < 3; k++) {
        if (rand() < 0.5) continue;
        const d = s * (0.05 + rand() * 0.2);
        if (d > r.len || d > next.len) continue;
        const d2 = d * (0.85 + rand() * 0.3);
        g.strokeStyle = `rgba(238,247,252,${(0.75 - (d / s) * 2).toFixed(3)})`;
        g.beginPath();
        g.moveTo(c + Math.cos(r.a) * d, c + Math.sin(r.a) * d);
        g.lineTo(c + Math.cos(next.a) * d2, c + Math.sin(next.a) * d2);
        g.stroke();
      }
    });
    // Crushed glass packed round the hole: lots of tiny bright crumbs.
    for (let i = 0; i < 260; i++) {
      const a = rand() * Math.PI * 2;
      const d = s * (0.02 + rand() ** 1.6 * 0.11);
      const x = c + Math.cos(a) * d;
      const y = c + Math.sin(a) * d;
      const k = 1.2 + rand() * 2.6;
      g.fillStyle = `rgba(244,250,253,${(0.5 + rand() * 0.45).toFixed(3)})`;
      g.beginPath();
      g.moveTo(x, y);
      g.lineTo(x + k, y + (rand() - 0.5) * k);
      g.lineTo(x + (rand() - 0.5) * k, y + k);
      g.closePath();
      g.fill();
    }
    // The hole itself.
    g.fillStyle = '#05080c';
    blob(g, c, c, s * 0.02, 0.35, 8, rand);
    g.fill();
  });
}
