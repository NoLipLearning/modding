import { drawPerformance, type Performance } from './expression';
import type { Eyes } from './attention';
import * as THREE from 'three';
import { LIP_H, LIP_W, mouthShape } from '../audio/mouthTrack';
import { DecalGeometry } from 'three/examples/jsm/geometries/DecalGeometry.js';
import type { Face } from '@ci/sim';
import { tornFace, type Torn } from './faceTorn';
import { Slot } from './sculpt/palette';
import { toonGradient } from './style';

/**
 * Faces by mood (character plan C9), drawn: each mood is one small flat picture (dot eyes, brows, a
 * mouth, a few extras) wrapped onto the skin of the sculpted head, so it stays crisp at any distance
 * where the head's own grid would smear it. Where a wound has torn the skin away the face goes with it.
 * Picture positions are in the neck pivot's space, rig units (see `sculpt/anatomy.ts`: eyes at
 * x ±0.057 y 0.186, brows near y 0.226, mouth at y 0.072, nose tip y 0.123).
 */
export type FaceKit = {
  set(face: Face | undefined, opening?: number, eyes?: Eyes, performance?: Performance): void;
  disposePerformance(): void;
  setSkin(hex: number): void;
  /** A woman's face: lashes and rosy cheeks on every mood. */
  setFem(fem: boolean): void;
  /** Lines round the eyes, across the forehead and beside the mouth. */
  setOld(old: boolean): void;
  /** Re-wraps the face when the head was rebuilt or carved. Cheap when nothing changed. */
  sync(): void;
  /** What wounds have taken out of the face (none: null). A new one after every shot. */
  torn(): Torn | null;
  /** Every mesh, for hiding with the body. */
  meshes: THREE.Mesh[];
};

