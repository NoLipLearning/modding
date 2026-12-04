/**
 * Draws the town (the patrol map) from above, as the game builds it: roads, pavements, buildings and
 * everything solid, houses, street dressing, call sites with their points, walking loops and traffic
 * routes. North (+z) is up, east (+x) is right.
 *
 *   npx tsx tools/town-map.ts [out.png]      (default: town-map.png)
 *
 * Writes an SVG next to the PNG. The PNG is drawn by the Chromium that Playwright uses.
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { buildCatalog } from '../packages/shared/src/index';

const root = new URL('../content/', import.meta.url);
const files = (name: string) =>
  readdirSync(new URL(`${name}/`, root))
    .filter((n) => n.endsWith('.json'))
    .map((f) => JSON.parse(readFileSync(new URL(`${name}/${f}`, root), 'utf8')) as unknown);
const level = buildCatalog(files('levels'), files('incidents')).levels.neighborhood!;

const S = 6; // pixels per metre
const b = level.bounds;
const W = (b.maxX - b.minX) * S;
const H = (b.maxZ - b.minZ) * S;
const X = (x: number) => (x - b.minX) * S;
const Z = (z: number) => (b.maxZ - z) * S;
const out: string[] = [];
const rect = (r: { minX: number; maxX: number; minZ: number; maxZ: number }, fill: string, extra = '') =>
  out.push(
    `<rect x="${X(r.minX)}" y="${Z(r.maxZ)}" width="${(r.maxX - r.minX) * S}" height="${(r.maxZ - r.minZ) * S}" fill="${fill}" ${extra}/>`,
  );
const text = (x: number, z: number, t: string, size = 11, fill = '#fff') =>
  out.push(
    `<text x="${X(x)}" y="${Z(z)}" font-size="${size}" fill="${fill}" font-family="sans-serif" text-anchor="middle" paint-order="stroke" stroke="#000" stroke-width="3">${t.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</text>`,
  );

const SURF: Record<string, string> = {
  road: '#3a3a40',
  concrete: '#9c988e',
  gravel: '#8a7a5a',
  wood: '#a8865c',
  tile: '#c8c0b0',
  carpet: '#7a5a5a',
  metal: '#7a7f88',
};
rect(b, '#3f7a3a');
for (const s of [...(level.surfaces ?? [])].reverse()) rect(s.area, SURF[s.kind] ?? '#777');
for (const f of level.interior?.floors ?? []) rect(f.area, '#b8a890');
for (const w of level.interior?.walls ?? [])
  out.push(
    `<line x1="${X(w.from.x)}" y1="${Z(w.from.z)}" x2="${X(w.to.x)}" y2="${Z(w.to.z)}" stroke="#2a2020" stroke-width="2"/>`,
  );
for (const s of level.solids) rect(s, '#d8d2c2', 'stroke="#222" stroke-width="0.5"');
for (const p of level.props) {
  const prm = (p.params ?? {}) as { w?: number; d?: number; size?: { x: number; z: number } };
  if (p.kind === 'house') {
    const w = prm.w ?? 8;
    const d = prm.d ?? 8;
    rect(
      { minX: p.pos.x - w / 2, maxX: p.pos.x + w / 2, minZ: p.pos.z - d / 2, maxZ: p.pos.z + d / 2 },
      '#c86a4a',
    );
  } else if (p.kind === 'streetlight') {
    out.push(`<circle cx="${X(p.pos.x)}" cy="${Z(p.pos.z)}" r="5" fill="#ffd27a" opacity="0.8"/>`);
  } else if (p.kind === 'tree') {
    out.push(`<circle cx="${X(p.pos.x)}" cy="${Z(p.pos.z)}" r="6" fill="#1f4a24"/>`);
  } else if (p.kind === 'car') {
    out.push(`<circle cx="${X(p.pos.x)}" cy="${Z(p.pos.z)}" r="4" fill="#5a8ad0"/>`);
  } else if (p.kind === 'decor') {
    out.push(`<circle cx="${X(p.pos.x)}" cy="${Z(p.pos.z)}" r="1.5" fill="#222"/>`);
  }
}
const line = (pts: { x: number; z: number }[], color: string, dash = '') =>
  out.push(
    `<polyline points="${[...pts, pts[0]!].map((p) => `${X(p.x)},${Z(p.z)}`).join(' ')}" fill="none" stroke="${color}" stroke-width="2" ${dash}/>`,
  );
for (const r of level.routes ?? []) line(r.points, '#f2c230', 'stroke-dasharray="8 6"');
for (const w of level.walks ?? []) line(w.points, '#6ac0ff');
for (const s of level.sites ?? []) {
  const pts = Object.values(s.points ?? {});
  for (const p of pts) out.push(`<circle cx="${X(p.x)}" cy="${Z(p.z)}" r="3" fill="#ff3030"/>`);
  if (pts.length) {
    const cx = pts.reduce((a, p) => a + p.x, 0) / pts.length;
    const cz = pts.reduce((a, p) => a + p.z, 0) / pts.length;
    text(cx, cz + 2, `${s.id} (${s.kinds.join(', ')})`, 12, '#ffb0b0');
  }
}
for (const r of (level.surfaces ?? []).filter((s) => s.kind === 'road' && s.name)) {
  const a = r.area;
  const tall = a.maxZ - a.minZ > a.maxX - a.minX;
  if (tall) text((a.minX + a.maxX) / 2, b.maxZ - 6, r.name!, 13);
  else text(b.minX + 14, (a.minZ + a.maxZ) / 2 - 1, r.name!, 13);
}
const ps = level.points.playerStart;
out.push(`<circle cx="${X(ps.x)}" cy="${Z(ps.z)}" r="6" fill="none" stroke="#fff" stroke-width="2"/>`);
text(ps.x, ps.z - 3, 'shift start', 12);
for (let x = Math.ceil(b.minX / 20) * 20; x <= b.maxX; x += 20) text(x, b.minZ + 2, String(x), 9, '#ddd');
for (let z = Math.ceil(b.minZ / 20) * 20; z <= b.maxZ; z += 20) text(b.maxX - 4, z, String(z), 9, '#ddd');

const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}">${out.join('')}</svg>`;
const png = process.argv[2] ?? 'town-map.png';
const svgPath = png.replace(/\.png$/, '') + '.svg';
writeFileSync(svgPath, svg);
const { chromium } = (await import('playwright')) as typeof import('playwright');
const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: Math.ceil(W), height: Math.ceil(H) } });
await page.setContent(`<body style="margin:0">${svg}</body>`);
await page.screenshot({ path: png });
await browser.close();
console.log(`wrote ${png} and ${svgPath}`);
