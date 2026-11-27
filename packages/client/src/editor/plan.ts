import { FURNITURE, quarterTurns, type Level } from '@ci/shared';
import { allPoints, type Pick } from './ops';

const hex = (c: unknown, fallback: string) =>
  typeof c === 'number' ? `#${c.toString(16).padStart(6, '0')}` : typeof c === 'string' ? c : fallback;

/** What the plan view shows: metres to pixels and the world spot at the canvas centre. */
export type PlanCam = { x: number; z: number; scale: number };

/**
 * Draws a level file from above: ground, roads, floors, solids, props, furniture, walls, placed
 * buildings (faint, from `placed`) and named points, with the picked thing outlined in yellow.
 */
export function drawPlan(
  ctx: CanvasRenderingContext2D,
  cam: PlanCam,
  l: Level,
  placed: Level | null,
  sel: Pick | null,
): void {
  const canvas = ctx.canvas;
  const toScreen = (x: number, z: number) => ({
    x: canvas.width / 2 + (x - cam.x) * cam.scale,
    y: canvas.height / 2 + (z - cam.z) * cam.scale,
  });
  function rect(cx: number, cz: number, w: number, d: number, rot: number, fill: string, line?: string) {
    const p = toScreen(cx, cz);
    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(-rot);
    ctx.fillStyle = fill;
    ctx.fillRect((-w / 2) * cam.scale, (-d / 2) * cam.scale, w * cam.scale, d * cam.scale);
    if (line) {
      ctx.strokeStyle = line;
      ctx.lineWidth = 2;
      ctx.strokeRect((-w / 2) * cam.scale, (-d / 2) * cam.scale, w * cam.scale, d * cam.scale);
    }
    ctx.restore();
  }

  function drawWalls(l: Level, color: string, width: number): void {
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.beginPath();
    for (const w of l.interior?.walls ?? []) {
      // Each wall in pieces between its doors and gaps; windows draw as a thin line after.
      const len = Math.hypot(w.to.x - w.from.x, w.to.z - w.from.z) || 1;
      const at = (t: number) =>
        toScreen(w.from.x + ((w.to.x - w.from.x) * t) / len, w.from.z + ((w.to.z - w.from.z) * t) / len);
      const holes = (w.openings ?? []).filter((o) => o.kind !== 'window').sort((a, b) => a.at - b.at);
      let t = 0;
      for (const o of [...holes, { at: len, width: 0 }]) {
        const a = at(t);
        const b = at(Math.max(t, o.at));
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        t = o.at + o.width;
      }
    }
    ctx.stroke();
  }

  ctx.fillStyle = '#10141a';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  const b0 = toScreen(l.bounds.minX, l.bounds.minZ);
  const b1 = toScreen(l.bounds.maxX, l.bounds.maxZ);
  ctx.fillStyle = '#1b222b';
  ctx.fillRect(b0.x, b0.y, b1.x - b0.x, b1.y - b0.y);
  for (const sf of l.surfaces ?? []) {
    const a = toScreen(sf.area.minX, sf.area.minZ);
    const c = toScreen(sf.area.maxX, sf.area.maxZ);
    ctx.fillStyle = sf.kind === 'road' ? '#2c3138' : sf.kind === 'grass' ? '#1d2a1f' : '#272c33';
    ctx.fillRect(a.x, a.y, c.x - a.x, c.y - a.y);
  }
  for (const f of l.interior?.floors ?? []) {
    const a = toScreen(f.area.minX, f.area.minZ);
    const c = toScreen(f.area.maxX, f.area.maxZ);
    ctx.fillStyle = '#3a3329';
    ctx.fillRect(a.x, a.y, c.x - a.x, c.y - a.y);
  }
  // Buildings placed from other files, faintly: they're edited in their own file.
  if (placed) drawWalls(placed, 'rgba(160,180,200,.35)', 2);
  ctx.fillStyle = 'rgba(120,130,145,.35)';
  for (const so of l.solids) {
    const a = toScreen(so.minX, so.minZ);
    const c = toScreen(so.maxX, so.maxZ);
    ctx.fillRect(a.x, a.y, c.x - a.x, c.y - a.y);
  }
  l.props.forEach((p, i) => {
    const on = sel?.t === 'prop' && sel.i === i;
    if (p.kind === 'block') {
      const w = Number(p.params?.w ?? 1);
      const d = Number(p.params?.d ?? 1);
      rect(
        p.pos.x,
        p.pos.z,
        w,
        d,
        p.rotY ?? 0,
        hex(p.params?.color, '#888') + 'aa',
        on ? '#ffd34d' : undefined,
      );
    } else if (p.kind === 'car') {
      rect(p.pos.x, p.pos.z, 1.9, 4.6, p.rotY ?? 0, '#5a6b80', on ? '#ffd34d' : '#9fb3c8');
    } else {
      const c = toScreen(p.pos.x, p.pos.z);
      ctx.fillStyle = p.kind === 'tree' ? '#2f6b3a' : p.kind === 'streetlight' ? '#e8d27a' : '#8a8f99';
      ctx.beginPath();
      ctx.arc(c.x, c.y, Math.max(3, (p.kind === 'tree' ? 1.5 : 0.4) * cam.scale), 0, Math.PI * 2);
      ctx.fill();
      if (on) {
        ctx.strokeStyle = '#ffd34d';
        ctx.lineWidth = 2;
        ctx.stroke();
      }
    }
  });
  (l.interior?.furniture ?? []).forEach((f, i) => {
    const spec = FURNITURE[f.kind];
    const turns = quarterTurns(f.rotY);
    const [w, d] = turns % 2 ? [spec.d, spec.w] : [spec.w, spec.d];
    const on = sel?.t === 'furniture' && sel.i === i;
    rect(f.pos.x, f.pos.z, w, d, 0, hex(f.color ?? spec.color, '#a08060'), on ? '#ffd34d' : '#00000088');
    if (cam.scale > 14) {
      const c = toScreen(f.pos.x, f.pos.z);
      ctx.fillStyle = '#fff';
      ctx.font = '11px system-ui';
      ctx.textAlign = 'center';
      ctx.fillText(f.kind, c.x, c.y + 4);
    }
  });
  drawWalls(l, '#d8dde6', Math.max(2, 0.15 * cam.scale));
  if (sel?.t === 'wall') {
    const w = l.interior?.walls[sel.i];
    if (w)
      drawWalls({ ...l, interior: { ...l.interior!, walls: [w] } }, '#ffd34d', Math.max(3, 0.2 * cam.scale));
  }
  (l.place ?? []).forEach((b, i) => {
    const c = toScreen(b.at.x, b.at.z);
    const on = sel?.t === 'place' && sel.i === i;
    ctx.fillStyle = on ? '#ffd34d' : '#7fb0ff';
    ctx.fillRect(c.x - 6, c.y - 6, 12, 12);
    ctx.font = '12px system-ui';
    ctx.textAlign = 'left';
    ctx.fillText(b.id, c.x + 9, c.y + 4);
  });
  for (const pt of allPoints(l)) {
    const c = toScreen(pt.at.x, pt.at.z);
    const on = sel?.t === 'point' && sel.name === pt.name && sel.site === pt.site;
    ctx.fillStyle = on ? '#ffd34d' : pt.site ? '#7fd69a' : '#ff8a84';
    ctx.beginPath();
    ctx.moveTo(c.x, c.y - 6);
    ctx.lineTo(c.x + 6, c.y);
    ctx.lineTo(c.x, c.y + 6);
    ctx.lineTo(c.x - 6, c.y);
    ctx.fill();
    if (cam.scale > 9 || on) {
      ctx.font = '11px system-ui';
      ctx.textAlign = 'left';
      ctx.fillText(pt.name, c.x + 8, c.y - 6);
    }
  }
}
