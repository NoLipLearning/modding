import type { CommandId } from '@ci/shared';
import { COMMANDS, followUps, louderNext, quickLines, type World } from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, txt } from './draw';

/** A scrolled-to line snaps back to the best one after this long without scrolling. */
const IDLE_S = 4;

/**
 * "Look and speak": the short list of lines under the crosshair. A tap of T says the chosen
 * one, the mouse wheel moves the choice, and the game never pauses for it.
 */
export function createQuick() {
  let lines: CommandId[] = [];
  let chosen: CommandId | null = null;
  let idle = 0;
  const reset = () => {
    chosen = lines[0] ?? null;
  };
  return {
    get lines() {
      return lines;
    },
    /** Index of the chosen line in `lines`. */
    get sel() {
      return chosen ? Math.max(0, lines.indexOf(chosen)) : 0;
    },
    /** Per frame: refresh the list. A line that went away, or a pause in scrolling, snaps back to the best line. */
    update(w: World, dt: number) {
      lines = quickLines(w);
      idle += dt;
      if (!chosen || !lines.includes(chosen) || idle > IDLE_S) reset();
    },
    /** Mouse wheel: down moves to the next line, up to the one before, wrapping around. */
    scroll(dir: number) {
      if (lines.length < 2 || dir === 0) return;
      const i = (this.sel + (dir > 0 ? 1 : -1) + lines.length) % lines.length;
      chosen = lines[i] ?? null;
      idle = 0;
    },
    /** What a tap of T says right now; the choice then goes back to the best line. */
    take(w: World): CommandId | null {
      lines = quickLines(w);
      const id = chosen && lines.includes(chosen) ? chosen : (lines[0] ?? null);
      reset();
      return id;
    },
  };
}
export type Quick = ReturnType<typeof createQuick>;

/**
 * Draws the list just under the crosshair: the chosen line bright with its T key, the rest dim.
 * `bottom` is where the cue line and captions begin; the list moves up to stay clear of them.
 */
export function drawQuick(ctx: CanvasRenderingContext2D, w: World, q: Quick, bottom: number): void {
  const lines = q.lines;
  if (!lines.length) return;
  const fresh = followUps(w);
  const sel = q.sel;
  const y0 = Math.min(H / 2 + 70, bottom - (lines.length + 1) * 22);
  lines.forEach((id, i) => {
    const y = y0 + i * 22;
    const label = COMMANDS[id].label;
    if (i === sel) {
      const loud = louderNext(w, id);
      const text = `T   ${label}${loud ? '  (again, louder)' : ''}`;
      ctx.font = `700 18px ${DISPLAY}`;
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(0,0,0,.5)';
      ctx.fillRect(W / 2 - tw / 2 - 10, y - 17, tw + 20, 24);
      txt(ctx, text, W / 2, y, 18, '#ffffff', 'center', DISPLAY, '700');
    } else txt(ctx, label, W / 2, y, 15, 'rgba(255,255,255,.55)', 'center', DISPLAY, '600');
    if (fresh.includes(id)) {
      ctx.font = `700 ${i === sel ? 18 : 15}px ${DISPLAY}`;
      const half = ctx.measureText(i === sel ? `T   ${label}` : label).width / 2;
      txt(ctx, 'NEW', W / 2 + half + (i === sel ? 18 : 10), y, 11, '#ffd34d', 'left', DISPLAY, '700');
    }
  });
  if (lines.length > 1)
    txt(
      ctx,
      'scroll to pick',
      W / 2,
      y0 + lines.length * 22,
      11,
      'rgba(255,255,255,.4)',
      'center',
      DISPLAY,
      '600',
    );
}
