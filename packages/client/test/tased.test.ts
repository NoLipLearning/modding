import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import {
  createWorld,
  dealFall,
  POSES,
  ragdollSkeleton,
  startRagdoll,
  TASE_FALLS,
  updateRagdollFollow,
} from '@ci/sim';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { createHumanView } from '../src/render/humanView';

/** The taser on the body people see: it shakes hard, never lifts off, and heads stay above the floor. */
const look = { skin: 0xc68642, top: 0x336699, bottom: 0x222233, hair: 0x111111 };

const SEED = 3;

function zap(n: number) {
  const w = createWorld(loadLevel(levelJson), IncidentSchema.parse(incidentJson), {
    seed: SEED,
    driverMode: 'comply',
  });
  w.tases = n;
  // Out in the open, away from the cars.
  const pos = { x: 30, y: 0, z: 0 };
  const d = Object.assign(w.driver, { state: 'standing', pos, prevPos: { ...pos }, yaw: 0, prevYaw: 0 });
  d.pose = d.prevPose = POSES.idle.slice();
  startRagdoll(w, 'tase');
  Object.assign(d, { state: 'tased', t: 0 });
  const h = createHumanView(look, new THREE.Scene());
  const at = new THREE.Vector3();
  const was = new THREE.Vector3();
  const box = new THREE.Box3();
  let [travel, lift, sunk] = [0, 0, 0];
  for (let i = 1; i <= 30 * 5; i++) {
    w.t += 1 / 30;
    d.t += 1 / 30;
    updateRagdollFollow(w);
    h.applySkeleton(ragdollSkeleton(d.ragdoll!), w.t);
    h.update(w.t);
    h.root.updateMatrixWorld(true);
    h.pivots.handL!.getWorldPosition(at);
    const s = i / 30;
    if (s > 3) travel += at.distanceTo(was);
    was.copy(at);
    if (i % 3) continue;
    if (s > 3) sunk = Math.min(sunk, box.setFromObject(h.pivots.neck!, true).min.y);
    if (s < 0.35) lift = Math.max(lift, box.setFromObject(h.root, true).min.y);
  }
  return { speed: travel / 2, lift, sunk };
}

describe('tased, as drawn', () => {
  test.each(Object.keys(TASE_FALLS).map((_, n) => [dealFall(SEED, n), n] as const))(
    '%s: shakes hard on the ground, does not hop, and the head stays above the floor',
    (_, n) => {
      const { speed, lift, sunk } = zap(n);
      expect(speed).toBeGreaterThan(0.3);
      expect(lift).toBeLessThan(0.06);
      // A head on its back flattens about 8 cm into the ground. Face down it used to be 20 (nose through the floor).
      expect(sunk).toBeGreaterThan(-0.09);
    },
  );
});
