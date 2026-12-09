import * as THREE from 'three';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import type { Face } from '@ci/sim';
import { Slot } from './sculpt/palette';
import { toonGradient } from './style';
import { bodyStyle } from './sculpt/body';

/**
 * Faces by mood (character plan C9), drawn: each mood is one small flat picture (dot eyes, brows, a
 * mouth, a few extras) wrapped onto the skin of the sculpted head, so it stays crisp at any distance
 * where the head's own grid would smear it. Where a wound has torn the skin away the face goes with it.
 * Picture positions are in the neck pivot's space, rig units (see `sculpt/anatomy.ts`: eyes at
 * x ±0.057 y 0.186, brows near y 0.226, mouth at y 0.072, nose tip y 0.123).
 */
export type FaceKit = {
  set(face: Face | undefined): void;
  setSkin(hex: number): void;
  /** Re-wraps the face when the head was rebuilt or carved. Cheap when nothing changed. */
  sync(): void;
  /** Every mesh, for hiding with the body. */
  meshes: THREE.Mesh[];
};

/** The head the face sits on, and the material slots of its vertices as they stand. */
export type FaceHead = { mesh: THREE.Mesh; slots: Float32Array };

const W = 320;
const H = 384;
/** The picture's size and centre on the head. */
const SX = 0.2;
const SY = 0.24;
const CY = 0.16;
const INK = '#17100d';
const U = W / SX; // pixels per rig unit
const px = (x: number) => (0.5 + x / SX) * W;
const py = (y: number) => (0.5 - (y - CY) / SY) * H;
const EYE_X = 0.057;
const EYE_Y = 0.186;
const BROW_Y = 0.226;
const MOUTH_Y = 0.072;

type Ctx = CanvasRenderingContext2D;
const line = (g: Ctx, w: number, color = INK) => {
  g.strokeStyle = color;
  g.lineWidth = w * U;
};
/** A dot eye with a glint. `open` below 1 squashes it. */
function eye(g: Ctx, s: number, open = 1, size = 1): void {
  // PREVIEW (chunky look): bigger eyes set wider and a touch uneven, the cheap kind of funny.
  const k = (bodyStyle.chunky ? 1.3 : 1) * size;
  const ex = px(s * (EYE_X + (bodyStyle.chunky ? 0.006 : 0)));
  const ey = py(EYE_Y + (bodyStyle.chunky && s > 0 ? 0.004 : 0));
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(ex, ey, 0.0135 * U * k, 0.019 * U * open * k, 0, 0, 7);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(ex - 0.004 * U, ey - 0.007 * U * open, 0.0042 * U, 0, 7);
  g.fill();
}
/** A brow: `tilt` > 0 lifts the inner end (worried), < 0 drops it (angry). */
function brow(g: Ctx, s: number, tilt = 0, lift = 0, thick = 0.0085): void {
  const by = py(BROW_Y + lift);
  line(g, thick);
  g.beginPath();
  g.moveTo(px(s * 0.034), by + (0.002 - tilt) * U);
  g.quadraticCurveTo(px(s * 0.058), by - 0.007 * U, px(s * 0.08), by + (0.002 + tilt) * U);
  g.stroke();
}
/** A mouth line: `curve` > 0 smiles, < 0 frowns. */
function mouth(g: Ctx, curve: number, half = 0.032, slant = 0): void {
  const my = py(MOUTH_Y);
  line(g, 0.0055);
  g.beginPath();
  g.moveTo(px(-half), my - (curve * 0.4 + slant) * U);
  g.quadraticCurveTo(px(0), my + curve * U, px(half), my - (curve * 0.4 - slant) * U);
  g.stroke();
}

