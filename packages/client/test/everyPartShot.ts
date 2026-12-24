import * as THREE from 'three';
import { expect, it } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { forwardKinematics, meetBody, POSES } from '@ci/sim';
import { createGore } from '../src/render/gore';
import { createHumanView, type HumanColors } from '../src/render/humanView';

/**
 * Eric, Dec 24: "Can all parts of the body be shot?" and "necks ... can be shot out from the back and we can
 * still see their head". A round at the neck tore the shirt behind it and left the neck whole.
 * So: aim at everything that shows, from four sides. The round has to meet the body, and the hole has to be
 * in the part it was aimed at.
 */
const LOOKS: Record<string, HumanColors> = {
  man: { skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618, sex: 'm', outfit: 'tee' },
  woman: { skin: 0xd1a07e, top: 0x2f5d7a, bottom: 0x2b3552, hair: 0x3b2618, sex: 'f' },
};
const STEP = 0.08;
const DIRS = { front: [0, 0, -1], back: [0, 0, 1], left: [-1, 0, 0], right: [1, 0, 0] } as const;

function sweep(look: HumanColors, pose: readonly number[]) {
  const scene = new THREE.Scene();
  const v = createHumanView(look, scene);
  v.gun.visible = v.phone.visible = v.knife.visible = false;
  v.applyPose([...pose]);
  v.update(1);
  v.root.updateMatrixWorld(true);
  const owner = new Map(Object.entries(v.pivots).map(([k, o]) => [o as THREE.Object3D, k]));
  const body = forwardKinematics(pose, { x: 0, y: 0, z: 0 }, 0);
  const gore = createGore(scene, () => 1);
  const dug = new Set<string>();
  v.carve = (pivot) => void dug.add(pivot);
  const fingers = (['handL', 'handR'] as const).flatMap((h) =>
    v.pivots[h]!.children.filter((o) => o.name.startsWith('fingers')),
  );
  const meshes = [...v.bodyMeshes, ...(fingers as THREE.Mesh[])].filter((m) => m.visible);
  const out: Record<string, { shots: number; missed: number; elsewhere: number }> = {};
  let t = 5;
  for (const [side, dir] of Object.entries(DIRS)) {
    const d = new THREE.Vector3(...dir);
    const across = new THREE.Vector3(d.z, 0, -d.x);
    for (let y = 0.03; y < 1.75; y += STEP)
      for (let x = -0.6; x <= 0.6; x += STEP) {
        const o = across.clone().multiplyScalar(x).setY(y).addScaledVector(d, -3);
        const seen = new THREE.Raycaster(o, d).intersectObjects(meshes, false)[0];
        if (!seen) continue;
        let at: THREE.Object3D | null = seen.object;
        while (at && !owner.has(at)) at = at.parent;
        const name = owner.get(at!)!;
        const row = (out[`${name} ${side}`] ??= { shots: 0, missed: 0, elsewhere: 0 });
        row.shots++;
        // The zone met, as the rules find it.
        const best = meetBody(body, false, o, d, 9);
        if (!best) {
          row.missed++;
          continue;
        }
        dug.clear();
        gore.applyEvent(
          {
            t: (t += 9),
            type: 'shot',
            by: 'officer',
            weapon: 'pistol',
            o,
            dir: d,
            hit: { kind: 'driver', ...best },
          } as unknown as SimEvent,
          v,
          false,
        );
        if (!dug.has(name)) row.elsewhere++;
      }
  }
  return out;
}

/** The checks for one body; a file each, so they run side by side. */
export function everyPart(who: keyof typeof LOOKS): void {
  it.each(['idle', 'handsUp', 'sit'] as const)('%s', (pose) => {
    const rows = Object.entries(sweep(LOOKS[who]!, POSES[pose]));
    const sum = (k: 'shots' | 'missed' | 'elsewhere') => rows.reduce((n, [, r]) => n + r[k], 0);
    const bad = rows.filter(([, r]) => r.shots > 5 && (r.missed + r.elsewhere) / r.shots > 0.25);
    expect(Object.fromEntries(bad)).toEqual({});
    expect(sum('missed') / sum('shots')).toBeLessThan(0.06);
  });
}
