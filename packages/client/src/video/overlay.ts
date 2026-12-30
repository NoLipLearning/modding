import * as THREE from 'three';
import { callClock } from '@ci/shared';
import { clockStr, feet, speechSeconds, type Freeze, type VideoPlan } from '@ci/director';
import type { Frame, Review, SightTarget } from '@ci/sim';
import { drawFpvHud } from '../hud/fpvHud';
import { W, H, OUT } from '../render/renderer';
import { LENS_K } from '../render/bodycamPass';
import {
  DISPLAY,
  drawBodycamOverlay,
  drawDashcamOverlay,
  drawDogcamOverlay,
  drawSecurityOverlay,
  lowRes,
  drawCaptions,
  drawCameraOff,
  drawStatic,
  txt,
  wrapLines,
  type Caption,
} from '../hud/draw';
import type { CamOffLook } from '../render/camOff';

export type OverlayState = {
  /** The bodycam being switched off by hand at the end of the call. */
  camOff?: CamOffLook;
  /** The bodycam is switched off mid-call (a scene script). */
  dark?: boolean;
  /** And when and where it picks up, if the call skips ahead. */
  later?: string;
  phase: 'intro' | 'dispatch' | 'play' | 'outro';
  /** Seconds into the current phase (drives the dispatch transcript). */
  phaseT: number;
  t: number;
  speed: number;
  paused: boolean;
  /** Seconds of quiet footage just cut out (shown for a moment after the jump). */
  jumped?: number;
  frozen: Freeze | null;
  frozenEl: number;
  bullet?: import('./bulletCam').BulletPose;
  orbit: boolean;
  /** Which camera the picture is from. */
  angle: 'body' | 'dash' | 'sec' | 'dog';
  /** The security camera's tag, on a security shot ("QUIK FUEL"). */
  secTag?: string;
  captions: Caption[];
  /** The footage is the drone's right now. */
  fpv?: NonNullable<Frame['fpv']>;
  plan: VideoPlan;
  /** Orbit label for the suspect ("DRIVER", "SUSPECT"). */
  suspect: string;
  /** Whose bodycam this is, on a co-op recording (else the default unit). */
  unit?: string;
  review: Review;
  recording: boolean;
  camera: THREE.PerspectiveCamera;
  /** Where that part of a suspect is, or null when a wall, a shut door or a car hides it from this camera. */
  spot: (part: SightTarget, si?: number) => THREE.Vector3 | null;
  officerChest: THREE.Vector3;
  faceBlur: boolean;
  /** One line under the title card: call type, place and time. */
  caption: string;
  /** Rendering a share clip: bodycam overlay and captions only, no player chrome. */
  clip?: boolean;
};

export const SEAL_GOLD = '#c9a85a';

/** Said and shown only when the player has opted in to face blur. */
export const FACE_OBSCURED = "The driver's face has been obscured.";

function project(cam: THREE.PerspectiveCamera, p: THREE.Vector3): { x: number; y: number } | null {
  const v = p.clone().project(cam);
  if (v.z > 1) return null;
  return { x: (v.x * 0.5 + 0.5) * W, y: (-v.y * 0.5 + 0.5) * H };
}

/** Inverse of the shader's barrel lens, so circles land on the distorted image. */
function throughLens(pt: { x: number; y: number }, k: number): { x: number; y: number } {
  const a = W / H;
  const x = (pt.x / W - 0.5) * a;
  const y = 0.5 - pt.y / H;
  let dx = x;
  let dy = y;
  for (let i = 0; i < 6; i++) {
    const s = (1 + k * (dx * dx + dy * dy)) / (1 + k * 0.5);
    dx = x / s;
    dy = y / s;
  }
  return { x: (dx / a + 0.5) * W, y: (0.5 - dy) * H };
}

