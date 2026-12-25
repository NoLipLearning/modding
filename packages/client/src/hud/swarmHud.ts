import { clearView, droneName, SWARM_STRIDE, type Frame, type World } from '@ci/sim';
import { LENS_K } from '../render/bodycamPass';
import { H, W } from '../render/renderer';
import type { Project } from './outline';

/**
 * The data center's display. For the first wave a free trial of somebody's tracking software finds the drones one
 * by one, with green triangles and a lot of numbers, and then it runs out. After that there is only how much of
 * the building is left, how many are still coming, and an arrow at whatever is about to dive.
 */
export type SwarmMark = {
  id: number;
  kind: number;
  x: number;
  y: number;
  dist: number;
  speed: number;
  /** About to dive, or diving. */
  hot?: true;
  /** Not in the picture: which way to turn (radians, 0 is right). */
  edge?: number;
};
export type SwarmHud = {
  t: number;
  phase: NonNullable<Frame['swarm']>['phase'];
  at: number;
  n: number;
  of: number;
  left: number;
  hp: number;
  marks: readonly SwarmMark[];
};
const MONO = '"Share Tech Mono","Consolas",monospace';
const GREEN = '#39ff6a';
/** The first one is found this long into the wave, and one more every `EACH` (s). */
const FIRST = 1;
const EACH = 0.42;

/**
 * Where the lens really puts a point: the bodycam bends the picture (`barrel` in bodycamPass.ts), and a triangle
 * that is meant to sit on a dot in the sky has to be bent the same way.
 */
function bent(p: { x: number; y: number }, fx: number): { x: number; y: number } {
  const k = LENS_K * fx;
  const a = W / H;
  const [qx, qy] = [(p.x / W - 0.5) * a, p.y / H - 0.5];
  let [x, y] = [qx, qy];
  for (let i = 0; i < 5; i++) {
    const m = (1 + k * 0.5) / (1 + k * (x * x + y * y));
    [x, y] = [qx * m, qy * m];
  }
  return { x: (x / a + 0.5) * W, y: (y + 0.5) * H };
}

/** What can be seen from the camera right now, and which way the diving ones are. Nothing through walls. */
export function swarmHud(
  w: World,
  f: Frame,
  cam: { position: { x: number; y: number; z: number } },
  yaw: number,
  project: Project,
  fx: number,
): SwarmHud | undefined {
  const k = f.swarm;
  if (!k || k.phase === 'open') return undefined;
  const marks: SwarmMark[] = [];
  const eye = cam.position;
  for (let i = 0; i < k.list.length; i += SWARM_STRIDE) {
    const [id, kind, x, y, z, vx, vy, vz, st] = k.list.slice(i, i + 9) as [
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
      number,
    ];
    if (st >= 6) continue;
    const hot = st === 3 || st === 4 || kind === 3;
    if (k.n > 1 && !hot) continue;
    if (!clearView(w, eye, { x, y, z })) continue;
    const [dx, dz] = [x - eye.x, z - eye.z];
    const ahead = -dx * Math.sin(yaw) - dz * Math.cos(yaw);
    const right = dx * Math.cos(yaw) - dz * Math.sin(yaw);
    const flat = ahead > 0.5 ? project({ x, y, z }) : null;
    const at = flat && bent(flat, fx);
    const inside = at && at.x > 30 && at.x < W - 30 && at.y > 20 && at.y < H - 20;
    marks.push({
      id,
      kind,
      dist: Math.hypot(dx, y - eye.y, dz),
      speed: Math.hypot(vx, vy, vz),
      ...(hot ? { hot: true as const } : {}),
      ...(inside ? { x: at.x, y: at.y } : { x: 0, y: 0, edge: Math.atan2(-ahead, right) }),
    });
  }
  return { t: f.t, phase: k.phase, at: k.at, n: k.n, of: k.of, left: k.left, hp: k.hp, marks };
}

