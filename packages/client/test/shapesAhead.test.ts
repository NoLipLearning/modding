import { describe, expect, it, vi } from 'vitest';
import { SEGMENT_BY_NAME } from '../src/render/sculpt/anatomy';
import { createWarmKit } from '../src/render/warmKit';
import * as THREE from 'three';

const LOOK = { skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f };

describe('nobody waits for a body at the first shot (report 509)', () => {
  it('parts sculpted in the worker are taken in as the game would have made them', async () => {
    const mine = await import('../src/render/sculpt/body');
    vi.resetModules(); // a second copy of the module, with nothing built: the worker's
    const worker = await import('../src/render/sculpt/body');
    expect(mine.hasShapes(LOOK)).toBe(false);
    const sent = [...worker.shapesOf(LOOK, 'high')].map((a) => structuredClone(a));
    for (const a of sent) mine.adoptShape(a);
    expect(mine.hasShapes(LOOK)).toBe(true);
    const spine = sent.find((a) => a.name === 'spine')!;
    const worn = mine.getBuilt(SEGMENT_BY_NAME.get('spine')!, mine.variantFor(LOOK), 'high');
    expect(worn.mesh).toBe(spine.mesh); // not made again
    expect(worn.position.array).toBe(spine.mesh.position);
  });
  it('the kit out of sight carries a wound of every kind', () => {
    const keys = new Set<string>();
    // The signs on the ambulance are painted on a canvas.
    const pen: object = new Proxy(
      { measureText: () => ({ width: 1 }) },
      { get: (t, k) => (k in t ? t[k as never] : () => pen), set: () => true },
    );
    vi.stubGlobal('document', { createElement: () => ({ getContext: () => pen }) });
    const kit = createWarmKit(LOOK);
    vi.unstubAllGlobals();
    expect(kit.visible).toBe(false);
    kit.traverse((o) => {
      if (o instanceof THREE.Mesh) keys.add((o.material as THREE.Material).customProgramCacheKey());
    });
    const all = [...keys].join('\n');
    expect(all).toMatch(/pd-cloth-flow/); // a chest wound
    expect([...keys].filter((k) => k.endsWith('/dots')).length).toBe(2); // an arm, and a leg
  });
});