export function drawSeal(ctx: CanvasRenderingContext2D, x: number, y: number, r: number): void {
  ctx.save();
  ctx.translate(x, y);
  ctx.strokeStyle = SEAL_GOLD;
  ctx.fillStyle = '#0d1424';
  ctx.lineWidth = 3;
  ctx.beginPath();
  for (let i = 0; i < 14; i++) {
    const a = (i / 14) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.86 : r;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(0, 0, r * 0.62, 0, 7);
  ctx.stroke();
  ctx.fillStyle = SEAL_GOLD;
  ctx.beginPath();
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 - Math.PI / 2;
    const rr = i % 2 ? r * 0.2 : r * 0.46;
    ctx.lineTo(Math.cos(a) * rr, Math.sin(a) * rr);
  }
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

const drawWatermark = (ctx: CanvasRenderingContext2D) =>
  txt(ctx, 'GAME FOOTAGE — PAID LEAVE PD', 28, 40, 15, 'rgba(255,255,255,.85)');

/** Pixelates the driver's head; true when it actually drew a block over it. */
function pixelateHead(ctx: CanvasRenderingContext2D, s: OverlayState): boolean {
  const head = s.spot('head');
  const pp = head && project(s.camera, head);
  if (!head || !pp) return false;
  const p = throughLens(pp, LENS_K);
  const dist = s.camera.position.distanceTo(head);
  if (dist < 0.3) return false;
  const size = Math.min(
    260,
    Math.max(12, ((0.34 / dist) * (H / 2)) / Math.tan(THREE.MathUtils.degToRad(s.camera.fov / 2))),
  );
  const x0 = Math.round(p.x - size / 2);
  const y0 = Math.round(p.y - size / 2);
  const sz = Math.round(size);
  if (x0 + sz < 0 || y0 + sz < 0 || x0 > W || y0 > H) return false;
  const cx = Math.min(W - 1, Math.max(0, x0));
  const cy = Math.min(H - 1, Math.max(0, y0));
  const cw = Math.min(sz, W - cx);
  const ch = Math.min(sz, H - cy);
  if (cw < 1 || ch < 1) return false;
  // The canvas holds OUT pixels per layout unit, and getImageData counts in canvas pixels.
  const img = ctx.getImageData(
    Math.round(cx * OUT),
    Math.round(cy * OUT),
    Math.max(1, Math.round(cw * OUT)),
    Math.max(1, Math.round(ch * OUT)),
  );
  const iw = img.width;
  const ih = img.height;
  const b = Math.max(4, Math.round(sz / 6));
  for (let by = 0; by < ch; by += b)
    for (let bx = 0; bx < cw; bx += b) {
      const sx = Math.min(iw - 1, Math.round((bx + Math.min(b >> 1, cw - bx - 1)) * OUT));
      const sy = Math.min(ih - 1, Math.round((by + Math.min(b >> 1, ch - by - 1)) * OUT));
      const i = (sy * iw + sx) * 4;
      ctx.fillStyle = `rgb(${img.data[i]},${img.data[i + 1]},${img.data[i + 2]})`;
      ctx.fillRect(cx + bx, cy + by, b, b);
    }
  return true;
}

function titleCard(ctx: CanvasRenderingContext2D, faceBlur: boolean, caption: string): void {
  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, W, H);
  drawSeal(ctx, W / 2, 190, 70);
  txt(ctx, 'PAID LEAVE POLICE DEPARTMENT', W / 2, 315, 34, '#f2f2f2', 'center', DISPLAY, '700');
  txt(ctx, 'CRITICAL INCIDENT BRIEFING', W / 2, 352, 22, SEAL_GOLD, 'center', DISPLAY);
  txt(ctx, caption, W / 2, 400, 18, '#cfd3da', 'center', '"Barlow",sans-serif', '500');
  ctx.strokeStyle = '#ff5a4f';
  ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - 300, 440, 600, faceBlur ? 96 : 64);
  txt(
    ctx,
    'WARNING: THIS VIDEO CONTAINS GRAPHIC CONTENT',
    W / 2,
    478,
    20,
    '#ff7a70',
    'center',
    DISPLAY,
    '700',
  );
  if (faceBlur) txt(ctx, FACE_OBSCURED, W / 2, 510, 16, '#d8d8d8', 'center', '"Barlow",sans-serif', '500');
  txt(
    ctx,
    'Fictional agency. Footage generated from a game session.',
    W / 2,
    H - 120,
    14,
    'rgba(255,255,255,.55)',
    'center',
  );
}

