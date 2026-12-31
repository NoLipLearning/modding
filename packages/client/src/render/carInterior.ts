import * as THREE from 'three';
import { FOOTWELL, PEDALS } from './footwell';
import { toonUnique } from './style';
import { CAR_ROOF, CAR_SEAT, hash } from '@ci/sim';
import { putTheirs } from './carKit';
import { mesh, std } from './materials';

/**
 * Police cabin and plate-selected civilian belongings. Civilian seats and dashboard are
 * batched into the body in civilianTrim.ts. Keep belongings aligned with its seat heights.
 */

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const BELT = 0.96;

/** A small canvas picture for a screen or the gauges. */
function canvasTex(w: number, h: number, draw: (x: CanvasRenderingContext2D) => void): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = w;
  c.height = h;
  draw(c.getContext('2d')!);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** Speedometer and rev counter: two dials with ticks and needles, lit blue-white. */
function gaugeTex(): THREE.CanvasTexture {
  return canvasTex(256, 64, (x) => {
    x.fillStyle = '#050608';
    x.fillRect(0, 0, 256, 64);
    for (const [cx, needle] of [
      [70, 0.3],
      [186, -0.6],
    ] as const) {
      x.strokeStyle = '#7fc0ff';
      x.lineWidth = 2;
      x.beginPath();
      x.arc(cx, 34, 26, Math.PI * 0.8, Math.PI * 2.2);
      x.stroke();
      for (let i = 0; i <= 8; i++) {
        const a = Math.PI * 0.8 + (i / 8) * Math.PI * 1.4;
        x.beginPath();
        x.moveTo(cx + Math.cos(a) * 20, 34 + Math.sin(a) * 20);
        x.lineTo(cx + Math.cos(a) * 25, 34 + Math.sin(a) * 25);
        x.stroke();
      }
      x.strokeStyle = '#ff6a3a';
      x.lineWidth = 3;
      x.beginPath();
      x.moveTo(cx, 34);
      x.lineTo(cx + Math.cos(-Math.PI / 2 + needle) * 22, 34 + Math.sin(-Math.PI / 2 + needle) * 22);
      x.stroke();
    }
    x.fillStyle = '#7fc0ff';
    x.font = 'bold 12px monospace';
    x.textAlign = 'center';
    x.fillText('P R N D', 128, 40);
  });
}

/** The patrol car's laptop: the department's mobile data terminal. */
function mdtTex(): THREE.CanvasTexture {
  return canvasTex(256, 160, (x) => {
    x.fillStyle = '#0d1b2a';
    x.fillRect(0, 0, 256, 160);
    x.fillStyle = '#1f4fb4';
    x.fillRect(0, 0, 256, 22);
    x.fillStyle = '#ffffff';
    x.font = 'bold 12px monospace';
    x.fillText('PAID LEAVE PD  MDT v2.1', 8, 15);
    x.font = '11px monospace';
    const rows: [string, string][] = [
      ['#9fd2ff', 'UNIT 12   STATUS: ON SCENE'],
      ['#ffffff', 'CALLS PENDING ........ 7'],
      ['#ffffff', 'BODYCAM .............. ON'],
      ['#ffd166', 'COMPLAINTS (OPEN) .... 3'],
      ['#ffffff', 'OVERTIME BANKED ... 412h'],
      ['#ff6a6a', 'REMINDER: SMILE'],
    ];
    rows.forEach(([c, t], i) => {
      x.fillStyle = c;
      x.fillText(t, 8, 42 + i * 19);
    });
  });
}

type Mats = Record<
  'trim' | 'seat' | 'carpet' | 'dash' | 'gauge' | 'screen' | 'mdt' | 'chrome',
  THREE.Material
>;
let shared: Mats | null = null;
function mats(): Mats {
  shared ??= {
    trim: std(0x1b1c1f, 0.75),
    seat: std(0x2a2b30, 0.9),
    carpet: std(0x111214, 0.95),
    dash: std(0x18191c, 0.6),
    gauge: toonUnique({
      color: 0x000000,
      emissive: 0xffffff,
      emissiveMap: gaugeTex(),
      emissiveIntensity: 0.5,
      roughness: 0.4,
    }),
    screen: toonUnique({
      color: 0x0a0c10,
      emissive: 0x9fd2ff,
      emissiveIntensity: 0.18,
      roughness: 0.3,
    }),
    mdt: toonUnique({
      color: 0x000000,
      emissive: 0xffffff,
      emissiveMap: mdtTex(),
      emissiveIntensity: 0.45,
      roughness: 0.3,
    }),
    chrome: std(0x9aa0a8, 0.25, 0.9),
  };
  return shared;
}

