import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { OUTFITS } from '@ci/shared';
import { createSculptBody, setSculptQuality } from '../src/render/sculpt';
import { prebuild } from '../src/render/sculpt/body';
import type { SculptColors } from '../src/render/sculpt/palette';
import { PAINT_H, PAINT_W, PARTS } from '../src/render/sculpt/paint';

/**
 * Eric, Dec 24: better clothes for everyone "so it still works with our current ragdoll and gore settings".
 * Everybody has a picture of their clothes; a wound takes it off where the body changed, and blood shows
 * through it everywhere else.
 */
const look: SculptColors = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };
beforeAll(() => setSculptQuality('low'));
afterAll(() => setSculptQuality('high'));

function person(more: Partial<SculptColors> = {}) {
  const pivots: Record<string, THREE.Group> = {};
  while (prebuild({ ...look, ...more })) {} // as the loading screen does
  const body = createSculptBody(
    { ...look, ...more },
    new Proxy(pivots, {
      get: (t, k: string) => (t[k] ??= new THREE.Group()),
    }) as never,
  );
  return { body, pivots };
}
const meshOf = (p: Record<string, THREE.Group>, name: string) =>
  p[name]!.children.find((c) => (c as THREE.Mesh).isMesh) as THREE.Mesh<THREE.BufferGeometry, THREE.Material>;
/** The clothes' picture a mesh is drawn with. */
function pictureOf(m: THREE.Mesh<THREE.BufferGeometry, THREE.Material>): THREE.DataTexture {
  const s = {
    uniforms: {},
    vertexShader: '',
    fragmentShader: '',
  } as never as THREE.WebGLProgramParametersWithUniforms;
  m.material.onBeforeCompile(s, null as never);
  return s.uniforms.uPaint!.value as THREE.DataTexture;
}
const paintOf = (m: THREE.Mesh) => m.geometry.getAttribute('pdPaint').array as Uint8Array;
const every = (a: Uint8Array, k: number) => a.filter((_, i) => i % 4 === k);

describe('clothes', () => {
  const crews: Partial<SculptColors>[] = [
    ...OUTFITS.flatMap((outfit) => [{ outfit }, { outfit, sex: 'f' as const }]),
    { vest: true, gloves: true },
  ];
  it.each(crews)('everyone has a picture with no empty spots: %o', (c) => {
    const { body, pivots } = person(c);
    const tex = pictureOf(meshOf(pivots, 'spine'));
    const px = tex.image.data as Uint8Array;
    expect(px.length).toBe(PAINT_W * PAINT_H * 4);
    let empty = 0;
    const tones = new Set<number>();
    for (let i = 0; i < px.length; i += 4) {
      if (px[i + 3] === 0) empty++;
      else tones.add((px[i]! << 16) | (px[i + 1]! << 8) | px[i + 2]!);
    }
    expect(empty).toBe(0);
    expect(tones.size).toBeGreaterThan(8); // seams, hems, thread: never one flat colour
    for (const name of PARTS) {
      const p = paintOf(meshOf(pivots, name));
      expect(p[0]).toBe(PARTS.indexOf(name));
      expect(
        every(p, 1).some((x) => x === 255),
        name,
      ).toBe(true);
      expect(
        every(p, 3).every((x) => x === 0),
        name,
      ).toBe(true); // nobody starts out bloody
    }
    body.dispose();
  });

  it('a wound takes the picture off where it is, blood shows round it, and healing brings it back', () => {
    const { body, pivots } = person({ outfit: 'suit' });
    for (const [part, at] of [
      ['spine', { x: 0.05, y: 0.3, z: 0.13 }],
      ['hipL', { x: 0, y: -0.15, z: 0.09 }],
      ['shoulderR', { x: 0, y: -0.15, z: 0.075 }],
    ] as const) {
      const whole = meshOf(pivots, part);
      expect(every(paintOf(whole), 1).filter((x) => x === 0).length).toBeLessThan(paintOf(whole).length / 4);
      body.carve(part, at, 0.05, 3);
      body.update?.(4);
      const p = paintOf(meshOf(pivots, part));
      const pos = meshOf(pivots, part).geometry.getAttribute('position');
      let near = 0;
      let open = 0;
      let wet = 0;
      for (let i = 0; i < pos.count; i++) {
        if (Math.hypot(pos.getX(i) - at.x, pos.getY(i) - at.y, pos.getZ(i) - at.z) < 0.04) {
          near++;
          if (p[i * 4 + 1] === 0) open++;
        }
        if (p[i * 4 + 3]! > 100) wet++;
      }
      expect(near, part).toBeGreaterThan(0);
      expect(open / near, part).toBeGreaterThan(0.7);
      if (part !== 'spine') expect(wet, part).toBeGreaterThan(0); // the trunk's blood is drawn by its own shader
    }
    body.heal();
    for (const part of ['spine', 'hipL', 'shoulderR'])
      expect(every(paintOf(meshOf(pivots, part)), 3).every((x) => x === 0)).toBe(true);
    body.dispose();
  });

  it('somebody in clothes nobody wore before walks in dressed, and gets the fine print within a second', () => {
    const { body, pivots } = person({ outfit: 'tee' });
    body.dispose();
    const late = createSculptBody(
      { ...look, outfit: 'quilted', sex: 'f', old: true },
      new Proxy(pivots, { get: (t, k: string) => (t[k] = new THREE.Group()) }) as never,
    );
    const m = late.meshes.find((x) => x.geometry.getAttribute('pdPaint')) as never;
    const holes = () => {
      const px = pictureOf(m).image.data as Uint8Array;
      return px.filter((x, i) => i % 4 === 3 && x === 0).length;
    };
    expect(holes()).toBeGreaterThan(0);
    const now = vi.spyOn(performance, 'now');
    for (let i = 1; i < 30; i++) {
      now.mockReturnValue(1e6 + i * 33);
      late.update(i / 30);
    }
    now.mockRestore();
    expect(holes()).toBe(0);
    late.dispose();
  });

  it('a person who leaves takes their picture with them, thirty times over', () => {
    let gone = 0;
    for (let i = 0; i < 30; i++) {
      const { body, pivots } = person({ outfit: OUTFITS[i % OUTFITS.length] });
      pictureOf(meshOf(pivots, 'spine')).addEventListener('dispose', () => gone++);
      body.dispose();
    }
    expect(gone).toBe(30);
  });
});
