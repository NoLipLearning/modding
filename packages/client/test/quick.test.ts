import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import { createWorld, emptyInput, step } from '@ci/sim';
import levelJson from '../../../content/levels/neighborhood.json';
import incidentJson from '../../../content/incidents/shoplifter.json';
import { drawQuick, type Quick } from '../src/hud/quick';
import { resolveKeys } from '../src/keys';
import { keyLabel } from '../src/keys';

/** A canvas context that only records the text drawn on it. */
function recorder() {
  const text: string[] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t, prop) => {
        if (prop === 'fillText') return (s: string) => void text.push(s);
        if (prop === 'measureText') return (s: string) => ({ width: s.length * 9 });
        return () => undefined;
      },
      set: () => true,
    },
  ) as unknown as CanvasRenderingContext2D;
  return { ctx, text };
}

const world = () =>
  createWorld(loadLevel(levelJson), IncidentSchema.parse(incidentJson), {
    seed: 3,
    driverMode: 'comply',
    twists: 'none',
  });

describe('quick talk list', () => {
  test('shows the key the player bound to talk, not a hardcoded T', () => {
    const w = world();
    for (let i = 0; i < 30; i++) step(w, emptyInput(w));
    const q = { lines: ['calm', 'explain'], sel: 0 } as unknown as Quick;
    const own = recorder();
    drawQuick(own.ctx, w, q, 600, keyLabel(resolveKeys({ talk: 'KeyX' }).talk));
    expect(own.text.some((s) => s.startsWith('X   '))).toBe(true);
    expect(own.text.some((s) => s.startsWith('T   '))).toBe(false);
    const def = recorder();
    drawQuick(def.ctx, w, q, 600);
    expect(def.text.some((s) => s.startsWith('T   '))).toBe(true);
  });
});
