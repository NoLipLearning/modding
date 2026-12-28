/* eslint-disable no-undef -- most of this runs inside the page */
/**
 * Shared parts of the screen checks (docs/testing.md, "Screen checks"): starts a browser on a running
 * dev server, and puts two probes in the page.
 *
 * - `__dom()`   reads the page's geometry: cut text, text over text, covered buttons, raw placeholders, contrast.
 * - `__hud()`   reads the last drawn HUD frame: the HUD is painted on a canvas, so every word is noted as it is painted.
 *
 * `__noGL = true` turns the 3D drawing off (the HUD still draws), which makes a slow cloud browser
 * run at full speed. Set it before the page loads (`openPage({ noGL })`); leave it off for a picture.
 */
import { chromium } from '@playwright/test';
import { mkdirSync, writeFileSync } from 'node:fs';

export const URL_BASE = process.env.SCREENS_URL ?? 'http://localhost:5183';
export const OUT = process.env.SCREENS_OUT ?? 'screens-out';
mkdirSync(OUT, { recursive: true });

export const arg = (name, d) => {
  const i = process.argv.indexOf(`--${name}`);
  return i < 0 ? d : (process.argv[i + 1] ?? true);
};
export const save = (name, data) => writeFileSync(`${OUT}/${name}.json`, JSON.stringify(data, null, 1));

export async function launch() {
  return chromium.launch({
    // Another browser than the one Playwright brings, such as the Edge that is on every Windows PC.
    executablePath: process.env.CHROME,
    args: [
      '--use-gl=angle',
      '--use-angle=swiftshader',
      '--enable-unsafe-swiftshader',
      '--use-fake-ui-for-media-stream',
      '--use-fake-device-for-media-stream',
      '--autoplay-policy=no-user-gesture-required',
    ],
  });
}

/** A new page with the probes in, and everything that went wrong in it collected in `errors`. */
export async function openPage(
  browser,
  { width = 1280, height = 720, zoom = 1, storage, query = '', noGL = true, fast = false, first } = {},
) {
  const ctx = await browser.newContext({
    viewport: { width: Math.round(width / zoom), height: Math.round(height / zoom) },
    deviceScaleFactor: zoom,
  });
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(`pageerror: ${e.message}`));
  page.on('console', (m) => {
    if (m.type() === 'error' && !/ERR_|Failed to load resource/.test(m.text()))
      errors.push(`console: ${m.text().slice(0, 300)}`);
  });
  if (first) await page.addInitScript(first);
  if (fast) await page.addInitScript(fastClock);
  await page.addInitScript(probes);
  await page.addInitScript(
    ([s, off]) => {
      window.__noGL = off;
      if (!s || sessionStorage.getItem('seeded')) return;
      sessionStorage.setItem('seeded', '1');
      for (const [k, v] of Object.entries(s))
        localStorage.setItem(k, typeof v === 'string' ? v : JSON.stringify(v));
    },
    [storage, noGL],
  );
  await page.goto(`${URL_BASE}/?test=1${query}`);
  await page.waitForFunction(() => window.__ci !== undefined, null, { timeout: 90_000 });
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 90_000 });
  return { ctx, page, errors };
}

