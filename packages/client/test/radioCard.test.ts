import { describe, expect, it } from 'vitest';
import { drawRadio } from '../src/hud/draw';

/** A stand-in canvas: IBM Plex Mono letters are 0.6 em wide, and where each text lands is written down. */
function canvas() {
  const put: { s: string; left: number; right: number }[] = [];
  const size = () => Number(/(\d+(?:\.\d+)?)px/.exec(ctx.font)?.[1] ?? 16);
  const ctx = {
    font: '16px x',
    textAlign: 'left',
    measureText: (s: string) => ({ width: s.length * size() * 0.6 }),
    fillText(s: string, x: number) {
      const w = s.length * size() * 0.6;
      const left = ctx.textAlign === 'right' ? x - w : ctx.textAlign === 'center' ? x - w / 2 : x;
      put.push({ s, left, right: left + w });
    },
    strokeText() {},
    beginPath() {},
    roundRect() {},
    fill() {},
    fillRect() {},
  };
  return { ctx: ctx as unknown as CanvasRenderingContext2D, put };
}

describe('the dispatch radio card', () => {
  for (const px of [16, 20, 24, 32])
    it(`keeps its heading clear of the skip key on a short message, captions at ${px}`, () => {
      const { ctx, put } = canvas();
      const line = { who: 'DISPATCH', text: "No. He's just sitting.", t: 0 };
      drawRadio(ctx, [line] as unknown as Parameters<typeof drawRadio>[1], px, 'Space');
      const heading = put.find((p) => p.s.startsWith('DISPATCH'))!;
      const skip = put.find((p) => p.s.endsWith('skip'))!;
      expect(heading.right + 6).toBeLessThan(skip.left);
    });
});