/** One loose item: its size, colour, where it sits and how it's turned. */
type Item = { size: [number, number, number]; color: number; at: [number, number, number]; yaw?: number };

/** The clutter a civilian car might have in it (each car gets a few). */
const CLUTTER: readonly Item[][] = [
  // A coffee in the cup holder.
  [
    { size: [0.08, 0.14, 0.08], color: 0xe9e2d3, at: [0, 0.94, 0.05] },
    { size: [0.085, 0.02, 0.085], color: 0x3a2a1c, at: [0, 1.02, 0.05] },
  ],
  // Fast food bag and a drink on the passenger seat.
  [
    { size: [0.24, 0.26, 0.15], color: 0xb0803e, at: [-0.42, 0.62, 0.05], yaw: 0.3 },
    { size: [0.1, 0.2, 0.1], color: 0xc4231c, at: [-0.25, 0.59, 0.12] },
  ],
  // A parking ticket (or three) on the dash.
  [
    { size: [0.2, 0.005, 0.12], color: 0xf2e6a6, at: [-0.35, 1.062, 0.7], yaw: 0.2 },
    { size: [0.2, 0.005, 0.12], color: 0xf7f7f0, at: [-0.3, 1.068, 0.66], yaw: -0.15 },
  ],
  // A pine air freshener under the mirror.
  [{ size: [0.06, 0.1, 0.005], color: 0x1f8c3a, at: [0, 1.464, 0.68] }],
  // Gym bag on the back seat.
  [{ size: [0.55, 0.24, 0.26], color: 0x22303f, at: [0.25, 1.149, -0.95], yaw: 0.15 }],
  // Cardboard box and a jacket on the back seat.
  [
    { size: [0.38, 0.3, 0.32], color: 0x9b7a4e, at: [-0.35, 1.179, -0.95], yaw: -0.2 },
    { size: [0.45, 0.06, 0.3], color: 0x4b3d2e, at: [0.35, 1.059, -0.95], yaw: 0.4 },
  ],
  // Empty cans on the passenger floor... and seat.
  [
    { size: [0.065, 0.12, 0.065], color: 0xc8c8c8, at: [-0.5, 0.55, 0.05] },
    { size: [0.065, 0.12, 0.065], color: 0x2a6fd1, at: [-0.33, 0.55, 0.0] },
  ],
];

