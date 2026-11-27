import { OFFER_FOR, pendingCall, shiftWorld, type Shift } from '@ci/sim';
import { wrapAngle } from '@ci/shared';
import { W } from '../render/renderer';
import { DISPLAY, txt } from './draw';

const mmss = (s: number) => {
  const t = Math.max(0, Math.ceil(s));
  return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
};

/** An arrow pointing from the officer's view toward a spot on the map, with the distance under it. */
function drawArrow(
  ctx: CanvasRenderingContext2D,
  shift: Shift,
  to: { x: number; z: number },
  y: number,
  color: string,
): void {
  const o = shiftWorld(shift).officer;
  const dx = to.x - o.pos.x;
  const dz = to.z - o.pos.z;
  // The officer faces (-sin yaw, -cos yaw); turning left raises yaw.
  const rel = wrapAngle(Math.atan2(dx, dz) - (o.yaw + Math.PI));
  ctx.save();
  ctx.translate(W / 2, y);
  ctx.rotate(-rel);
  ctx.fillStyle = color;
  ctx.strokeStyle = 'rgba(0,0,0,.6)';
  ctx.lineWidth = 3;
  ctx.beginPath();
  ctx.moveTo(0, -16);
  ctx.lineTo(11, 10);
  ctx.lineTo(0, 4);
  ctx.lineTo(-11, 10);
  ctx.closePath();
  ctx.stroke();
  ctx.fill();
  ctx.restore();
  txt(ctx, `${Math.round(Math.hypot(dx, dz))} m`, W / 2, y + 34, 14, color, 'center', DISPLAY, '600');
}

/**
 * The Patrol Shift's part of the HUD, top centre: time left on the shift, the call on offer (and
 * the key that takes it), the way to the call you took, a speeder you could stop, and how the
 * last call went.
 */
export function drawShiftHud(ctx: CanvasRenderingContext2D, shift: Shift): void {
  const w = shiftWorld(shift);
  // Below the co-op room line, which sits at the very top.
  const Y = 26;
  txt(
    ctx,
    `SHIFT  ${mmss(shift.length - shift.t)} LEFT`,
    W / 2,
    Y + 40,
    15,
    'rgba(255,255,255,.85)',
    'center',
    DISPLAY,
    '700',
  );
  if (shift.call) {
    const c = shift.calls.find((x) => x.state === 'onScene');
    if (c)
      txt(
        ctx,
        `CALL ${c.n}  ·  ${c.kind}  ·  ${c.place}`,
        W / 2,
        Y + 62,
        14,
        '#9fd0ff',
        'center',
        DISPLAY,
        '600',
      );
    return;
  }
  const c = pendingCall(shift);
  if (c?.state === 'offered') {
    const left = c.offeredAt + OFFER_FOR - shift.t;
    txt(ctx, `Y  Answer the radio  (${mmss(left)})`, W / 2, Y + 70, 21, '#ffffff', 'center', DISPLAY, '700');
    txt(ctx, `${c.kind} at ${c.place}`, W / 2, Y + 94, 15, '#9fd0ff', 'center', DISPLAY, '600');
  } else if (c?.state === 'enRoute') {
    txt(
      ctx,
      `CALL ${c.n}  ·  ${c.kind}  ·  ${c.place}`,
      W / 2,
      Y + 64,
      15,
      '#9fd0ff',
      'center',
      DISPLAY,
      '700',
    );
    drawArrow(ctx, shift, c.at, Y + 96, '#9fd0ff');
  } else if (shift.speeder) {
    const car = w.cars.find((x) => x.id === shift.speeder!.id);
    txt(
      ctx,
      `SPEEDER  ·  gets away in ${mmss(shift.speeder.until - shift.t)}`,
      W / 2,
      Y + 64,
      15,
      '#ffd34d',
      'center',
      DISPLAY,
      '700',
    );
    if (car) drawArrow(ctx, shift, car.pos, Y + 96, '#ffd34d');
  }
  const last = shift.calls.filter((x) => x.state === 'done').at(-1);
  if (last?.result && last.endedAt !== undefined && shift.t - last.endedAt < 10 && !c && !shift.speeder) {
    const r = last.result;
    const col = r.grade === 'F' || r.grade === 'D' ? '#ff8a84' : '#7fd69a';
    txt(
      ctx,
      `CALL ${last.n} CLEARED  ·  ${r.outcome}  ·  ${r.grade} ${r.score}`,
      W / 2,
      Y + 66,
      16,
      col,
      'center',
      DISPLAY,
      '700',
    );
  }
}
