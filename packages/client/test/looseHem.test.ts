import { OUTFITS } from '@ci/shared';
import { BODY_SCALE, POSES } from '@ci/sim';
import * as THREE from 'three';
import { expect, it } from 'vitest';
import { createHumanView } from '../src/render/humanView';
import { chunkOf, variantFor } from '../src/render/sculpt/body';
import { SEGMENT_BY_NAME } from '../src/render/sculpt/anatomy';

const SWING = /^(hook|punch|shoved|reach|assist|tased)/;
/** The hips came through a sweatshirt just over its hem when somebody heavy leaned or ran (Eric, Dec 26: no clipping). */
it('hips stay inside a loose shirt in every pose', () => {
  const bad: string[] = [];
  const [hips, spine] = [SEGMENT_BY_NAME.get('hips')!, SEGMENT_BY_NAME.get('spine')!];
  const v = new THREE.Vector3();
  for (const outfit of ['tee', 'hoodie', 'jogger', 'sweatshirt', 'cardigan', 'quilted'].filter((o) =>
    (OUTFITS as readonly string[]).includes(o),
  ))
    for (const sex of ['m', 'f'] as const)
      for (const build of ['slim', 'average', 'stocky', 'heavy'] as const) {
        const look = {
          skin: 0xd1a07e,
          top: 0x2f5d7a,
          bottom: 0x2b3552,
          hair: 0x3b2618,
          outfit,
          sex,
          build,
          old: true,
        } as never;
        const va = variantFor(look);
        if (!va.loose) continue;
        const h = createHumanView(look, new THREE.Group());
        const [hw, ht] = chunkOf('hips', va.big);
        const [sw, st] = chunkOf('spine', va.big);
        for (const [name, pose] of Object.entries(POSES)) {
          h.applyPose(pose);
          h.root.updateMatrixWorld(true);
          let worst = 0;
          let at = '';
          for (let a = 0; a < 48; a++)
            for (let y = 0; y < 0.14; y += 0.01) {
              const [s, c] = [Math.sin((a / 48) * 6.2832), Math.cos((a / 48) * 6.2832)];
              let r = 0.3;
              while (r > 0.05 && hips.sample(s * r, y, c * r, va) > 0) r -= 0.002;
              h.pivots.hips!.localToWorld(v.set(s * r * hw, y * ht, c * r * hw));
              h.pivots.spine!.worldToLocal(v);
              const [px, py, pz] = [v.x / sw, v.y / st, v.z / sw];
              const out = spine.sample(px, py, pz, va);
              // Beside the cloth, not under its hem: cloth right there a little further in.
              if (out > worst && spine.sample(px * 0.88, py, pz * 0.88, va) < 0)
                [worst, at] = [out, `${a} ${y.toFixed(2)}`];
            }
          // A punch or a shove turns the chest hard for a tenth of a second.
          const limit = SWING.test(name) ? 0.028 : 0.005;
          if (worst * BODY_SCALE > limit)
            bad.push(`${outfit} ${sex} ${build} ${name} ${(worst * 1000).toFixed(0)}mm ${at}`);
        }
      }
  expect(bad.join('\n')).toBe('');
});
