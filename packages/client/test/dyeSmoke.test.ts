import * as THREE from 'three';
import { expect, test } from 'vitest';
import { BANK_PIECES } from '../src/render/bankKit';
import { DYE_SMOKE_LIFE, dyePuff } from '../src/render/dyeSmoke';
import { LIQUID } from '../src/render/liquid';
import type { SetView } from '../src/render/setKit';

// Eric, Dec 24: "What is with the blood clouds". The dye pack threw up solid dark red lumps.
test('the dye pack bursts into see-through smoke that thins away, not lumps of blood', () => {
  const bag = BANK_PIECES.dyeBag!({} as never) as SetView;
  const smoke = bag.group.getObjectByName('dyeSmoke') as THREE.Points;
  bag.update!('', 0, 0);
  expect(smoke.visible).toBe(false);
  bag.update!('burst', 1, 0);
  expect(smoke.visible).toBe(true);
  expect((smoke.material as THREE.Material).transparent).toBe(true);
  let solid = 0;
  bag.group.traverse((o) => (solid += o instanceof THREE.InstancedMesh ? 1 : 0));
  expect(solid).toBe(0);
  bag.update!('burst', DYE_SMOKE_LIFE, 0);
  expect(smoke.visible).toBe(false);
  const left = (t: number) =>
    Array.from({ length: 70 }, (_, i) => dyePuff(i, t).alpha).reduce((a, b) => a + b);
  expect(left(4)).toBeLessThan(left(1) * 0.5);
  expect(left(DYE_SMOKE_LIFE - 0.1)).toBeLessThan(0.1);
});

test('dye is pink, a long way from the colour of blood', () => {
  for (const c of [LIQUID.dye.pool, LIQUID.dye.air]) {
    const [r, b] = [(c >> 16) & 255, c & 255];
    expect(b / r).toBeGreaterThan(0.5);
  }
});
