import {
  followUps,
  isAsk,
  lineLabel,
  louderNext,
  quickLines,
  sceneOffers,
  swarmUp,
  type LineId,
  type World,
} from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, txt } from './draw';
import { clearSpot } from './offFaces';
import type { Box } from './outline';
import { fs } from './scale';

/** A scrolled-to line snaps back to the best one after this long without scrolling. */
const IDLE_S = 4;

/**
 * "Look and speak": the short list of lines under the crosshair. A tap of the talk key says the chosen
 * one, the mouse wheel moves the choice, and the game never pauses for it.
 */
export function createQuick() {
  let lines: LineId[] = [];
  let chosen: LineId | null = null;
  let idle = 0;
  /** Mic mode's pick-a-line menu takes the wheel while it is open. */
  let hook: ((dir: number) => boolean) | null = null;
  const reset = () => {
    chosen = lines[0] ?? null;
  };
  return {
    /** Which of its places the list had last (see `clearSpot`). */
    spot: 0,
    get lines() {
      return lines;
    },
    /** Index of the chosen line in `lines`. */
    get sel() {
      return chosen ? Math.max(0, lines.indexOf(chosen)) : 0;
    },
    /** Per frame: refresh the list. A line that went away, or a pause in scrolling, snaps back to the best line (never in a scene). */
    update(w: World, dt: number) {
      lines = quickLines(w);
      // In a scene the choice is the player's to think about: it stays where they put it.
      idle = sceneOffers(w).length ? 0 : idle + dt;
      if (!chosen || !lines.includes(chosen) || idle > IDLE_S) reset();
    },
    /** Mouse wheel: down moves to the next line, up to the one before, wrapping around. */
    set onScrollHook(f: ((dir: number) => boolean) | null) {
      hook = f;
    },
    scroll(dir: number) {
      if (hook?.(dir)) return;
      if (lines.length < 2 || dir === 0) return;
      const i = (this.sel + (dir > 0 ? 1 : -1) + lines.length) % lines.length;
      chosen = lines[i] ?? null;
      idle = 0;
    },
    /** What a tap of the talk key says right now; the choice then goes back to the best line. */
    take(w: World): LineId | null {
      lines = quickLines(w);
      const id = chosen && lines.includes(chosen) ? chosen : (lines[0] ?? null);
      reset();
      return id;
    },
  };
}
export type Quick = ReturnType<typeof createQuick>;

/**
 * Draws the list beside the crosshair, to its right, or wherever near there it covers nobody's face: the chosen line bright with the talk key, the rest dim. `bottom` is where the cue line
 * and captions begin; the list moves up to stay clear of them.
 */
export function drawQuick(
  ctx: CanvasRenderingContext2D,
  w: World,
  q: Quick,
  bottom: number,
  /** The player's own talk key, as it is shown ("T" unless rebound). */
  talkKey = 'T',
  /** Something is printed below the crosshair just now ("Not yet: ..."): the list stays above it. */
  up = false,
  /** The faces on the screen: the list goes where it covers none. */
  faces: readonly Box[] = [],
  /** The controls list or the notebook has the left of the screen. */
  leftTaken = false,
): void {
  const lines = q.lines;
  // Nobody is told to show their hands with a sky full of drones.
  if (!lines.length || (swarmUp(w) && !sceneOffers(w).length)) return;
  const fresh = followUps(w);
  const sel = q.sel;
  const rowH = fs(24);
  // At chest height: beside the crosshair it lay over the face of anybody a step to the right.
  // Bigger letters need that room for the prompt below.
  let y0 = Math.min(H / 2 + (up || fs(100) > 100 ? 6 : 76), bottom - (lines.length + 1) * rowH);
  // The key label's width (a rebound key can be longer than one letter): the other lines line up after it.
  ctx.font = `700 ${fs(18)}px ${DISPLAY}`;
  const indent = Math.max(28, ctx.measureText(`${talkKey}   `).width);
  const widest = indent + Math.max(...lines.map((id) => ctx.measureText(lineLabel(w, id)).width));
  // Clear of someone standing at talking distance, and a long line still ends on the screen.
  let x = Math.min(W / 2 + 104, W - widest - 40);
  if (faces.length) {
    const h = (lines.length + 1) * rowH + fs(14);
    const low = bottom - (lines.length + 1) * rowH;
    const right = W - widest - 40;
    const left = Math.max(40, W / 2 - 104 - widest);
    const xs = [x, (x + right) / 2, right, ...(leftTaken ? [] : [left, (left + 40) / 2, 40])];
    const ys = up ? [y0] : [y0, (y0 + low) / 2, low];
    const spots = xs.flatMap((sx) => ys.map((sy) => ({ x: sx - 16, y: sy - fs(26) })));
    q.spot = clearSpot(spots, widest + 32, h, faces, q.spot);
    x = spots[q.spot]!.x + 16;
    y0 = spots[q.spot]!.y + fs(26);
  }
  // A dark panel keeps the list readable over a shirt or a bright wall; darker for a choice that waits.
  const choice = sceneOffers(w).length > 0;
  if (choice || lines.length > 1) {
    ctx.fillStyle = choice ? 'rgba(0,0,0,.62)' : 'rgba(0,0,0,.45)';
    ctx.beginPath();
    ctx.roundRect(x - 16, y0 - fs(26), widest + 32, (lines.length + 1) * rowH + fs(14), 8);
    ctx.fill();
  }
  lines.forEach((id, i) => {
    const y = y0 + i * rowH;
    const label = lineLabel(w, id);
    let end: number;
    if (i === sel) {
      const loud = !isAsk(id) && louderNext(w, id);
      const text = `${talkKey}   ${label}${loud ? '  (again, louder)' : ''}`;
      ctx.font = `700 ${fs(18)}px ${DISPLAY}`;
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = 'rgba(0,0,0,.45)';
      ctx.beginPath();
      ctx.roundRect(x - 8, y - fs(18), tw + 16, fs(25), 5);
      ctx.fill();
      txt(ctx, text, x, y, 18, '#ffffff', 'left', DISPLAY, '700');
      end = x + ctx.measureText(`${talkKey}   ${label}`).width;
    } else {
      txt(ctx, label, x + indent, y, 16, 'rgba(255,255,255,.78)', 'left', DISPLAY, '600');
      end = x + indent + ctx.measureText(label).width;
    }
    if (fresh.includes(id)) txt(ctx, 'NEW', end + 8, y, 13, '#ffd34d', 'left', DISPLAY, '700');
  });
  if (lines.length > 1)
    txt(
      ctx,
      'Scroll to pick',
      x + indent,
      y0 + lines.length * rowH,
      16,
      'rgba(255,255,255,.8)',
      'left',
      DISPLAY,
      '600',
    );
}