/** Pseudo-random 0..1 that only depends on its inputs, so the waveform replays identically. */
/** What the camera's clock counts from now: a scene can move the time of day on. */
const now = (s: OverlayState) => callClock(s.plan.clockJumps ?? [], s.t, s.plan.clock);
const hash01 = (a: number, b: number) => {
  const x = Math.sin(a * 12.9898 + b * 78.233) * 43758.5453;
  return x - Math.floor(x);
};

/** The dispatch call on black: radio waveform, with the transcript typing on as each line is spoken. */
function dispatchCard(ctx: CanvasRenderingContext2D, s: OverlayState): void {
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, H);
  const lines = s.plan.dispatch?.lines ?? [];
  txt(ctx, 'PAID LEAVE DISPATCH', W / 2, 120, 26, '#f2f2f2', 'center', DISPLAY, '700');
  txt(
    ctx,
    `RADIO TRAFFIC · CH 2 · ${clockStr(0, false, s.plan.clock)}`,
    W / 2,
    150,
    15,
    SEAL_GOLD,
    'center',
    DISPLAY,
  );
  const speaking = lines.some((l) => s.phaseT >= l.at && s.phaseT < l.at + speechSeconds(l.text));
  const bars = 56;
  const bw = 12;
  const gap = 8;
  const x0 = W / 2 - (bars * (bw + gap)) / 2;
  const step = Math.floor(s.phaseT * 14);
  ctx.fillStyle = speaking ? '#ffd34d' : 'rgba(255,211,77,.35)';
  for (let i = 0; i < bars; i++) {
    const env = Math.sin((i / (bars - 1)) * Math.PI) ** 0.7;
    const amp = speaking ? 0.12 + 0.88 * hash01(i, step) : 0.04;
    const h = Math.max(4, 150 * amp * env);
    ctx.fillRect(x0 + i * (bw + gap), 300 - h / 2, bw, h);
  }
  let y = 440;
  for (const l of lines) {
    if (s.phaseT < l.at) break;
    const shown = Math.min(1, (s.phaseT - l.at) / (speechSeconds(l.text) * 0.85));
    const text = l.text.slice(0, Math.ceil(l.text.length * shown));
    txt(ctx, 'DISPATCH', 150, y - 30, 14, SEAL_GOLD, 'left', DISPLAY, '700');
    for (const row of wrapLines(ctx, text, 980, 24)) {
      ctx.font = '500 24px "Barlow",sans-serif';
      ctx.fillStyle = '#e6e8ec';
      ctx.textAlign = 'left';
      ctx.fillText(row, 150, y);
      y += 34;
    }
    y += 40;
  }
}

/** Where on the picture a ring goes, or null when what it is round is out of the frame or behind something. */
export function inPicture(
  s: Pick<OverlayState, 'camera' | 'spot'>,
  part: SightTarget,
  si?: number,
): { at: THREE.Vector3; p: { x: number; y: number } } | null {
  const at = s.spot(part, si);
  const pp = at && project(s.camera, at);
  if (!pp) return null;
  const p = throughLens(pp, LENS_K);
  return p.x < 0 || p.y < 0 || p.x > W || p.y > H ? null : { at, p };
}

