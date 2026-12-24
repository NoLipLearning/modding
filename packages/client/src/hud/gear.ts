import { LONG_GUN_NAME, type Weapon, type World } from '@ci/sim';
import { W, H } from '../render/renderer';
import { DISPLAY, txt, wheelTip } from './draw';
import { fs } from './scale';
import { GEAR_UNLOCKS, longGunUnlocked, pepperUnlocked, PEPPER_RANK } from '../cosmetics';

/** What a gear-wheel slice does: draw a weapon (0 = holster, hands free) or switch the flashlight. */
export type GearPick = { weapon: Weapon } | { light: true };

type GearSlice = {
  label: string;
  sub: (w: World, trunkKey: string) => string;
  pick: GearPick;
  on: (w: World) => boolean;
};

/** Short enough for a slice; the rank's name is on the Career screen. */
const lockedUntil = (rank: number) => `locked · Rank ${rank + 1}`;

/** The long-gun slice's small print: what you carry and its rounds, or where it is, or the lock. */
function longGunSub(w: World, trunkKey: string): string {
  const g = w.officer.longGun;
  if (g) return `${LONG_GUN_NAME[g.id]}  ·  ${g.mag} + ${g.spare}`;
  if (['beanbag', 'shotgun', 'rifle'].some(longGunUnlocked)) return `in the trunk (${trunkKey})`;
  const first = GEAR_UNLOCKS.find((u) => u.id === 'beanbag');
  return first?.ready ? lockedUntil(first.rank) : 'back-ordered';
}

/** Clockwise from the top: pistol, taser, flashlight, hands free, pepper spray (unlocked by rank), long gun (from the trunk). */
export const GEAR: readonly GearSlice[] = [
  {
    label: 'Pistol',
    sub: (w) => `${w.officer.ammo} / ${w.equipment.pistol.magSize}  ·  ${w.officer.mags} mags`,
    pick: { weapon: 1 },
    on: (w) => w.officer.weapon === 1,
  },
  {
    label: 'Taser',
    sub: (w) => `${w.officer.taser ? 'ready' : 'empty'}  ·  ${w.officer.taserSpares} spare`,
    pick: { weapon: 2 },
    on: (w) => w.officer.weapon === 2,
  },
  {
    label: 'Flashlight',
    sub: (w) => (w.officer.fl ? 'on' : 'off'),
    pick: { light: true },
    on: (w) => w.officer.fl,
  },
  {
    label: 'Hands free',
    sub: () => 'holster',
    pick: { weapon: 0 },
    on: (w) => w.officer.weapon === 0,
  },
  {
    label: 'Pepper spray',
    sub: (w) => (pepperUnlocked() ? `${w.officer.pepper} bursts` : lockedUntil(PEPPER_RANK)),
    pick: { weapon: 3 },
    on: (w) => w.officer.weapon === 3,
  },
  {
    label: 'Long gun',
    sub: longGunSub,
    pick: { weapon: 4 },
    on: (w) => w.officer.weapon === 4,
  },
];

/** Which of `n` slices the cursor points at (null in the dead zone), clockwise from the top. */
function pickSlice(n: number, x: number, y: number): number | null {
  if (Math.hypot(x, y) < 30) return null;
  const a = (Math.atan2(x, -y) + Math.PI * 2) % (Math.PI * 2);
  return Math.round(a / ((Math.PI * 2) / n)) % n;
}

const RADIUS = 170;
const INNER = 58;
/** Room for a slice's small print (px). */
const SUB_W = 104;

