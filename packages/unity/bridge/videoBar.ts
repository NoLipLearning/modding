/**
 * The buttons under the incident video. In a browser they are part of the web page (client/src/ui/videoControls.ts);
 * here they are painted on the display with the same looks, and Unity says where the mouse is. player.ts gets this file
 * in place of that one (build/swap.mjs). The buttons that save a piece as a file are left out until Unity can do that.
 */
import { chapterAt, type Chapter, type Marker } from '@ci/director';
import { ctx } from './hud';
import {
  KIND_COLOR,
  KIND_NAME,
  type VideoActions,
  type VideoUiState,
} from '../../client/src/ui/videoControls';
import { mmss } from '../../client/src/ui/dom';

/** Something to press: where it is, and what it does. */
type Spot = { id: string; x: number; y: number; w: number; h: number; go(): void };
const W = 1280;
const EDGE = 16;
/** The row of buttons, low enough that no caption is under it: the browser needs that corner for its bug button. */
const ROW = 675;
const TALL = 39;
const DISPLAY = "600 18px 'Barlow Condensed'";
const BODY = "18px 'Barlow'";
const MONO = "18px 'IBM Plex Mono'";
const [FG, MUTED, AMBER, INK, LINE] = ['#e9ebf0', '#8f98a8', '#f0a53a', '#120c02', '#3a4352'];
/** Room between capital letters, as in styles.css. */
const LOOSE = 0.54;

let act: VideoActions;
let on = false;
let state: VideoUiState | null = null;
let total = 1;
let ticks: readonly Marker[] = [];
let chapters: readonly Chapter[] = [];
let spots: Spot[] = [];
const at = { x: -1, y: -1, down: false };
/** What the button went down on, and the list of cameras while it is open. */
let held: string | null = null;
let list = false;

const over = (s: Spot) => at.x >= s.x && at.x < s.x + s.w && at.y >= s.y && at.y < s.y + s.h;
/** The one on top was painted last. */
const under = () => spots.findLast(over);

export function createVideoControls(a: VideoActions) {
  act = a;
  return {
    setTimeline(all: number, markers: readonly Marker[], chs: readonly Chapter[]) {
      [total, ticks, chapters] = [Math.max(all, 0.001), markers, chs];
    },
    setMarks(_from: number | null, _to: number | null) {},
    show() {
      on = true;
    },
    hide() {
      on = list = false;
      held = state = null;
      spots = [];
    },
    update(s: VideoUiState) {
      state = s;
    },
  };
}

const fraction = () => {
  const s = spots.find((x) => x.id === 'scrub')!;
  return Math.min(1, Math.max(0, (at.x - s.x - 8) / (s.w - 16)));
};
export function mouse(x: number, y: number, down: boolean): void {
  const was = at.down;
  Object.assign(at, { x, y, down });
  if (!on) return;
  if (down && !was) {
    const s = under();
    held = s?.id ?? null;
    // A click beside the open list only closes it.
    if (list && !held?.startsWith('cam')) [list, held] = [false, null];
  }
  if (held === 'scrub' && down) act.seekFraction(fraction());
  if (!down && was) {
    const s = under();
    if (s && s.id === held) s.go();
    held = null;
  }
}
/** For checks: what can be pressed, and where. */
export const buttons = () => spots.map(({ id, x, y, w, h }) => ({ id, x: x + w / 2, y: y + h / 2 }));
export const hot = (): boolean => on && !!under();

