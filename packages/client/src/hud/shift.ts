import { modById, OFFER_FOR, pendingCall, shiftWorld, SIGN_OFF_S, stationAt, type Shift } from '@ci/sim';
import { H, W } from '../render/renderer';
import { radioStrip, txt } from './draw';
import { drawPrompt } from './prompt';
import { fs } from './scale';

const MONO = '"IBM Plex Mono",monospace';

const hm = (s: number) => {
  const t = Math.max(0, Math.ceil(s / 60));
  return `${Math.floor(t / 60)}h ${String(t % 60).padStart(2, '0')}m`;
};

/** "0.4 km NE": distance and compass direction (north is -z, as the officer faces at yaw 0). */
function bearing(from: { x: number; z: number }, to: { x: number; z: number }): string {
  const dx = to.x - from.x;
  const dz = to.z - from.z;
  const d = Math.hypot(dx, dz);
  const dir = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][
    Math.round(Math.atan2(dx, -dz) / (Math.PI / 4)) & 7
  ]!;
  return `${(d / 1000).toFixed(1)} km ${dir}`;
}

/** How many letters fit on one line of the car's terminal. */
const MDT_CHARS = 28;
/** A long name or address on as many terminal lines as it needs (it used to be cut mid-word). */
export function mdtLines(s: string): string[] {
  const out: string[] = [];
  for (const word of s.split(' ')) {
    const last = out[out.length - 1];
    if (last !== undefined && last.length + 1 + word.length <= MDT_CHARS)
      out[out.length - 1] = `${last} ${word}`;
    else out.push(word);
  }
  return out;
}

/**
 * The Patrol Shift's part of the HUD: while dispatch waits, the loudest thing on screen is the
 * answer prompt (a slow pulse, and a ring that runs down the time left to answer); and, only while
 * the officer sits in the patrol car, a small in-car terminal
 * (MDT) with the call, its address, which way and how far, and what is left of the shift.
 */
export function drawShiftHud(ctx: CanvasRenderingContext2D, shift: Shift, answerKey = 'Y'): void {
  const w = shiftWorld(shift);
  const c = pendingCall(shift);
  if (c?.state === 'offered') {
    // The ride-along never times out, and the sergeant's panel sits where the prompt goes.
    const ride = !!shift.opts.tutorial;
    const left = ride ? 1 : 1 - (shift.t - c.offeredAt) / OFFER_FOR;
    // Under dispatch's line, never on it: with big text that strip reaches further down.
    const y = ride ? 340 : Math.max(150, (radioStrip()?.bottom ?? 0) + fs(24) + 8);
    drawPrompt(ctx, [{ key: answerKey, text: 'Answer the call' }], W / 2, y, {
      size: 24,
      ring: left,
      pulse: 0.5 + 0.5 * Math.sin(shift.t * 3.2),
    });
  }
  // The last call is done: drive back, or say so on the radio and be done.
  if (shift.home && !shift.call)
    drawPrompt(
      ctx,
      [{ key: answerKey, text: 'Sign off' }],
      W / 2,
      Math.max(150, (radioStrip()?.bottom ?? 0) + fs(24) + 8),
      { size: 22 },
    );
  // Free roam ends when you say so, and it asks once before it does.
  if (shift.bye !== undefined && c?.state !== 'offered')
    drawPrompt(
      ctx,
      [{ key: answerKey, text: 'Press again to sign off' }],
      W / 2,
      Math.max(150, (radioStrip()?.bottom ?? 0) + fs(24) + 8),
      { size: 22, ring: Math.max(0, 1 - (shift.t - shift.bye) / SIGN_OFF_S) },
    );
  if (!w.officer.seated) return;
  const onScene = shift.call ? shift.calls.find((x) => x.state === 'onScene') : undefined;
  const call = onScene ?? (c?.state === 'enRoute' ? c : undefined);
  const lines: [string, string][] = [[`MDT  ${(w.officer.name ?? 'Unit 12').toUpperCase()}`, '#7fd69a']];
  if (call) {
    // Fog of Paperwork: until you are on scene, the terminal shows what dispatch said.
    const heard = onScene ? call : (call.told ?? call);
    for (const l of [...mdtLines(heard.kind.toUpperCase()), ...mdtLines(heard.address)])
      lines.push([l, '#d8ffe2']);
    if (!onScene) lines.push([bearing(w.officer.pos, call.at), '#d8ffe2']);
  } else if (shift.home) {
    lines.push(['BACK TO THE STATION', '#d8ffe2']);
    lines.push([bearing(w.officer.pos, stationAt(shift)), '#d8ffe2']);
  } else lines.push(['NO ACTIVE CALL', 'rgba(216,255,226,.6)']);
  if (shift.opts.freeRoam) {
    lines.push([`ON DUTY ${hm(shift.t)}`, 'rgba(216,255,226,.6)']);
    lines.push([`${answerKey} TWICE TO SIGN OFF`, 'rgba(216,255,226,.6)']);
  } else if (!shift.home) lines.push([`SHIFT ${hm(shift.length - shift.t)} LEFT`, 'rgba(216,255,226,.6)']);
  for (const id of shift.opts.mods ?? []) lines.push([`+ ${modById(id).name.toUpperCase()}`, '#e8c26a']);
  const bw = fs(300);
  const lh = fs(22);
  const bh = lines.length * lh + 16;
  const x = W - 34 - bw;
  const y = H - 34 - bh;
  ctx.fillStyle = 'rgba(8,14,10,.88)';
  ctx.fillRect(x, y, bw, bh);
  ctx.strokeStyle = 'rgba(160,170,165,.7)';
  ctx.lineWidth = 3;
  ctx.strokeRect(x, y, bw, bh);
  lines.forEach(([l, col], i) =>
    txt(ctx, l.slice(0, MDT_CHARS), x + 12, y + fs(26) + i * lh, 16, col, 'left', MONO, '500'),
  );
}
