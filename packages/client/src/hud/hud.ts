import { drawSwarmHud, type SwarmHud } from './swarmHud';
import { drawFpvHud, drawFpvKeys, type FpvMark, type FpvMate } from './fpvHud';
import {
  BANDAGE_S,
  canBandage,
  aidSecondsLeft,
  canAid,
  canClear,
  gunsIn,
  handsFull,
  LONG_GUN_NAME,
  nextTrunkGun,
  trunkCar,
  useHint,
  sceneHasCall,
  sceneOffers,
  commandTarget,
  someoneInView,
  seesSuspect,
  allSuspects,
  targetSuspect,
  visibleCues,
  type Shift,
  type World,
  type Frame,
} from '@ci/sim';
import { shownClock } from '../render/timeOfDay';
import { drawWheel, drawWheelTip, type Wheel } from './wheel';
import { drawQuick } from './quick';
import { drawGear, drawGearTip } from './gear';
import { drawNotebook } from './notebook';
import { W, H } from '../render/renderer';
import {
  DISPLAY,
  drawBodycamOverlay,
  drawCameraOff,
  drawCaptions,
  drawStatic,
  HELP_W,
  radioStrip,
  txt,
  type Caption,
} from './draw';
import type { CamOffLook } from '../render/camOff';
import { drawShiftHud } from './shift';
import { drawHint, type Hint } from './hints';
import { drawTutorial } from './tutorial';
import { drawObjectives } from './objectives';
import { drawOutline, type Box } from './outline';
import { drawCrosshair, type Lens } from './crosshair';
import { drawHitDir, type HitMark } from './hitDir';
import { drawWaypoint, type Waypoint } from './waypoint';
import { drawPrompt, parsePrompt } from './prompt';
import { layOut, type Part } from './fit';
import { fs, textScale } from './scale';
import { DEFAULT_KEYS, keyLabel, type Action, type KeyMap } from '../keys';
import type { MicHud } from '../mic/mic';
import { GEAR_UNLOCKS, longGunUnlocked, rankLabel } from '../cosmetics';

/** Whether what the person you face is doing can be seen: never "KNIFE" through a wall. (A bystander you face always is.) */
function facingInSight(w: World): boolean {
  if (commandTarget(w).kind === 'civilian') return true;
  const d = allSuspects(w)[targetSuspect(w)];
  return !!d && seesSuspect(w, d);
}

/** At a patrol car's trunk: what the long-gun key would do now (take, swap or put back), if anything. */
function longGunHint(w: World): string | null {
  const o = w.officer;
  const car = trunkCar(w, o);
  if (!car) return null;
  const next = nextTrunkGun(
    o.longGun?.id,
    gunsIn(car, w.equipment).map((g) => g.id),
    longGunUnlocked,
  );
  if (!next) {
    // Nothing to take: say why instead of staying silent (playtest, Dec 7).
    const locked = GEAR_UNLOCKS.filter((u) => u.id !== 'pepper' && u.ready && !longGunUnlocked(u.id));
    const first = locked.sort((a, b) => a.rank - b.rank)[0];
    return !o.longGun && first ? `Long guns locked until ${rankLabel(first.rank)}` : null;
  }
  if (next === 'return') return `Put the ${LONG_GUN_NAME[o.longGun!.id]} back`;
  return `${o.longGun ? 'Swap for' : 'Take'} the ${LONG_GUN_NAME[next]}`;
}

/**
 * The in-game help list, with the player's own keys, in two groups: the eight things a new player
 * needs, then everything else (plan W4).
 */
