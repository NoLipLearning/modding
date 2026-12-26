import { FPV_BATTERY_S, FPV_OPEN_SKIP, FPV_PRICE, FPV_SKIP_AFTER, type Frame } from '@ci/sim';
import { H, W } from '../render/renderer';

type Fpv = NonNullable<Frame['fpv']>;
const MONO = '"Share Tech Mono","Consolas",monospace';

/** White letters with a hard black edge, as the chip on a real one burns them into the picture. */
function osd(
  ctx: CanvasRenderingContext2D,
  text: string,
  x: number,
  y: number,
  px = 24,
  align: CanvasTextAlign = 'left',
  ink = '#fff',
): void {
  // prettier-ignore
  ctx.font = `700 ${px}px ${MONO}`;
  ctx.textAlign = align;
  ctx.lineWidth = px / 5;
  ctx.lineJoin = 'round';
  ctx.strokeStyle = 'rgba(0,0,0,.85)';
  ctx.strokeText(text, x, y);
  ctx.fillStyle = ink;
  ctx.fillText(text, x, y);
}
const hash = (n: number) => {
  const v = Math.sin(n * 127.1) * 43758.5453;
  return v - Math.floor(v);
};

/** Analog video breaking up: bars that slide sideways and specks. `amt` 0 to 1. */
function snow(ctx: CanvasRenderingContext2D, t: number, amt: number): void {
  if (amt < 0.02) return;
  const seed = Math.floor(t * 24);
  const canvas = ctx.canvas;
  // Weak signal tears single lines; none at all is a grey storm.
  for (let i = 0; i < amt * 34; i++) {
    const y = hash(seed + i * 3.1) * H;
    const h = 1 + hash(seed + i * 5.7) * (4 + amt * 16);
    const v = Math.floor(120 + hash(seed + i) * 135);
    ctx.fillStyle = `rgba(${v},${v},${v},${0.12 + amt * 0.4 * hash(i + seed * 2)})`;
    ctx.fillRect(0, y, canvas.width, h);
  }
  for (let i = 0; i < amt * 700; i++) {
    const v = hash(seed * 1.3 + i) > 0.5 ? 255 : 20;
    ctx.fillStyle = `rgba(${v},${v},${v},${0.25 + amt * 0.45})`;
    ctx.fillRect(hash(seed + i * 1.7) * W, hash(seed + i * 2.9) * H, 3 + hash(i) * 14, 2);
  }
}

/**
 * What the pilot sees over the picture: battery, height, speed, a level line, how long he has been up, nets,
 * points, and what the department has spent. `play`: it is live, so the keys are explained too.
 */
