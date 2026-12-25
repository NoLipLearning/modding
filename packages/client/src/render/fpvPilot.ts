import * as THREE from 'three';
import type { Frame } from '@ci/sim';
import { fpvPilotPose, FPV_GOGGLES_ON } from '@ci/sim';
import type { HumanView } from './humanView';
import { GLASSES_Y, GLASSES_Z } from './outfitKit';
import { PartKit } from './partKit';

type Fpv = NonNullable<Frame['fpv']>;

/** The pilot's goggles, seen from outside: a black brick, two stub aerials, a red light and a strap. */
function goggles(): THREE.Object3D {
  const k = new PartKit();
  const [BLACK, GREY] = [0x17191d, 0x3a3f47];
  k.box(BLACK, [0.28, 0.13, 0.1], [0, 0, 0.05]);
  k.box(GREY, [0.235, 0.09, 0.02], [0, 0, 0.106]);
  k.box(0xe0a020, [0.235, 0.014, 0.004], [0, -0.028, 0.118]);
  for (const s of [-1, 1]) {
    k.tube(BLACK, [0.007, 0.009, 0.1], [s * 0.1, 0.1, 0.05], [0, 0, -s * 0.35], 6);
    k.tube(0xc23a34, [0.017, 0.017, 0.022], [s * 0.118, 0.155, 0.05], [0, 0, -s * 0.35], 8);
    k.box(0xe0a020, [0.006, 0.042, 0.23], [s * 0.139, 0, -0.07], [0, s * 0.03, 0]);
  }
  return k.build('goggles');
}
/** The box he flies it with: two sticks and an aerial. */
function sticks(): THREE.Object3D {
  const k = new PartKit();
  k.box(0x22262c, [0.25, 0.07, 0.13], [0, 0, 0]);
  k.box(0x3a3f47, [0.09, 0.03, 0.01], [0, 0, 0.066]);
  for (const s of [-1, 1]) {
    k.tube(0x8d949e, [0.007, 0.007, 0.04], [s * 0.07, 0.052, 0.01], [0.1, 0, 0], 6);
    k.tube(0xe0a020, [0.012, 0.012, 0.008], [s * 0.07, 0.074, 0.012], [0.1, 0, 0], 8);
  }
  k.tube(0x15171b, [0.006, 0.006, 0.09], [0, 0.04, -0.085], [-1.1, 0, 0], 6);
  return k.build('sticks');
}

type Gear = { face: THREE.Object3D; hand: THREE.Object3D; box: THREE.Object3D };
const worn = new WeakMap<HumanView, Gear>();

/** Puts the drone gear on the officer who flies it, and takes it off again when he is done. */
export function dressPilot(h: HumanView, f: Fpv | undefined, t: number): void {
  let g = worn.get(h);
  if (!g) {
    if (!f) return;
    const { handR } = h.pivots;
    if (!handR) return;
    g = { face: goggles(), hand: goggles(), box: sticks() };
    // Hard plastic: it does not bend with his face when he talks.
    g.face.traverse((m) => (m.userData.stiff = true));
    g.face.position.set(0, GLASSES_Y, GLASSES_Z - 0.02);
    g.hand.position.set(-0.06, -0.12, 0.07);
    g.hand.rotation.set(0.9, 0, 0);
    h.headMount.add(g.face);
    handR.add(g.hand);
    h.root.add(g.box);
    worn.set(h, g);
  }
  // Over the hair first, then pulled down onto the nose.
  const since = !f ? -1 : f.phase === 'open' ? t - f.at - FPV_GOGGLES_ON + 0.55 : 9;
  const on = since >= 0;
  g.face.position.y = GLASSES_Y + 0.17 * (1 - Math.min(1, since / 0.55));
  g.face.visible = on;
  g.hand.visible = !!f && !on;
  g.box.visible = !!f && (f.phase !== 'open' || t - f.at >= FPV_GOGGLES_ON + 0.8);
  if (!g.box.visible) return;
  // Between his two hands, wherever they are.
  const [l, r] = [h.pivots.handL, h.pivots.handR];
  if (!l || !r) return;
  h.root.updateWorldMatrix(true, true);
  l.getWorldPosition(g.box.position);
  g.box.position.add(r.getWorldPosition(new THREE.Vector3())).multiplyScalar(0.5);
  h.root.worldToLocal(g.box.position);
  g.box.position.y += 0.03;
  g.box.position.z += 0.06;
}

export const pilotPose = (f: Fpv, t: number): number[] => fpvPilotPose(f.phase === 'open' ? t - f.at : 99, t);