export function buildInterior(g: THREE.Object3D, p: { police?: boolean; suv?: boolean; key: string }): void {
  if (!p.police) {
    addBelongings(g, p.key);
    return;
  }
  const m = mats();
  const frame = std(0x0e0f11, 0.6, 0.4);
  const plex = toonUnique({
    color: 0x9aa4ae,
    raw: true,
    roughness: 0.3,
    transparent: true,
    opacity: 0.18,
    depthWrite: false,
  });
  if (putTheirs(p.suv ? 'cabin patrolSuv' : 'cabin patrol', g, { ...m, frame, plex })) return;
  // Floor, seat cushions and the backs of the front seats (with headrests).
  // (The SUV's floor stops at the cage; what is behind it is in suvShape.ts.)
  const back = 1.51;
  const well = FOOTWELL.back;
  mesh(
    new THREE.BoxGeometry(1.72, 0.02, back - 0.85 + well),
    m.carpet,
    V(0, 0.415, (well + 0.85 - back) / 2),
    g,
    false,
  );
  mesh(new THREE.BoxGeometry(1.72, 0.1, 0.02), m.carpet, V(0, 0.375, well + 0.01), g, false);
  mesh(new THREE.BoxGeometry(1.72, 0.02, 0.8), m.carpet, V(0, FOOTWELL.top - 0.01, 0.46), g, false);
  for (const s of [-1, 1])
    mesh(new THREE.BoxGeometry(0.02, 0.2, 0.8), m.carpet, V(s * 0.86, 0.415, 0.46), g, false);
  for (const p of PEDALS)
    mesh(
      new THREE.BoxGeometry(0.1, 0.13, 0.025),
      m.trim,
      V(0.4 + p.x, p.y, p.z - 0.15),
      g,
      false,
    ).rotation.x = p.tilt;
  mesh(new THREE.BoxGeometry(1.72, 0.65, 0.03), m.dash, V(0, 0.63, 0.86), g, false);
  if (!p.suv) {
    mesh(new THREE.BoxGeometry(1.56, 0.01, 0.7), m.carpet, V(0, BELT + 0.005, -1.0), g, false);
    mesh(new THREE.BoxGeometry(1.72, 0.55, 0.03), m.trim, V(0, 0.68, -0.68), g, false);
  }
  for (const sx of [0.86, -0.86])
    mesh(new THREE.BoxGeometry(0.03, 0.55, back), m.trim, V(sx, 0.69, 0.85 - back / 2), g, false);
  for (const sx of [0.4, -0.4]) {
    mesh(new THREE.BoxGeometry(0.5, 0.05, 0.5), m.seat, V(sx, CAR_SEAT - 0.025, -0.15), g, false);
    const rest = mesh(new THREE.BoxGeometry(0.5, 0.76, 0.12), m.seat, V(sx, 0.84, -0.46), g, false);
    rest.rotation.x = -0.12;
    mesh(new THREE.BoxGeometry(0.26, 0.14, 0.1), m.seat, V(sx, 1.32, -0.54), g, false);
    for (const px of [-0.07, 0.07])
      mesh(new THREE.BoxGeometry(0.015, 0.06, 0.015), m.chrome, V(sx + px, 1.24, -0.52), g, false);
  }
  // Back bench, its headrests and the shelf under the rear window.
  if (!p.suv) {
    mesh(new THREE.BoxGeometry(1.4, 0.05, 0.5), m.seat, V(0, BELT + 0.03, -0.95), g, false);
    mesh(new THREE.BoxGeometry(1.44, 0.42, 0.14), m.seat, V(0, 1.17, -1.24), g, false).rotation.x = -0.15;
    for (const sx of [0.45, -0.45])
      mesh(new THREE.BoxGeometry(0.24, 0.12, 0.08), m.seat, V(sx, 1.42, -1.29), g, false);
    mesh(new THREE.BoxGeometry(1.5, 0.03, 0.12), m.trim, V(0, 1.38, -1.35), g, false);
  }
  // Dash: the long top, the gauge hood in front of the driver and the centre stack.
  mesh(new THREE.BoxGeometry(1.56, 0.1, 0.3), m.dash, V(0, BELT + 0.05, 0.73), g, false);
  mesh(new THREE.BoxGeometry(0.42, 0.07, 0.16), m.dash, V(0.4, 1.09, 0.66), g, false);
  const gauges = mesh(new THREE.PlaneGeometry(0.34, 0.06), m.gauge, V(0.4, 1.02, 0.575), g, false);
  gauges.rotation.y = Math.PI;
  const stack = mesh(new THREE.PlaneGeometry(0.18, 0.07), m.screen, V(0, 1.0, 0.575), g, false);
  stack.rotation.y = Math.PI;
  for (const vx of [-0.55, 0.62])
    mesh(new THREE.BoxGeometry(0.1, 0.04, 0.02), m.chrome, V(vx, 1.02, 0.575), g, false);
  // Console between the seats, with the shifter.
  mesh(new THREE.BoxGeometry(0.2, 0.55, 0.75), m.trim, V(0, 0.7, 0.05), g, false);
  mesh(new THREE.CylinderGeometry(0.012, 0.012, 0.12, 6), m.chrome, V(0, 1.03, 0.25), g, false);
  mesh(new THREE.SphereGeometry(0.03, 8, 6), m.trim, V(0, 1.1, 0.25), g, false);
  // Steering wheel on its column, tilted toward the driver.
  const col = new THREE.Group();
  // As far ahead of the seat as in an ordinary car: it stood 15 cm out of reach.
  col.position.set(0.42, 0.89, 0.16);
  col.rotation.x = 0.42;
  g.add(col);
  mesh(new THREE.TorusGeometry(0.17, 0.018, 6, 18), m.trim, V(0, 0, 0), col, false);
  mesh(new THREE.CylinderGeometry(0.045, 0.045, 0.05, 10), m.trim, V(0, 0, 0), col, false).rotation.x =
    Math.PI / 2;
  mesh(new THREE.BoxGeometry(0.32, 0.025, 0.015), m.trim, V(0, 0, 0), col, false);
  mesh(new THREE.CylinderGeometry(0.03, 0.03, 0.44, 8), m.trim, V(0, 0, 0.23), col, false).rotation.x =
    Math.PI / 2;
  // Rear-view mirror on the windscreen.
  mesh(new THREE.BoxGeometry(0.24, 0.07, 0.03), m.trim, V(0, CAR_ROOF - 0.19, 0.69), g, false);
  mesh(new THREE.BoxGeometry(0.21, 0.05, 0.005), m.chrome, V(0, CAR_ROOF - 0.19, 0.674), g, false);
  // Sun visors.
  for (const sx of [0.4, -0.4])
    mesh(new THREE.BoxGeometry(0.4, 0.015, 0.16), m.seat, V(sx, CAR_ROOF - 0.08, 0.62), g, false);

  // The cage between the front and back seats: a frame and a scuffed plexiglass window.
  const up = p.suv ? 0 : CAR_ROOF - 1.52;
  for (const sx of [-0.74, 0.74])
    mesh(new THREE.BoxGeometry(0.04, 0.52 + up, 0.04), frame, V(sx, 1.22 + up / 2, -0.66), g, false);
  mesh(new THREE.BoxGeometry(1.5, 0.04, 0.04), frame, V(0, 1.47 + up, -0.66), g, false);
  mesh(new THREE.BoxGeometry(1.5, 0.04, 0.04), frame, V(0, BELT + 0.04, -0.66), g, false);
  mesh(new THREE.BoxGeometry(1.44, 0.46 + up, 0.01), plex, V(0, 1.22 + up / 2, -0.66), g, false);
  // Laptop on its mount, turned to the driver, and the radio head on the dash.
  const mount = new THREE.Group();
  mount.position.set(0.02, 1.16, 0.32);
  mount.rotation.y = -0.55;
  g.add(mount);
  mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6), frame, V(0, -0.08, 0), mount, false);
  mesh(new THREE.BoxGeometry(0.34, 0.025, 0.24), frame, V(0, 0.03, 0), mount, false);
  const lid = mesh(new THREE.BoxGeometry(0.34, 0.23, 0.02), frame, V(0, 0.14, 0.12), mount, false);
  lid.rotation.x = 0.25;
  const screen = mesh(new THREE.PlaneGeometry(0.3, 0.19), m.mdt, V(0, 0.14, 0.105), mount, false);
  screen.rotation.set(0.25, Math.PI, 0);
  mesh(new THREE.BoxGeometry(0.18, 0.05, 0.06), frame, V(-0.25, 1.085, 0.66), g, false);
  const radio = mesh(new THREE.PlaneGeometry(0.1, 0.025), m.screen, V(-0.25, 1.085, 0.629), g, false);
  radio.rotation.y = Math.PI;
  // A coffee, because of course.
  mesh(
    new THREE.CylinderGeometry(0.04, 0.035, 0.14, 10),
    std(0xe9e2d3, 0.7),
    V(0.02, 1.045, -0.22),
    g,
    false,
  );
}

function addBelongings(g: THREE.Object3D, key: string) {
  // A few things left lying around, the same every time for this car.
  const h = hash(key);
  const n = 2 + (h % 3);
  const picked = new Set<number>();
  for (let i = 0; picked.size < n && i < 16; i++) picked.add((h >>> (i * 2)) % CLUTTER.length);
  // Keep large items from occupying the same seat.
  if (picked.has(5)) picked.delete(4);
  if (picked.has(1)) picked.delete(6);
  for (const k of picked) {
    if (putTheirs(`thing ${k}`, g)) continue;
    for (const it of CLUTTER[k]!) {
      const o = mesh(new THREE.BoxGeometry(...it.size), std(it.color, 0.8), V(...it.at), g, false);
      o.rotation.y = it.yaw ?? 0;
    }
  }
}