/** PREVIEW (chunky look): four dumb resting faces, one per person. */
function goofy(g: Ctx, quirk: number): void {
  const my = py(MOUTH_Y);
  if (quirk === 0) {
    // a lopsided grin with one buck tooth
    for (const s of [1, -1]) {
      eye(g, s);
      brow(g, s, 0, 0.004);
    }
    mouth(g, 0.024, 0.052, 0.008);
    g.fillStyle = '#fffbe8';
    g.strokeStyle = INK;
    g.lineWidth = 0.003 * U;
    g.beginPath();
    g.rect(px(-0.012), my + 0.017 * U, 0.02 * U, 0.024 * U);
    g.fill();
    g.stroke();
  } else if (quirk === 1) {
    // one big eye, one small, tongue out
    eye(g, 1, 1, 1.35);
    eye(g, -1, 1, 0.7);
    brow(g, 1, 0, 0.016);
    brow(g, -1, -0.004, -0.004);
    mouth(g, 0.012, 0.04, -0.006);
    g.fillStyle = '#e8748a';
    g.strokeStyle = INK;
    g.lineWidth = 0.003 * U;
    g.beginPath();
    g.ellipse(px(0.014), my + 0.022 * U, 0.015 * U, 0.02 * U, 0, 0, 7);
    g.fill();
    g.stroke();
  } else if (quirk === 2) {
    // half asleep: heavy lids, flat brows, a mouth that gave up
    for (const s of [1, -1]) {
      eye(g, s, 0.5, 1.1);
      line(g, 0.008);
      g.beginPath();
      g.moveTo(px(s * 0.036), py(EYE_Y + 0.022));
      g.lineTo(px(s * 0.094), py(EYE_Y + 0.022));
      g.stroke();
    }
    mouth(g, -0.002, 0.03, 0.007);
  } else {
    // a huge open laugh full of teeth
    for (const s of [1, -1]) {
      eye(g, s, 1, 1.1);
      brow(g, s, 0.004, 0.012);
    }
    g.fillStyle = '#3a1418';
    g.strokeStyle = INK;
    g.lineWidth = 0.004 * U;
    g.beginPath();
    g.moveTo(px(-0.058), my - 0.012 * U);
    g.quadraticCurveTo(px(0), my + 0.07 * U, px(0.058), my - 0.012 * U);
    g.closePath();
    g.fill();
    g.stroke();
    g.fillStyle = '#fffbe8';
    g.fillRect(px(-0.044), my - 0.009 * U, 0.088 * U, 0.013 * U);
  }
}

