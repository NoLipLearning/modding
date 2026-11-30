import { canAid, canClear, useHint, someoneInView, visibleCues, type Shift, type World } from '@ci/sim';
import { drawWheel, type Wheel } from './wheel';
import { drawQuick } from './quick';
import { drawGear } from './gear';
import { drawNotebook } from './notebook';
import { W, H } from '../render/renderer';
import { DISPLAY, drawBodycamOverlay, drawCaptions, drawStatic, txt, type Caption } from './draw';
import type { CamOffLook } from '../render/camOff';
import { drawShiftHud } from './shift';
import { drawHint, type Hint } from './hints';
import { drawTutorial } from './tutorial';
import { drawOutline, type Box } from './outline';
import { DEFAULT_KEYS, keyLabel, type Action, type KeyMap } from '../keys';

/** The in-game help list, with the player's own keys. */
function helpLines(k: KeyMap): string[] {
  const L = (a: Action) => keyLabel(k[a]);
  return [
    `MOVE  ${L('forward')} ${L('left')} ${L('back')} ${L('right')} · ${L('sprint')} sprint · ${L('crouch')} crouch · ${L('leanLeft')} / ${L('leanRight')} lean`,
    `       ${L('peek')} peek door · ${L('kick')} kick door · Arrow keys look`,
    'WEAPON  Left mouse fire · Right mouse draw and raise',
    `       ${L('reload')} reload · 1 pistol · 2 taser · 3 holster · 4 pepper`,
    `       Hold ${L('gear')} gear wheel · ${L('light')} flashlight`,
    `TALK  Tap ${L('talk')} say the line under your sights`,
    `       Scroll pick another · Hold ${L('talk')} full wheel (1-8)`,
    `       ${L('notes')} notebook: what they said vs what you found`,
    `RADIO  ${L('answer')} answer dispatch · ${L('codeFour')} "Code 4" when the scene is clear`,
    `USE  ${L('use')} doors, car door, take down, render aid`,
    `       Hold ${L('use')} to cuff · Tab show or hide this list · Esc pause`,
  ];
}

/** The sim's prompts name the default keys (F, G, V); show the player's own instead. */
export function withKeys(hint: string, k: KeyMap): string {
  return hint.replace(/\b([FGV])\b(?= {2}|\s+to\s)/g, (m) => {
    const a: Action = m === 'F' ? 'use' : m === 'G' ? 'peek' : 'kick';
    return keyLabel(k[a]);
  });
}

export type HudState = {
  captions: readonly Caption[];
  showHelp: boolean;
  /** The notebook (J) is open. */
  showNotes?: boolean;
  paused: boolean;
  /** Settings: draw the yellow body-language words under the crosshair. */
  cueHints?: boolean;
  wheel?: Wheel;
  /** On a Patrol Shift: the clock, call offers and the way to the call. */
  shift?: Shift;
  /** While the officer switches the bodycam off at the end of a call. */
  camOff?: CamOffLook;
  /** Caption text size in pixels (settings). */
  captionPx?: number;
  /** The player's keys, for the prompts and the help list. */
  keys?: KeyMap;
  /** A contextual key hint to show under the crosshair. */
  hint?: Hint | null;
  /** The screen rectangle of what you are looking at that you can use (drawn as a glow outline). */
  outline?: Box | null;
};

export function drawPlayHud(ctx: CanvasRenderingContext2D, w: World, s: HudState): void {
  const o = w.officer;
  if (s.camOff?.black) return;
  if (s.camOff?.glitch) return drawStatic(ctx);
  drawBodycamOverlay(ctx, w.t, w.incident.clock, w.officer.name?.toUpperCase(), s.camOff?.rec ?? true);
  const k = s.keys ?? DEFAULT_KEYS;
  if (s.outline && o.alive && !s.paused) drawOutline(ctx, s.outline, w.t);
  const capTop = drawCaptions(ctx, s.captions, w.t, undefined, s.captionPx, true);
  const barY = Math.min(H - 150, capTop - 34);
  let pr = '';
  // Lines and cues show only while someone is actually in front of you (never on patrol between calls).
  const near = !w.opts.patrol && someoneInView(w);
  const add = (p: string) => (pr = pr ? `${pr}     ${p}` : p);
  const use = useHint(w);
  if (use) add(withKeys(use, k));
  if (canAid(w)) add(`${keyLabel(k.use)}  Render aid`);
  if (canClear(w)) add(`${keyLabel(k.codeFour)}  Code 4, scene clear`);
  const wheelOpen = !!s.wheel?.open || !!s.wheel?.gear.open;
  const cues = s.cueHints && near && o.alive && !wheelOpen ? visibleCues(w) : [];
  if (cues.length) txt(ctx, cues.join('  ·  '), W / 2, barY - 28, 15, '#ffd34d', 'center', DISPLAY, '600');
  if (s.wheel && near && o.alive && !wheelOpen && !s.paused) drawQuick(ctx, w, s.wheel.quick, barY - 50);
  if (pr && !wheelOpen) txt(ctx, pr, W / 2, barY, 19, '#ffffff', 'center', DISPLAY, '700');
  if (s.hint && !wheelOpen && !s.paused) drawHint(ctx, s.hint);
  if (!s.paused) drawTutorial(ctx, w, k);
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
        : o.weapon === 3
          ? `PEPPER SPRAY  ${o.pepper ? `${o.pepper} BURSTS` : 'EMPTY'}`
          : 'HOLSTERED';
  txt(ctx, label, 34, H - 34, 14, 'rgba(255,255,255,.8)');
  if (o.hp < 100 && o.alive) txt(ctx, 'INJURED', 34, H - 56, 14, '#ff8a84');
  if (s.showHelp && !wheelOpen) {
    const base = helpLines(k);
    const help = s.shift
      ? [
          ...base,
          `${keyLabel(k.answer)} answer the radio · ${keyLabel(k.use)} car door · ${keyLabel(k.light)} light bar, hold for siren`,
        ]
      : base;
    // Below the dispatch strip while a radio line is up, so neither covers the other.
    const radioUp = s.captions.some((c) => c.who === 'DISPATCH' && c.until > w.t);
    const top = radioUp ? 150 : 24;
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(24, top, 500, help.length * 22 + 18);
    help.forEach((l, i) =>
      txt(ctx, l, 36, top + 24 + i * 22, 14, '#e8e8e8', 'left', '"IBM Plex Mono",monospace', '500'),
    );
  } else if (!wheelOpen && !s.paused) {
    txt(ctx, 'Tab  controls', 34, 44, 12, 'rgba(255,255,255,.45)', 'left', DISPLAY, '600');
  }
  if (!wheelOpen && !w.opts.patrol) drawObjectives(ctx, w, s.showHelp);
  if (!wheelOpen && !s.showHelp && !w.opts.patrol && o.alive)
    drawNotebook(ctx, w, !!s.showNotes, keyLabel(k.notes));
  if (s.shift && !s.paused) drawShiftHud(ctx, s.shift, keyLabel(k.answer));
  if (s.wheel && o.alive) drawWheel(ctx, w, s.wheel);
  if (s.wheel && o.alive) drawGear(ctx, w, s.wheel.gear);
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
