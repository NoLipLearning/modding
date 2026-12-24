import {
  availableOrders,
  commandEnabled,
  isAsk,
  lineLabel,
  lineSaid,
  lineText,
  radioFor,
  RESTRAIN,
  storyLines,
  talkFor,
  type LineId,
  type World,
} from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, txt, wheelTip } from './draw';
import { fs } from './scale';
import { createQuick } from './quick';
import { createGear } from './gear';

export type WheelPage = 'top' | 'talk' | 'restrain' | 'radio';
export type Slice =
  | { kind: 'cmd'; id: LineId; label: string; enabled: boolean; said: boolean }
  | { kind: 'page'; page: WheelPage; label: string; enabled: boolean };

const PAGE_LABEL: Record<Exclude<WheelPage, 'top'>, string> = {
  talk: 'Talk ›',
  restrain: 'Restrain ›',
  radio: 'Radio ›',
};
export const WHEEL_RADIUS = 210;
const INNER = 62;
const DWELL = 0.35;
/** How long the wheel remembers its last page (ms). */
const REMEMBER_MS = 15000;

const cmdSlice = (w: World, id: LineId): Slice => ({
  kind: 'cmd',
  id,
  label: lineLabel(w, id),
  enabled: isAsk(id) || commandEnabled(w, id),
  said: lineSaid(w, id),
});
/** A page holds what the number keys can reach (1-9), Back included. */
const PAGE_SLICES = 9;

/** The slices of one wheel page, in clockwise order from the top. */
export function slices(w: World, page: WheelPage): Slice[] {
  // Between calls there is nobody to order about: the whole wheel is what the radio can still get you.
  if (w.opts.patrol) return radioFor(w).map((id) => cmdSlice(w, id));
  const back: Slice = { kind: 'page', page: 'top', label: '‹ Back', enabled: true };
  if (page === 'talk') {
    // The suspect's own questions first (the open ones, newest leads first), then the fixed lines.
    const talk = talkFor(w);
    const room = Math.max(0, PAGE_SLICES - 1 - talk.length);
    return [
      ...storyLines(w)
        .slice(0, room)
        .map((id) => cmdSlice(w, id)),
      ...talk.map((id) => cmdSlice(w, id)),
      back,
    ];
  }
  if (page === 'restrain') return [...RESTRAIN.map((id) => cmdSlice(w, id)), back];
  if (page === 'radio') return [...radioFor(w).map((id) => cmdSlice(w, id)), back];
  const pages = (['talk', 'restrain', 'radio'] as const).map((p): Slice => ({
    kind: 'page',
    page: p,
    label: PAGE_LABEL[p],
    enabled: true,
  }));
  return [...availableOrders(w).map((id) => cmdSlice(w, id)), ...pages];
}

/** Which slice the cursor points at (null in the dead zone). */
export function pickSlice(n: number, x: number, y: number): number | null {
  if (n === 0 || Math.hypot(x, y) < 30) return null;
  const a = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
  return Math.round(a / ((Math.PI * 2) / n)) % n;
}

/** Radial order wheel state: which page is open, the cursor, and the dwell timer for sub-wheels. */
export function createWheel() {
  let open = false;
  let page: WheelPage = 'top';
  let cx = 0;
  let cy = 0;
  let hover: number | null = null;
  let dwell = 0;
  /** Set once the player moves the cursor or changes page; an untouched wheel releases as a tap. */
  let touched = false;
  /** When the wheel last closed: reopened soon after, it is on the same page. */
  let closedAt = -Infinity;
  /** The quick lines under the crosshair: what a tap of the talk key says while the wheel stays shut. */
  const quick = createQuick();
  /** Hold B: the gear wheel (pistol, taser, flashlight, hands free). */
  const gear = createGear();

  const resetCursor = () => {
    cx = 0;
    cy = 0;
    hover = null;
    dwell = 0;
  };
  /** Takes a slice: a command comes back to be issued, a page switches the wheel. */
  const take = (w: World, i: number | null): LineId | null => {
    if (i === null) return null;
    const s = slices(w, page)[i];
    if (!s || !s.enabled) return null;
    if (s.kind === 'page') {
      touched = true;
      page = s.page;
      resetCursor();
      return null;
    }
    open = false;
    closedAt = performance.now();
    return s.id;
  };

  return {
    quick,
    gear,
    /** For tests: where the wheel and the quick lines stand. */
    snapshot() {
      return { open, page, hover, gear: gear.open, quick: { lines: [...quick.lines], sel: quick.sel } };
    },
    get open() {
      return open;
    },
    get page() {
      return page;
    },
    get hover() {
      return hover;
    },
    get touched() {
      return touched;
    },
    show() {
      open = true;
      touched = false;
      // The wheel remembers the page it was last on, for a little while.
      if (performance.now() - closedAt > REMEMBER_MS) page = 'top';
      resetCursor();
    },
    close() {
      if (open) closedAt = performance.now();
      open = false;
    },
    move(dx: number, dy: number) {
      if (dx || dy) touched = true;
      cx += dx;
      cy += dy;
      const l = Math.hypot(cx, cy);
      if (l > 120) {
        cx = (cx / l) * 120;
        cy = (cy / l) * 120;
      }
    },
    /** Per-frame: refreshes the quick lines, updates the hovered slice and opens a sub-wheel after a short dwell. */
    update(w: World, dt: number) {
      quick.update(w, dt);
      if (!open) return;
      const list = slices(w, page);
      const h = pickSlice(list.length, cx, cy);
      if (h !== hover) {
        hover = h;
        dwell = 0;
      }
      const s = h === null ? undefined : list[h];
      if (s?.kind === 'page' && s.enabled) {
        dwell += dt;
        if (dwell > DWELL) take(w, h);
      }
    },
    /** Click or number key: picks a slice. */
    select(w: World, i?: number): LineId | null {
      return take(w, i ?? hover);
    },
    /** T released: issues the hovered command, or closes. */
    release(w: World): LineId | null {
      const list = slices(w, page);
      const s = hover === null ? undefined : list[hover];
      open = false;
      return s?.kind === 'cmd' && s.enabled ? s.id : null;
    },
  };
}
export type Wheel = ReturnType<typeof createWheel>;