/** Runs in the page before its own code. */
export function probes() {
  addEventListener('unhandledrejection', (e) =>
    console.error('unhandledrejection ' + (e.reason?.stack ?? e.reason)),
  );
  // 3D off on request: the game gets a pretend graphics card that says yes to everything and draws nothing.
  const pretend = (canvas) => {
    const R = WebGL2RenderingContext;
    const id = (o) => () => ({ ...o });
    const given = {
      canvas,
      drawingBufferWidth: 1280,
      drawingBufferHeight: 720,
      drawingBufferColorSpace: 'srgb',
      getContextAttributes: () => ({ alpha: true, depth: true, stencil: true, antialias: false }),
      getExtension: () => null,
      getSupportedExtensions: () => [],
      getShaderPrecisionFormat: () => ({ rangeMin: 127, rangeMax: 127, precision: 23 }),
      getParameter: (k) =>
        k === R.VERSION
          ? 'WebGL 2.0'
          : k === R.SHADING_LANGUAGE_VERSION
            ? 'WebGL GLSL ES 3.00'
            : k === R.VENDOR || k === R.RENDERER
              ? 'pretend'
              : k === R.VIEWPORT || k === R.SCISSOR_BOX
                ? new Int32Array([0, 0, 1280, 720])
                : 4096,
      getProgramParameter: (_, k) => (k === R.ACTIVE_UNIFORMS || k === R.ACTIVE_ATTRIBUTES ? 0 : true),
      getShaderParameter: () => true,
      getProgramInfoLog: () => '',
      getShaderInfoLog: () => '',
      getError: () => 0,
      isContextLost: () => false,
      checkFramebufferStatus: () => R.FRAMEBUFFER_COMPLETE,
      fenceSync: id({}),
      clientWaitSync: () => R.ALREADY_SIGNALED,
      getUniformBlockIndex: () => 0,
      getAttribLocation: () => 0,
      getUniformLocation: id({}),
    };
    for (const f of [
      'Texture',
      'Buffer',
      'Framebuffer',
      'Renderbuffer',
      'Program',
      'Shader',
      'VertexArray',
      'Query',
      'Sampler',
    ])
      given['create' + f] = id({});
    const nothing = () => undefined;
    return new Proxy(given, {
      get: (o, k) => (k in o ? o[k] : typeof R[k] === 'number' ? R[k] : nothing),
      set: (o, k, v) => ((o[k] = v), true),
    });
  };
  const getContext = HTMLCanvasElement.prototype.getContext;
  HTMLCanvasElement.prototype.getContext = function (kind, ...a) {
    if (window.__noGL && /webgl/.test(kind)) return (this.__pretend ??= pretend(this));
    return getContext.call(this, kind, ...a);
  };
  // The thousands of voice clips keep a slow computer busy for minutes; without them captions run on the sim's own timing.
  const realFetch = window.fetch;
  window.fetch = (u, ...a) =>
    window.__noGL && /\.(mp3|ogg|m4a|wav|webm)/.test(String(u?.url ?? u))
      ? Promise.resolve(new Response('', { status: 404 }))
      : realFetch(u, ...a);
  // What the HUD paints, frame by frame. A frame starts when the 3D picture is copied in.
  let now = [];
  let last = [];
  const C = CanvasRenderingContext2D.prototype;
  const note = (c, s, x, y) => {
    if (c.canvas.id !== 'screen' || !String(s).trim()) return;
    const m = c.measureText(s);
    const t = c.getTransform();
    // Into the HUD's 1280 x 720, whatever the drawing code moved or shrank.
    const out = c.canvas.width / 1280;
    const k = t.a / out;
    const X = (v) => t.e / out + v * k;
    const Y = (v) => t.f / out + v * k;
    now.push({
      s: String(s),
      font: c.font,
      color: String(c.fillStyle),
      a: c.globalAlpha,
      x0: X(x - m.actualBoundingBoxLeft),
      x1: X(x + m.actualBoundingBoxRight),
      y0: Y(y - m.actualBoundingBoxAscent),
      y1: Y(y + m.actualBoundingBoxDescent),
    });
  };
  // Every painting call on the bodycam canvas; with the 3D off nothing is really painted, only noted.
  for (const f of [
    'fillText',
    'strokeText',
    'fill',
    'stroke',
    'fillRect',
    'strokeRect',
    'clearRect',
    'drawImage',
    'putImageData',
  ]) {
    const old = C[f];
    C[f] = function (...a) {
      if (this.canvas.id === 'screen') {
        if (f === 'fillText') note(this, a[0], a[1], a[2]);
        if (f === 'drawImage' && a.length === 5 && a[0] instanceof HTMLCanvasElement) {
          last = now;
          now = [];
        }
        if (window.__noGL) return;
      }
      return old.apply(this, a);
    };
  }
  const BAD = /undefined|NaN|\[object|\{[a-zA-Z_.]+\}|\bnull\b|Infinity/;
  window.__hudText = () => last;
  window.__hudStart = () => (now = []);
  window.__hudEnd = () => (last = now);
  window.__hud = () => {
    const out = [];
    const L = last.filter((r) => r.a > 0.15);
    for (const r of L) {
      if (BAD.test(r.s)) out.push({ kind: 'placeholder', a: r.s });
      if (r.x0 < -1 || r.x1 > 1281 || r.y0 < -1 || r.y1 > 721)
        out.push({
          kind: 'offscreen',
          a: r.s,
          by: Math.round(Math.max(-r.x0, r.x1 - 1280, -r.y0, r.y1 - 720)),
        });
    }
    for (let i = 0; i < L.length; i++)
      for (let j = i + 1; j < L.length; j++) {
        const p = L[i],
          q = L[j];
        const w = Math.min(p.x1, q.x1) - Math.max(p.x0, q.x0);
        const h = Math.min(p.y1, q.y1) - Math.max(p.y0, q.y0);
        if (w > 3 && h > 3) out.push({ kind: 'overlap', a: p.s, b: q.s, w: Math.round(w), h: Math.round(h) });
      }
    return out;
  };
  /** What the HUD claims, against the sim. */
  window.__truth = (w) => {
    const out = [];
    const L = last.map((r) => r.s);
    const o = w.officer;
    const tool = L.find((s) => /^(PISTOL|TASER|PEPPER SPRAY|HOLSTERED|SHOTGUN|RIFLE|BEANBAG)/.test(s));
    const want = ['HOLSTERED', 'PISTOL', 'TASER', 'PEPPER SPRAY'][o.weapon];
    if (!L.length) return out;
    if (tool && want && !tool.startsWith(want)) out.push({ kind: 'lie-tool', a: tool, b: want });
    if (o.weapon === 1 && tool && !/RELOADING/.test(tool) && !tool.includes(`${o.ammo} / `))
      out.push({ kind: 'lie-ammo', a: tool, b: String(o.ammo) });
    if (tool && o.alive && o.hp < 100 !== L.includes('INJURED'))
      out.push({ kind: 'lie-hurt', a: tool, b: `hp ${o.hp}` });
    // Who is talking: the latest timed line of each speaker, against the name on its caption.
    for (let i = w.events.length - 1; i >= 0 && w.t - w.events[i].t < 1.2; i--) {
      const e = w.events[i];
      if (e.type !== 'speak' || w.t - e.t < 0.3 || w.officer.hp <= 0) continue;
      const label = (e.si ? w.extras?.[e.si - 1]?.extra?.label : w.incident.roles.driver.label) ?? 'Driver';
      const civ = w.civilians.find((c) => c.id === e.civ);
      const cap = window.__ci.captions().find((c) => c.text.endsWith(e.text));
      if (!cap) {
        out.push({ kind: 'no-caption', a: `${e.who}: ${e.text}` });
        continue;
      }
      const who = {
        driver: label,
        civilian: civ?.name ?? cap.who,
        medic: 'MEDIC',
        dispatch: 'DISPATCH',
        officer: 'YOU',
      }[e.who];
      if (who === undefined) out.push({ kind: 'speaker?', a: `${e.who} shown as ${cap.who}: ${e.text}` });
      else if (cap.who.toUpperCase() !== who.toUpperCase())
        out.push({ kind: 'lie-speaker', a: `${e.who} ${who} shown as ${cap.who}`, b: e.text });
    }
    return out;
  };
  const rgb = (s) => (s.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number);
  const lum = ([r, g, b]) => {
    const f = (v) => ((v /= 255) <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const name = (e) => {
    let s =
      e.tagName.toLowerCase() +
      (e.id
        ? `#${e.id}`
        : e.className && typeof e.className === 'string'
          ? `.${e.className.split(' ')[0]}`
          : '');
    const up = e.closest('[id]');
    if (up && up !== e) s = `#${up.id} ${s}`;
    return s;
  };
  /** Everything wrong with the HTML on show right now. `root`: only inside this. */
  window.__dom = (root = document.body) => {
    const out = [];
    const texts = [];
    const vis = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
    const all = [...root.querySelectorAll('*')].filter(
      (e) => !e.closest('#boot, script, style, noscript, option') && vis(e),
    );
    const clipBy = (e, r) => {
      // How much of `r` an ancestor cuts off for good (a box that scrolls can still show it).
      let cut = 0;
      let who = null;
      let pos = getComputedStyle(e).position;
      for (let p = e; p && p !== document.documentElement; p = p.parentElement) {
        const s = getComputedStyle(p);
        if (p !== e && pos === 'fixed') break;
        const b = p.getBoundingClientRect();
        const x =
          /hidden|clip/.test(s.overflowX) && !(p === document.body)
            ? Math.max(b.left - r.left, r.right - b.right)
            : 0;
        const y =
          /hidden|clip/.test(s.overflowY) && !(p === document.body)
            ? Math.max(b.top - r.top, r.bottom - b.bottom)
            : 0;
        if (Math.max(x, y) > cut) {
          cut = Math.max(x, y);
          who = p;
        }
        if (/auto|scroll/.test(s.overflowX + s.overflowY)) return { cut, who, scrolls: true };
        if (s.position !== 'static') pos = s.position;
      }
      return { cut, who, scrolls: false };
    };
    for (const e of all) {
      const own = [...e.childNodes].filter((n) => n.nodeType === 3 && n.textContent.trim());
      for (const at of ['title', 'aria-label', 'placeholder', 'alt'])
        if (BAD.test(e.getAttribute(at) ?? ''))
          out.push({ kind: 'placeholder', el: name(e), a: `${at}=${e.getAttribute(at)}` });
      if (!own.length) continue;
      const st = getComputedStyle(e);
      const text = own.map((n) => n.textContent.trim()).join(' ');
      if (BAD.test(text)) out.push({ kind: 'placeholder', el: name(e), a: text });
      const rs = [];
      for (const n of own) {
        const g = document.createRange();
        g.selectNodeContents(n);
        rs.push(...[...g.getClientRects()].filter((r) => r.width > 1 && r.height > 1));
      }
      if (!rs.length) continue;
      const box = {
        left: Math.min(...rs.map((r) => r.left)),
        right: Math.max(...rs.map((r) => r.right)),
        top: Math.min(...rs.map((r) => r.top)),
        bottom: Math.max(...rs.map((r) => r.bottom)),
      };
      const c = clipBy(e, box);
      if (c.cut > 3)
        out.push({ kind: 'cut', el: name(e), a: text.slice(0, 90), by: Math.round(c.cut), in: name(c.who) });
      if (box.left < -1 || box.right > innerWidth + 1)
        out.push({ kind: 'offscreen-x', el: name(e), a: text.slice(0, 90) });
      if (!c.scrolls && (box.top < -1 || box.bottom > innerHeight + 1))
        out.push({ kind: 'offscreen-y', el: name(e), a: text.slice(0, 90) });
      // Text sticking out of its own button, chip or card.
      const host = e.closest('button, .btn, .btn2, select, .card, kbd, .tag, li, td');
      if (host && host !== document.body) {
        const b = host.getBoundingClientRect();
        const by = Math.max(b.left - box.left, box.right - b.right, b.top - box.top, box.bottom - b.bottom);
        if (by > 3)
          out.push({ kind: 'spills', el: name(e), a: text.slice(0, 90), by: Math.round(by), in: name(host) });
      }
      let op = 1;
      for (let p = e; p; p = p.parentElement) op *= Number(getComputedStyle(p).opacity);
      const px = parseFloat(st.fontSize);
      if (px < 11.5) out.push({ kind: 'tiny', el: name(e), a: text.slice(0, 60), px });
      // Contrast against the nearest solid background (over the picture: taken as dark, so only dark text shows up).
      let bg = [11, 14, 19];
      let image = false;
      for (let p = e; p; p = p.parentElement) {
        const s = getComputedStyle(p);
        const v = rgb(s.backgroundColor);
        if (s.backgroundImage !== 'none' && p !== document.body) image = true;
        if ((v[3] ?? 1) > 0.6) {
          bg = v;
          break;
        }
      }
      const fg = rgb(st.color)
        .slice(0, 3)
        .map((v, i) => v * op * (rgb(st.color)[3] ?? 1) + bg[i] * (1 - op * (rgb(st.color)[3] ?? 1)));
      const [hi, lo] = [lum(fg), lum(bg)].sort((a, b) => b - a);
      const ratio = (hi + 0.05) / (lo + 0.05);
      if (!image && ratio < 3 && !e.closest(':disabled'))
        out.push({ kind: 'contrast', el: name(e), a: text.slice(0, 60), ratio: +ratio.toFixed(2) });
      texts.push({ e, text, rs });
    }
    for (let i = 0; i < texts.length; i++)
      for (let j = i + 1; j < texts.length; j++) {
        const p = texts[i],
          q = texts[j];
        if (p.e.contains(q.e) || q.e.contains(p.e)) continue;
        let hit = null;
        for (const r of p.rs)
          for (const s of q.rs) {
            const w = Math.min(r.right, s.right) - Math.max(r.left, s.left);
            const h = Math.min(r.bottom, s.bottom) - Math.max(r.top, s.top);
            if (w > 3 && h > 5)
              hit = {
                w: Math.round(w),
                h: Math.round(h),
                x: Math.max(r.left, s.left) + w / 2,
                y: Math.max(r.top, s.top) + h / 2,
              };
          }
        // Both must really be painted there: a card scrolled under a sticky bar is not an overlap.
        if (!hit) continue;
        const top = document.elementsFromPoint(hit.x, hit.y);
        if (top.includes(p.e) && top.includes(q.e)) {
          const [a, b] = top.indexOf(p.e) < top.indexOf(q.e) ? [p, q] : [q, p];
          const between = top
            .slice(0, top.indexOf(b.e))
            .some((x) => (rgb(getComputedStyle(x).backgroundColor)[3] ?? 1) > 0.85);
          if (!between)
            out.push({
              kind: 'overlap',
              el: `${name(a.e)} x ${name(b.e)}`,
              a: a.text.slice(0, 60),
              b: b.text.slice(0, 60),
              w: hit.w,
              h: hit.h,
            });
        }
      }
    return out;
  };
  /** Every button, field and link that something else covers, even scrolled into view. */
  window.__covered = (root) => {
    const out = [];
    for (const e of root.querySelectorAll(
      'button, select, input:not([type=hidden]), a[href], textarea, summary',
    )) {
      if (!vis2(e) || e.disabled) continue;
      const target = e.type === 'radio' || e.type === 'checkbox' ? (e.labels?.[0] ?? e) : e;
      if (e.type === 'file') continue;
      target.scrollIntoView({ block: 'center', inline: 'nearest' });
      const r = target.getBoundingClientRect();
      if (r.width < 2) continue;
      const x = r.left + r.width / 2,
        y = r.top + r.height / 2;
      const hit = document.elementFromPoint(x, y);
      if (!hit || !(target.contains(hit) || hit.contains(target) || hit.closest('label') === target))
        out.push({
          kind: 'covered',
          el: name(e),
          a: (e.textContent || e.value || '').trim().slice(0, 50),
          by: hit ? name(hit) : 'nothing (off the window)',
        });
    }
    return out;
  };
  const vis2 = (e) => e.checkVisibility({ opacityProperty: true, visibilityProperty: true });
}

/** All the checks on one open screen. */
export const check = (page, sel) =>
  page.evaluate((s) => {
    const root = document.querySelector(s) ?? document.body;
    const a = window.__dom(root);
    const c = window.__covered(root);
    root.scrollTop = 0;
    return [...a, ...c];
  }, sel);

/** One line per different finding, with where it was seen. */
export function tally(rows) {
  const by = new Map();
  for (const r of rows) {
    const k = `${r.kind}|${r.el ?? ''}|${r.a}|${r.b ?? ''}`;
    const v = by.get(k) ?? { ...r, where: [] };
    v.where.push(r.at);
    by.set(k, v);
  }
  return [...by.values()].map((v) => ({
    ...v,
    at: undefined,
    n: v.where.length,
    where: [...new Set(v.where)].slice(0, 6),
  }));
}
export const print = (rows) => {
  for (const r of rows)
    console.log(
      `${r.kind.padEnd(11)} x${r.n} ${r.el ?? ''} "${r.a}"${r.b ? ` / "${r.b}"` : ''} ${[
        'by',
        'in',
        'w',
        'h',
        'ratio',
        'px',
      ]
        .filter((k) => r[k] !== undefined)
        .map((k) => `${k}=${r[k]}`)
        .join(' ')}  @ ${r.where.join(', ')}`,
    );
};

/**
 * Runs the page as fast as the computer can: every drawn frame is 1/20 s of game time, however short it
 * really was. For playing whole calls; turn it off (`__fast(false)`) to test real key timing.
 */
export function fastClock() {
  const raf = window.requestAnimationFrame.bind(window);
  let on = false;
  let t = 0;
  window.requestAnimationFrame = (f) => {
    if (!on) return raf((now) => f((t = Math.max(t, now))));
    return setTimeout(() => f((t += 50)), 0);
  };
  window.__fast = (v) => (on = v);
}