function ink(
  ctx: CanvasRenderingContext2D,
  s: string,
  x: number,
  y: number,
  px: number,
  color: string,
  align: CanvasTextAlign = 'left',
) {
  ctx.font = `700 ${px}px ${MONO}`;
  ctx.textAlign = align;
  ctx.lineJoin = 'round';
  ctx.lineWidth = Math.max(3, px / 5);
  ctx.strokeStyle = 'rgba(0,0,0,.75)';
  ctx.strokeText(s, x, y);
  ctx.fillStyle = color;
  ctx.fillText(s, x, y);
}
function tri(ctx: CanvasRenderingContext2D, x: number, y: number, r: number, turn: number): void {
  ctx.beginPath();
  for (let i = 0; i < 3; i++) {
    const a = turn + Math.PI / 2 + (i * Math.PI * 2) / 3;
    ctx[i ? 'lineTo' : 'moveTo'](x + Math.cos(a) * r, y + Math.sin(a) * r);
  }
  ctx.closePath();
}
const ease = (k: number) => 1 - (1 - Math.max(0, Math.min(1, k))) ** 3;

function trial(ctx: CanvasRenderingContext2D, s: SwarmHud): void {
  const t = s.t - s.at;
  const on = ease((t - 0.25) / 0.4);
  if (on <= 0) return;
  ctx.save();
  ctx.globalAlpha = on;
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2.5;
  // The frame snaps in from outside the picture.
  const [mx, my] = [150 - (1 - on) * 200, 118 - (1 - on) * 200];
  for (const [x, y, sx, sy] of [
    [mx, my, 1, 1],
    [W - mx, my, -1, 1],
    [mx, H - my, 1, -1],
    [W - mx, H - my, -1, -1],
  ] as const) {
    ctx.beginPath();
    ctx.moveTo(x + sx * 54, y);
    ctx.lineTo(x, y);
    ctx.lineTo(x, y + sy * 54);
    ctx.stroke();
  }
  // One quick pass of a scan line, again and again until everything has been found.
  if (t < 5) {
    const y = my + ((t * 1.3) % 1) * (H - 2 * my);
    ctx.globalAlpha = 0.35 * on;
    ctx.fillStyle = GREEN;
    ctx.fillRect(mx, y, W - 2 * mx, 2);
    ctx.globalAlpha = 0.08 * on;
    ctx.fillRect(mx, y - 40, W - 2 * mx, 40);
    ctx.globalAlpha = on;
  }
  // Two rings of ticks turning against each other round the middle.
  for (const [r, n, dir] of [
    [92, 24, 1],
    [106, 12, -1],
  ] as const)
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + s.t * dir * 0.9;
      ctx.globalAlpha = 0.3 * on;
      ctx.beginPath();
      ctx.moveTo(W / 2 + Math.cos(a) * r, H / 2 + Math.sin(a) * r);
      ctx.lineTo(W / 2 + Math.cos(a) * (r + 7), H / 2 + Math.sin(a) * (r + 7));
      ctx.stroke();
    }
  ctx.globalAlpha = on;
  ink(ctx, 'SKYWARDEN PRO', mx + 14, H - my - 34, 20, GREEN);
  ink(ctx, `FREE TRIAL  ${s.left} LEFT`, mx + 14, H - my - 12, 16, GREEN);
  let row = 0;
  const found = Math.min(8, s.marks.filter((m) => t > FIRST + m.id * EACH).length);
  if (found) {
    ctx.fillStyle = 'rgba(4,20,9,.62)';
    ctx.fillRect(W - mx - 182, 240, 180, found * 23 + 12);
  }
  for (const m of s.marks) {
    const k = ease((t - FIRST - m.id * EACH) / 0.38);
    if (k <= 0) continue;
    // Its line in the list, with the numbers running.
    const y = 262 + row++ * 23;
    if (row <= 8) {
      const roll = k < 1 ? Math.floor(Math.abs(Math.sin(s.t * 91 + m.id)) * 999) : Math.round(m.dist);
      ink(
        ctx,
        `${m.hot ? '!' : ' '}T${String(m.id + 1).padStart(2, '0')} ${String(roll).padStart(3, '0')}m ${String(Math.round(m.speed * 2.24)).padStart(2, '0')}mph`,
        W - mx - 10,
        y,
        16,
        m.hot ? '#ffef5a' : GREEN,
        'right',
      );
    }
    if (m.edge !== undefined) continue;
    const size = Math.max(20, Math.min(62, 640 / m.dist));
    // It comes down on the target from much bigger, turning, and settles point up.
    const r = size + (1 - k) * 190;
    ctx.globalAlpha = on * (0.35 + 0.65 * k);
    ctx.strokeStyle = m.hot ? '#ffef5a' : GREEN;
    ctx.lineWidth = 3;
    tri(ctx, m.x, m.y, r, Math.PI + (1 - k) * 2.6);
    ctx.stroke();
    if (k >= 1) {
      ctx.globalAlpha = on * 0.13;
      ctx.fillStyle = GREEN;
      ctx.fill();
      ctx.globalAlpha = on;
      ink(ctx, `${Math.round(m.dist)}`, m.x, m.y + size * 0.5 + 20, 15, m.hot ? '#ffef5a' : GREEN, 'center');
    }
  }
  ctx.restore();
}

