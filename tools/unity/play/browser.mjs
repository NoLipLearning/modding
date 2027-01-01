/* global document, FontFace, atob */
// Paints the same orders in a real browser and compares them, dot by dot, with what Unity's painter made of them.
import { Buffer } from 'node:buffer';
import { readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
const { chromium } = createRequire(resolve(dirname(fileURLToPath(import.meta.url)), '../../../x.js'))(
  'playwright',
);

/** `ORDERS` as bridge/page.ts lists them. */
const page_ts = readFileSync(
  resolve(dirname(fileURLToPath(import.meta.url)), '../../../packages/unity/bridge/page.ts'),
  'utf8',
);
const ORDERS = [.../export const ORDERS = \[([\s\S]*?)\] as const/.exec(page_ts)[1].matchAll(/'(\w+)'/g)].map(
  (m) => m[1],
);

/** In the page: the orders on a real canvas, and how far its dots are from Unity's, both over the same grey. */
function paint({ job, theirs, ORDERS }) {
  const c = document.createElement('canvas');
  c.width = job.w;
  c.height = job.h;
  const x = c.getContext('2d', { willReadFrequently: true });
  const { orders: o, words, size } = job;
  const ONE = ['strokeStyle', 'fillStyle'];
  const TEXT = ['lineCap', 'lineJoin', 'shadowColor', 'globalCompositeOperation', 'font', 'textAlign', 'textBaseline', 'filter']; // prettier-ignore
  x.setTransform(size, 0, 0, size, 0, 0);
  for (let i = 0; i < o.length;) {
    const name = ORDERS[o[i]];
    const n = o[i + 1];
    const a = o.slice(i + 2, i + 2 + n);
    i += 2 + n;
    if (name === 'size') continue;
    if (ONE.includes(name)) {
      if (n === 1) x[name] = words[a[0]];
      else {
        const line = -a[0];
        const at = a.slice(1, 1 + line);
        const g = line === 4 ? x.createLinearGradient(...at) : x.createRadialGradient(...at);
        for (let k = 1 + line; k < n; k += 2) g.addColorStop(a[k], words[a[k + 1]]);
        x[name] = g;
      }
    } else if (TEXT.includes(name)) x[name] = words[a[0]];
    else if (name === 'setLineDash') x.setLineDash(a);
    else if (name === 'fillText' || name === 'strokeText')
      x[name](words[a[0]], a[1], a[2], ...(a[3] ? [a[3]] : []));
    else if (name === 'fill' || name === 'clip') x[name](a[0] ? 'evenodd' : 'nonzero');
    else if (name === 'setTransform')
      x.setTransform(a[0] * size, a[1] * size, a[2] * size, a[3] * size, a[4] * size, a[5] * size); // prettier-ignore
    else if (name === 'resetTransform') x.setTransform(size, 0, 0, size, 0, 0);
    else if (typeof x[name] === 'function') x[name](...a);
    else x[name] = name.startsWith('shadow') ? a[0] : a[0];
  }
  const mine = x.getImageData(0, 0, job.w, job.h).data;
  const bin = atob(theirs);
  const p = document.createElement('canvas');
  p.width = job.w;
  p.height = job.h * 3;
  const px = p.getContext('2d');
  const sheet = px.createImageData(job.w, job.h * 3);
  const BACK = [92, 104, 88];
  let off = 0, drawn = 0, sum = 0, worst = 0; // prettier-ignore
  const row = job.w * job.h * 4;
  for (let i = 0; i < mine.length; i += 4) {
    const al = mine[i + 3] / 255;
    const be = bin.charCodeAt(i + 3) / 255;
    let d = 0;
    for (let k = 0; k < 3; k++) {
      const u = mine[i + k] * al + BACK[k] * (1 - al);
      const v = bin.charCodeAt(i + k) + BACK[k] * (1 - be);
      d = Math.max(d, Math.abs(u - v));
      sheet.data[i + k] = u;
      sheet.data[i + k + row] = v;
      sheet.data[i + k + row * 2] = Math.min(255, Math.abs(u - v) * 4);
    }
    sheet.data[i + 3] = sheet.data[i + 3 + row] = sheet.data[i + 3 + row * 2] = 255;
    if (al || be) drawn++;
    if (d > 40) off++;
    sum += d;
    worst = Math.max(worst, d);
  }
  px.putImageData(sheet, 0, 0);
  return { off, drawn, mean: sum / (drawn || 1), worst, png: p.toDataURL('image/png').split(',')[1] };
}

/** Compares everything in `folder`. Returns how far off the worst one is: the share of its painted dots that differ. */
export async function compare(folder, fonts) {
  // Linux bends letters to the dots of the screen; Mac and Windows do not, and neither does the painter.
  const b = await chromium.launch({ args: ['--font-render-hinting=none'] });
  const page = await b.newPage();
  const list = readdirSync(fonts)
    .filter((f) => f.endsWith('.ttf'))
    .map((f) => {
      const [, name, weight] = /^(.*)-(\d+)\.ttf$/.exec(f);
      return { name: { 'barlow-condensed': 'Barlow Condensed', barlow: 'Barlow', 'ibm-plex-mono': 'IBM Plex Mono' }[name], weight, data: readFileSync(`${fonts}/${f}`).toString('base64') }; // prettier-ignore
    });
  await page.evaluate(async (fonts) => {
    for (const f of fonts) {
      const face = new FontFace(
        f.name,
        Uint8Array.from(atob(f.data), (c) => c.charCodeAt(0)),
        { weight: f.weight },
      );
      document.fonts.add(await face.load());
    }
  }, list);
  const rows = [];
  for (const f of readdirSync(folder)
    .filter((f) => /^\d+\.json$/.test(f))
    .sort((p, q) => parseInt(p) - parseInt(q))) {
    const n = parseInt(f);
    const job = JSON.parse(readFileSync(`${folder}/${f}`, 'utf8'));
    const theirs = readFileSync(`${folder}/${n}.dots`).toString('base64');
    const { png, ...r } = await page.evaluate(paint, { job, theirs, ORDERS });
    writeFileSync(`${folder}/${n}.png`, Buffer.from(png, 'base64'));
    rows.push({ n, ...r, share: r.off / (r.drawn || 1) });
  }
  const widths = JSON.parse(readFileSync(`${folder}/widths.json`, 'utf8'));
  const wide = await page.evaluate((w) => {
    const x = document.createElement('canvas').getContext('2d');
    return w.map(([font, text, was]) => ((x.font = font), [font, text, was, x.measureText(text).width]));
  }, widths);
  await b.close();
  wide.sort((p, q) => Math.abs(q[2] - q[3]) - Math.abs(p[2] - p[3]));
  return { rows, wide };
}
if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { rows, wide } = await compare(process.argv[2], process.argv[3]);
  for (const r of rows)
    console.log(
      r.n,
      `off ${(r.share * 100).toFixed(2)}% of ${r.drawn}, mean ${r.mean.toFixed(1)}, worst ${r.worst.toFixed(0)}`,
    );
  console.log(wide.length, 'widths; furthest off:', wide.slice(0, 5));
}