export function drawFpvHud(
  ctx: CanvasRenderingContext2D,
  f: Fpv,
  t: number,
  play: boolean,
  help?: FpvHelp,
): void {
  if (f.phase === 'open') return drawOpening(ctx, t - f.at, help);
  ctx.save();
  // Goggles: dark round corners.
  const g = ctx.createRadialGradient(W / 2, H / 2, H * 0.52, W / 2, H / 2, H * 1.02);
  g.addColorStop(0, 'rgba(0,0,0,0)');
  g.addColorStop(1, 'rgba(0,0,0,.72)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, W, H);
  snow(ctx, t, f.dead ? 1 : f.snow);
  const auto = f.phase === 'tour';
  const left = Math.ceil(f.battery * FPV_BATTERY_S);
  const low = f.battery < 0.2 && !auto;
  // The video has the department's name in that corner already.
  if (play) osd(ctx, 'PAID LEAVE PD AIR UNIT', 48, 58, 22);
  osd(ctx, auto ? 'AUTOPILOT' : f.phase === 'fly' ? 'MANUAL' : f.battery > 0 ? 'HOLDING' : 'LANDED, SORT OF', 48, 86, 22, 'left', auto ? '#ffd23f' : '#fff'); // prettier-ignore
  osd(ctx, `SPENT TODAY $${((f.lost + 1) * FPV_PRICE).toLocaleString('en-US')}`, W - 48, 58, 22, 'right');
  osd(ctx, `DRONES LOST ${f.lost}`, W - 48, 86, 22, 'right', f.lost ? '#ff7a5c' : '#fff');
  if (f.dead) {
    osd(ctx, 'NO SIGNAL', W / 2, H / 2, 54, 'center');
    ctx.restore();
    return;
  }
  // The level line, tilting against the picture, and the cross in the middle.
  ctx.save();
  ctx.translate(W / 2, H / 2);
  for (const [w, ink] of [
    [5, 'rgba(0,0,0,.6)'],
    [2, '#fff'],
  ] as const) {
    // prettier-ignore
    ctx.strokeStyle = ink;
    ctx.lineWidth = w;
    ctx.beginPath();
    ctx.moveTo(-9, 0);
    ctx.lineTo(9, 0);
    ctx.moveTo(0, -9);
    ctx.lineTo(0, 9);
    ctx.stroke();
    ctx.save();
    ctx.rotate(f.roll);
    ctx.beginPath();
    for (const s of [-1, 1]) {
      ctx.moveTo(s * 70, 0);
      ctx.lineTo(s * 150, 0);
      ctx.lineTo(s * 150, 10);
    }
    ctx.stroke();
    ctx.restore();
  }
  ctx.restore();
  const low1 = H - 64;
  osd(ctx, `BATTERY ${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`, 48, low1 - 30, 26, 'left', low ? '#ff5a48' : '#fff'); // prettier-ignore
  ctx.fillStyle = 'rgba(0,0,0,.6)';
  ctx.fillRect(46, low1 - 18, 168, 18);
  ctx.fillStyle = low ? '#ff5a48' : '#e8f4e4';
  ctx.fillRect(49, low1 - 15, 162 * f.battery, 12);
  if (low && Math.floor(t * 3) % 2) osd(ctx, 'HURRY UP', 230, low1 - 2, 22, 'left', '#ff5a48');
  osd(ctx, `ALT ${f.pos.y.toFixed(1)}M`, W - 48, low1 - 30, 24, 'right');
  osd(ctx, `${Math.round(f.speed * 2.237)} MPH`, W - 48, low1, 24, 'right');
  if (!auto) {
    osd(ctx, `${f.score} PTS`, W - 48, 118, 28, 'right', '#ffd23f');
    // Not over the first "your turn".
    const clear = t - f.at > 2;
    if (f.phase === 'fly' && play)
      for (const m of help?.mates ?? []) osd(ctx, m.name, m.x, m.y, 16, 'center', '#9fd4ff');
    if (f.phase === 'fly' && play)
      for (const m of help?.marks ?? []) if (clear || m.edge) mark(ctx, m, f.full, t);
    if (f.phase === 'fly') goal(ctx, f, play ? nextStep(f, t, help) : '', justNow(f, t));
    if (f.phase === 'fly') {
      // Nets loaded, drawn as little squares of mesh.
      for (let i = 0; i < 4; i++) {
        const x = 48 + i * 42;
        const y = low1 - 104;
        ctx.globalAlpha = i < f.ammo ? 1 : 0.25;
        for (const [w, ink] of [
          [5, 'rgba(0,0,0,.7)'],
          [2, '#fff'],
        ] as const) {
          // prettier-ignore
          ctx.strokeStyle = ink;
          ctx.lineWidth = w;
          ctx.beginPath();
          for (let k = 0; k <= 3; k++) {
            ctx.moveTo(x + k * 10, y);
            ctx.lineTo(x + k * 10, y + 30);
            ctx.moveTo(x, y + k * 10);
            ctx.lineTo(x + 30, y + k * 10);
          }
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 1;
      const load = f.every - (f.swipes % f.every);
      const nets = f.ammo
        ? 'NETS: LEFT CLICK'
        : `NEXT NET IN ${load} CLOSE ${load === 1 ? 'PASS' : 'PASSES'}`;
      if (play) osd(ctx, nets, 48, low1 - 118, 18, 'left', '#ffd23f');
    }
    if (f.phase === 'fall') result(ctx, f, t - f.at, play);
  }
  if (play && auto) {
    goal(ctx, f, 'WATCH HOW IT IS DONE. YOU FLY NEXT.');
    if (t - f.at > FPV_SKIP_AFTER + 0.5)
      osd(ctx, 'CLICK TO TAKE OVER NOW', W / 2, H - 150, 20, 'center', '#ffd23f');
  }
  ctx.restore();
}

type Fresh = { text: string; ink: string; items: number; age: number };
/** What just happened: a close pass or a net that landed, for a second and a half. */
function justNow(f: Fpv, t: number): Fresh | undefined {
  const net = Math.max(-9, ...(f.netted ?? []).map((n) => n.at));
  if (t - net < 1.6) {
    const text = f.netted!.length > 1 ? 'NETTED BOTH OF THEM!' : 'NETTED!  +250';
    return { text, ink: '#8fe3ff', items: 0, age: t - net };
  }
  const age = f.close ? t - f.close.at : 9;
  if (!f.close || age >= 1.4) return undefined;
  const { d, both, items } = f.close;
  const word = both ? 'BOTH OF THEM' : d < 0.6 ? 'WAY TOO CLOSE' : d < 1.1 ? 'TOO CLOSE' : 'CLOSE';
  const streak = f.combo > 1 ? `  X${Math.min(5, f.combo)}` : '';
  const fell = items ? `:  ${items} ${items === 1 ? 'THING' : 'THINGS'} DROPPED` : '';
  return { text: `${word}${streak}${fell}`, ink: '#9dff8a', items: items ?? 0, age };
}

/** What the player is after, always in the same place: the task, how far along it is, and the next thing to do. */
function goal(ctx: CanvasRenderingContext2D, f: Fpv, next: string, now?: Fresh): void {
  const all = f.full * 2;
  const out = all - f.left;
  const [w, x, y] = [600, W / 2 - 300, 114];
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(x - 14, y - 2, w + 28, next || now ? 112 : 80);
  osd(ctx, 'GOAL: MAKE THEM DROP WHAT THEY STOLE', W / 2, y + 26, 26, 'center');
  const step = w / all;
  for (let i = 0; i < all; i++) {
    // What fell out just now flashes white.
    const fresh = now && i < out && i >= out - now.items && now.age < 0.5;
    ctx.fillStyle = fresh ? '#fff' : i < out ? '#9dff8a' : 'rgba(255,255,255,.22)';
    ctx.fillRect(x + i * step + 2, y + 38, step - 4, 14);
  }
  osd(ctx, `${out} OF ${all} DROPPED`, x, y + 74, 18, 'left', '#9dff8a');
  osd(ctx, 'OR NET THEM BOTH', x + w, y + 74, 18, 'right', '#8fe3ff');
  // How the last pass went takes the place of the next step for a moment: never over the two of them.
  if (now) osd(ctx, now.text, W / 2, y + 103, 25 + 7 * Math.max(0, 1 - now.age * 6), 'center', now.ink);
  else if (next) osd(ctx, next, W / 2, y + 101, 20, 'center', '#ffd23f');
}

/** One thing to do next, for whoever has never flown it. */
export function nextStep(f: Fpv, t: number, help?: FpvHelp): string {
  if (f.dead || !help) return '';
  const [seen, up] = [help.marks, help.up];
  const netted = f.netted?.[0]?.si;
  if (netted !== undefined) {
    const other = help.names[1 - netted] ?? 'THE OTHER ONE';
    // Still running: it is off again in a few seconds.
    if (f.netted![0]!.up) return f.ammo ? `QUICK! NET ${other} TOO!` : 'SAVE UP TWO NETS TO CATCH THEM BOTH.';
    return f.ammo
      ? `${help.names[netted]} IS STUCK. NOW NET ${other}!`
      : `${help.names[netted]} IS STUCK. FLY CLOSE PAST ${other} TO LOAD A NET.`;
  }
  if (f.apart && t % 8 < 4) return 'THEY SPLIT UP. TAKE ONE EACH.';
  if (!seen.length) return `CAN'T SEE THEM? ${up} TO GO UP AND LOOK OVER THE CARS.`;
  if (seen.every((m) => m.edge)) return 'TURN WITH THE MOUSE. THE ARROW IS WHERE THEY ARE.';
  const near = Math.min(...seen.map((m) => m.dist));
  if (!f.swipes) {
    if (near > 9) return `POINT AT THEM WITH THE MOUSE AND HOLD ${help.go}`;
    return f.speed < 5.5
      ? 'TOO SLOW. HOLD SHIFT AND SHOOT PAST THEIR HEADS.'
      : 'RIGHT OVER THEIR HEADS, CLOSE!';
  }
  if (f.ammo && !f.caught && f.swipes > 1 && t % 15 < 6) return 'YOU HAVE A NET. AIM AT THEM AND LEFT CLICK.';
  if (near > 16) return 'GET BACK IN CLOSE. HOLD SHIFT TO GO FASTER.';
  return t % 12 < 6
    ? 'FLY FAST AND CLOSE. EVERY PASS SHAKES THINGS OUT.'
    : 'CLOSER IS BETTER: TWO THINGS INSTEAD OF ONE.';
}

/** Somebody the drone can see: who it is and what they still carry, or an arrow when they are out of the picture. */
export type FpvMark = {
  name: string;
  bag: number;
  x: number;
  y: number;
  /** Which way to turn: they are not in the picture. */
  edge?: -1 | 1;
  dist: number;
  netted?: boolean;
};
/** Another officer's drone in the picture. */
export type FpvMate = { name: string; x: number; y: number };
/** What the help on screen needs to know that is not in the picture itself. */
export type FpvHelp = {
  marks: readonly FpvMark[];
  mates?: readonly FpvMate[];
  names: readonly [string, string];
  /** The keys: up, and forward. */
  up: string;
  go: string;
  title?: string;
  sub?: string;
};

function mark(ctx: CanvasRenderingContext2D, m: FpvMark, full: number, t: number): void {
  const ink = m.netted ? '#8fe3ff' : '#fff';
  if (m.edge) {
    const x = W / 2 + m.edge * (W / 2 - 60) + m.edge * 6 * Math.sin(t * 7);
    ctx.beginPath();
    ctx.moveTo(x + m.edge * 26, m.y);
    ctx.lineTo(x, m.y - 20);
    ctx.lineTo(x, m.y + 20);
    ctx.closePath();
    ctx.lineWidth = 6;
    ctx.strokeStyle = 'rgba(0,0,0,.8)';
    ctx.stroke();
    ctx.fillStyle = '#ffd23f';
    ctx.fill();
    osd(ctx, m.name, x - m.edge * 12, m.y + 7, 20, m.edge > 0 ? 'right' : 'left', '#ffd23f');
    return;
  }
  // Smaller further off, but never too small to read.
  const px = Math.max(15, Math.min(24, 150 / Math.max(m.dist, 1)));
  const cell = px * 0.42;
  const w = full * cell;
  osd(ctx, m.netted ? `${m.name}: NETTED` : m.name, m.x, m.y - cell - 5, px, 'center', ink);
  ctx.fillStyle = 'rgba(0,0,0,.65)';
  ctx.fillRect(m.x - w / 2 - 2, m.y - cell - 1, w + 4, cell + 2);
  for (let i = 0; i < m.bag; i++) {
    ctx.fillStyle = '#ffd23f';
    ctx.fillRect(m.x - w / 2 + i * cell + 1, m.y - cell + 1, cell - 2, cell - 2);
  }
}

/** How it went, and what to do now. */
function result(ctx: CanvasRenderingContext2D, f: Fpv, since: number, play: boolean): void {
  const all = f.full * 2;
  const [head, ink] =
    f.why === 'netted'
      ? ['GOT THEM BOTH', '#8fe3ff']
      : f.why === 'dropped'
        ? ['THEY DROPPED EVERYTHING', '#9dff8a']
        : ['BATTERY DEAD', '#ff7a5c'];
  ctx.globalAlpha = Math.min(1, since * 3);
  osd(ctx, head, W / 2, 158, 52, 'center', ink);
  const row = `${all - f.left} OF ${all} THINGS DROPPED    BEST STREAK X${f.best}    NETTED ${f.caught}`;
  osd(ctx, row, W / 2, 196, 22, 'center');
  if (play && since > 1.6)
    osd(ctx, 'GOGGLES OFF. NOW GO AND TALK TO THEM.', W / 2, 230, 22, 'center', '#ffd23f');
  ctx.globalAlpha = 1;
}

/** Before the flight: black bars like a film, and what the call is. */
function drawOpening(ctx: CanvasRenderingContext2D, s: number, help?: FpvHelp): void {
  ctx.save();
  // The top one is deep enough for the radio's words.
  const k = Math.min(1, s * 2.5);
  const bar = 62 * k;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, W, 92 * k);
  ctx.fillRect(0, H - bar, W, bar);
  if (help?.title) {
    ctx.globalAlpha = Math.min(1, Math.max(0, (s - 0.4) * 3), Math.max(0, (8 - s) * 2));
    ctx.fillStyle = 'rgba(0,0,0,.55)';
    ctx.fillRect(44, 104, 446, 176);
    osd(ctx, help.title, 60, 170, 62, 'left', '#ffd23f');
    (help.sub ?? '').split('. ').forEach((l, i) => osd(ctx, l.replace(/\.$/, ''), 62, 208 + i * 30, 23));
    ctx.globalAlpha = 1;
  }
  if (help && s > FPV_OPEN_SKIP) osd(ctx, 'CLICK TO SKIP', W - 112, H - 24, 18, 'right', '#c9ced6');
  // The goggles come on: the picture tears, and the next thing you see is what the drone sees.
  snow(ctx, s, Math.max(0, (s - 11.9) * 2));
  ctx.restore();
}

/** How long the keys stay up: long enough to read while flying. */
const KEYS_S = 24;
/** The keys, for the first seconds of the player's own flight. `since`: seconds since they got it. */
export function drawFpvKeys(ctx: CanvasRenderingContext2D, since: number, move: string, up: string): void {
  if (since < 0 || since > KEYS_S) return;
  ctx.save();
  ctx.globalAlpha = Math.min(1, since * 3, (KEYS_S - since) * 1.5);
  if (since < 2) osd(ctx, 'YOUR TURN', W / 2, 296, 60, 'center', '#ffd23f');
  const rows = [
    ['MOUSE', 'STEER'],
    [move, 'FLY'],
    ['SHIFT', 'FASTER'],
    [up, 'UP'],
    ['RIGHT MOUSE', 'DOWN'],
    ['LEFT MOUSE', 'SHOOT A NET'],
  ] as const;
  const y = H - 318;
  ctx.fillStyle = 'rgba(0,0,0,.45)';
  ctx.fillRect(W - 356, y - 26, 312, rows.length * 27 + 12);
  rows.forEach(([key, does], i) => {
    osd(ctx, key, W - 204, y + i * 27, 19, 'right', '#ffd23f');
    osd(ctx, does, W - 190, y + i * 27, 19);
  });
  ctx.restore();
}
