/**
 * Pictures of the browser's traffic stop to hold next to Unity's, with the same player (a copy of
 * packages/unity/Assets/Scripts/Player.cs), so the same tick shows the same moment:
 *   node tools/unity/compare.mjs --seed 12 --at 300,700,1500,1750 [--gun] [--clean] [--out compare-out]
 * Writes seed12-0300.png and so on, and seed12.json: what was happening and what everything ended at (`hash`).
 * The number is the tick: how many times the rules have run. `--gun` is `Player.gun`.
 * `--clean` leaves the words off the picture.
 * --visual-audit checks painted frames and saves warnings. --audit-lead 8 shortens the sample window.
 */
/* global window, document, Buffer, URL */
import { appendFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createServer } from 'vite';
import { openStill } from '../motion/browser.mjs';
import still from '../motion/vite.still.mjs';

const args = process.argv.slice(2);
const opt = (k, d) => (args.includes(`--${k}`) ? args[args.indexOf(`--${k}`) + 1] : d);
const seed = Number(opt('seed', 12));
const at = opt('at', '300,700,1500,1750').split(',').map(Number);
const clean = args.includes('--clean');
const onFoot = args.includes('--audit-on-foot');
if (onFoot && !args.includes('--visual-audit')) throw Error('Use --audit-on-foot with --visual-audit');
const gun = args.includes('--gun');
const name = `${onFoot ? 'foot-' : ''}seed${seed}${gun ? '-gun' : ''}${clean ? '-clean' : ''}`;
const out = opt('out', 'compare-out');
mkdirSync(out, { recursive: true });

