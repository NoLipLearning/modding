// The lens's numbers over time, and the sensor that opens slowly and closes fast: the old pass with a graphics card made of paper.
import { pinned, put } from '../kit.mjs';
import { row } from '../filmPen.mjs';
import * as THREE from 'three';
import { createBodycamPass, LENS_K } from '../../../../packages/client/src/render/bodycamPass.ts';
import { setRenderTime } from '../../../../packages/client/src/render/timeOfDay.ts';
import { MAX_CUTS } from '../../../../packages/client/src/render/waterCuts.ts';
import { LENS_DROPS } from '../../../../packages/client/src/render/lensDrops.ts';

// waterCuts.ts and lensDrops.ts got a door to Unity since; without Unity, as here, they still work the old way.
pinned('client/src/render/bodycamPass.ts', 'client/src/render/timeOfDay.ts', 'client/src/render/style.ts');
put('lengths', { kind: 'lengths' }, { MAX_CUTS, LENS_DROPS, LENS_K });
let clock = 0;
globalThis.performance.now = () => clock;

const plain = (v) =>
  typeof v === 'number' ? v : Array.isArray(v) ? v.map(plain) : v.toArray ? v.toArray() : v;
const numbers = (pass) =>
  Object.fromEntries(Object.entries(pass.material.uniforms).filter(([k]) => !k.startsWith('tS') && !k.startsWith('tD')).map(([k, u]) => [k, plain(u.value)])); // prettier-ignore

for (let n = 0; n < 40; n++) {
  const nice = row(n * 97 + 3);
  const pick = (a) => a[Math.floor(nice() * a.length)];
  const [w, h] = pick([
    [1280, 720],
    [1920, 1080],
  ]);
  const pass = createBodycamPass(new THREE.Texture(), new THREE.Texture(), w, h);
  const isAsync = n % 4 !== 3;
  const steps = [];
  const out = [{ numbers: numbers(pass) }];
  let log = [];
  let wait = null;
  let light = 0;
  const fill = (buf) => {
    for (let i = 0; i < buf.length; i++) buf[i] = Math.max(0, Math.min(255, light + ((i * 37) % 23) - 11));
  };
  const renderer = {
    capabilities: { isWebGL2: isAsync || n % 8 === 3 },
    setRenderTarget() {},
    render: () => log.push('draw'),
    readRenderTargetPixels: (...a) => (log.push(`read ${a.slice(1, 5)}`), fill(a[5])),
  };
  if (isAsync) renderer.readRenderTargetPixelsAsync = (_rt, x, y, wide, high, buf) => (log.push(`read ${[x, y, wide, high]}`), new Promise((ok, no) => (wait = { ok, no, buf }))); // prettier-ignore
  let exposure = 1.6;
  let mood = nice() * 255;
  const vec = (k) => Array.from({ length: k }, () => Array.from({ length: 4 }, () => nice() * 9 - 3));
  for (let i = 0; i < 160; i++) {
    if (nice() < 0.05) mood = nice() * 255;
    const s = { now: (clock += nice() * 40), light: Math.floor(mood + nice() * 20), dt: pick([1 / 60, 1 / 30, 0.1]), reset: nice() < 0.03, time: pick([null, 'day', 'dusk', 'night']), bloom: nice() < 0.5, answer: pick(['', 'ok', 'ok', 'ok', 'no']) }; // prettier-ignore
    const p = (s.p = { damage: nice(), angVel: nice() * 20, rollShutter: nice() - 0.5, flash: nice(), recon: nice() < 0.15, fade: pick([0, 1, nice()]) }); // prettier-ignore
    if (nice() < 0.6) p.fx = pick([0, 0.5, 1]);
    if (nice() < 0.4) p.trip = nice() * 1.2;
    if (nice() < 0.4) p.wet = nice();
    if (nice() < 0.4) p.muck = pick([null, { what: 'dye', k: nice() }, { what: 'sugar', k: nice() }]);
    if (nice() < 0.3)
      s.smoke = {
        banks: vec(4),
        from: vec(MAX_CUTS),
        to: vec(MAX_CUTS),
        eye: vec(4).flat(),
        lens: [nice(), nice()],
      };
    if (nice() < 0.4) s.drops = [...new Float32Array(vec(LENS_DROPS).flat())];
    if (nice() < 0.1)
      s.depth = [0.03 + nice(), 100 + nice() * 400, pick([768, 1280, 2304]), pick([432, 720, 1296])];
    steps.push(s);

    light = s.light;
    if (wait && s.answer) {
      const { ok, no, buf } = wait;
      wait = null;
      if (s.answer === 'ok') {
        fill(buf);
        ok();
      } else no(Error('lost'));
      for (let k = 0; k < 6; k++) await null;
    }
    if (s.reset) {
      pass.resetExposure();
      exposure = 1.6;
    }
    exposure = pass.measureExposure(renderer, exposure, s.dt);
    setRenderTime(s.time);
    const four = (a) => a.map((v) => new THREE.Vector4(...v));
    const smoke = s.smoke && { banks: four(s.smoke.banks), from: four(s.smoke.from), to: four(s.smoke.to), eye: new THREE.Matrix4().fromArray(s.smoke.eye), lens: new THREE.Vector2(...s.smoke.lens) }; // prettier-ignore
    pass.setUniforms({ ...p, ...(smoke ? { smoke } : {}), ...(s.drops ? { drops: new Float32Array(s.drops) } : {}) }, exposure, s.bloom); // prettier-ignore
    if (s.depth) pass.setDepth(...s.depth);
    out.push({ exposure, numbers: numbers(pass), log });
    log = [];
  }
  put(`lens ${n}`, { kind: 'lens', w, h, isAsync, steps }, out);
}
