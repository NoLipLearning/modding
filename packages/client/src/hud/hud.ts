import { canAid, canClear, canCuff, canSecure, canTakedown, type World } from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, drawBodycamOverlay, drawCaptions, txt, type Caption } from './draw';

const HELP = [
  'W A S D move · Shift sprint · C crouch',
  'Right mouse raise weapon · Left mouse fire',
  '1 pistol · 2 taser · 3 holster · R reload · F light',
  'Q "Show me your hands!"  E "Get on the ground!"',
  'G "Drop the gun!"  T "Step out of the vehicle!"',
  'X take down / hold to cuff · H aid · Enter clear',
  'Arrow keys look · Tab hide help',
];

export type HudState = { captions: readonly Caption[]; showHelp: boolean; paused: boolean };

export function drawPlayHud(ctx: CanvasRenderingContext2D, w: World, s: HudState): void {
  const o = w.officer;
  drawBodycamOverlay(ctx, w.t);
  drawCaptions(ctx, s.captions, w.t);
  let pr = '';
  if (canCuff(w)) pr = o.cuffProg > 0 ? 'Handcuffing…' : 'Hold X to handcuff';
  else if (canSecure(w)) pr = 'X  Secure weapon';
  else if (canTakedown(w)) pr = 'X  Take down';
  if (canAid(w)) pr = (pr ? `${pr}     ` : '') + 'H  Render aid · call EMS';
  if (canClear(w)) pr = (pr ? `${pr}     ` : '') + 'Enter  Clear the scene';
  if (pr) txt(ctx, pr, W / 2, H - 150, 19, '#ffffff', 'center', DISPLAY, '700');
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
      ? `PISTOL  ${reloading ? 'RELOADING' : `${o.ammo} / 15`}  ·  ${o.mags} MAGS`
      : o.weapon === 2
        ? `TASER  ${o.taser ? 'READY' : reloading ? 'RELOADING' : 'EMPTY · R'}`
        : 'HOLSTERED';
  txt(ctx, label, 34, H - 34, 14, 'rgba(255,255,255,.8)');
  if (o.hp < 100 && o.alive) txt(ctx, 'INJURED', 34, H - 56, 14, '#ff8a84');
  if (s.showHelp) {
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(24, 24, 452, HELP.length * 22 + 18);
    HELP.forEach((l, i) =>
      txt(ctx, l, 36, 48 + i * 22, 14, '#e8e8e8', 'left', '"IBM Plex Mono",monospace', '500'),
    );
  }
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