function draw(g: Ctx, face: Face, skin: string, dark: boolean, quirk = 0): void {
  g.lineCap = 'round';
  g.lineJoin = 'round';
  if (dark) {
    // Ink alone sinks into dark skin: a pale edge under every stroke keeps the face readable.
    g.shadowColor = 'rgba(255,214,180,0.5)';
    g.shadowOffsetY = 0.0022 * U;
  }
  switch (face) {
    case 'calm':
      if (bodyStyle.chunky) {
        goofy(g, quirk);
        break;
      }
      for (const s of [1, -1]) {
        eye(g, s);
        brow(g, s);
      }
      mouth(g, 0.011);
      break;
    case 'nervous':
      for (const s of [1, -1]) {
        eye(g, s, 0.85);
        brow(g, s, 0.009, 0.006);
      }
      // a wobbly line of a mouth
      line(g, 0.0055);
      g.beginPath();
      g.moveTo(px(-0.026), py(MOUTH_Y));
      g.bezierCurveTo(
        px(-0.012),
        py(MOUTH_Y + 0.008),
        px(0.012),
        py(MOUTH_Y - 0.008),
        px(0.026),
        py(MOUTH_Y),
      );
      g.stroke();
      // sweat on the brow
      g.fillStyle = '#9ad8ff';
      for (const [x, y, r] of [
        [0.084, 0.236, 0.008],
        [-0.088, 0.21, 0.006],
      ] as const) {
        g.beginPath();
        g.moveTo(px(x), py(y + r * 2.2));
        g.quadraticCurveTo(px(x + r * 1.5), py(y - r * 0.4), px(x), py(y - r));
        g.quadraticCurveTo(px(x - r * 1.5), py(y - r * 0.4), px(x), py(y + r * 2.2));
        g.fill();
      }
      break;
    case 'drunk': {
      // a red nose and warm cheeks, under everything else
      for (const [x, y, r, a] of [
        [0, 0.124, 0.036, 0.75],
        [0.07, 0.125, 0.03, 0.4],
        [-0.07, 0.125, 0.03, 0.4],
      ] as const) {
        const gr = g.createRadialGradient(px(x), py(y), 0, px(x), py(y), r * U);
        gr.addColorStop(0, `rgba(214,58,58,${a})`);
        gr.addColorStop(1, 'rgba(214,58,58,0)');
        g.fillStyle = gr;
        g.fillRect(0, 0, W, H);
      }
      for (const s of [1, -1]) {
        eye(g, s);
        // heavy lids: skin over the top half, with a lid line
        g.fillStyle = skin;
        g.fillRect(px(s * EYE_X) - 0.02 * U, py(EYE_Y) - 0.024 * U, 0.04 * U, 0.024 * U);
        line(g, 0.005);
        g.beginPath();
        g.moveTo(px(s * EYE_X) - 0.017 * U, py(EYE_Y));
        g.lineTo(px(s * EYE_X) + 0.017 * U, py(EYE_Y));
        g.stroke();
        brow(g, s, s * 0.004, s > 0 ? 0.006 : -0.002);
      }
      mouth(g, 0.012, 0.034, 0.006); // a crooked grin
      break;
    }
    case 'hostile':
      for (const s of [1, -1]) {
        eye(g, s, 0.8);
        brow(g, s, -0.012, -0.012, 0.012);
      }
      mouth(g, -0.01, 0.03);
      break;
    case 'pain':
      for (const s of [1, -1]) {
        // eyes screwed shut
        line(g, 0.0065);
        g.beginPath();
        g.moveTo(px(s * (EYE_X + 0.015)), py(EYE_Y + 0.012));
        g.lineTo(px(s * (EYE_X - 0.013)), py(EYE_Y));
        g.lineTo(px(s * (EYE_X + 0.015)), py(EYE_Y - 0.012));
        g.stroke();
        brow(g, s, 0.012, 0.004, 0.011);
      }
      // gritted teeth
      g.fillStyle = '#f1ece2';
      line(g, 0.005);
      g.beginPath();
      g.roundRect(px(-0.03), py(MOUTH_Y + 0.012), 0.06 * U, 0.024 * U, 0.008 * U);
      g.fill();
      g.stroke();
      line(g, 0.003);
      g.beginPath();
      g.moveTo(px(-0.03), py(MOUTH_Y));
      g.lineTo(px(0.03), py(MOUTH_Y));
      for (const x of [-0.015, 0, 0.015]) {
        g.moveTo(px(x), py(MOUTH_Y + 0.012));
        g.lineTo(px(x), py(MOUTH_Y - 0.012));
      }
      g.stroke();
      break;
    case 'out':
      for (const s of [1, -1]) {
        line(g, 0.0065);
        g.beginPath();
        for (const d of [1, -1]) {
          g.moveTo(px(s * EYE_X - 0.013), py(EYE_Y + d * 0.013));
          g.lineTo(px(s * EYE_X + 0.013), py(EYE_Y - d * 0.013));
        }
        g.stroke();
        brow(g, s, 0.004, -0.004);
      }
      g.fillStyle = INK;
      g.beginPath();
      g.ellipse(px(0.003), py(MOUTH_Y), 0.012 * U, 0.01 * U, 0, 0, 7);
      g.fill();
      break;
  }
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
const mats = new Map<string, THREE.MeshToonMaterial>();
/** One material per picture, shared by everyone wearing that face (the drunk face is per skin colour). */
function faceMaterial(face: Face, skin: number, quirk = 0): THREE.MeshToonMaterial {
  const dark = new THREE.Color(skin).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  const q = bodyStyle.chunky && face === 'calm' ? quirk : 0;
  const key = (face === 'drunk' ? `${face}|${skin}` : `${face}|${dark}`) + `|${q}`;
  let m = mats.get(key);
  if (m) return m;
  let map: THREE.Texture | null = null;
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const g = canvas?.getContext('2d');
  if (canvas && g) {
    canvas.width = W;
    canvas.height = H;
    draw(g, face, css(skin), dark, q);
    map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    map.anisotropy = 8;
  }
  m = new THREE.MeshToonMaterial({
    map,
    gradientMap: toonGradient(),
    transparent: true,
    opacity: map ? 1 : 0, // no canvas (unit tests): nothing to show
    depthWrite: false,
    polygonOffset: true,
    polygonOffsetFactor: -4,
    polygonOffsetUnits: -4,
  });
  mats.set(key, m);
  return m;
}

/** Slots the face may be drawn on: bare skin and the features sculpted into it. */
const FACE_SLOTS = new Set<number>([
  Slot.skin,
  Slot.eyeWhite,
  Slot.iris,
  Slot.pupil,
  Slot.lid,
  Slot.lip,
  Slot.lipLine,
  Slot.brow,
  Slot.mouth,
]);
const wraps = new WeakMap<THREE.BufferAttribute | THREE.InterleavedBufferAttribute, THREE.BufferGeometry>();
const IDENTITY = new THREE.Matrix4();
const CENTRE = new THREE.Vector3(0, CY, 0.13);
const SIZE = new THREE.Vector3(SX, SY, 0.17);
const NO_TURN = new THREE.Euler();

/** The patch of the head's skin the picture lands on (hair, hats and open wounds are left out). */
function wrap(head: FaceHead): THREE.BufferGeometry {
  const src = head.mesh.geometry;
  const position = src.getAttribute('position');
  const cached = wraps.get(position);
  if (cached) return cached;
  const index = src.getIndex()!;
  const kept: number[] = [];
  const skinAt = (v: number) => FACE_SLOTS.has(head.slots[v * 3]!);
  for (let i = 0; i < index.count; i += 3) {
    const a = index.getX(i);
    const b = index.getX(i + 1);
    const c = index.getX(i + 2);
    // Front of the head only, and only skin.
    if (position.getZ(a) < 0.04 || !skinAt(a) || !skinAt(b) || !skinAt(c)) continue;
    kept.push(a, b, c);
  }
  const skin = new THREE.BufferGeometry();
  skin.setAttribute('position', position);
  skin.setAttribute('normal', src.getAttribute('normal'));
  skin.setIndex(kept);
  const probe = new THREE.Mesh(skin);
  probe.matrixWorld.copy(IDENTITY); // the head sits unturned in the neck pivot: its space is the picture's
  const geo = new DecalGeometry(probe, CENTRE, NO_TURN, SIZE);
  wraps.set(position, geo);
  return geo;
}

export function createFaceKit(head: () => FaceHead, skin: number, quirk = 0): FaceKit {
  let shown: Face = 'calm';
  let skinHex = skin;
  let on: THREE.Mesh | null = null;
  let geoOf: THREE.BufferGeometry | null = null;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), faceMaterial(shown, skinHex, quirk));
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  let pristine: THREE.BufferGeometry | null = null;
  const sync = () => {
    const h = head();
    if (h.mesh === on && h.mesh.geometry === geoOf) return;
    if (h.mesh !== on) h.mesh.add(mesh);
    on = h.mesh;
    geoOf = h.mesh.geometry;
    const old = mesh.geometry;
    mesh.geometry = wrap(h);
    // A wounded head's face belongs to this body alone: free it once the head has moved on, or every
    // head shot leaves a face's worth of graphics memory behind (the shared unhurt one is kept).
    if (old !== mesh.geometry && old !== pristine) old.dispose();
  };
  sync();
  pristine = mesh.geometry;
  return {
    meshes: [mesh],
    sync,
    set(wanted) {
      const face = wanted ?? 'calm';
      if (face === shown) return;
      shown = face;
      mesh.material = faceMaterial(face, skinHex, quirk);
    },
    setSkin(hex) {
      if (hex === skinHex) return;
      skinHex = hex;
      mesh.material = faceMaterial(shown, hex, quirk);
    },
  };
}