/** Department-style rings on the live footage: a white outer and a coloured inner ring, with a label. */
function drawHighlights(ctx: CanvasRenderingContext2D, s: OverlayState): void {
  for (const h of s.plan.highlights) {
    const el = s.t - h.t;
    if (el < 0 || el > h.dur) continue;
    const seen = inPicture(s, h.target, h.si);
    if (!seen) continue;
    const { at: target, p } = seen;
    const grow = 1 + 0.7 * Math.max(0, 1 - el / 0.25);
    const fade = Math.min(1, (h.dur - el) / 0.3);
    const r = Math.min(140, Math.max(26, 120 / s.camera.position.distanceTo(target))) * grow;
    ctx.save();
    ctx.globalAlpha = fade;
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r + 6, 0, 7);
    ctx.stroke();
    ctx.strokeStyle = h.color;
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, 7);
    ctx.stroke();
    const lx = Math.min(W - 40, Math.max(40, p.x));
    const ly = p.y - r - 22 < 150 ? p.y + r + 30 : p.y - r - 22;
    ctx.font = '700 18px "Barlow Condensed",sans-serif';
    const w = ctx.measureText(h.label).width + 20;
    ctx.fillStyle = 'rgba(0,0,0,.65)';
    ctx.fillRect(Math.min(W - w - 8, Math.max(8, lx - w / 2)), ly - 18, w, 28);
    txt(
      ctx,
      h.label,
      Math.min(W - w / 2 - 8, Math.max(w / 2 + 8, lx)),
      ly + 2,
      18,
      h.color,
      'center',
      DISPLAY,
      '700',
    );
    ctx.restore();
  }
}

function summaryCard(ctx: CanvasRenderingContext2D, s: OverlayState): void {
  ctx.fillStyle = '#04060b';
  ctx.fillRect(0, 0, W, H);
  drawSeal(ctx, 120, 120, 46);
  txt(ctx, 'INCIDENT SUMMARY', 190, 112, 34, '#f2f2f2', 'left', DISPLAY, '700');
  txt(ctx, s.review.outcome.toUpperCase(), 190, 142, 18, SEAL_GOLD, 'left', DISPLAY);
  let y = 220;
  // With a press statement the summary takes the left column and the statement the right (plan V4).
  const press = s.plan.press ?? [];
  if (press.length) pressPanel(ctx, press);
  for (const line of s.plan.summary) {
    for (const l of wrapLines(ctx, line, press.length ? 560 : 980, 22)) {
      ctx.font = '500 22px "Barlow",sans-serif';
      ctx.fillStyle = '#e6e8ec';
      ctx.textAlign = 'left';
      ctx.fillText(l, 150, y);
      y += 32;
    }
    y += 10;
  }
  const o = s.plan.shots.filter((x) => x.by === 'officer').length;
  const d = s.plan.shots.filter((x) => x.by === 'driver').length;
  txt(ctx, `ROUNDS FIRED — OFFICER: ${o}   DRIVER: ${d}`, 150, y + 20, 16, '#aab2c0');
  newsClip(ctx, s);
}

/** The department's press statement, typed up on the right of the end card. */
function pressPanel(ctx: CanvasRenderingContext2D, lines: readonly string[]): void {
  const x = 760;
  const w = 380;
  ctx.font = '500 17px "Barlow",sans-serif';
  const wrapped = lines.map((l) => wrapLines(ctx, l, w - 40, 17));
  const h = 86 + wrapped.reduce((n, ls) => n + ls.length * 23 + 10, 0);
  const y = 70;
  ctx.fillStyle = '#f4f1ea';
  ctx.fillRect(x, y, w, h);
  txt(ctx, 'FOR IMMEDIATE RELEASE', x + 20, y + 32, 15, '#8a1c1c', 'left', DISPLAY, '700');
  txt(ctx, 'Paid Leave PD · Office of Public Affairs', x + 20, y + 54, 13, '#4a4a4a', 'left', DISPLAY, '500');
  let ty = y + 84;
  ctx.fillStyle = '#1c1c1c';
  ctx.textAlign = 'left';
  for (const ls of wrapped) {
    for (const l of ls) {
      ctx.font = '500 17px "Barlow",sans-serif';
      ctx.fillStyle = '#1c1c1c';
      ctx.fillText(l, x + 20, ty);
      ty += 23;
    }
    ty += 10;
  }
}

