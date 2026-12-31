// The incident video's words, cards, rings and squares over whole calls: the old drawing orders beside the C# ones.
import { registerHooks } from 'node:module';
import { pinned, put, tape, CALLS, SEEDS } from '../kit.mjs';
import { sheet, orders, row } from '../filmPen.mjs';
import * as THREE from 'three';

pinned(
  'client/src/video/overlay.ts',
  'client/src/hud/draw.ts',
  'client/src/hud/scale.ts',
  'client/src/audio/captionTime.ts',
);
// The drone's own display is another part's work: here it only says that it was called.
registerHooks({
  resolve: (what, from, next) =>
    what.endsWith('/fpvHud')
      ? {
          url: 'data:text/javascript,export const drawFpvHud=(...a)=>globalThis.fpvHud(...a);',
          shortCircuit: true,
        }
      : next(what, from),
});
globalThis.fpvHud = (ctx, f, t, play) => ctx.fillText(`FPV ${JSON.stringify(f)} ${t} ${play}`, 0, 0);
// A screen on which the canvas holds one and a half dots for each step of the page.
globalThis.window = { screen: { width: 1920, height: 1080 }, devicePixelRatio: 1 };
const { OUT, W, H } = await import('../../../../packages/client/src/render/renderer.ts');
const { drawVideoOverlay } = await import('../../../../packages/client/src/video/overlay.ts');
const { setTextScale } = await import('../../../../packages/client/src/hud/scale.ts');
if (OUT !== 1.5) throw Error('the canvas is not 1.5');

const { canvas, ctx } = sheet(W * OUT, H * OUT);
let low = null;
const names = new Map([[canvas.id, 'page']]);
const make = globalThis.document.createElement;
globalThis.document.createElement = (kind) => {
  low = make(kind);
  names.set(low.id, 'low');
  return low;
};

let squares = -1;
ctx.getImageData = (x, y, w, h) => {
  squares = canvas.orders.length;
  const data = new Uint8ClampedArray(w * h * 4);
  for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++) for (let c = 0; c < 4; c++) data[i++] = ((x + k) * 31 + (y + j) * 17 + c * 71) & 255; // prettier-ignore
  return { width: w, height: h, data };
};
/** Where the squares went, as bridge/faces.ts takes them off the page. */
function face() {
  if (squares < 0) return null;
  const o = canvas.orders;
  let r = null;
  for (let i = squares; o[i + 3] === 13 && o[i + 7] === o[i + 8] && i < o.length; i += 9) {
    const [x, y, w] = o.slice(i + 5, i + 8);
    r ??= { x, y, w, h: w, square: w };
    r.w = Math.max(r.w, x + w - r.x);
    r.h = Math.max(r.h, y + w - r.y);
    if (w !== r.square) throw Error('squares of two sizes');
  }
  squares = -1;
  return r;
}

const met = new Map();
let seed = 1;
const nice = row(4711);
const pick = (a) => a[Math.floor(nice() * a.length)];
const near = (d) => (nice() - 0.5) * 2 * d;

/** Runs the old code on one state; what goes to C# is the state itself. */
function run(plan, s) {
  const cam = new THREE.PerspectiveCamera(s.lens.fov, W / H, s.lens.near, s.lens.far);
  cam.position.copy(s.lens.at);
  cam.quaternion.fromArray(s.lens.turn);
  cam.updateMatrixWorld();
  Math.random = row(++seed);
  setTextScale(s.textScale);
  const { lens, spots, outcome, textScale, ...rest } = s;
  void [lens, textScale];
  const blurred = drawVideoOverlay(ctx, {
    ...rest,
    plan,
    review: { outcome },
    camera: cam,
    spot: (part, si) => {
      const p = spots[`${part} ${si ?? 'none'}`];
      return p ? new THREE.Vector3(p.x, p.y, p.z) : null;
    },
  });
  const f = face();
  const page = orders(canvas, names);
  for (const o of page) if (o[0] === 'fillText') { const k = String(o[1]).replace(/\d+/g, '#'); met.set(k, (met.get(k) ?? 0) + 1); } // prettier-ignore
  if (blurred) met.set('a face in squares', (met.get('a face in squares') ?? 0) + 1);
  let small = null;
  if (low?.orders.length > 4) small = orders(low, names);
  if (low) low.width = 480;
  return { s: { ...s, seed }, out: { blurred, face: f, page, small } };
}

