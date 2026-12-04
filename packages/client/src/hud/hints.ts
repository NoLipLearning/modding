import { someoneInView, type World } from '@ci/sim';
import { shownClock } from '../render/timeOfDay';
import { keyLabel, type KeyMap } from '../keys';
import { W, H } from '../render/renderer';
import { DISPLAY, txt } from './draw';

export type HintId = 'talk' | 'light' | 'reload' | 'notes';
export type Hint = { id: HintId; key: string; text: string };

/** A hint retires once its action has been used this many times (saved with the player). */
export const HINT_USES = 3;
/** The condition must hold this long before the hint shows, so nothing flickers. */
const SETTLE_S = 0.8;
/** One hint shows at most this long per call, then keeps quiet. */
const SHOW_S = 12;

/** Where the hints read and write what the player has already learned. */
export type HintStore = {
  enabled(): boolean;
  uses(id: HintId): number;
  use(id: HintId): void;
};

/** What the hints need to know about the moment. */
export type HintCtx = {
  keys: KeyMap;
  /** The notebook is open. */
  notesOpen: boolean;
  /** Something else owns the screen (wheel, pause, tutorial, camera off): no hints. */
  busy: boolean;
};

/** It's dark out when the call's clock is between 7pm and 6am. */
export function isDark(w: World): boolean {
  const h = Number((shownClock(w.incident.clock) ?? '02:14:07').split(':')[0]);
  return h >= 19 || h < 6;
}

/** Which hints would apply right now, most useful first. Pure: no timing, no memory. */
export function hintsNow(w: World, notesOpen: boolean): HintId[] {
  const o = w.officer;
  if (!o.alive || w.mission.ended || w.opts.patrol) return [];
  const out: HintId[] = [];
  const emptyGun = o.weapon === 1 && o.ammo === 0 && o.mags > 0;
  const emptyTaser = o.weapon === 2 && o.taser === 0 && o.taserSpares > 0;
  if ((emptyGun || emptyTaser) && w.t >= o.reloadUntil) out.push('reload');
  if (!o.fl && isDark(w) && w.t > 3) out.push('light');
  if (someoneInView(w) && Math.hypot(w.driver.pos.x - o.pos.x, w.driver.pos.z - o.pos.z) < 12)
    out.push('talk');
  if (!notesOpen && w.events.some((e) => e.type === 'note')) out.push('notes');
  return out;
}

const TEXT: Record<HintId, string> = {
  talk: 'Talk',
  light: 'Flashlight',
  reload: 'Reload',
  notes: 'Notebook',
};
const KEY_OF: Record<HintId, 'talk' | 'light' | 'reload' | 'notes'> = {
  talk: 'talk',
  light: 'light',
  reload: 'reload',
  notes: 'notes',
};

/**
 * Contextual key hints. Each shows only while it matters (and for a few seconds per call), with the
 * player's own key, and retires for good after the action has been used `HINT_USES` times.
 */
export function createHints(store: HintStore) {
  let world: World | null = null;
  let seen = 0;
  let wasLight = true;
  let wasNotes = false;
  const holding = new Map<HintId, number>();
  const shown = new Map<HintId, number>();

  const reset = (w: World) => {
    world = w;
    seen = w.events.length;
    wasLight = w.officer.fl;
    wasNotes = false;
    holding.clear();
    shown.clear();
  };

  return {
    /** Per frame; `dt` is real seconds. Returns the hint to draw, or null. */
    update(w: World, dt: number, ctx: HintCtx): Hint | null {
      if (w !== world) reset(w);
      // Count what the player does, even with hints off, so they retire on their own.
      for (; seen < w.events.length; seen++) {
        const e = w.events[seen]!;
        if ((e.oi ?? 0) !== 0) continue;
        if (e.type === 'cmd' || e.type === 'ask') store.use('talk');
        else if (e.type === 'reload') store.use('reload');
      }
      if (w.officer.fl && !wasLight) store.use('light');
      wasLight = w.officer.fl;
      if (ctx.notesOpen && !wasNotes) store.use('notes');
      wasNotes = ctx.notesOpen;

      if (!store.enabled() || ctx.busy) {
        holding.clear();
        return null;
      }
      const now = hintsNow(w, ctx.notesOpen);
      for (const id of Object.keys(TEXT) as HintId[]) {
        if (now.includes(id)) holding.set(id, (holding.get(id) ?? 0) + dt);
        else holding.delete(id);
      }
      const pick = now.find(
        (id) =>
          store.uses(id) < HINT_USES && (holding.get(id) ?? 0) >= SETTLE_S && (shown.get(id) ?? 0) < SHOW_S,
      );
      if (!pick) return null;
      shown.set(pick, (shown.get(pick) ?? 0) + dt);
      return { id: pick, key: keyLabel(ctx.keys[KEY_OF[pick]]), text: TEXT[pick] };
    },
  };
}
export type Hints = ReturnType<typeof createHints>;

/** A small key cap and a word, under the crosshair, low-key so it never covers the view. */
export function drawHint(ctx: CanvasRenderingContext2D, h: Hint): void {
  ctx.font = `700 16px ${DISPLAY}`;
  const kw = Math.max(26, ctx.measureText(h.key).width + 16);
  ctx.font = `600 17px ${DISPLAY}`;
  const tw = ctx.measureText(h.text).width;
  const total = kw + 10 + tw;
  const x = W / 2 - total / 2;
  const y = H / 2 + 74;
  ctx.fillStyle = 'rgba(0,0,0,.42)';
  ctx.beginPath();
  ctx.roundRect(x - 10, y - 18, total + 20, 30, 8);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,.7)';
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.roundRect(x, y - 14, kw, 22, 5);
  ctx.stroke();
  txt(ctx, h.key, x + kw / 2, y + 2, 16, '#ffffff', 'center', DISPLAY, '700');
  txt(ctx, h.text, x + kw + 10, y + 2, 17, 'rgba(255,255,255,.85)', 'left', DISPLAY, '600');
}