/** The fake local-news clipping along the bottom of the end card. */
function newsClip(ctx: CanvasRenderingContext2D, s: OverlayState): void {
  const n = s.plan.news;
  if (!n) return;
  const x = 150;
  const w = W - 300;
  const head = wrapLines(ctx, n.headline, w - 40, 28);
  const h = 74 + head.length * 32;
  const y = H - h - 70;
  ctx.fillStyle = '#ece6d6';
  ctx.fillRect(x, y, w, h);
  ctx.fillStyle = '#1a1812';
  ctx.fillRect(x + 20, y + 40, w - 40, 2);
  ctx.textAlign = 'left';
  ctx.font = 'italic 700 22px Georgia,serif';
  ctx.fillText(n.paper, x + 20, y + 30);
  ctx.font = '700 26px Georgia,serif';
  head.forEach((l, i) => ctx.fillText(l, x + 20, y + 74 + i * 32));
  ctx.font = 'italic 18px Georgia,serif';
  ctx.fillStyle = '#3d3a30';
  ctx.fillText(n.sub, x + 20, y + 74 + head.length * 32 - 4);
}

function timeline(ctx: CanvasRenderingContext2D, s: OverlayState): void {
  const x0 = 160;
  const x1 = W - 160;
  const y = 110;
  ctx.fillStyle = 'rgba(0,0,0,.55)';
  ctx.fillRect(x0 - 8, y - 12, x1 - x0 + 16, 20);
  ctx.fillStyle = 'rgba(255,255,255,.25)';
  ctx.fillRect(x0, y - 2, x1 - x0, 3);
  const tx = (t: number) => x0 + (x1 - x0) * Math.min(1, Math.max(0, t / Math.max(s.plan.duration, 1)));
  for (const sh of s.plan.shots) {
    ctx.fillStyle = sh.by === 'officer' ? '#ffffff' : '#ff3b30';
    ctx.fillRect(tx(sh.t) - 1.5, y - 9, 3, 16);
  }
  ctx.fillStyle = '#ffd34d';
  ctx.fillRect(tx(s.t) - 2, y - 11, 4, 20);
  txt(ctx, 'SHOTS', x0 - 14, y + 5, 12, '#ddd', 'right');
}

