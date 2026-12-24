import { FURNITURE } from '@ci/shared';
import * as THREE from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { CATALOG } from '../src/content';
import { buildLevelView } from '../src/render/levelView';
import { buildSet } from '../src/render/setKit';
import { toon } from '../src/render/style';

/** Faults found by looking at a picture of every call (Dec 24), each kept out by a number. */
const levels = Object.values(CATALOG.levels);
afterEach(() => vi.unstubAllGlobals());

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

  test('no two pieces of furniture in different colours share the same front', () => {
    for (const l of levels) {
      const all = l.interior?.furniture ?? [];
      all.forEach((a, i) => {
        for (const b of all.slice(i + 1)) {
          if (a.kind !== b.kind || a.color === b.color || (a.rotY ?? 0) !== (b.rotY ?? 0)) continue;
          const turned = Math.abs(Math.sin(a.rotY ?? 0)) > 0.5;
          const [along, across] = turned ? (['z', 'x'] as const) : (['x', 'z'] as const);
          if (Math.abs(a.pos[across] - b.pos[across]) > 0.01 || Math.abs(a.pos.y - b.pos.y) > 0.5) continue;
          const apart = Math.abs(a.pos[along] - b.pos[along]);
          expect(apart, `${l.id}: ${a.kind} at ${a.pos.x}, ${a.pos.z}`).toBeGreaterThan(
            FURNITURE[a.kind].w - 0.01,
          );
        }
      });
    }
  });

  test('a lit sign lights itself, not everything painted the same colour', () => {
    const g: object = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (t, k) => (k in t ? t[k as never] : k === 'then' ? undefined : () => g), set: () => true },
    );
    vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
    const color = 0x1a1b22;
    const sign = {
      kind: 'block' as const,
      pos: { x: 0, y: 1, z: 0 },
      params: { w: 2, h: 1, d: 0.1, color, glow: 0xffffff, text: 'OPEN' },
    };
    const scene = new THREE.Scene();
    const parent = new THREE.Group();
    scene.add(parent);
    buildLevelView(CATALOG.levels['half-acre']!, 1, scene, null, { props: [sign], lights: [], parent });
    expect(toon(color).emissive.getHex()).toBe(0);
  });
});
