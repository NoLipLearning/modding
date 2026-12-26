import type { World } from '@ci/sim';
import { W } from '../render/renderer';
import { DISPLAY, radioStrip, stampScale, txt } from './draw';
import { fs, isMeasuring } from './scale';

/** Seconds the whole list stays up after an objective is done or failed. */
export const OBJECTIVE_FLASH_S = 4;
/** Seconds the tick pops, and the toast stays up. */
export const TICK_S = 0.9;
export const TOAST_S = 3.5;

export type ObjectiveState = 'active' | 'done' | 'failed';
export type ObjectiveToast = { text: string; kind: 'done' | 'failed'; at: number };
export type ObjectiveWatch = {
  seen?: readonly ObjectiveState[];
  /** The full list stays up until this world time. */
  until: number;
  /** World time each objective turned done or failed (-1 while active). */
  changedAt: number[];
  toast?: ObjectiveToast;
};

/**
 * Notes which objectives changed since the last look. Sets `changedAt`, keeps the list up for a
 * few seconds and raises a toast for the newest change. Pure (no drawing), so it can be tested.
 */
export function trackObjectives(
  watch: ObjectiveWatch,
  states: readonly ObjectiveState[],
  texts: readonly string[],
  t: number,
): void {
  const prev = watch.seen;
  states.forEach((st, i) => {
    if (watch.changedAt[i] === undefined) watch.changedAt[i] = -1;
    if (prev && st !== 'active' && st !== prev[i]) {
      watch.changedAt[i] = t;
      watch.until = t + OBJECTIVE_FLASH_S;
      watch.toast = { text: texts[i] ?? '', kind: st, at: t };
    }
  });
  watch.seen = states;
}

/**
 * The objective to do now: one whose moment has come (`now`), else the first open required one, else
 * the first open optional one. `hidden`: its moment has not come, and may never.
 */
export function currentObjective(
  states: readonly ObjectiveState[],
  optional: readonly boolean[],
  now: readonly boolean[] = [],
  hidden: readonly boolean[] = [],
): number {
  const open = (i: number) => states[i] === 'active' && !hidden[i];
  const due = states.findIndex((_, i) => open(i) && now[i]);
  if (due >= 0) return due;
  const req = states.findIndex((_, i) => open(i) && !optional[i]);
  return req >= 0 ? req : states.findIndex((_, i) => open(i));
}

/** The list as this player reads it (`w.officer`, see `viewAs`): the drone pilot's partner has their own words. */
export function objectivesFor(w: Pick<World, 'incident' | 'officer' | 'officers'>) {
  const mate = w.officer !== w.officers[0];
  return (w.incident.objectives ?? []).map((o) => (mate && o.mate ? { ...o, text: o.mate } : o));
}

const watches = new WeakMap<World, ObjectiveWatch>();
const ROW = 22;
/** Clear of the last line of the camera stamp (REC): the plate behind the first objective cut into it. */
const TOP = 138;
const GREEN = '127,214,154';
const AMBER = '240,165,58';

/**
 * The scenario's objectives, top right under the camera stamp. The one to do now is marked and
 * bright (and is the only line shown while the list is away); done ones tick off with a pop and a
 * short toast; failed ones turn red. The whole list shows with the Tab help list, and for a few
 * seconds when an objective changes.
 */
/** How much bigger the mark of a line just finished starts out. */
const POP = 0.3;

