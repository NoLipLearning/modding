import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { CATALOG } from '../src/content';
import { buildSet } from '../src/render/setKit';

/** Faults found by looking at a picture of every call (Dec 24), each kept out by a number. */
const levels = Object.values(CATALOG.levels);

describe('places as they are drawn', () => {
  test('the woods floor never covers the feet of whoever stands on it', () => {
    let seen = 0;
    for (const l of levels)
      for (const p of l.props) {
        if (p.kind !== 'set' || p.params?.model !== 'woodsFloor') continue;
        seen++;
        const box = new THREE.Box3().setFromObject(buildSet('woodsFloor', p.params)!.group);
        expect(p.pos.y + box.max.y, `${l.id} lift ${String(p.params.lift)}`).toBeLessThan(0.013);
      }
    expect(seen).toBeGreaterThan(3);
  });
});