/** The camera looks at a place from some way off, nearly straight. */
function lensAt(p, far, off) {
  const a = nice() * 7;
  const at = new THREE.Vector3(p.x + Math.sin(a) * far, p.y + near(far * 0.3), p.z + Math.cos(a) * far);
  const c = new THREE.PerspectiveCamera();
  c.position.copy(at);
  c.lookAt(p.x, p.y, p.z);
  c.rotateY(near(off));
  c.rotateX(near(off));
  c.rotateZ(near(0.1));
  return {
    at: { x: at.x, y: at.y, z: at.z },
    turn: c.quaternion.toArray(),
    fov: pick([40, 74, 90, 100]),
    near: 0.03,
    far: 400,
  };
}

const calls = [...CALLS, 'cartel-shootout'].flatMap((c) => SEEDS.map((n) => [c, n])).concat([['bar-fight', 1], ['birch-produce', 7], ['ride-along', 1]]); // prettier-ignore
for (const [call, n] of calls) {
  const { rec, review, plan } = tape(call, n);
  const said = rec.events.filter((e) => e.text);
  // The player adds these two for calls that have them.
  plan.dispatch = { lines: said.filter((e) => e.type === 'radio').slice(0, 3).map((e, i) => ({ at: 0.5 + i * 5, text: e.text })), hold: 20 }; // prettier-ignore
  if (n === 7)
    plan.clockJumps = [
      { t: 12, clock: '10:02:00' },
      { t: 25.4, clock: '23:59:50' },
    ];
  if (n === 11 && call === 'bank-heist') { delete plan.press; delete plan.news; delete plan.dispatch; } // prettier-ignore
  const captions = said.map((e, i) => {
    const who =
      { speak: 'DRIVER', cmd: 'YOU', radio: 'DISPATCH' }[e.type] ??
      pick(['MRS. ABERNATHY', 'NOTICE', 'SGT. DOZER', 'SUSPECT']);
    const dur = e.dur ?? 2;
    return i % 5 === 4 ? { who, text: e.text, until: e.t + dur + 0.6 } : { who, text: e.text, until: e.t + dur + 3, from: e.t, spoken: e.t + dur }; // prettier-ignore
  });
  const base = (t) => {
    const f = rec.frames[Math.min(rec.frames.length - 1, Math.max(0, Math.round(t * 30)))];
    const all = [f.driver, ...(f.extras ?? [])];
    const spots = {};
    all.forEach((b, i) => {
      for (const [part, y] of [
        ['hand', 1.1],
        ['chest', 1.3],
        ['head', 1.65],
      ]) {
        const p = nice() < 0.12 ? null : { x: b.pos.x + near(0.2), y: b.pos.y + y, z: b.pos.z + near(0.2) };
        spots[`${part} ${i}`] = p;
        if (!i) spots[`${part} none`] = p;
      }
    });
    const who = pick(all).pos;
    return {
      phase: 'play', phaseT: t, t, speed: 1, paused: false, frozen: null, frozenEl: 0, orbit: false, angle: 'body', dark: false,
      captions: captions.filter((c) => (c.from ?? c.until - 3) <= t), outcome: review.outcome, recording: false, faceBlur: false,
      caption: `${call} · Harlow County`, textScale: 1, spots,
      lens: lensAt({ x: who.x, y: who.y + 1.4, z: who.z }, pick([0.2, 0.8, 2, 5, 12, 40]), pick([0.02, 0.3, 0.9, 3])),
    }; // prettier-ignore
  };
  const states = [];
  const add = (t, more = {}) => states.push(run(plan, { ...base(t), ...more }));

  // The whole call in steps, as it is played.
  for (let t = 0; t < rec.duration; t += 0.73)
    add(t, {
      angle: pick(['body', 'body', 'dash', 'sec', 'dog']), faceBlur: nice() < 0.6, speed: pick([1, 1, 4, 1.5, 0.35]), paused: nice() < 0.1,
      recording: nice() < 0.2, clip: nice() < 0.3, textScale: pick([1, 1, 1.25, 1.5]), dark: nice() < 0.08,
      ...(nice() < 0.3 ? { unit: 'OFFICER BRASS' } : {}), ...(nice() < 0.4 ? { secTag: 'QUIK FUEL' } : {}),
      ...(nice() < 0.2 ? { jumped: pick([3.2, 59.7, 61, 119.5, 130]) } : {}), ...(nice() < 0.1 ? { later: pick(['10:02 AM, Quarry Road, North', '9 PM', '']) } : {}),
    }); // prettier-ignore
  for (const h of plan.highlights) for (const u of [-0.01, 0, 0.1, 0.25, h.dur / 2, h.dur - 0.1, h.dur, h.dur + 0.01]) add(h.t + u); // prettier-ignore
  const shot = rec.events.find((e) => e.type === 'shot' && !(e.hit && 'p' in e.hit));
  const round = rec.events.find((e) => e.type === 'shot' && e.hit && 'p' in e.hit);
  const extra = [];
  if (shot)
    extra.push({
      t: shot.t,
      target: null,
      color: '#ffffff',
      label: 'A miss',
      text: '',
      hold: 5,
      orbit: { dist: 3, shot },
    });
  if (round) extra.push({ t: round.t, target: 'hand', si: 1, color: '#ff3b30', label: 'A shell', text: '', hold: 5, orbit: { dist: 3, shot: { ...round, gun: 'shotgun' } } }); // prettier-ignore
  for (const f of [...plan.freezes, ...extra])
    for (const el of [0, 0.4, 1.95, 2.3, 2.9, 3.2, 4.4]) {
      add(f.t, { frozen: f, frozenEl: el, speed: 0.35, faceBlur: true });
      if (!f.orbit) continue;
      const hit = f.orbit.shot?.hit?.p;
      const more = hit ? { lens: lensAt(hit, f.orbit.dist + 2, 0.3) } : {};
      add(f.t, { frozen: f, frozenEl: el, orbit: true, ...more });
      if (el < 2) add(f.t, { frozen: f, frozenEl: el, orbit: true, bullet: { flight: el / 0.4, pellet: el === 0, distance: 3.7 + el * 9 }, clip: true }); // prettier-ignore
    }
  add(3, { orbit: true });
  add(3, { orbit: true, angle: 'dash', faceBlur: true });
  for (const [glitch, black, on] of [[false, false, true], [true, false, true], [true, true, false], [false, true, false], [false, false, false]])
    add(rec.duration, { camOff: { glitch, black, rec: on, lower: 1, reach: 0, press: 0, pitch: 0, roll: 0 }, dark: glitch && black }); // prettier-ignore
  for (const later of ['10:02 AM, Quarry Road, North', '9 PM', '', undefined]) add(8, { dark: true, ...(later === undefined ? {} : { later }) }); // prettier-ignore
  add(5, { fpv: { phase: 'tour', speed: 12.5, dead: false }, faceBlur: true, angle: 'dash' });
  add(5, { fpv: { phase: 'chase', speed: 0 }, orbit: true });
  for (const faceBlur of [false, true]) add(0, { phase: 'intro', faceBlur, textScale: faceBlur ? 1.25 : 1 });
  for (let t = 0; t < 16; t += 0.61) add(0, { phase: 'dispatch', phaseT: t });
  add(0, { phase: 'outro', recording: true });
  add(0, { phase: 'outro', textScale: 1.5 });

  put(
    `${call} ${n}`,
    { plan, out: OUT, states: states.map((x) => x.s) },
    states.map((x) => x.out),
  );
}
const count = (re) => [...met].filter(([k]) => re.test(k)).reduce((s, [, v]) => s + v, 0);
const branches = { rec: /^● REC/, dash: /^DASHCAM/, sec: /^CAM #/, dog: /BISCUIT/, novideo: /^NO VIDEO/, later: /Quarry|^# PM/, freeze: /FREEZE/, impact: /^IMPACT/, pellet: /^PRIMARY PELLET {3}/, bullet: /^BULLET/, path: /^SHOT PATH/, shell: /^PRIMARY PELLET {2}\//, fast: /^▶▶ [\d#.]+×/, slow: /SLOW/, paused: /PAUSED/, jumped: /LATER$/, fpv: /^FPV/, rings: /Officer fires|fires/, faces: /a face in squares/, news: /Public Affairs/ }; // prettier-ignore
const seen = Object.entries(branches).map(([k, re]) => [k, count(re)]);
console.log('overlay branches met: ' + seen.map(([k, v]) => `${k} ${v}`).join(', '));
if (seen.some(([, v]) => !v)) throw Error('a branch was never met');