/** Capitals with some room between them; gives back how wide they are. */
function loose(text: string, x: number, y: number, paint = true): number {
  const all = text.toUpperCase();
  ctx.font = DISPLAY;
  if (paint)
    for (let i = 0; i < all.length; i++)
      if (all[i] !== ' ') ctx.fillText(all[i]!, x + ctx.measureText(all.slice(0, i)).width + i * LOOSE, y);
  return ctx.measureText(all).width + all.length * LOOSE;
}
function plate(x: number, y: number, w: number, h: number, back: string, edge: string): void {
  ctx.beginPath();
  ctx.roundRect(x + 0.5, y + 0.5, w - 1, h - 1, 3);
  ctx.fillStyle = back;
  ctx.fill();
  ctx.lineWidth = 1;
  ctx.strokeStyle = edge;
  ctx.stroke();
}
function button(
  id: string,
  text: string,
  x: number,
  go: () => void,
  lit = false,
  y = ROW,
  h = TALL,
  room = 9,
): number {
  // prettier-ignore
  const w = loose(text, 0, 0, false) + room * 2;
  const s = { id, x, y, w, h, go };
  spots.push(s);
  plate(x, y, w, h, lit ? AMBER : 'rgba(10,13,18,.85)', lit ? AMBER : over(s) ? MUTED : LINE);
  ctx.fillStyle = lit ? INK : FG;
  loose(text, x + room, y + h / 2 + 6);
  return w;
}

/** Puts them on the page, after everything the video has drawn itself. */
export function paint(): void {
  const s = state;
  if (!on || !s) return;
  spots = [];
  ctx.save();
  ctx.globalAlpha = 1;
  ctx.textAlign = 'left';
  ctx.textBaseline = 'alphabetic';
  ctx.shadowBlur = 0;
  const wide = chapters.map((c) => loose(c.name, 0, 0, false) + 22);
  const rows: number[][] = [[]];
  let far = EDGE;
  wide.forEach((w, i) => {
    if (far + w > W - EDGE && rows.at(-1)!.length) {
      rows.push([]);
      far = EDGE;
    }
    rows.at(-1)!.push(i);
    far += w + 6;
  });
  const lines = s.phase !== 'outro' && chapters.length > 1 ? rows.length : 0;
  const top = ROW - lines * 36;
  const shade = ctx.createLinearGradient(0, top - 10, 0, 720);
  shade.addColorStop(0, 'rgba(0,0,0,0)');
  shade.addColorStop(1, 'rgba(0,0,0,.75)');
  ctx.fillStyle = shade;
  ctx.fillRect(0, top - 10, W, 730 - top);
  if (s.phase === 'outro') {
    const w = button('again', 'Watch again', EDGE, () => act.again());
    button('review', 'Back to review', EDGE + w + 8, () => act.exit(), true);
    ctx.restore();
    return;
  }
  const now = chapterAt(chapters, s.phase === 'play' ? s.t : 0);
  if (lines)
    rows.forEach((row, r) => {
      let x = EDGE;
      for (const i of row)
        x += button(`chapter${i}`, chapters[i]!.name, x, () => act.seekTo(chapters[i]!.t), i === now, top + r * 36, 30, 11) + 6; // prettier-ignore
    });

  let left = EDGE;
  left += button('play', s.paused ? 'Play' : 'Pause', left, () => act.togglePlay()) + 8;
  left += button('back', 'Back 5s', left, () => act.back()) + 8;
  left += button('next', 'Next highlight', left, () => act.next()) + 8;
  let right = W - EDGE;
  right -= loose('Exit', 0, 0, false) + 18;
  button('exit', 'Exit', right, () => act.exit());
  right -= 8;
  const cam = s.views.find((v) => v.id === s.view) ?? s.views[0];
  if (s.views.length > 1 && cam) {
    ctx.font = BODY;
    const w = Math.max(...s.views.map((v) => ctx.measureText(v.label).width)) + 44;
    right -= w;
    cameras(cam.label, right, w);
    right -= 8;
  }
  const clock = `${mmss(s.t)} / ${mmss(s.duration)}`;
  ctx.font = MONO;
  right -= Math.max(90, ctx.measureText(clock).width);
  ctx.fillStyle = MUTED;
  ctx.fillText(clock, right, ROW + 26);
  timeline(s, left, right - 8 - left);
  if (list) choices(s);
  ctx.restore();
}