/** Hold B: a small radial wheel for the gear on your belt. The game keeps running while it is open. */
export function createGear() {
  let open = false;
  let cx = 0;
  let cy = 0;
  let hover: number | null = null;
  const done = (i: number | null): GearPick | null => {
    open = false;
    return i === null ? null : (GEAR[i]?.pick ?? null);
  };
  return {
    get open() {
      return open;
    },
    get hover() {
      return hover;
    },
    show() {
      open = true;
      cx = 0;
      cy = 0;
      hover = null;
    },
    close() {
      open = false;
    },
    move(dx: number, dy: number) {
      cx += dx;
      cy += dy;
      const l = Math.hypot(cx, cy);
      if (l > 110) {
        cx = (cx / l) * 110;
        cy = (cy / l) * 110;
      }
      hover = pickSlice(GEAR.length, cx, cy);
    },
    /** Number key or click: takes that slice (or the hovered one) and closes. */
    select(i?: number): GearPick | null {
      return done(i ?? hover);
    },
    /** B released: takes the hovered slice, or nothing if the cursor stayed in the middle. */
    release(): GearPick | null {
      return done(hover);
    },
  };
}
export type Gear = ReturnType<typeof createGear>;

/** Draws the gear wheel in the centre of the screen, with ammo and taser state on each slice. */
export function drawGear(ctx: CanvasRenderingContext2D, w: World, g: Gear, trunkKey = 'H'): void {
  const n = GEAR.length;
  const cx = W / 2;
  const cy = H / 2;
  const step = (Math.PI * 2) / n;
  ctx.save();
  ctx.fillStyle = 'rgba(0,0,0,.22)';
  ctx.fillRect(0, 0, W, H);
  GEAR.forEach((s, i) => {
    const a0 = -Math.PI / 2 + i * step - step / 2;
    const a1 = a0 + step;
    const hov = g.hover === i;
    const cur = s.on(w);
    ctx.beginPath();
    ctx.arc(cx, cy, RADIUS, a0 + 0.02, a1 - 0.02);
    ctx.arc(cx, cy, INNER, a1 - 0.05, a0 + 0.05, true);
    ctx.closePath();
    ctx.fillStyle = hov ? 'rgba(235,238,242,.92)' : cur ? 'rgba(40,58,82,.82)' : 'rgba(18,22,28,.78)';
    ctx.fill();
    ctx.strokeStyle = cur ? 'rgba(255,211,77,.8)' : 'rgba(255,255,255,.18)';
    ctx.lineWidth = cur ? 2.5 : 1.5;
    ctx.stroke();
  });
  GEAR.forEach((s, i) => {
    const hov = g.hover === i;
    const a0 = -Math.PI / 2 + i * step - step / 2;
    const mid = a0 + step / 2;
    const r = (RADIUS + INNER) / 2 + 4;
    const tx = cx + Math.cos(mid) * r;
    const ty = cy + Math.sin(mid) * r;
    txt(
      ctx,
      String(i + 1),
      tx,
      ty + 4 - fs(20),
      14,
      hov ? 'rgba(0,0,0,.65)' : 'rgba(255,255,255,.7)',
      'center',
    );
    txt(ctx, s.label, tx, ty + 4, 18, hov ? '#0b0d10' : '#f2f2f2', 'center', DISPLAY, '700');
    // The small print, as big as its slice has room for.
    const sub = s.sub(w, trunkKey);
    let size = 15;
    const wide = () => ((ctx.font = `600 ${fs(size)}px ${DISPLAY}`), ctx.measureText(sub).width);
    while (size > 12 && wide() > SUB_W) size--;
    txt(
      ctx,
      sub,
      tx,
      ty + 4 + fs(19),
      size,
      hov ? 'rgba(0,0,0,.75)' : 'rgba(255,255,255,.8)',
      'center',
      DISPLAY,
      '600',
    );
  });
  txt(ctx, 'GEAR', cx, cy + 6, 16, '#ffffff', 'center', DISPLAY, '700');
  ctx.restore();
}

/** How to use the open gear wheel. */
export function drawGearTip(ctx: CanvasRenderingContext2D, key: string, capTop: number): void {
  wheelTip(ctx, `Move the mouse and let go of ${key} · 1-${GEAR.length} pick`, RADIUS, capTop);
}
