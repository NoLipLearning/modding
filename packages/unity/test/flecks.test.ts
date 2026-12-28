import { readdirSync, readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { flecks, hill, WHAT } from '../bridge/flecks';
import { createChips } from '../../client/src/render/chips';
import { createGore } from '../../client/src/render/gore';
import { elsewhere } from '../../client/src/render/elsewhere';

// The marks on walls and cars need a browser canvas.
vi.mock('../../client/src/render/impactArt', async () => {
  const { Texture } = await import('three');
  const none = () => new Texture();
  return { craterTex: none, dentTex: none, webTex: none };
});

const [at, n] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 0, 1)];

/** The Unity version draws chips, glass and dust in C# (packages/unity/bridge/flecks.ts). There is never a second copy. */
describe('chips drawn elsewhere', () => {
  afterEach(() => {
    delete elsewhere.chips;
    delete (globalThis as { hosts?: unknown }).hosts;
  });

  it('are drawn here when nobody else does', () => {
    flecks();
    const scene = new THREE.Scene();
    const chips = createChips(scene);
    chips.throw(at, n, 9, 1, [0xffffff], true, { speed: 2, size: 1 });
    expect(chips.count()).toBe(9);
    expect(scene.children.length).toBeGreaterThan(0);
  });

  it('are left to C# alone, with what was hit and the whole window', () => {
    const told: [string, ...unknown[]][] = [];
    const say =
      (name: string) =>
      (...a: unknown[]) =>
        void told.push([name, ...a]);
    const flecksHost = { Place: say('Place'), Hit: say('Hit'), Dust: say('Dust'), Step: say('Step'), Reset: say('Reset'), Count: () => 7 }; // prettier-ignore
    (globalThis as { hosts?: unknown }).hosts = { flecks: flecksHost };
    flecks();
    const scene = new THREE.Scene();
    const boxes = [{ center: { x: 1, y: 2, z: 3 }, half: { x: 4, y: 5, z: 6 } }];
    const chips = createChips(scene, () => boxes);
    const pane = Array.from({ length: 18 }, (_, i) => i);
    chips.throw(at, n, 22, -1, [0xffffff], true, { speed: 2, size: 1, what: 'glass', pane });
    chips.throw(at, n, 5, 2, [0xffffff], false, { speed: 2, size: 1, what: 'tyre' });
    chips.puff(at, n, 3, 4, 0xffffff);
    chips.update(0);
    chips.update(0.02);
    expect(scene.children.length).toBe(0);
    expect(chips.count()).toBe(7);
    // The place is told once, not with every shot; a clock that stands still moves nothing.
    expect(told.map((t) => t[0])).toEqual(['Reset', 'Place', 'Hit', 'Hit', 'Dust', 'Step']);
    expect([...(told[1]![1] as Float32Array)]).toEqual([1, 2, 3, 4, 5, 6]);
    const [, seed, about, what, , corners, floor] = told[2]!;
    expect([seed, WHAT[what as number], [...(corners as Float32Array)], floor]).toEqual([4294967295, 'glass', pane, null]); // prettier-ignore
    expect((about as Float32Array)[9]).toBe(1);
    expect([(told[3]![2] as Float32Array)[9], WHAT[told[3]![3] as number], told[3]![5]]).toEqual([
      0,
      'tyre',
      null,
    ]);
  });

  it('throws the blood too, and tells where it came down', () => {
    const blood: unknown[][] = [];
    const none = () => {};
    const Landed = (into: Float32Array) => (into.set([1, 0, 2, 0, 1, 0, 0.05, 33.5]), 8);
    (globalThis as { hosts?: unknown }).hosts = { flecks: { Place: none, Reset: none, Step: none, Count: () => 0, Landed, Blood: (...a: unknown[]) => void blood.push(a) } }; // prettier-ignore
    flecks();
    // The whole of gore.ts on top: its own dots are not in the picture, and the drops leave marks on the ground.
    const dots = (s: THREE.Scene) => s.children.filter((c) => (c as THREE.Points).isPoints).length;
    const scene = new THREE.Scene();
    const gore = createGore(scene, () => 1);
    const thump = { t: 1, type: 'carThump', at: { x: 0, y: 1, z: 0 }, speed: 9 } as unknown as SimEvent;
    gore.applyEvent(thump, null as never);
    expect(blood).toHaveLength(1);
    const before = gore.count();
    gore.update(0.02);
    expect(gore.count()).toBe(before + 1);
    delete elsewhere.chips;
    const plain = new THREE.Scene();
    createGore(plain, () => 1);
    expect([dots(scene), dots(plain)]).toEqual([dots(plain) - 1, dots(plain)]);
  });

  it('throws no blood when it is turned off', () => {
    const none = () => {};
    let n = 0;
    (globalThis as { hosts?: unknown }).hosts = { flecks: { Place: none, Reset: none, Step: none, Count: () => 0, Landed: () => 0, Blood: () => void n++ } }; // prettier-ignore
    flecks();
    const gore = createGore(new THREE.Scene(), () => 0);
    gore.applyEvent({ t: 1, type: 'carThump', at: { x: 0, y: 1, z: 0 }, speed: 9 } as unknown as SimEvent, null as never); // prettier-ignore
    expect(n).toBe(0);
  });

  it('has whole shader files: a cut off line turns everything pink in Unity', () => {
    const at = new URL('../Assets/Shaders/', import.meta.url);
    for (const f of readdirSync(at, { recursive: true, encoding: 'utf8' }).filter((x) =>
      x.endsWith('.shader'),
    ))
      for (const line of readFileSync(new URL(f, at), 'utf8')
        .split('\n')
        .filter((l) => l.includes('#pragma')))
        expect(line, f).toMatch(/^\s*#pragma( (_|[\w./]*[A-Za-z0-9]))+( *\/\/.*)?\r?$/);
  });

  it('says nothing about the ground where it is flat', () => expect(hill(3, 4)).toBeNull());
});