function timeline(s: VideoUiState, x: number, w: number): void {
  const y = ROW + TALL / 2;
  const place = (t: number) => x + 8 + (w - 16) * Math.min(1, Math.max(0, t / total));
  spots.push({ id: 'scrub', x, y: y - 12, w, h: 24, go() {} });
  const thumb = place((s.t / Math.max(s.duration, 0.001)) * total);
  ctx.beginPath();
  ctx.roundRect(x, y - 4, w, 8, 4);
  ctx.fillStyle = '#3b3b3b';
  ctx.fill();
  ctx.beginPath();
  ctx.roundRect(x, y - 4, thumb - x, 8, 4);
  ctx.fillStyle = AMBER;
  ctx.fill();
  let tip: Marker | null = null;
  ticks.forEach((m, i) => {
    const spot = { id: `tick${i}`, x: place(m.t) - 2.5, y: y - 10, w: 5, h: 20, go: () => act.seekTo(Math.max(0, m.t - 0.8)) }; // prettier-ignore
    spots.push(spot);
    ctx.globalAlpha = 0.9;
    ctx.fillStyle = KIND_COLOR[m.kind];
    ctx.fillRect(spot.x, spot.y, spot.w, spot.h);
    if (over(spot)) tip = m;
  });
  ctx.globalAlpha = 1;
  ctx.beginPath();
  ctx.arc(thumb, y, 8, 0, Math.PI * 2);
  ctx.fillStyle = AMBER;
  ctx.fill();
  if (!tip) return;
  const m: Marker = tip;
  ctx.strokeStyle = '#ffffff';
  ctx.lineWidth = 2;
  ctx.strokeRect(place(m.t) - 4.5, y - 12, 9, 24);
  ctx.font = BODY;
  const text = `${mmss(m.t)} ${KIND_NAME[m.kind]}: ${m.label}`;
  const wide = ctx.measureText(text).width + 18;
  const from = Math.max(4, Math.min(W - 4 - wide, place(m.t) - wide / 2));
  plate(from, y - 44, wide, 30, 'rgba(0,0,0,.9)', LINE);
  ctx.fillStyle = FG;
  ctx.fillText(text, from + 9, y - 23);
}

/** Which camera is on, and the list to pick another. */
function cameras(label: string, x: number, w: number): void {
  const spot = { id: 'camera', x, y: ROW, w, h: TALL, go: () => void (list = !list) };
  spots.push(spot);
  plate(x, ROW, w, TALL, '#0a0d12', over(spot) || list ? MUTED : '#252c38');
  ctx.fillStyle = FG;
  ctx.font = BODY;
  ctx.fillText(label, x + 11, ROW + 26);
  ctx.beginPath();
  ctx.moveTo(x + w - 20, ROW + 17);
  ctx.lineTo(x + w - 15.5, ROW + 22);
  ctx.lineTo(x + w - 11, ROW + 17);
  ctx.lineWidth = 2;
  ctx.strokeStyle = FG;
  ctx.stroke();
}
function choices(s: VideoUiState): void {
  const box = spots.find((x) => x.id === 'camera');
  if (!box) return void (list = false);
  const h = 32;
  const top = ROW - 4 - h * s.views.length;
  plate(box.x, top - 2, box.w, h * s.views.length + 4, '#0a0d12', MUTED);
  s.views.forEach((v, i) => {
    const spot = { id: `cam:${v.id}`, x: box.x + 2, y: top + i * h, w: box.w - 4, h, go: () => (act.camera(v.id), void (list = false)) }; // prettier-ignore
    spots.push(spot);
    const lit = over(spot);
    if (lit || v.id === s.view) {
      ctx.fillStyle = lit ? AMBER : '#252c38';
      ctx.fillRect(spot.x, spot.y, spot.w, spot.h);
    }
    ctx.fillStyle = lit ? INK : FG;
    ctx.font = BODY;
    ctx.fillText(v.label, box.x + 11, spot.y + 22);
  });
}