/** The head the face sits on, and the material slots of its vertices as they stand. */
export type FaceHead = {
  mesh: THREE.Mesh;
  slots: Float32Array;
  /** The same head before anything was shot out of it. */
  whole: { geometry: THREE.BufferGeometry; slots: ArrayLike<number> };
};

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
  // Bigger eyes set wider and a touch uneven, the cheap kind of funny.
  const k = (aged ? 1.02 : 1.3) * size;
  if (aged) open *= 0.8;
  const ex = px(s * (EYE_X + 0.006));
  const ey = py(EYE_Y + (s > 0 ? 0.004 : 0));
  g.fillStyle = INK;
  g.beginPath();
  g.ellipse(ex, ey, 0.0135 * U * k, 0.019 * U * open * k, 0, 0, 7);
  g.fill();
  g.fillStyle = '#fff';
  g.beginPath();
  g.arc(ex - 0.004 * U, ey - 0.007 * U * open, 0.0042 * U, 0, 7);
  g.fill();
}
/** Drawing an old face: thin grey brows, smaller eyes under heavy lids. */
let aged = false;
/** A brow: `tilt` > 0 lifts the inner end (worried), < 0 drops it (angry). */
function brow(g: Ctx, s: number, tilt = 0, lift = 0, thick = 0.0085): void {
  const by = py(BROW_Y + lift);
  line(g, thick * (aged ? 0.75 : 1), aged ? '#6d5f57' : INK);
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

/** Four dumb resting faces, one per person. */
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
      goofy(g, quirk);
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

// Keep the brows, eyes and cheeks of the original mood. Replace only the mouth area.
function speaking(g: Ctx, amount: number, face: Face) {
  const { open: step, lips } = mouthShape(amount);
  const y = py(MOUTH_Y - 0.005);
  const radius = [0, 0.005, 0.011, 0.017][step]! * (LIP_H[lips] ?? 1) * U;
  const width = (face === 'nervous' ? 0.024 : face === 'hostile' ? 0.039 : 0.033) * (LIP_W[lips] ?? 1) * U;
  g.save();
  g.shadowColor = 'transparent';
  g.clearRect(0, py(0.093), W, H - py(0.093));
  g.beginPath();
  g.ellipse(px(0), y, width, radius, 0, 0, Math.PI * 2);
  g.fillStyle = '#38151a';
  g.fill();
  line(g, 0.003);
  g.stroke();
  g.clip();
  g.fillStyle = '#fff2d7';
  g.fillRect(px(0) - width, y - radius, width * 2, Math.min(0.006 * U, radius * 0.45));
  if (step > 1) {
    g.beginPath();
    g.fillStyle = '#d46b70';
    g.ellipse(px(0.003), y + radius, width * 0.72, radius * 0.48, 0, 0, Math.PI * 2);
    g.fill();
  }
  g.restore();
}

const css = (hex: number) => `#${hex.toString(16).padStart(6, '0')}`;
const mats = new Map<string, THREE.MeshToonMaterial>();
/** One material per picture, shared by everyone wearing that face (the drunk face is per skin colour). */
/** Lashes flicked up over each eye and two rosy cheeks: reads as a woman's face from across the street. */
function lashes(g: Ctx, face: Face): void {
  if (face !== 'out') {
    line(g, 0.0042);
    g.lineCap = 'round';
    for (const s of [1, -1]) {
      const ex = s * (EYE_X + 0.006);
      const top = EYE_Y + (s > 0 ? 0.004 : 0) + 0.024;
      for (const k of [-1, 0, 1]) {
        g.beginPath();
        g.moveTo(px(ex + s * k * 0.009), py(top - Math.abs(k) * 0.004));
        g.lineTo(px(ex + s * (k * 0.014 + 0.006)), py(top + 0.013 - Math.abs(k) * 0.004));
        g.stroke();
      }
    }
  }
  g.fillStyle = 'rgba(214, 70, 90, 0.35)';
  for (const s of [1, -1]) {
    g.beginPath();
    g.ellipse(px(s * 0.075), py(0.128), 0.017 * U, 0.011 * U, 0, 0, 7);
    g.fill();
  }
}

/** Red lips under whatever mouth the mood draws on top. */
function lipstick(g: Ctx, face: Face, old = false): void {
  if (face === 'out') return;
  // An older woman's has mostly worn off since breakfast.
  g.fillStyle = old ? 'rgba(176, 72, 80, 0.55)' : 'rgba(196, 38, 62, 0.9)';
  g.beginPath();
  g.ellipse(px(0), py(MOUTH_Y + 0.002), 0.03 * U, 0.012 * U, 0, 0, 7);
  g.fill();
}

/** The years: soft lines in the skin's own darker shade, under whatever the face is doing. */
function age(g: Ctx, dark: boolean): void {
  g.save();
  g.shadowColor = 'transparent';
  g.lineCap = 'round';
  const ink = dark ? 'rgba(20,8,4,0.45)' : 'rgba(120,52,34,0.5)';
  const stroke = (w: number, ...p: [number, number, number, number, number, number]) => {
    line(g, w, ink);
    g.beginPath();
    g.moveTo(px(p[0]), py(p[1]));
    g.quadraticCurveTo(px(p[2]), py(p[3]), px(p[4]), py(p[5]));
    g.stroke();
  };
  for (const s of [1, -1]) {
    stroke(0.0032, s * 0.036, 0.118, s * 0.056, 0.103, s * 0.055, 0.08); // beside the mouth
    stroke(0.003, s * 0.045, 0.156, s * 0.063, 0.147, s * 0.08, 0.157); // under the eyes
    for (const k of [-1, 0, 1])
      stroke(0.0026, s * 0.09, 0.186 + k * 0.006, s * 0.094, 0.186 + k * 0.01, s * 0.099, 0.186 + k * 0.016);
  }
  for (const y of [0.258, 0.268]) stroke(0.0026, -0.04, y, 0, y + 0.005, 0.04, y);
  for (const s of [1, -1]) {
    stroke(0.0034, s * 0.044, 0.064, s * 0.05, 0.052, s * 0.042, 0.043); // the jowl
    stroke(0.0026, s * 0.042, 0.149, s * 0.06, 0.137, s * 0.078, 0.149); // a second bag
  }
  for (const x of [-0.014, 0, 0.014]) stroke(0.0018, x, 0.094, x * 1.1, 0.09, x * 1.15, 0.085); // over the lip
  g.fillStyle = dark ? 'rgba(150,50,40,0.18)' : 'rgba(196,84,70,0.2)';
  for (const x of [0.074, -0.074, 0]) {
    g.beginPath();
    g.ellipse(px(x), py(x ? 0.124 : 0.12), (x ? 0.021 : 0.013) * U, (x ? 0.014 : 0.01) * U, 0, 0, 7);
    g.fill();
  }
  g.restore();
}
/** A heavy lid, down at the outer corner. */
function lid(g: Ctx, s: number): void {
  line(g, 0.004);
  g.beginPath();
  g.moveTo(px(s * 0.044), py(EYE_Y + 0.018));
  g.quadraticCurveTo(px(s * 0.064), py(EYE_Y + 0.028), px(s * 0.09), py(EYE_Y + 0.008));
  g.stroke();
}

function faceMaterial(
  face: Face,
  skin: number,
  quirk = 0,
  opening = 0,
  fem = false,
  old = false,
): THREE.MeshToonMaterial {
  const dark = new THREE.Color(skin).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3;
  const q = face === 'calm' ? quirk : 0;
  const key =
    (face === 'drunk' ? `${face}|${skin}` : `${face}|${dark}`) +
    `|${q}|${opening}` +
    (fem ? '|f' : '') +
    (old ? '|o' : '');
  let m = mats.get(key);
  if (m) return m;
  let map: THREE.Texture | null = null;
  const canvas = typeof document === 'undefined' ? null : document.createElement('canvas');
  const g = canvas?.getContext('2d');
  if (canvas && g) {
    canvas.width = W;
    canvas.height = H;
    if (old) age(g, dark);
    if (fem) lipstick(g, face, old);
    aged = old;
    if (old && face === 'calm') {
      // Unimpressed, on the whole.
      for (const s of [1, -1]) {
        eye(g, s, 0.95);
        brow(g, s, 0.002, s > 0 ? 0.003 : 0);
        lid(g, s);
      }
      mouth(g, -0.004, 0.03, 0.002);
    } else draw(g, face, css(skin), dark, q);
    aged = false;
    if (fem && !old) lashes(g, face);
    if (opening) speaking(g, opening, face);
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

// Share the existing face texture. Only the sampling position near each dot eye moves.
// A few variants per material, regardless of how many people share the picture. Still eyes (0) go
// through the same shader, so nothing has to be built the first time somebody looks aside mid-call.
const variants = new WeakMap<THREE.MeshToonMaterial, Map<Eyes, THREE.MeshToonMaterial>>();
function eyesOn(m: THREE.MeshToonMaterial, eyes: Eyes) {
  let set = variants.get(m);
  if (!set) variants.set(m, (set = new Map()));
  const cached = set.get(eyes);
  if (cached) return cached;
  const out = eyes ? m.clone() : m;
  out.customProgramCacheKey = () => 'pd-eye-motion-1';
  out.onBeforeCompile = (shader) => {
    shader.uniforms.eyeMotion = {
      value: new THREE.Vector2(eyes < 2 ? eyes * 0.033 : 0, eyes === 3 ? 7 : eyes === 2 ? 2.2 : 1),
    };
    shader.fragmentShader =
      'uniform vec2 eyeMotion;\n' +
      shader.fragmentShader.replace(
        '#include <map_fragment>',
        `
      #ifdef USE_MAP
        vec2 uvEye=vMapUv;
        float center=.608333+step(.5,uvEye.x)*.016667;
        vec2 rel=vec2(abs(uvEye.x-.5)-.315,uvEye.y-center);
        float weight=(1.-smoothstep(.094,.154,abs(rel.x)))*(1.-smoothstep(.08,.11,abs(rel.y)));
        uvEye.x-=eyeMotion.x*weight;
        if (abs(rel.x)<.13 && abs(rel.y)<.106) uvEye.y=center+clamp(rel.y*eyeMotion.y,-.11,.11);
        diffuseColor*=texture2D(map,uvEye);
      #endif
    `,
      );
  };
  set.set(eyes, out);
  return out;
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

/** The patch of the head's skin the picture lands on (hats and open wounds are left out). */
function wrap(head: { geometry: THREE.BufferGeometry; slots: ArrayLike<number> }): THREE.BufferGeometry {
  const src = head.geometry;
  const position = src.getAttribute('position');
  const cached = wraps.get(position);
  if (cached) return cached;
  const index = src.getIndex()!;
  const kept: number[] = [];
  // Over a beard and the low edge of a fringe too, or the hair cuts pieces out of the mouth, brows and eyes.
  // Not higher: forehead lines don't belong on hair.
  const hair = (s: number) => s === Slot.hair || s === Slot.hairDim;
  const skinAt = (v: number) => {
    const s = head.slots[v * 3]!;
    return FACE_SLOTS.has(s) || (hair(s) && position.getY(v) < 0.25);
  };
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

export function createFaceKit(
  head: () => FaceHead,
  skin: number,
  quirk = 0,
  femStart = false,
  oldStart = false,
  /** A living face keeps its whole picture and rubs the holes out of it; a stamped one loses its skin. */
  living = false,
): FaceKit {
  let fem = femStart;
  let old = oldStart;
  // Allocate a single reusable texture only for bodies with a speaking part.
  let live: THREE.MeshToonMaterial | undefined;
  let last = '';
  let shown: Face = 'calm';
  let opening = 0;
  let eyes: Eyes = 0;
  let skinHex = skin;
  let on: THREE.Mesh | null = null;
  let geoOf: THREE.BufferGeometry | null = null;
  const mesh = new THREE.Mesh(new THREE.BufferGeometry(), faceMaterial(shown, skinHex, quirk, 0, fem, old));
  mesh.castShadow = false;
  mesh.receiveShadow = true;
  let pristine: THREE.BufferGeometry | null = null;
  let torn: Torn | null = null;
  const sync = () => {
    const h = head();
    if (h.mesh === on && h.mesh.geometry === geoOf) return;
    if (h.mesh !== on) h.mesh.add(mesh);
    on = h.mesh;
    geoOf = h.mesh.geometry;
    if (living) {
      mesh.geometry = wrap(h.whole);
      torn = geoOf === h.whole.geometry ? null : tornFace(geoOf, h.slots);
      return;
    }
    const was = mesh.geometry;
    mesh.geometry = wrap({ geometry: geoOf, slots: h.slots });
    // A wounded head's face belongs to this body alone: free it once the head has moved on, or every
    // head shot leaves a face's worth of graphics memory behind (the shared unhurt one is kept).
    if (was !== mesh.geometry && was !== pristine) was.dispose();
  };
  sync();
  pristine = mesh.geometry;
  return {
    meshes: [mesh],
    sync,
    torn: () => torn,
    disposePerformance() {
      live?.map?.dispose();
      live?.dispose();
      live = undefined;
      last = '';
    },
    set(wanted, amount = 0, motion = 0, performance) {
      const face = wanted ?? 'calm';
      const next = face === 'out' ? 0 : Math.max(0, amount | 0);
      const gaze = face === 'calm' || face === 'nervous' || face === 'hostile' ? motion : 0;
      if (performance && typeof document !== 'undefined') {
        const key = [performance.key, next, gaze, skinHex].join('/');
        if (last === key) return;
        if (!live) {
          const canvas = document.createElement('canvas');
          canvas.width = W;
          canvas.height = H;
          live = faceMaterial('calm', skinHex, 0).clone();
          live.map = new THREE.CanvasTexture(canvas);
          live.map.colorSpace = THREE.SRGBColorSpace;
          live.map.generateMipmaps = false;
          live.map.minFilter = THREE.LinearFilter;
        }
        const g = (live.map!.image as HTMLCanvasElement).getContext('2d');
        if (g) {
          drawPerformance(
            g,
            performance,
            next,
            gaze,
            new THREE.Color(skinHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3,
            old,
          );
          if (performance.held || old) {
            // Behind the ink, so the drawn features stay on top.
            g.globalCompositeOperation = 'destination-over';
            if (fem && !old) lashes(g, face);
            if (fem && old) lipstick(g, face, true);
            if (old) age(g, new THREE.Color(skinHex).getHSL({ h: 0, s: 0, l: 0 }).l < 0.3);
            g.globalCompositeOperation = 'source-over';
          }
          live.map!.needsUpdate = true;
          mesh.material = live;
          last = key;
          return;
        }
      }
      if (!last && face === shown && opening === next && eyes === gaze) return;
      last = '';
      eyes = gaze;
      opening = next;
      shown = face;
      mesh.material = eyesOn(faceMaterial(face, skinHex, quirk, opening, fem, old), eyes);
    },
    setSkin(hex) {
      if (hex === skinHex) return;
      skinHex = hex;
      last = '';
      mesh.material = eyesOn(faceMaterial(shown, hex, quirk, opening, fem, old), eyes);
    },
    setOld(on) {
      if (on === old) return;
      old = on;
      last = '';
      mesh.material = eyesOn(faceMaterial(shown, skinHex, quirk, opening, fem, old), eyes);
    },
    setFem(on) {
      if (on === fem) return;
      fem = on;
      last = '';
      mesh.material = eyesOn(faceMaterial(shown, skinHex, quirk, opening, fem, old), eyes);
    },
  };
}
