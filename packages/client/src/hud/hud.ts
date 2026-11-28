import { canAid, canClear, useHint, someoneInView, visibleCues, type Shift, type World } from '@ci/sim';
import { drawWheel, type Wheel } from './wheel';
import { drawQuick } from './quick';
import { drawGear } from './gear';
import { W, H } from '../render/renderer';
import { DISPLAY, drawBodycamOverlay, drawCaptions, drawStatic, txt, type Caption } from './draw';
import type { CamOffLook } from '../render/camOff';
import { drawShiftHud } from './shift';

const HELP = [
  'MOVE  W A S D · Shift sprint · C crouch · Q / E lean',
  '       G peek door · V kick door · Arrow keys look',
  'WEAPON  Left mouse fire · Right mouse draw and raise',
  '       R reload · 1 pistol · 2 taser · 3 holster',
  '       Hold B gear wheel · L flashlight',
  'TALK  Tap T say the line under your sights',
  '       Scroll pick another · Hold T full wheel (1-8)',
  'RADIO  Z answer dispatch · Z "Code 4" when the scene is clear',
  'USE  F doors, car door, take down, render aid',
  '       Hold F to cuff · Tab show or hide this list',
];

export type HudState = {
  captions: readonly Caption[];
  showHelp: boolean;
  paused: boolean;
  /** Settings: draw the yellow body-language words under the crosshair. */
  cueHints?: boolean;
  wheel?: Wheel;
  /** On a Patrol Shift: the clock, call offers and the way to the call. */
  shift?: Shift;
  /** While the officer switches the bodycam off at the end of a call. */
  camOff?: CamOffLook;
};

export function drawPlayHud(ctx: CanvasRenderingContext2D, w: World, s: HudState): void {
  const o = w.officer;
  if (s.camOff?.black) return;
  if (s.camOff?.glitch) return drawStatic(ctx);
  drawBodycamOverlay(ctx, w.t, w.incident.clock, w.officer.name?.toUpperCase(), s.camOff?.rec ?? true);
  const capTop = drawCaptions(ctx, s.captions, w.t);
  const barY = Math.min(H - 150, capTop - 34);
  let pr = '';
  // Lines and cues show only while someone is actually in front of you (never on patrol between calls).
  const near = !w.opts.patrol && someoneInView(w);
  const add = (p: string) => (pr = pr ? `${pr}     ${p}` : p);
  const use = useHint(w);
  if (use) add(use);
  if (canAid(w)) add('F  Render aid');
  if (canClear(w)) add('Z  Code 4, scene clear');
  const wheelOpen = !!s.wheel?.open || !!s.wheel?.gear.open;
  const cues = s.cueHints && near && o.alive && !wheelOpen ? visibleCues(w) : [];
  if (cues.length) txt(ctx, cues.join('  ·  '), W / 2, barY - 28, 15, '#ffd34d', 'center', DISPLAY, '600');
  if (s.wheel && near && o.alive && !wheelOpen && !s.paused) drawQuick(ctx, w, s.wheel.quick, barY - 50);
  if (pr && !wheelOpen) txt(ctx, pr, W / 2, barY, 19, '#ffffff', 'center', DISPLAY, '700');
  if (o.cuffProg > 0) {
    ctx.strokeStyle = 'rgba(255,255,255,.9)';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(W / 2, H / 2, 26, -Math.PI / 2, -Math.PI / 2 + o.cuffProg * Math.PI * 2);
    ctx.stroke();
  }
  const reloading = w.t < o.reloadUntil;
  const label =
    o.weapon === 1
      ? `PISTOL  ${reloading ? 'RELOADING' : `${o.ammo} / ${w.equipment.pistol.magSize}`}  ·  ${o.mags} MAGS`
      : o.weapon === 2
        ? `TASER  ${o.taser ? 'READY' : reloading ? 'RELOADING' : o.taserSpares ? 'EMPTY · R' : 'EMPTY'}  ·  ${o.taserSpares} SPARE`
        : 'HOLSTERED';
  txt(ctx, label, 34, H - 34, 14, 'rgba(255,255,255,.8)');
  if (o.hp < 100 && o.alive) txt(ctx, 'INJURED', 34, H - 56, 14, '#ff8a84');
  if (s.showHelp && !wheelOpen) {
    const help = s.shift ? [...HELP, 'Z answer the radio · F car door · L light bar, hold for siren'] : HELP;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(24, 24, 452, help.length * 22 + 18);
    help.forEach((l, i) =>
      txt(ctx, l, 36, 48 + i * 22, 14, '#e8e8e8', 'left', '"IBM Plex Mono",monospace', '500'),
    );
  } else if (!wheelOpen && !s.paused) {
    txt(ctx, 'Tab  controls', 34, 44, 12, 'rgba(255,255,255,.45)', 'left', DISPLAY, '600');
  }
  if (!wheelOpen && !w.opts.patrol) drawObjectives(ctx, w, s.showHelp);
  if (s.shift && !s.paused) drawShiftHud(ctx, s.shift);
  if (s.wheel && o.alive) drawWheel(ctx, w, s.wheel);
  if (s.wheel && o.alive) drawGear(ctx, w, s.wheel.gear);
  if (s.paused) {
    ctx.fillStyle = 'rgba(0,0,0,.6)';
    ctx.fillRect(0, 0, W, H);
    txt(ctx, 'PAUSED', W / 2, H / 2 - 10, 44, '#fff', 'center', DISPLAY, '700');
    txt(ctx, 'Click to resume', W / 2, H / 2 + 28, 18, '#ddd', 'center');
  }
  if (!o.alive) {
    ctx.fillStyle = `rgba(0,0,0,${Math.min(0.8, o.deathT / 4)})`;
    ctx.fillRect(0, 0, W, H);
    if (o.deathT > 1.5) txt(ctx, 'OFFICER DOWN', W / 2, H / 2, 46, '#ff6a60', 'center', DISPLAY, '700');
  }
}

/** Per world: last seen objective states, and until when a state change keeps the list up. */
const objectiveWatch = new WeakMap<World, { seen?: readonly string[]; until: number }>();
const OBJECTIVE_FLASH_S = 4;

/**
 * The scenario's objectives, top right under the camera stamp. Done ones tick off; failed ones turn red.
 * Shown while the Tab help list is up, and for a few seconds when an objective becomes done or failed.
 */
function drawObjectives(ctx: CanvasRenderingContext2D, w: World, helpUp: boolean): void {
  const obs = w.incident.objectives ?? [];
  const states = obs.map((_, i) => w.mission.objectives[i] ?? 'active');
  const watch = objectiveWatch.get(w) ?? { until: 0 };
  objectiveWatch.set(w, watch);
  if (watch.seen && states.some((st, i) => (st === 'done' || st === 'failed') && st !== watch.seen![i])) {
    watch.until = w.t + OBJECTIVE_FLASH_S;
  }
  watch.seen = states;
  if (!helpUp && w.t >= watch.until) return;
  obs.forEach((ob, i) => {
    const st = w.mission.objectives[i];
    const mark = st === 'done' ? '✓' : st === 'failed' ? '✗' : ob.optional ? '◦' : '•';
    const col = st === 'done' ? '#7fd69a' : st === 'failed' ? '#ff8a84' : 'rgba(255,255,255,.85)';
    const text = `${ob.text}${ob.optional && st === 'active' ? ' (optional)' : ''}  ${mark}`;
    txt(ctx, text, W - 34, 134 + i * 22, 14, col, 'right', DISPLAY, '600');
  });
}
