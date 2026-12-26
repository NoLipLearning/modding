import * as THREE from 'three';
import { patch, shove, swell, type BodyFit } from './bodyFit';
import { paint, PartKit } from './partKit';

/** The small things to fetch in "Third Time Today": his napkins, his bag and a blanket. */

const H = Math.PI / 2;
const WOOL = 0x4d5c74;
const FOLD = 0x44526a;
const EDGE = 0xc9bfa4;

/** Paper napkins with the same number written on each, fanned out on the floor. */
function writtenNapkins(): THREE.Group {
  const k = new PartKit();
  for (let i = 0; i < 5; i++) {
    const a = i * 0.55 - 0.9;
    const [x, z] = [(i - 2) * 0.13, Math.cos(i * 1.9) * 0.13];
    const y = 0.008 + i * 0.006;
    k.box(0xfaf8f2, [0.17, 0.005, 0.17], [x, y, z], [0, a, 0]);
    k.box(0xb9b3a2, [0.186, 0.003, 0.186], [x, y - 0.003, z], [0, a, 0]);
    // Three rows of pen, each a few short strokes.
    for (let r = 0; r < 3; r++)
      for (let s = 0; s < 4; s++) {
        const p = new THREE.Vector3(-0.05 + s * 0.033, 0.0035, -0.045 + r * 0.045);
        p.applyAxisAngle(new THREE.Vector3(0, 1, 0), a);
        k.box(0x27408a, [0.02, 0.002, 0.009], [x + p.x, y + p.y, z + p.z], [0, a, 0]);
      }
  }
  return k.build('set:writtenNapkins');
}

/** His blue backpack, standing on the ground. */
function packDown(): THREE.Group {
  const k = new PartKit();
  const [hex, dark] = [0x2c4a7a, 0x1a2c4c];
  k.box(hex, [0.36, 0.4, 0.2], [0, 0.2, 0]);
  k.tube(hex, [0.18, 0.18, 0.2], [0, 0.38, 0], [H, 0, 0], 12);
  k.box(dark, [0.28, 0.17, 0.05], [0, 0.12, 0.11]);
  k.box(dark, [0.29, 0.02, 0.055], [0, 0.215, 0.11]);
  k.box(dark, [0.05, 0.02, 0.24], [-0.24, 0.012, 0.02], [0, 0.4, 0]);
  k.box(dark, [0.08, 0.03, 0.03], [0, 0.57, 0]);
  return k.build('set:packDown');
}

/** A blue wool blanket, folded, with its tag still on. */
function foldedBlanket(): THREE.Group {
  const k = new PartKit();
  for (let i = 0; i < 4; i++) {
    k.box(i % 2 ? FOLD : WOOL, [0.44 - i * 0.008, 0.032, 0.32], [0, 0.018 + i * 0.034, 0]);
    k.tube(i % 2 ? FOLD : WOOL, [0.016, 0.016, 0.32], [0.22 - i * 0.004, 0.018 + i * 0.034, 0], [H, 0, 0], 8);
  }
  k.box(EDGE, [0.05, 0.004, 0.32], [-0.14, 0.138, 0]);
  k.box(0xf4f1e8, [0.05, 0.003, 0.08], [0.1, 0.139, 0.17], [0.5, 0.2, 0]);
  return k.build('set:foldedBlanket');
}

/** The same blanket round somebody's shoulders, open at the front. In the spine's space. */
function blanket(fit: BodyFit): THREE.Group {
  const k = new PartKit();
  const GAP = 1.5;
  /** One band of cloth, with folds that get deeper the lower it hangs. */
  const wrap = (top: number, low: number, h: number, mid: number) => {
    const g = new THREE.CylinderGeometry(top, low, h, 44, 8, true, GAP / 2, Math.PI * 2 - GAP);
    g.scale(1.12, 1, 0.9).translate(0, mid, 0);
    const p = g.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < p.count; i++) {
      const deep = THREE.MathUtils.clamp((0.45 - p.getY(i)) / 0.5, 0, 1) * 0.055;
      const f = 1 + deep * Math.sin(Math.atan2(p.getX(i), p.getZ(i)) * 9);
      p.setXYZ(i, p.getX(i) * f, p.getY(i), p.getZ(i) * f);
    }
    g.computeVertexNormals();
    return g;
  };
  const cloth = paint(WOOL);
  cloth.side = THREE.DoubleSide;
  const hem = paint(EDGE);
  hem.side = THREE.DoubleSide;
  k.add(cloth, swell(fit, wrap(0.42, 0.46, 0.5, 0.2), 0.03, 0.12), [0, 0, 0]);
  k.add(cloth, swell(fit, wrap(0.34, 0.42, 0.13, 0.515), 0.03, 0.12), [0, 0, 0]);
  k.add(cloth, swell(fit, wrap(0.13, 0.34, 0.08, 0.62), 0.03, 0.12), [0, 0, 0]);
  k.add(hem, swell(fit, wrap(0.462, 0.464, 0.035, -0.04), 0.032, 0.12), [0, 0, 0]);
  const back = shove(fit, patch(0, 0.5, -0.14, 0.2, 0.05), [0, 0, -1], 0.02);
  k.tube(EDGE, [0.035, 0.035, 0.24], [0, 0.65, -0.13 - back], [0, 0, H], 10);
  return k.build('wear:blanket');
}

export const THIRD_TIME_PIECES = { writtenNapkins, packDown, foldedBlanket };
export const THIRD_TIME_WEARS = { blanket: { on: 'spine' as const, make: blanket } };
