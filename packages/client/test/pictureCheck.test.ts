import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { afterEach, describe, expect, test, vi } from 'vitest';
import { createWorld } from '@ci/sim';
import { incidentById, levelById } from '../src/content';
import { H } from '../src/render/renderer';
import { drawHint } from '../src/hud/hints';
import { drawObjectives } from '../src/hud/objectives';
import { buildSet, SET_KINDS } from '../src/render/setKit';

/**
 * Things seen out of place in the pictures of Dec 24 (Eric: "actually look at the pictures"), one check each.
 */
function pen() {
  const words: { s: string; x: number; y: number; size: number }[] = [];
  let plates = 0;
  const own: Record<string, unknown> = {
    measureText: (t: string) => ({ width: t.length * 8 }),
    fillText: (s: string, x: number, y: number) =>
      words.push({ s, x, y, size: Number(/(\d+)px/.exec(String(own.font))?.[1] ?? 0) }),
    roundRect: () => plates++,
  };
  const ctx = new Proxy(own, {
    get: (t, k) => (k in t ? t[k as string] : () => {}),
    set: (t, k, v) => ((t[k as string] = v), true),
  }) as unknown as CanvasRenderingContext2D;
  return { ctx, words, plates: () => plates };
}
const withCanvas = () => {
  const g: object = new Proxy(
    { measureText: () => ({ width: 1 }) },
    { get: (t, k) => (k in t ? t[k as never] : k === 'then' ? undefined : () => g), set: () => true },
  );
  vi.stubGlobal('document', { createElement: () => ({ width: 0, height: 0, getContext: () => g }) });
};
afterEach(() => vi.unstubAllGlobals());

describe('words on the picture', () => {
  test('a key hint stays off the face of whoever stands in front of you', () => {
    const p = pen();
    drawHint(p.ctx, { id: 'talk', key: 'T', text: 'Talk' } as unknown as Parameters<typeof drawHint>[1]);
    expect(p.words.length).toBeGreaterThan(0);
    for (const w of p.words) expect(w.y).toBeGreaterThan(H * 0.7);
  });

  test('every objective has a plate behind it', () => {
    const inc = incidentById('hedge-feud');
    const w = createWorld(levelById(inc.level), inc, { seed: 1, twists: 'none', driverMode: 'comply' });
    const p = pen();
    drawObjectives(p.ctx, w, true);
    const rows = p.words.filter((x) => inc.objectives!.some((o) => x.s.startsWith(o.text))).length;
    expect(rows).toBeGreaterThan(2);
    expect(p.plates()).toBeGreaterThanOrEqual(rows);
  });
});

test('the mark of a finished objective does not grow over the last letter', () => {
  const inc = incidentById('hedge-feud');
  const w = createWorld(levelById(inc.level), inc, { seed: 1, twists: 'none', driverMode: 'comply' });
  const p = pen();
  drawObjectives(p.ctx, w, true);
  w.mission.objectives[0] = 'done';
  drawObjectives(p.ctx, w, true);
  const mark = p.words.find((x) => x.s === '✓')!;
  const line = p.words.filter((x) => x.y <= mark.y).at(-2)!;
  // A tick is as wide as its letters are high; both are written from the right.
  expect(mark.x - mark.size * 0.85).toBeGreaterThan(line.x);
});

describe('the ground', () => {
  // Pulled towards the camera, a floor covered the feet of the raccoons and the lady with the kibble.
  const FLOORS = [
    'woodsFloor',
    'dirtLot',
    'field',
    'tanPad',
    'roadEdge',
    'parkingBays',
    'woodsRoad',
    'dirtDrive',
    // Eric's report 489: a slab 2 cm high, and a barefoot man sank into it.
    'clinicFront',
  ];
  test.each(FLOORS)('%s is painted under people, not in front of their feet', (kind) => {
    withCanvas();
    expect(SET_KINDS).toContain(kind);
    let sheets = 0;
    buildSet(kind)!.group.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh) return;
      const mat = m.material as THREE.Material;
      expect(mat.polygonOffset).toBe(false);
      if (mat.depthFunc !== THREE.AlwaysDepth) return;
      sheets++;
      expect(m.renderOrder).toBeLessThan(0);
      expect(mat.transparent).toBe(false);
    });
    expect(sheets).toBeGreaterThan(0);
  });
});

test('the signs in the cartel yard hang on something, not in the air or inside it', () => {
  type Prop = { kind: string; pos: Record<'x' | 'y' | 'z', number>; params?: Record<string, unknown> };
  const yard = JSON.parse(
    readFileSync(new URL('../../../content/levels/cartel-yard.json', import.meta.url), 'utf8'),
  ) as { props: Prop[] };
  const boxes = yard.props.filter((p) => ['container', 'woodCrate'].includes(String(p.params?.model)));
  expect(boxes).toHaveLength(7);
  let hung = 0;
  for (const s of yard.props.filter((p) => /FRAGILE|GALA/.test(JSON.stringify(p.params ?? {})))) {
    const gap = Math.min(
      ...boxes.map((b) => {
        const [w, d] = [Number(b.params!.w) / 2, Number(b.params!.d) / 2];
        const dx = Math.abs(s.pos.x - b.pos.x) - w;
        const dz = Math.abs(s.pos.z - b.pos.z) - d;
        return Math.max(dx, dz) < -0.001 ? 9 : Math.max(dx, dz);
      }),
    );
    expect(gap, JSON.stringify(s.params)).toBeLessThan(0.08);
    hung++;
  }
  expect(hung).toBe(2);
});