/** It has run out: the picture tears, and it asks for a card. */
function ended(ctx: CanvasRenderingContext2D, since: number): void {
  if (since > 3) return;
  const out = Math.min(1, (3 - since) / 0.25);
  const shake = since < 0.35 ? Math.sin(since * 170) * 16 : 0;
  ctx.save();
  ctx.globalAlpha = out;
  ctx.fillStyle = 'rgba(6,22,10,.82)';
  ctx.fillRect(W / 2 - 235 + shake, 232, 470, 92);
  ctx.strokeStyle = GREEN;
  ctx.lineWidth = 2;
  ctx.strokeRect(W / 2 - 235 + shake, 232, 470, 92);
  ink(ctx, 'YOUR FREE TRIAL HAS ENDED', W / 2 + shake, 272, 28, GREEN, 'center');
  ink(ctx, 'Upgrade to keep seeing drones', W / 2 - shake, 304, 18, '#d8ffe2', 'center');
  ctx.restore();
}

function status(ctx: CanvasRenderingContext2D, s: SwarmHud): void {
  const [w, x, y] = [380, W / 2 - 190, 118];
  const low = s.hp <= 30;
  const color = low ? '#ff5a4a' : s.hp <= 60 ? '#ffc83a' : '#e8f4ff';
  ctx.fillStyle = 'rgba(0,0,0,.5)';
  ctx.fillRect(x - 4, y, w + 8, 14);
  ctx.fillStyle = color;
  if (!low || Math.sin(s.t * 9) > -0.4) ctx.fillRect(x, y + 4, (w * s.hp) / 100, 6);
  ink(ctx, `UPTIME ${s.hp}%`, x, y + 34, 18, color);
  ink(
    ctx,
    s.phase === 'wave' ? `WAVE ${s.n}/${s.of}   ${s.left} LEFT` : s.phase === 'break' ? 'STAND BY' : '',
    x + w,
    y + 34,
    18,
    '#e8f4ff',
    'right',
  );
}

export function drawSwarmHud(ctx: CanvasRenderingContext2D, s: SwarmHud): void {
  ctx.save();
  ctx.textBaseline = 'alphabetic';
  if (s.phase === 'wave' && s.n === 1) trial(ctx, s);
  if (s.phase === 'break' && s.n === 1) ended(ctx, s.t - s.at);
  if (s.n > 0 && s.phase !== 'done' && s.phase !== 'down' && !(s.n === 1 && s.phase === 'wave'))
    status(ctx, s);
  for (const m of s.marks) {
    if (!m.hot) continue;
    const blink = Math.sin(s.t * 26) > -0.3;
    if (m.edge !== undefined) {
      // Behind you, or off to a side: which way to turn.
      if (!blink) continue;
      const [cx, cy] = [W / 2 + Math.cos(m.edge) * 330, H / 2 + Math.sin(m.edge) * 215];
      ctx.fillStyle = '#ff4a3a';
      ctx.strokeStyle = 'rgba(0,0,0,.7)';
      ctx.lineWidth = 3;
      tri(ctx, cx, cy, 20, m.edge - Math.PI / 2);
      ctx.stroke();
      ctx.fill();
    } else if (s.n > 1 && blink) {
      const r = Math.max(14, Math.min(60, 420 / m.dist));
      ctx.strokeStyle = '#ff4a3a';
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.arc(m.x, m.y, r, 0, Math.PI * 2);
      ctx.stroke();
      if (m.kind === 3) ink(ctx, droneName(3), m.x, m.y - r - 6, 14, '#ff8a7a', 'center');
    }
  }
  ctx.restore();
}