export function helpLines(k: KeyMap, short = false): string[] {
  const L = (a: Action) => keyLabel(k[a]);
  const all = [
    'YOU NEED THESE',
    `  ${L('forward')} ${L('left')} ${L('back')} ${L('right')}  move · mouse to look`,
    `  ${L('use')}  doors, get in and out of the car · hold ${L('use')} to cuff`,
    `  ${L('talk')}  talk · hold ${L('talk')} for the full list, more ammo or a car repair`,
    `  ${L('answer')}  answer the radio`,
    `  ${L('light')}  flashlight · in the car: lights, hold for siren`,
    `  Left mouse  fire · Right mouse  draw and raise`,
    `  ${L('codeFour')}  Code 4, the call is done`,
    `  Esc  pause · Tab  show or hide this list`,
    'LATER',
    `  ${L('sprint')} sprint · ${L('crouch')} crouch · ${L('leanLeft')} / ${L('leanRight')} lean · ${L('peek')} peek door · ${L('kick')} kick door`,
    `  ${L('reload')} reload · 1 pistol · 2 taser · 3 holster · 4 pepper · hold ${L('gear')} gear wheel`,
    `  ${L('notes')} notebook: what they said vs what you found · scroll to pick another line`,
    '  Space jump / climb · at the wheel: handbrake (standing still: skip a radio line)',
  ];
  if (!short) return all;
  // Big text: only what a new player needs, and where the rest is.
  return [
    ...all.slice(0, all.indexOf('LATER') - 1),
    '  Esc  pause, and all the keys',
    '  Tab  show or hide this list',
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
  /** Recent hits on this officer, for the which-side arcs. */
  hits?: readonly HitMark[];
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
  /** The bodycam is switched off mid-call (a scene script): black, but what is said is still captioned. */
  dark?: boolean;
  /** Flying the drone: its own readout instead of the bodycam's. `since`: seconds of the player's own flight. */
  fpv?: {
    f: NonNullable<Frame['fpv']>;
    since: number;
    marks: readonly FpvMark[];
    mates: readonly FpvMate[];
  };
  /** Drones after a building: what is up, and how much of it is left. */
  /** How the picture is taken, for the shotgun's ring. */
  lens?: Lens;
  swarm?: SwarmHud;
  /** The camera is flying in: only what is said is on the picture. */
  flyIn?: boolean;
  /** Out for the call and watching this partner's bodycam (plan O4). */
  watching?: string;
  /** Caption text size in pixels (settings). */
  captionPx?: number;
  /** The player's keys, for the prompts and the help list. */
  keys?: KeyMap;
  /** A contextual key hint to show under the crosshair. */
  hint?: Hint | null;
  /** The screen rectangle of what you are looking at that you can use (drawn as a glow outline). */
  outline?: Box | null;
  /** The faces of the people close by, on the screen: the talk list stays off them. */
  faces?: readonly Box[];
  /** Voice control is on: whether it is listening, and the last phrase it heard (for a moment). */
  voice?: { listening: boolean; blocked: boolean; heard?: { text: string; ok: boolean } };
  /** Mic mode (hold the mic key to talk). */
  mic?: MicHud;
  /** Where to go: the call's address or the scene, placed on screen (see waypoint.ts). */
  waypoint?: {
    wp: Waypoint;
    spot: { x: number; y: number; edge: boolean };
    side: number;
    dist: number;
  } | null;
};

export function drawPlayHud(ctx: CanvasRenderingContext2D, w: World, s: HudState): void {
  const o = w.officer;
  if (s.camOff?.black) return;
  if (s.camOff?.glitch) return drawStatic(ctx);
  if (s.dark) {
    drawCameraOff(ctx, w.scene?.later);
    drawCaptions(ctx, s.captions, w.t, undefined, s.captionPx, true);
    return;
  }
  if (s.flyIn) {
    drawCaptions(ctx, s.captions, w.t, undefined, s.captionPx, true);
    return;
  }
  if (s.swarm) drawSwarmHud(ctx, s.swarm);
  if (s.fpv) {
    const k = s.keys ?? DEFAULT_KEYS;
    const { roles, fpv } = w.incident;
    drawFpvHud(ctx, s.fpv.f, w.t, true, {
      marks: s.paused ? [] : s.fpv.marks,
      mates: s.paused ? [] : s.fpv.mates,
      names: [roles.driver.label ?? 'ONE', roles.extras?.[0]?.label ?? 'TWO'].map((n) => n.toUpperCase()) as [
        string,
        string,
      ],
      up: 'SPACE',
      go: keyLabel(k.forward),
      ...(fpv ? { title: fpv.open.title, sub: fpv.open.sub } : {}),
    });
    if (!s.paused)
      drawFpvKeys(
        ctx,
        s.fpv.since,
        (['forward', 'left', 'back', 'right'] as const).map((a) => keyLabel(k[a])).join(' '),
        'SPACE',
      );
    drawCaptions(ctx, s.captions, w.t, undefined, s.captionPx, true);
    return;
  }
  // Every part of the HUD, in the order it is painted. `rank`: who keeps their size when big text runs
  // out of room (see fit.ts); at 100 percent each is simply drawn.
  const parts: Part[] = [];
  type Draw = (c: CanvasRenderingContext2D) => void;
  const part = (name: string, rank: number, ...ways: Draw[]) => parts.push({ name, rank, ways, must: true });
  /** May stay away when there is no room at any size. */
  const extra = (name: string, rank: number, ...ways: Draw[]) => parts.push({ name, rank, ways });
  const art = (draw: Draw) => parts.push({ name: 'art', rank: 99, ways: [draw], art: true });
  const big = textScale();
  part('stamp', 0, (ctx) =>
    drawBodycamOverlay(
      ctx,
      w.t,
      w.scene?.clock ?? shownClock(w.incident.clock),
      w.officer.name?.toUpperCase(),
      s.camOff?.rec ?? true,
    ),
  );
  const k = s.keys ?? DEFAULT_KEYS;
  const { outline, waypoint: way, hint, voice, mic, shift, wheel } = s;
  if (outline && o.alive && !s.paused) art((ctx) => drawOutline(ctx, outline, w.t));
  if (way && o.alive && !s.paused)
    part('waypoint', 9, (ctx) => drawWaypoint(ctx, way.wp, way.spot, way.side, way.dist));
  // The captions have a size setting of their own, which grew with the text size: it shrinks with it too.
  let capTop = H - 40;
  part('captions', 1, (ctx) => {
    const px = Math.round((s.captionPx ?? 22) * (textScale() / big));
    capTop = drawCaptions(ctx, s.captions, w.t, undefined, px, true, 'Space');
  });
  const barY = () => Math.min(H - 150, capTop - 34);
  let pr = '';
  // Lines and cues show only while someone is actually in front of you (never on patrol between calls).
  // In a real call the buttons are away while people are talking, and back when there is a choice.
  // A choice in a scene always shows, wherever the player looks: the talk waits for it.
  const choosing = sceneOffers(w).length > 0;
  const talking = sceneHasCall(w) && !choosing;
  const near = !w.opts.patrol && !talking && (choosing || someoneInView(w));
  const add = (p: string) => (pr = pr ? `${pr}     ${p}` : p);
  const use = useHint(w);
  if (use) add(withKeys(use, k));
  const lg = longGunHint(w);
  if (lg) add(`${keyLabel(k.longGun)}  ${lg}`);
  if (canAid(w) && !handsFull(o)) {
    const left = Math.ceil(aidSecondsLeft(w.driver));
    add(`${keyLabel(k.bandage)}  Render aid${left > 0 ? ` (bleeding out: ${left} s)` : ''}`);
  }
  if (canBandage(o) && !o.wound?.bandage) add(`${keyLabel(k.bandage)}  Hold: bandage yourself (bleeding)`);
  if (canClear(w)) add(`${keyLabel(k.codeFour)}  Code 4, scene clear`);
  const wheelOpen = !!s.wheel?.open || !!s.wheel?.gear.open;
  const cues = s.cueHints && near && o.alive && !wheelOpen && facingInSight(w) ? visibleCues(w) : [];
  if (cues.length)
    extra('cues', 7, (ctx) =>
      txt(ctx, cues.join('  ·  '), W / 2, barY() - 28, 15, '#ffd34d', 'center', DISPLAY, '600'),
    );
  // Not under the controls list, which used to print over it. A scene's choice stays to its right.
  const saidNo = [w.mission.refused, o.refused].some((r) => r && w.t - r.t < 3);
  if (wheel && near && o.alive && !wheelOpen && !s.paused && (!s.showHelp || choosing))
    part('quick', 5, (ctx) =>
      drawQuick(
        ctx,
        w,
        wheel.quick,
        barY() - 50,
        keyLabel(k.talk),
        saidNo,
        s.faces,
        s.showHelp || s.showNotes,
      ),
    );
  if (pr && !wheelOpen)
    part('prompt', 3, (ctx) => drawPrompt(ctx, parsePrompt(pr), W / 2, barY() - 6, { size: 19 }));
  if (hint && !wheelOpen && !s.paused)
    extra('hint', 7, (ctx) => drawHint(ctx, hint, barY() - 6 - (pr ? fs(46) : 0)));
  if (voice && !s.paused) extra('voice', 8, (ctx) => drawVoice(ctx, voice));
  if (mic && !s.paused) part('mic', 6, (ctx) => drawMic(ctx, mic, s.keys?.mic ?? 'KeyN'));
  if (!s.paused)
    part('tutorial', 3, (ctx) => drawTutorial(ctx, w, k, { wheel: wheelOpen, help: s.showHelp }));
  if (o.alive && !o.seated && !s.paused && !wheelOpen && o.cuffProg <= 0)
    art((ctx) => drawCrosshair(ctx, w, s.lens));
  const hits = s.hits;
  if (hits?.length && !s.paused) art((ctx) => drawHitDir(ctx, o, hits));
  const partner = s.watching;
  if (partner && !s.paused)
    part('watching', 4, (ctx) => {
      // Under a radio line, which has the top of the screen.
      const y = Math.max(86, (radioStrip()?.bottom ?? 0) + fs(20) + 8);
      txt(ctx, `WATCHING ${partner.toUpperCase()}`, W / 2, y, 20, '#ffffff', 'center', DISPLAY, '700');
      txt(
        ctx,
        'You are out for this call  ·  Click: next partner',
        W / 2,
        y + fs(26),
        15,
        '#d0d0d0',
        'center',
        DISPLAY,
        '500',
      );
    });
  const bleed = o.wound?.bleed;
  if (bleed && o.alive && !s.paused) art((ctx) => drawBleedEdge(ctx, bleed, w.t));
  const bandage = o.wound?.bandage;
  if (bandage)
    part('bandaging', 2, (ctx) => {
      ctx.strokeStyle = 'rgba(255,90,90,.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 26, -Math.PI / 2, -Math.PI / 2 + (bandage / BANDAGE_S) * Math.PI * 2);
      ctx.stroke();
      txt(ctx, 'BANDAGING', W / 2, H / 2 + 48, 14, '#ffb0b0', 'center', DISPLAY, '600');
    });
  if (o.cuffProg > 0)
    art((ctx) => {
      ctx.strokeStyle = 'rgba(255,255,255,.9)';
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(W / 2, H / 2, 26, -Math.PI / 2, -Math.PI / 2 + o.cuffProg * Math.PI * 2);
      ctx.stroke();
    });
  const reloading = w.t < o.reloadUntil;
  const label =
    o.weapon === 1
      ? `PISTOL  ${reloading ? 'RELOADING' : `${o.ammo} / ${w.equipment.pistol.magSize}`}  ·  ${o.mags} MAGS`
      : o.weapon === 2
        ? `TASER  ${o.taser ? 'READY' : reloading ? 'RELOADING' : o.taserSpares ? 'EMPTY · R' : 'EMPTY'}  ·  ${o.taserSpares} SPARE`
        : o.weapon === 3
          ? `PEPPER SPRAY  ${o.pepper ? `${o.pepper} BURSTS` : 'EMPTY'}`
          : o.weapon === 4 && o.longGun
            ? `${LONG_GUN_NAME[o.longGun.id].toUpperCase()}  ${o.longGun.loadAt ? 'LOADING' : `${o.longGun.mag} IN`}  ·  ${o.longGun.spare} SPARE`
            : 'HOLSTERED';
  part('tool', 2, (ctx) => {
    txt(ctx, label, 34, H - 34, 17, 'rgba(255,255,255,.9)', 'left', DISPLAY, '600');
    if (o.hp < 100 && o.alive)
      txt(ctx, 'INJURED', 34, H - 34 - fs(24), 17, '#ff8a84', 'left', DISPLAY, '700');
  });
  const drawHelp = (ctx: CanvasRenderingContext2D, help: string[]) => {
    // Below the dispatch strip while a radio line is up, so neither covers the other.
    const radio = radioStrip();
    const top = radio ? Math.max(150, radio.bottom + 12) : 24;
    // Same type as the rest of the HUD. A line that is "key  what it does" is set in two columns.
    const rows = help.map((l) => {
      const m = /^ {2}(.+?) {2}(.+)$/.exec(l);
      return m ? { key: m[1]!, text: m[2]! } : { key: '', text: l.trim(), head: !l.startsWith(' ') };
    });
    ctx.font = `700 ${fs(17)}px ${DISPLAY}`;
    const keyW = Math.max(...rows.map((r) => ctx.measureText(r.key).width)) + 16;
    ctx.font = `500 ${fs(17)}px ${DISPLAY}`;
    const boxW = Math.max(...rows.map((r) => (r.key ? keyW : 0) + ctx.measureText(r.text).width)) + 44;
    const lh = fs(24);
    // Big text sizes: never so wide that it covers the prompts in the middle, nor taller than the room it has.
    const fit = Math.min(1, HELP_W / boxW, (H - 60 - top) / (help.length * lh + 18));
    ctx.save();
    ctx.translate(24, top);
    ctx.scale(fit, fit);
    ctx.translate(-24, -top);
    ctx.fillStyle = 'rgba(0,0,0,.72)';
    ctx.beginPath();
    ctx.roundRect(24, top, boxW, help.length * lh + 18, 6);
    ctx.fill();
    rows.forEach((r, i) => {
      const y = top + fs(24) + i * lh;
      if (r.head) return txt(ctx, r.text, 36, y, 15, '#ffd34d', 'left', DISPLAY, '700');
      if (r.key) txt(ctx, r.key, 48, y, 17, '#ffffff', 'left', DISPLAY, '700');
      txt(ctx, r.text, 48 + (r.key ? keyW : 0), y, 17, '#e6e6e6', 'left', DISPLAY, '500');
    });
    ctx.restore();
  };
  if (s.showHelp && !wheelOpen) part('help', 10, (ctx) => drawHelp(ctx, helpLines(k, big > 1)));
  else if (!wheelOpen && !s.paused)
    extra('tab', 10, (ctx) => {
      drawPrompt(ctx, [{ key: 'Tab', text: 'Controls' }], 24, 44, { size: 16, align: 'left' });
    });
  if (!wheelOpen && !w.opts.patrol) part('objectives', 4, (ctx) => drawObjectives(ctx, w, s.showHelp));
  // Code 4 refused: say exactly why (plan W5).
  const ref = w.mission.refused;
  if (ref && !wheelOpen && w.t - ref.t < 3 && !w.mission.ended && o.alive)
    part('refused', 3, (ctx) =>
      drawPrompt(ctx, [{ key: keyLabel(k.codeFour), text: ref.why }], W / 2, H / 2 + 120, { size: 18 }),
    );
  // A two-handed job refused with a long gun in hand: say why, and which keys sling it.
  const nope = o.refused;
  if (nope && !wheelOpen && w.t - nope.t < 3 && o.alive)
    part('nope', 3, (ctx) =>
      drawPrompt(ctx, [{ key: '1 2 3', text: nope.why.replace(/ \(1, 2 or 3\)$/, '') }], W / 2, H / 2 + 150, {
        size: 18,
      }),
    );
  if (!wheelOpen && !s.showHelp && !w.opts.patrol && o.alive)
    extra('notebook', s.showNotes ? 6 : 9, (ctx) => drawNotebook(ctx, w, !!s.showNotes, keyLabel(k.notes)));
  if (shift && !s.paused) part('shift', 3, (ctx) => drawShiftHud(ctx, shift, keyLabel(k.answer)));
  if (wheel?.open && o.alive) {
    part('wheel', 0, (ctx) => drawWheel(ctx, w, wheel));
    extra('wheelTip', 2, (ctx) => drawWheelTip(ctx, w, wheel, keyLabel(k.talk), capTop));
  }
  if (wheel?.gear.open && o.alive) {
    part('gear', 0, (ctx) => drawGear(ctx, w, wheel.gear, keyLabel(k.longGun)));
    extra('gearTip', 2, (ctx) => drawGearTip(ctx, keyLabel(k.gear), capTop));
  }
  const down = o.down;
  if (down)
    part('down', 2, (ctx) => {
      // On the ground, still in it: the clock, what you can do, and a partner's progress.
      const left = Math.max(0, Math.ceil(down.until - w.t));
      // Tased or winded: up again by themselves in a moment, so nobody has to come and there is nothing to give up.
      const soon = down.tased || down.winded;
      txt(ctx, "YOU'RE DOWN", W / 2, H / 2 - 30, 42, '#ff6a60', 'center', DISPLAY, '700');
      if (down.prog > 0) {
        txt(ctx, 'Someone is getting you up…', W / 2, H / 2 + 14, 20, '#e8f1ea', 'center');
        ctx.fillStyle = 'rgba(0,0,0,0.5)';
        ctx.fillRect(W / 2 - 120, H / 2 + 30, 240, 8);
        ctx.fillStyle = '#7fd08a';
        ctx.fillRect(W / 2 - 120, H / 2 + 30, 240 * Math.min(1, down.prog), 8);
      } else
        txt(
          ctx,
          soon ? `Back on your feet in ${left}` : `Help has ${left} seconds to reach you`,
          W / 2,
          H / 2 + 14,
          20,
          '#e8f1ea',
          'center',
        );
      if (soon) return;
      drawPrompt(
        ctx,
        [
          { key: keyLabel(k.talk), text: 'Call for backup' },
          { key: keyLabel(k.codeFour), text: 'Give up' },
        ],
        W / 2,
        H / 2 + 78,
        { size: 16 },
      );
    });
  else if (!o.alive)
    part('dead', 2, (ctx) => {
      ctx.fillStyle = `rgba(0,0,0,${Math.min(0.8, o.deathT / 4)})`;
      ctx.fillRect(0, 0, W, H);
      if (o.deathT > 1.5) txt(ctx, 'OFFICER DOWN', W / 2, H / 2, 46, '#ff6a60', 'center', DISPLAY, '700');
    });
  layOut(ctx, parts, w.t);
}

/** Mic mode: a level meter while you hold the key, what it heard, "...what?", and the pick-a-line menu. */
function drawMic(ctx: CanvasRenderingContext2D, m: MicHud, keyCode: string): void {
  const x = 34;
  const y = H - 72;
  const key = keyLabel(keyCode);
  if (m.problem) {
    const why =
      m.problem === 'denied'
        ? 'MIC BLOCKED: allow the microphone in the browser, or use T / the wheel'
        : m.problem === 'none'
          ? 'NO MIC FOUND: use T / the wheel'
          : "THIS BROWSER CAN'T HEAR YOU: use T / the wheel (Chrome or Edge can)";
    txt(ctx, why, x, y, 16, '#ff6a5a', 'left', DISPLAY, '700');
    return;
  }
  if (m.loading !== undefined) {
    txt(
      ctx,
      `MIC: getting the listener ready ${m.loading}%  (once only; T / the wheel work meanwhile)`,
      x,
      y,
      16,
      '#ffd34d',
      'left',
      DISPLAY,
      '700',
    );
    return;
  }
  txt(ctx, `${key}  hold to talk`, x, y, 16, m.holding ? '#7ee08a' : '#9aa0a6', 'left', DISPLAY, '700');
  if (m.holding) {
    ctx.fillStyle = 'rgba(0,0,0,.5)';
    ctx.fillRect(x, y + 8, fs(140), fs(8));
    ctx.fillStyle = '#7ee08a';
    ctx.fillRect(x, y + 8, fs(140) * Math.min(1, m.level), fs(8));
  }
  const line = m.quiet
    ? "Too quiet, I can't hear you"
    : m.thinking
      ? '...'
      : m.what
        ? '...what?'
        : m.chip
          ? `→ ${m.chip}`
          : m.text
            ? `"${m.text.length > 48 ? `${m.text.slice(0, 47)}…` : m.text}"`
            : '';
  if (line)
    txt(ctx, line, x + fs(190), y, 18, m.what || m.quiet ? '#ffd34d' : '#c8f5cf', 'left', DISPLAY, '700');
  if (m.menu) {
    const y0 = H / 2 + fs(30);
    txt(
      ctx,
      'Did you mean...  (scroll, then tap ' + key + ')',
      W / 2 + 104,
      y0 - fs(26),
      16,
      '#ffd34d',
      'left',
      DISPLAY,
      '700',
    );
    m.menu.labels.forEach((l, i) =>
      txt(
        ctx,
        l,
        W / 2 + 104,
        y0 + i * fs(24),
        i === m.menu!.sel ? 18 : 16,
        i === m.menu!.sel ? '#fff' : 'rgba(255,255,255,.7)',
        'left',
        DISPLAY,
        '700',
      ),
    );
  } else if (m.reported)
    txt(ctx, 'Thanks, noted', x + fs(190), y - fs(24), 14, '#c9c9c9', 'left', DISPLAY, '600');
}

/** Voice control's corner line: a mic mark, then what it heard (green if it became an order). */
function drawVoice(ctx: CanvasRenderingContext2D, v: NonNullable<HudState['voice']>): void {
  const x = 34;
  const y = H - 72;
  const mark = v.blocked ? 'MIC BLOCKED' : v.listening ? 'MIC ●' : 'MIC ○';
  txt(
    ctx,
    mark,
    x,
    y,
    16,
    v.blocked ? '#ff6a5a' : v.listening ? '#7ee08a' : '#9aa0a6',
    'left',
    DISPLAY,
    '700',
  );
  if (v.heard) {
    const said = v.heard.text.length > 48 ? `${v.heard.text.slice(0, 47)}…` : v.heard.text;
    txt(
      ctx,
      `"${said}"${v.heard.ok ? '' : '  (not an order)'}`,
      x + fs(110),
      y,
      16,
      v.heard.ok ? '#c8f5cf' : '#c9c9c9',
      'left',
      DISPLAY,
      '600',
    );
  }
}

/** A red pulse at the screen's edges while the officer bleeds: stronger the faster the bleed. */
function drawBleedEdge(ctx: CanvasRenderingContext2D, bleed: number, t: number): void {
  const a = Math.min(0.55, 0.18 + bleed * 0.3) * (0.75 + 0.25 * Math.sin(t * 4));
  const g = ctx.createRadialGradient(W / 2, H / 2, Math.min(W, H) * 0.35, W / 2, H / 2, Math.max(W, H) * 0.7);
  g.addColorStop(0, 'rgba(160,0,0,0)');
  g.addColorStop(1, `rgba(160,0,0,${a.toFixed(3)})`);
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
}