/** Draws the overlay; returns whether a face was pixelated this frame. */
export function drawVideoOverlay(ctx: CanvasRenderingContext2D, s: OverlayState): boolean {
  let blurred = false;
  if (s.phase === 'intro') titleCard(ctx, s.faceBlur, s.caption);
  else if (s.phase === 'dispatch') dispatchCard(ctx, s);
  else if (s.phase === 'outro') summaryCard(ctx, s);
  else {
    if (s.fpv) {
      if (s.faceBlur) blurred = pixelateHead(ctx, s);
      drawFpvHud(ctx, s.fpv, s.t, false);
    } else if (!s.orbit && s.angle === 'dash') {
      lowRes(ctx);
      if (s.faceBlur) blurred = pixelateHead(ctx, s);
      drawDashcamOverlay(ctx, s.t, now(s));
    } else if (!s.orbit && s.angle === 'sec') {
      lowRes(ctx);
      if (s.faceBlur) blurred = pixelateHead(ctx, s);
      drawSecurityOverlay(ctx, s.t, now(s), s.secTag ?? 'CAM 2');
    } else if (!s.orbit && s.angle === 'dog') {
      if (s.faceBlur) blurred = pixelateHead(ctx, s);
      drawDogcamOverlay(ctx, s.t, now(s));
    } else if (!s.orbit) {
      if (s.faceBlur) blurred = pixelateHead(ctx, s);
      if (s.camOff?.glitch) drawStatic(ctx);
      else if (s.dark) drawCameraOff(ctx, s.later);
      else if (!s.camOff?.black) drawBodycamOverlay(ctx, s.t, now(s), s.unit, s.camOff?.rec ?? true);
    }
    drawCaptions(ctx, s.captions, s.t, H - 90);
    const f = s.frozen;
    if (!f && !s.orbit && !s.camOff?.black && !s.dark) drawHighlights(ctx, s);
    if (f && !s.orbit) {
      txt(ctx, '■ FREEZE FRAME', 28, 70, 15, '#ffd34d');
      const seen = f.target && inPicture(s, f.target, f.si);
      if (seen) {
        const { at: target, p } = seen;
        const r =
          Math.min(140, Math.max(26, 120 / s.camera.position.distanceTo(target))) *
          (1 + 0.06 * Math.sin(s.frozenEl * 6));
        ctx.strokeStyle = f.color;
        ctx.lineWidth = 4;
        ctx.beginPath();
        ctx.arc(p.x, p.y, r, 0, 7);
        ctx.stroke();
        txt(ctx, f.label, p.x, p.y - r - 14, 20, f.color, 'center', DISPLAY, '700');
      } else txt(ctx, f.label, W / 2, 160, 26, f.color, 'center', DISPLAY, '700');
    }
    if (s.bullet) {
      const b = s.bullet;
      const label = b.flight === 1 ? 'IMPACT' : b.pellet ? 'PRIMARY PELLET' : 'BULLET CAM';
      txt(
        ctx,
        label + '   /   ' + feet(b.distance) + ' FT',
        W / 2,
        83,
        22,
        '#ffd575',
        'center',
        DISPLAY,
        '700',
      );
    } else if (s.orbit && f?.orbit) {
      txt(ctx, f.label, W / 2, 64, 20, '#9fd0ff', 'center', DISPLAY, '700');
      const shot = f.orbit.shot;
      // A miss has no recorded endpoint. Never substitute a line to the driver's chest.
      if (shot?.hit && 'p' in shot.hit) {
        const start = new THREE.Vector3().copy(shot.from);
        const end = new THREE.Vector3().copy(shot.hit.p);
        const distance = start.distanceTo(end);
        // Eye-level hitscan: clip the portion inside the officer's head and hands.
        const skip = Math.min(0.45, 1.1 / Math.max(0.01, distance));
        const u = Math.min(1, Math.max(0, (s.frozenEl - 1.95) / 1.25));
        const a = project(s.camera, start.clone().lerp(end, skip));
        const b = project(s.camera, start.clone().lerp(end, skip + (1 - skip) * u));
        if (a && b && u > 0 && distance > 0.01) {
          ctx.save();
          ctx.strokeStyle = '#ffca55';
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(a.x, a.y);
          ctx.lineTo(b.x, b.y);
          ctx.stroke();
          ctx.beginPath();
          ctx.arc(b.x, b.y, u === 1 ? 11 : 4, 0, 2 * Math.PI);
          ctx.stroke();
          ctx.restore();
          if (u === 1)
            txt(
              ctx,
              (shot.gun === 'shotgun' ? 'PRIMARY PELLET' : 'SHOT PATH') + '  /  ' + feet(distance) + ' FT',
              W / 2,
              132,
              19,
              '#ffca55',
              'center',
              DISPLAY,
              '700',
            );
        }
      }
    }
    if (!f && s.speed > 1 && !s.paused) txt(ctx, `▶▶ ${s.speed}×`, 28, 70, 16, '#ffffff');
    if (!f && s.speed < 1 && !s.paused) txt(ctx, `◀ SLOW MOTION ${s.speed}×`, 28, 70, 16, '#ffd34d');
    if (s.paused) txt(ctx, '❚❚ PAUSED', 28, 70, 16, '#ffffff');
    if (s.jumped && !f) {
      const m = Math.floor(s.jumped / 60);
      const sec = Math.round(s.jumped % 60);
      txt(
        ctx,
        `▶▶ ${m}:${String(sec).padStart(2, '0')} LATER`,
        28,
        96,
        16,
        '#ffffff',
        'left',
        DISPLAY,
        '700',
      );
    }
    if (!s.clip) timeline(ctx, s);
    // The bodycam, dash and other cameras print the time themselves (it used to sit on top of their REC).
    if (!s.clip && (s.orbit || s.dark || s.camOff?.black))
      txt(ctx, clockStr(s.t, false, now(s)), W - 34, 120, 13, 'rgba(255,255,255,.6)', 'right');
  }
  drawWatermark(ctx);
  if (s.recording) txt(ctx, '● REC', W - 34, H - 34, 16, '#ff5a4f', 'right');
  return blurred;
}