/** Draws the wheel in the centre of the screen. */
export function drawWheel(ctx: CanvasRenderingContext2D, w: World, wheel: Wheel): void {
  const list = slices(w, wheel.page);
  const n = list.length;
  const cx = W / 2;
  const cy = H / 2;
  const step = (Math.PI * 2) / n;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.28)';
  ctx.fillRect(0, 0, W, H);
  list.forEach((s, i) => {
    const a0 = -Math.PI / 2 + i * step - step / 2;
    const a1 = a0 + step;
    const on = wheel.hover === i;
    ctx.beginPath();
    ctx.arc(cx, cy, WHEEL_RADIUS, a0 + 0.015, a1 - 0.015);
    ctx.arc(cx, cy, INNER, a1 - 0.04, a0 + 0.04, true);
    ctx.closePath();
    ctx.fillStyle = !s.enabled
      ? 'rgba(20,20,20,.55)'
      : on
        ? 'rgba(235,238,242,.92)'
        : s.kind === 'page'
          ? 'rgba(40,58,82,.78)'
          : 'rgba(18,22,28,.78)';
    ctx.fill();
    ctx.strokeStyle = 'rgba(255,255,255,.18)';
    ctx.lineWidth = 1.5;
    ctx.stroke();
  });
  // The words after all the slices, so that a long label is never cut by the slice next to it.
  list.forEach((s, i) => {
    const a0 = -Math.PI / 2 + i * step - step / 2;
    const on = wheel.hover === i;
    const mid = a0 + step / 2;
    const r = (WHEEL_RADIUS + INNER) / 2 + 6;
    const tx = cx + Math.cos(mid) * r;
    const ty = cy + Math.sin(mid) * r;
    // Greyed when it cannot be said; dimmed when it has been said and answered already.
    const dim = s.kind === 'cmd' && s.said;
    const color = !s.enabled
      ? 'rgba(255,255,255,.35)'
      : on
        ? '#0b0d10'
        : dim
          ? 'rgba(242,242,242,.6)'
          : '#f2f2f2';
    ctx.font = `700 ${fs(19)}px ${DISPLAY}`;
    ctx.textAlign = 'center';
    ctx.fillStyle = color;
    ctx.fillText(s.label, tx, ty + 6);
    ctx.font = `600 ${fs(14)}px "IBM Plex Mono",monospace`;
    ctx.fillStyle = on ? 'rgba(0,0,0,.65)' : 'rgba(255,255,255,.7)';
    ctx.fillText(String(i + 1), tx, ty + 6 - fs(20));
  });
  const title = w.opts.patrol ? 'RADIO' : wheel.page === 'top' ? 'ORDERS' : wheel.page.toUpperCase();
  txt(ctx, title, cx, cy + 6, 17, '#ffffff', 'center', DISPLAY, '700');
  ctx.restore();
}

/** The line that goes with the wheel: what the chosen slice says, or how to use it. */
export function drawWheelTip(
  ctx: CanvasRenderingContext2D,
  w: World,
  wheel: Wheel,
  talkKey: string,
  capTop: number,
): void {
  const list = slices(w, wheel.page);
  const n = list.length;
  const h = wheel.hover === null ? undefined : list[wheel.hover];
  const hint =
    h?.kind === 'cmd'
      ? `"${lineText(w, h.id)}"`
      : w.opts.patrol
        ? `Radio dispatch · move to pick · 1-${n}`
        : `Let go of ${talkKey} to say it firmly · move to pick · 1-${n}`;
  wheelTip(ctx, hint, WHEEL_RADIUS, capTop);
}