const path = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const server = await createServer({
  ...still,
  configFile: false,
  root: path('packages/client'),
  logLevel: 'error',
  server: { ...still.server, port: 0 },
});
await server.listen();
const base = server.resolvedUrls.local[0].replace(/\/$/, '');
const { browser, page, errors } = await openStill(base, undefined, {
  steady: true,
  scale: 1,
  shadowMap: 2048,
});
page.setDefaultTimeout(120000);
await page.evaluate(() => (window.__ci.blind(true), window.__tick(50)));
await page.evaluate(
  async ({ seed, clean, gun, sim, onFoot }) => {
    const rules = await import(/* @vite-ignore */ sim);
    const ci = window.__ci;
    window.__reseed(7);
    ci.start({ mission: 'traffic-stop', seed, driverMode: 'random', twists: 'random', time: undefined,
      ...(onFoot ? { levelId: 'route9', suspectAt: 'driverStand' } : {}) });
    ci.freeze(true);
    if (clean) {
      const ink = document.getElementById('screen').getContext('2d');
      for (const k of ['fillText', 'strokeText', 'fillRect', 'strokeRect', 'stroke', 'fill'])
        ink[k] = () => {};
    }
    const f32 = Math.fround;
    let [t, said, tasedAt, outAt, drawn] = [0, 0, -1, -1, false];
    let [yaw, pitch] = [f32(Math.PI), 0];
    /** Player.cs, line for line. */
    const press = (w) => {
      t++;
      const p = {};
      const skel = window.__joints(w);
      const e = rules.eyeOf(w.officer);
      const part = skel[w.frames.at(-1).driver.ragdoll ? 'spine' : 'neck'].p;
      const [X0, X1, X2] = [part.x - e.x, part.y - e.y, part.z - e.z];
      const far = Math.hypot(X0, X2);
      const standing = w.driver.state !== 'in_car' && w.driver.state !== 'exiting';
      if (standing && outAt < 0) outAt = t;
      const want = f32(Math.atan2(-X0, -X2));
      yaw = f32(yaw + f32(f32(Math.atan2(Math.sin(want - yaw), Math.cos(want - yaw))) * f32(0.12)));
      const up = w.frames.at(-1).driver.ragdoll ? 0 : 0.05;
      pitch = f32(
        pitch + f32((f32(Math.atan2(X1 + up, Math.max(far, 0.6))) * f32(0.85) - pitch) * f32(0.12)),
      );
      const walk = (x, z) => {
        const [dx, dz] = [x - e.x, z - e.z];
        const off = Math.sqrt(dx * dx + dz * dz);
        if (off < 0.15) return;
        const k = Math.min(1, off * 2) / off;
        p.move = {
          x: (dx * Math.cos(yaw) - dz * Math.sin(yaw)) * k,
          z: -(dx * Math.sin(yaw) + dz * Math.cos(yaw)) * k,
        };
      };
      if (!standing && t > 60) walk(-2.55, e.z < 5 && e.x < -2.8 ? 4 : 7.75);
      else if (standing && (tasedAt < 0 || t < tasedAt + 75)) walk(-0.9, 6.6);
      else if (standing && far > 1.1) p.move = { x: 0, z: 1 };
      const lines = w.mission.ended ? [] : rules.quickLines(w);
      let line;
      if (!standing && far < 2 && t % 150 === 0 && lines.length)
        line = ++said < 4 ? (lines.find((l) => l.startsWith('ask:')) ?? lines[0]) : 'out';
      if (outAt > 0 && t === outAt + 60) line = 'hands';
      if (outAt > 0 && t > outAt + 75 && !drawn) [p.weapon, drawn] = [gun ? 1 : 2, true];
      if (outAt > 0 && tasedAt < 0 && t === outAt + 130) [p.fire, tasedAt] = [true, t];
      if (gun && tasedAt > 0 && t < tasedAt + 80 && t % 15 === 0) p.fire = true;
      if (tasedAt > 0 && t > tasedAt + 100 && rules.canCuff(w)) p.interact = true;
      if (line) Object.assign(p, line.startsWith('ask:') ? { ask: line.slice(4) } : { command: line });
      return p;
    };
    let look = 0;
    const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
    const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
    /** `joints` of packages/unity/bridge/entry.ts: once a tick, because the turning head remembers. */
    const joints = (w) => {
      const d = w.frames.at(-1).driver;
      if (d.ragdoll) return rules.ragdollSkeleton(d.ragdoll);
      const pose = d.pose.slice();
      const inSeat = d.inCar || d.seatYaw !== undefined;
      const folded = clamp((Math.min(-(pose[12] ?? 0), -(pose[14] ?? 0)) - 0.35) / 0.85, 0, 1);
      const turned = inSeat ? wrap(d.yaw - (d.seatYaw ?? 0)) * 0.8 * folded * folded * (3 - 2 * folded) : 0;
      const o = w.officer.pos;
      const watching =
        w.driver.hp > 0 && Math.hypot(o.x - d.pos.x, o.z - d.pos.z) < 7 && (pose[0] ?? 0) > 0.3;
      const to = Math.atan2(o.x - d.pos.x, o.z - d.pos.z) - (d.yaw - turned) - (pose[3] ?? 0);
      look += ((watching ? clamp(wrap(to), -1.1, 1.1) : (pose[5] ?? 0)) - look) * 0.18;
      pose[5] = look;
      return rules.forwardKinematics(pose, d.pos, d.yaw - turned);
    };
    let last;
    window.__joints = () => last;
    let n = 0;
    window.__step = () => {
      const w = ci.world();
      const p = n ? press(w) : {};
      ci.input({ ...p, yaw, pitch });
      ci.advance(1 / 30);
      last = joints(ci.world());
      n++;
    };
    window.__note = () => {
      const w = ci.world();
      const f = w.frames.at(-1);
      const e = rules.eyeOf(w.officer);
      return {
        tick: w.tick,
        hash: rules.stateHash(w),
        driver: w.driver.personality?.id,
        state: w.driver.state,
        limp: !!f.driver.ragdoll,
        weapon: w.officer.weapon,
        eye: [e.x, e.y, e.z].map((v) => +v.toFixed(3)),
        yaw: +yaw.toFixed(4),
        pitch: +pitch.toFixed(4),
      };
    };
  },
  { seed, clean, gun, onFoot, sim: `/@fs${path('packages/sim/src/index.ts')}` },
);
const notes = [];
// Optional. Inspect only the painted frames, never the blind fast-forward.
const inspect = args.includes('--visual-audit');
let samples = 0;
const auditLog = `${out}/${name}-audit.jsonl`;
if (inspect) writeFileSync(auditLog, '');
const photographed = new Set();
let n = 0;
/** Pictures painted before each wanted one, so its brightness lags behind the light as it would have by then. */
const LEAD = inspect ? Math.max(6, Math.min(40, Math.floor(Number(opt('audit-lead', 40))) || 40)) : 40;
for (const stop of at) {
  while (n < stop) {
    const count = Math.min(stop - n, n < stop - LEAD ? Math.min(30, stop - LEAD - n) : 1);
    await page.evaluate(
      async ({ count, n, paint, first }) => {
        window.__ci.blind(!paint);
        for (let i = 0; i < count; i++) {
          window.__step();
          window.__reseed(n + i + 11);
          window.__tick(1000 / 30);
        }
        if (first) await window.__ci.settle();
      },
      { count, n, paint: n >= stop - LEAD, first: n === stop - LEAD },
    );
    n += count;
    if (inspect && n > stop - LEAD && (n % 2 === 0 || n === stop)) {
      const sample = await page.evaluate(() => window.__ci.visualAudit());
      if (!sample) continue;
      const fresh = sample.issues.some((x) => !photographed.has([x.subject, x.kind, x.since].join('/')));
      if (fresh) {
        for (const x of sample.issues) photographed.add([x.subject, x.kind, x.since].join('/'));
        const png = await page.evaluate(() => document.getElementById('screen').toDataURL('image/png'));
        sample.image = `${name}-issue-${sample.tick}.png`;
        writeFileSync(`${out}/${sample.image}`, Buffer.from(png.split(',')[1], 'base64'));
      }
      appendFileSync(auditLog, JSON.stringify(sample) + '\n');
      samples++;
    }
  }
  const { png, note } = await page.evaluate(() => ({
    png: document.getElementById('screen').toDataURL('image/png'),
    note: window.__note(),
  }));
  const file = `${name}-${String(stop).padStart(4, '0')}.png`;
  writeFileSync(`${out}/${file}`, Buffer.from(png.split(',')[1], 'base64'));
  notes.push({ file, ...note });
  console.log(JSON.stringify(notes.at(-1)));
}
writeFileSync(`${out}/${name}.json`, JSON.stringify(notes, null, 1));
if (inspect) {
  console.log('Visual audit', samples, 'samples', photographed.size, 'warnings');
}
await browser.close();
await server.close();
if (errors.length) console.log('page errors:', errors.join(' | '));
process.exit(errors.length || (inspect && !samples) ? 1 : photographed.size ? 2 : 0);