export function drawObjectives(ctx: CanvasRenderingContext2D, w: World, helpUp: boolean): void {
  const obs = objectivesFor(w);
  if (!obs.length) return;
  const states = obs.map((_, i) => (w.mission.objectives[i] ?? 'active') as ObjectiveState);
  let watch = watches.get(w);
  if (!watch) watches.set(w, (watch = { until: 0, changedAt: [] }));
  trackObjectives(
    watch,
    states,
    obs.map((o) => o.text),
    w.t,
  );
  const now = obs.map((o) => !!o.now && w.mission.flags.includes(o.now));
  const cur = currentObjective(
    states,
    obs.map((o) => !!o.optional),
    now,
    obs.map((o, i) => !!o.now && !now[i]),
  );
  const full = helpUp || w.t < watch.until;
  const rows = full
    ? obs.flatMap((o, i) => (o.now && !now[i] && states[i] === 'active' ? [] : [i]))
    : // A crew splits up, so everything that can be done right now stays up, not just the first of it.
      obs.flatMap((_, i) =>
        i === cur || (w.officers.length > 1 && now[i] && states[i] === 'active') ? [i] : [],
      );
  const right = W - 34;
  // Under the camera stamp, whose last line grows with the text size; and under a long radio line
  // that would run into the list (it used to print over it).
  let top0 = stampScale() > 1 ? Math.round(118 + 4 * stampScale()) + fs(19) : TOP;
  const radio = radioStrip();
  if (radio) {
    ctx.font = `700 ${fs(18)}px ${DISPLAY}`;
    const widest = Math.max(0, ...rows.map((i) => ctx.measureText(`${obs[i]!.text} (optional)`).width));
    if (radio.right > right - widest - fs(24) - 20) top0 = Math.max(top0, radio.bottom + fs(19) + 8);
  }
  rows.forEach((i, n) => {
    const ob = obs[i]!;
    const st = states[i]!;
    const y = top0 + n * fs(ROW);
    const isCur = i === cur;
    const age = st === 'active' ? 99 : w.t - (watch!.changedAt[i] ?? -99);
    const pop = !isMeasuring() && age >= 0 && age < TICK_S ? 1 - age / TICK_S : 0;
    const mark = st === 'done' ? '✓' : st === 'failed' ? '✗' : ob.optional ? '◦' : '•';
    const base = st === 'done' ? '#7fd69a' : st === 'failed' ? '#ff8a84' : '#ffffff';
    const alpha = st === 'active' ? (isCur ? 1 : 0.8) : 0.9;
    const label = `${ob.text}${ob.optional && !ob.now && st === 'active' ? ' (optional)' : ''}`;
    const size = isCur ? 18 : 16;
    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = `${isCur ? 700 : 600} ${fs(size)}px ${DISPLAY}`;
    const tw = ctx.measureText(label).width + fs(17);
    // Every line has a dark plate: bare grey words were lost over a bright sky or a sign.
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.beginPath();
    if (isCur) ctx.roundRect(right - tw - 14, y - fs(19), tw + 22, fs(27), 4);
    else ctx.roundRect(right - tw - 6, y - fs(17), tw + 14, fs(ROW), 3);
    ctx.fill();
    if (isCur) {
      // The one to do now has an amber edge.
      ctx.fillStyle = `rgb(${AMBER})`;
      ctx.fillRect(right - tw - 14, y - fs(19), 3, fs(27));
      // Stuck on it a while (plan W5): the plate pulses amber until something happens.
      if ((w.mission.nudge?.level ?? 0) >= 2) {
        ctx.strokeStyle = `rgba(${AMBER},${0.35 + 0.35 * Math.sin(w.t * 5)})`;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(right - tw - 15, y - fs(20), tw + 24, fs(29), 5);
        ctx.stroke();
      }
    }
    if (pop > 0) {
      ctx.fillStyle = `rgba(${st === 'done' ? GREEN : '255,138,132'},${0.28 * pop})`;
      ctx.beginPath();
      ctx.roundRect(right - tw - 14, y - fs(19), tw + 22, fs(27), 4);
      ctx.fill();
    }
    txt(ctx, label, right - fs(24), y, size, base, 'right', DISPLAY, isCur ? '700' : '600');
    // The mark pops up bigger and settles, round its own middle: growing upwards it ran into REC. No
    // bigger than its own gap, or it covers the last letter of the line.
    const drop = fs(size) * POP * pop * 0.35;
    txt(ctx, mark, right, y + drop, Math.round(size * (1 + POP * pop)), base, 'right', DISPLAY, '700');
    ctx.restore();
  });
  const t = watch.toast;
  if (t && w.t - t.at < TOAST_S && w.t >= t.at) {
    const age = w.t - t.at;
    const a = Math.min(1, age / 0.25, (TOAST_S - age) / 0.5);
    const text = `${t.kind === 'done' ? 'Objective complete' : 'Objective failed'}: ${t.text}`;
    const y = top0 + Math.max(1, rows.length) * fs(ROW) + 14;
    const col = t.kind === 'done' ? GREEN : '255,138,132';
    ctx.save();
    ctx.globalAlpha = Math.max(0, a);
    ctx.font = `700 ${fs(16)}px ${DISPLAY}`;
    const tw = ctx.measureText(text).width;
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.beginPath();
    ctx.roundRect(right - tw - 24, y - 17, tw + 30, 26, 4);
    ctx.fill();
    ctx.fillStyle = `rgb(${col})`;
    ctx.fillRect(right - tw - 24, y - 17, 3, 26);
    txt(ctx, text, right - 6, y, 16, `rgb(${col})`, 'right', DISPLAY, '700');
    ctx.restore();
  }
}
