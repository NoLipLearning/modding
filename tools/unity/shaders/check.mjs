/**
 * Holds the shader functions made for Unity (packages/unity/Assets/Shaders/More.hlsl) against today's game.
 *   node tools/unity/shaders/check.mjs [folder for pictures]     needs `glslangValidator` and `spirv-cross` on the path
 * For every look: the browser's own shader code is taken out of the material itself (three.js, not a copy), Unity's
 * function is turned into the same language, and both draw the same 256 x 256 numbers a few times over, with random
 * places, wounds and settings. Then the two pictures are taken away from each other.
 * A pixel is off when any of its colours is more than 1/255 away. Up to 0.3% may be: noise made from the last digits of a
 * number does not round the same way twice. With a folder: a sheet with the browser on top and Unity's below.
 */
/* global document, Buffer */
import { execFileSync } from 'node:child_process';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { build } from 'esbuild';
import { chromium } from 'playwright';

const root = resolve(fileURLToPath(import.meta.url), '../../../..');
const work = mkdtempSync(join(tmpdir(), 'looks-'));
const render = join(root, 'packages/client/src/render');

// ---- the browser's materials, asked for their own code ----
writeFileSync(
  join(work, 'in.ts'),
  `import * as THREE from 'three';
import { clothed, hanging } from '${render}/sculpt/fabric';
import { sharpEdges } from '${render}/sculpt/edges';
import { createDetail } from '${render}/sculpt/clothDetail';
import { createDots } from '${render}/sculpt/dots';
import { createRaccoonFlock } from '${render}/raccoonRig';
import { LOOKS } from '${render}/raccoonMesh';
import { createWaterSurface } from '${render}/water/waterSurface';
import { WaterGrid } from '${render}/water/waterGrid';
import { createDyeSmoke } from '${render}/dyeSmoke';
import { flames } from '${render}/flames';
import { createSprayMist } from '${render}/sprayMist';
import { bodyLit } from '${render}/bodyLight';
import { createBodycamPass } from '${render}/bodycamPass';
const toon = () => new THREE.MeshToonMaterial();
const find = (o: THREE.Object3D, k: string) => { let m: any; o.traverse((x: any) => { if (x.material?.[k]) m ??= x.material; }); return m; };
const scene = new THREE.Scene(), cam = new THREE.PerspectiveCamera();
createRaccoonFlock(scene, LOOKS.young, 4);
const air = new THREE.Scene(); createSprayMist(air, cam); air.add(cam);
const t = new THREE.Texture();
export const mats: Record<string, any> = {
  cloth: clothed(toon(), { value: null }), hanging: hanging(toon(), 'wool'), edge: sharpEdges(toon()),
  dots: createDots(toon(), new THREE.Vector3(1, 1, 1)).material, light: bodyLit(toon()),
  stain: createDetail(toon()).material,
  raccoon: find(scene, 'isMeshToonMaterial'), water: createWaterSurface(new WaterGrid()).mesh.material,
  dye: createDyeSmoke().points.material, fire: find(flames('f', [{ x: 1, z: 0, r: 1, h: 1 } as any]).group, 'isShaderMaterial'),
  sting: find(air, 'isShaderMaterial'), lens: createBodycamPass(t, t, 256, 256).material,
};`,
);
await build({
  entryPoints: [join(work, 'in.ts')],
  outfile: join(work, 'in.mjs'),
  bundle: true,
  platform: 'node',
  format: 'esm',
  logLevel: 'error',
  nodePaths: [join(root, 'node_modules')],
  alias: {
    '@ci/sim': join(root, 'packages/sim/src/index.ts'),
    '@ci/shared': join(root, 'packages/shared/src/index.ts'),
  },
});
const { mats } = await import(pathToFileURL(join(work, 'in.mjs')).href);

const SPOTS = ['common', 'map_fragment', 'color_fragment', 'normal_fragment_maps', 'emissivemap_fragment', 'opaque_fragment']; // prettier-ignore
/** What a toon material does to a colour, on its own: `given` says what its varyings are here. */
function patched(mat, given, more = '') {
  const s = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  s.vertexShader = '#include <common>\nvoid main() {\n#include <begin_vertex>\n}';
  s.fragmentShader = `#include <common>
void main(){ vec4 diffuseColor=vec4(v0.rgb,1.); vec3 totalEmissiveRadiance=vec3(0.); vec3 outgoingLight=v0.rgb; ${more}
${SPOTS.slice(1)
  .map((n) => `#include <${n}>`)
  .join('\n')}
OUT }`;
  mat.onBeforeCompile(s, null);
  return front(s.fragmentShader.replace(/#include <\w+>/g, ''), given);
}
const front = (code, given) => {
  const own = new Set();
  code = code.replace(/varying\s+\w+\s+([\w\s,]+);/g, (_, names) => {
    names.split(',').forEach((n) => own.add(n.trim()));
    return '';
  });
  for (const n of own) if (n !== 'vUv' && !(n in given)) throw new Error(`nobody says what ${n} is`);
  return `${Object.entries(given)
    .map(([k, v]) => `#define ${k} (${v})`)
    .join('\n')}\n${code}`;
};
const colour = (code) => code.replace(/OUT/g, 'gl_FragColor=vec4(diffuseColor.rgb,1.);');

// ---- the looks: the browser's code, Unity's call, the size of the numbers (v0 is the colour), and the settings ----
const rnd = (() => {
  let a = 11;
  return () => ((a = (a * 48271) % 2147483647) - 1) / 2147483646;
})();
const R = (lo, hi) => lo + (hi - lo) * rnd();
const list = (n, f) => Array.from({ length: n }, (_, i) => f(i)).flat();
const unit = () => {
  const v = [R(-1, 1), R(-1, 1), R(-1, 1)];
  const l = Math.hypot(...v);
  return v.map((x) => x / l);
};
const NAT = [0.02, 0.5];
const same = (names) => (u) => Object.fromEntries(names.map(([a, b, f]) => [b, f ? f(u) : u[a]]));
const looks = {
  edge: {
    web: colour(patched(mats.edge, { vEdge: 'v1' })),
    unity: 'float4(PdEdge(v0.rgb, v1), 1)',
    v: [NAT, [-0.2, 1]],
    runs: 3,
  },
  cloth: {
    web: colour(
      patched(
        mats.cloth,
        { clAt: 'v1.xyz', clM: '(v1.xyz*.9)', clN: 'v2.xyz', clKind: 'abs(v3)', clPaint: 'vec3(part,abs(v4.xy))' },
        'vec3 normal=normalize(v2.xyz), vViewPosition=v4.xyz+vec3(0.,0.,1.);',
      ),
    ), // prettier-ignore
    head: 'uniform float part;',
    unityHead: 'float part;',
    unity:
      'float4(PdShine(PdCloth(v0.rgb, v1.xyz, v2.xyz, v1.xyz * 0.9, abs(v3), float3(part, abs(v4.xy))), abs(v3.w), normalize(v2.xyz), v4.xyz + float3(0, 0, 1)), 1)',
    v: [NAT, [-0.22, 0.22], [-1, 1], [-1, 1], [-1, 1]],
    runs: 10,
    set: (i) => ({ part: i }),
    tex: { uPaint: ['_PdPicture', 'picture'] },
  },
  hanging: {
    web: colour(patched(mats.hanging, { clM: 'v1.xyz' })),
    unity: 'float4(PdHanging(v0.rgb, _PdKind, v1.xyz), 1)',
    unityHead: 'float4 _PdKind;',
    v: [NAT, [-0.12, 0.12]],
    runs: 3,
    set: (i) => ({ uKind: [[1, 0, 0, 0], [0.5, 0.45, 0, 0], [0, 0, 1, 0]][i] }), // prettier-ignore
    say: same([['uKind', '_PdKind']]),
  },
  stain: {
    web: colour(
      patched(
        mats.stain,
        { pdHere: 'v1.xyz', pdCloth: 'abs(v2.x)' },
        'vec3 normal=vec3(0.,0.,1.), vViewPosition=normal;',
      ),
    ),
    unity: 'float4(PdStain(v0.rgb, v1.xyz, abs(v2.x)), 1)',
    v: [NAT, [-0.2, 0.2], [0.3, 1]],
    runs: 5,
    set: (i) => ({
      pdCenters: list(8, () => [R(-0.12, 0.12), R(-0.05, 0.15), R(-0.1, 0.1), rnd() < 0.15 ? -1 : rnd()]),
      pdSize: list(8, () => R(0.7, 1.6)),
      pdCount: i + 2,
      pdDown: i ? unit() : [0, -1, 0],
      pdWidth: i === 2 ? 1.4 : 1,
      uBodyCam: 0,
      uBodyLight: 0,
    }),
    say: same([['pdCenters', '_PdStainAt'], ['pdSize', '_PdStainSize'], ['pdCount', '_PdStainN'], ['', '_PdStainDown', (u) => [...u.pdDown, u.pdWidth]]]), // prettier-ignore
  },
  dots: {
    web: colour(patched(mats.dots, { vDot: 'v1.xyz' })),
    unity: 'float4(PdDots(v0.rgb, v1.xyz), 1)',
    v: [NAT, [-0.1, 0.1]],
    runs: 4,
    set: (i) => ({
      dotAt: list(8, () => [R(-0.07, 0.07), R(-0.05, 0.07), R(-0.05, 0.05), R(0.006, 0.02)]),
      dotAge: list(8, () => (rnd() < 0.15 ? -1 : rnd())),
      dotN: i * 2 + 2,
      dotDown: i ? unit() : [0, -1, 0],
    }),
    say: same([['dotAt', '_PdDotAt'], ['dotAge', '_PdDotAge'], ['dotN', '_PdDotN'], ['', '_PdDotDown', (u) => [...u.dotDown, 0]]]), // prettier-ignore
  },
  light: {
    web: patched(mats.light, { nothing: '0' }, 'vec3 normal=v1.xyz, vViewPosition=v2.xyz;').replace(
      'OUT',
      'gl_FragColor=vec4(outgoingLight,1.);',
    ),
    unity: 'float4(PdRollOff(v0.rgb + PdBodyLight(v0.rgb, v1.xyz, v2.xyz, _PdB.x), _PdB.y), 1)',
    unityHead: 'float4 _PdB;',
    v: [NAT, [-1, 1], [-6, 6]],
    runs: 3,
    set: (i) => ({ uBodyLight: [0.32, 0.1, 0.32][i], uBodyCam: [1.6, 0.4, 4][i] }),
    say: same([['', '_PdB', (u) => [u.uBodyLight, u.uBodyCam, 0, 0]]]),
  },
  raccoon: {
    web: patched(mats.raccoon, {
      vRest: '(v1.xyz*zoom+mid)',
      vRestN: 'normalize(v2.xyz)',
      vKind: 'kind',
      vMood: 'mood',
      vRow: '1.',
    }).replace('OUT', 'gl_FragColor=vec4(diffuseColor.rgb+totalEmissiveRadiance,1.);'),
    head: 'uniform float kind,zoom; uniform vec3 mid; uniform vec4 mood;',
    unityHead: 'float4 _K, _Mid, _Mood;',
    unity: '0; float g; float3 c = PdRaccoon(v1.xyz * _K.y + _Mid.xyz, normalize(v2.xyz), _K.x, _Mood, 1, g); o = float4(c + g, 1)', // prettier-ignore
    v: [NAT, [-1, 1], [-1, 1]],
    runs: 27,
    set: (i) => {
      const u = Object.fromEntries(
        ['headC', 'headK', 'eyeL', 'eyeR'].map((k) => [k, shaderOf(mats.raccoon)[k].value.toArray()]),
      );
      for (const k of ['sock', 'bodyY', 'tail0']) u[k] = shaderOf(mats.raccoon)[k].value;
      const kind = i % 9;
      const by = { 0: [0, 0.17, 0.02], 2: [0, 0.2, u.tail0 - 0.15], 3: [0.05, 0.04, 0.05], 4: i % 2 ? u.eyeL : u.eyeR, 6: [0, u.headC[1] - 0.013, u.headC[2] + 0.1] }; // prettier-ignore
      return {
        ...u,
        kind: kind === 0 && i > 9 ? 0.25 : kind,
        zoom: { 0: 0.16, 2: 0.2, 3: 0.05, 4: 0.02, 6: 0.014 }[kind] ?? 0.12,
        mid: by[kind] ?? u.headC,
        mood: [i > 8 ? 1 : 0, i > 8 ? 5 : 0, i > 17 ? 2 : 0, i > 8 ? 0.8 : 0],
      };
    },
    say: same([['headC', '_PdHeadC', (u) => [...u.headC, 0]], ['headK', '_PdHeadK'], ['', '_PdEyeL', (u) => [...u.eyeL, 0]], ['', '_PdEyeR', (u) => [...u.eyeR, 0]], ['', '_PdFur', (u) => [u.tail0, u.sock, u.bodyY, 0]], ['', '_K', (u) => [u.kind, u.zoom, 0, 0]], ['', '_Mid', (u) => [...u.mid, 0]], ['mood', '_Mood']]), // prettier-ignore
    tex: { bones: ['_PdBones', 'bones'] },
  },
  // What moves a corner is drawn as if it were a colour.
  bones: {
    web: boned(),
    head: 'uniform float kind, burst;',
    unityHead: 'float4 _K;',
    unity: '0; float4 w = abs(v2); w /= dot(w, 1); float3x4 m = PdRaccoonBones(floor(abs(v3) * 31), w, 1); float4 mood = PdRaccoonMood(1); mood.z = _K.y; float3 p = PdRaccoonGone(mul(m, float4(v1.xyz, 1)), _K.x, mood); o = float4(p.xy + p.z * 3, normalize(mul((float3x3)m, v0.xyz)).xy)', // prettier-ignore
    v: [
      [-1, 1],
      [-0.3, 0.3],
      [0.1, 1],
      [-1, 1],
    ],
    runs: 3,
    set: (i) => ({ kind: [1, 0, 2][i], burst: [0, 1, 0][i] }),
    say: same([['', '_K', (u) => [u.kind, u.burst, 0, 0]]]),
    tex: { bones: ['_PdBones', 'moved'] },
  },
  turn: {
    web: 'void main(){ mat3 m=mat3(v1.xyz+vec3(1.,0.,0.),v2.xyz+vec3(0.,2.,0.),v3.xyz+vec3(0.,0.,.5)); gl_FragColor=vec4(normalize(transpose(inverse(m))*v0.xyz),1.); }',
    unity: 'float4(PdTurnNormal(transpose(float3x3(v1.xyz + float3(1, 0, 0), v2.xyz + float3(0, 2, 0), v3.xyz + float3(0, 0, 0.5))), v0.xyz), 1)', // prettier-ignore
    v: [
      [-1, 1],
      [-0.3, 0.3],
      [-0.3, 0.3],
      [-0.2, 0.2],
    ],
    runs: 2,
  },
  water: {
    web: colour(patched(mats.water, { vCell: '(v1.xy*.5+vec2(32.))' })),
    unity: '0; clip(PdWaterEdge(v1.xy * 0.5 + 32, 64)); o = float4(v0.rgb, 1)',
    v: [NAT, [-60, 60]],
    runs: 2,
    tex: { uDepths: ['_PdDepths', 'depths'] },
  },
  dye: {
    web: front(mats.dye.fragmentShader, {
      vLeft: 'abs(v1.x)',
      vOwn: 'own',
      gl_PointCoord: 'vec2(vUv.x,1.-vUv.y)',
    }),
    head: 'uniform float own;',
    unityHead: 'float own;',
    unity: '0; o = PdDyePuff(uv, abs(v1.x), own, float3(0.34, 0.008, 0.1), float3(0.95, 0.07, 0.34)); clip(o.a - 0.004)', // prettier-ignore
    v: [NAT, [0.1, 1]],
    runs: 3,
    set: (i) => ({ own: [0.1, 0.55, 0.93][i], dark: [0.34, 0.008, 0.1], light: [0.95, 0.07, 0.34] }),
  },
  fire: { web: front(mats.fire.fragmentShader, {}), unity: 'PdFireGlow(uv)', v: [NAT], runs: 1 },
  sting: {
    web: front(mats.sting.fragmentShader, {}),
    unity: 'PdSting(uv, _PdB.x, _PdB.y)',
    unityHead: 'float4 _PdB;',
    v: [NAT],
    runs: 2,
    set: (i) => ({ uSting: [1, 0.4][i], uTime: [3.3, 17][i] }),
    say: same([['', '_PdB', (u) => [u.uSting, u.uTime, 0, 0]]]),
  },
  lens: {
    web: front(mats.lens.fragmentShader, {}),
    unityFirst: `Texture2D _S; SamplerState sampler_S; Texture2D _D; SamplerState sampler_D;
#define PD_SCENE(uv) _S.Sample(sampler_S, uv).rgb
#define PD_BLUR(uv, bias) _S.SampleBias(sampler_S, uv, bias).rgb
#define PD_AWAY(uv) (2 * 0.03 * 400 / (400.03 - (_D.Sample(sampler_D, uv).r * 2 - 1) * 399.97))`,
    unity: 'float4(PdBodycam(uv, pixel), 1)',
    v: [NAT],
    runs: 12,
    set: (i) => {
      const on = (...k) => k.includes(i);
      return {
        uRes: [256, 256],
        uTexel: [1 / 256, 1 / 256],
        uNear: 0.03,
        uFar: 400,
        uOutline: on(1) ? 0 : 1,
        uOutlineCol: [0.078, 0.102, 0.18],
        uTime: R(1, 60),
        uExposure: R(0.6, 1.6),
        uDistort: on(9) ? 0 : 0.34,
        uBlock: on(2) ? 0.55 : 0,
        uRoll: on(2) ? 0.05 : 0,
        uDamage: on(3) ? 0.9 : 0,
        uGrain: 0.055,
        uFlash: on(4) ? 0.6 : 0,
        uRecon: on(9) ? 1 : 0,
        uFade: on(4) ? 0.3 : 0,
        uBloom: 1,
        uBloomCut: on(1) ? 0.45 : 0,
        uMip: 0,
        uSat: 0.86,
        uTrip: on(5) ? 0.7 : on(11) ? 1.1 : 0,
        uWet: on(6) ? 1 : on(11) ? 0.5 : 0,
        uSmoke: on(7, 11) ? 1 : 0,
        uSmokeCol: [0.31, 0.32, 0.32],
        uSmokeLens: [0.9, 0.7],
        uSmokeEye: [0.8, 0, -0.6, 0, 0, 1, 0, 0, 0.6, 0, 0.8, 0, 1, 1.6, 4, 1],
        uSmokeBanks: [0, -2, 6, 0.6, -5, -8, 4, 0.5, 3, 1, 2, 0.5, 0, 0, 0, 0],
        uCutFrom: list(12, (k) => (k < 5 ? [R(-3, 3), R(0, 2), R(-6, 2), k === 2 ? 1 : 0.55] : [0, 0, 0, 0])),
        uCutTo: list(12, () => [R(-3, 3), R(0, 2), R(-6, 2), 0.55]),
        uMuck: on(8) ? [0.87, 0.07, 0.47, 0.7] : on(10) ? [0.96, 0.95, 0.92, 0.8] : [0, 0, 0, 0],
        uDust: on(10) ? 1 : 0,
        uDrops: list(6, () =>
          on(3, 11) ? [R(0.1, 0.9), R(0.3, 0.9), R(0.012, 0.04), R(0, 9)] : [0, 0, 0, -1],
        ),
      };
    },
    say: (u) => ({
      _PdRes: [...u.uRes, 0, 0],
      _PdTexel: [...u.uTexel, 0, 0],
      _PdOutlineCol: [...u.uOutlineCol, u.uOutline],
      _PdSmokeCol: [...u.uSmokeCol, u.uSmoke],
      _PdSmokeLens: [...u.uSmokeLens, 0, 0],
      _PdSmokeEye: u.uSmokeEye,
      _PdSmokeBanks: u.uSmokeBanks,
      _PdCutFrom: u.uCutFrom,
      _PdCutTo: u.uCutTo,
      _PdMuck: u.uMuck,
      _PdDrops: u.uDrops,
      _PdTime: u.uTime,
      _PdExposure: u.uExposure,
      _PdDistort: u.uDistort,
      _PdBlock: u.uBlock,
      _PdRoll: u.uRoll,
      _PdDamage: u.uDamage,
      _PdGrainK: u.uGrain,
      _PdFlash: u.uFlash,
      _PdRecon: u.uRecon,
      _PdFade: u.uFade,
      _PdBloomK: u.uBloom,
      _PdBloomCut: u.uBloomCut,
      _PdMip: u.uMip,
      _PdSat: u.uSat,
      _PdTrip: u.uTrip,
      _PdWetK: u.uWet,
      _PdDust: u.uDust,
    }),
    tex: { tScene: ['_S', 'scene'], tDepth: ['_D', 'far'] },
  },
};
/** The raccoon's own code for moving its corners, with the corner made of our numbers. */
function boned() {
  const s = { uniforms: {}, fragmentShader: '' };
  s.vertexShader =
    '#include <common>\nvoid main(){\n#include <beginnormal_vertex>\n#include <begin_vertex>\n gl_FragColor=vec4(transformed.xy+transformed.z*3.,objectNormal.xy); }';
  mats.raccoon.onBeforeCompile(s, null);
  return front(
    s.vertexShader
      .replace(/attribute\s+\w+\s+\w+;/g, '')
      .replace(/varying\s+(\w+)\s+(\w+);/g, '$1 $2;')
      .replace(/(vMood=texelFetch\(.*?,0\);)/, '$1 vMood.z=burst;'),
    { bone: 'floor(abs(v3)*31.)', boneW: '(abs(v2)/dot(abs(v2),vec4(1.)))', iRow: '1.', position: 'v1.xyz', normal: 'v0.xyz' }, // prettier-ignore
  );
}
function shaderOf(mat) {
  const s = { uniforms: {}, vertexShader: '', fragmentShader: '' };
  mat.onBeforeCompile(s, null);
  return s.uniforms;
}

// ---- Unity's side, turned into the browser's language ----
const run = (cmd, args) => {
  try {
    const said = execFileSync(cmd, args, { encoding: 'utf8' });
    if (said.includes('Missing functionality')) throw new Error(said);
    return said;
  } catch (e) {
    throw new Error(`${cmd}: ${e.stdout || e.message}`, { cause: e });
  }
};
const jobs = Object.entries(looks).map(([name, l]) => {
  const vs = l.v.map((_, i) => `float4 v${i} : TEXCOORD${i}`).join(', ');
  const hlsl = join(work, `${name}.hlsl`);
  writeFileSync(
    hlsl,
    `${l.unityFirst ?? ''}\n#include "More.hlsl"\n${l.unityHead ?? ''}
float4 main(${vs}, float2 uv : TEXCOORD9, float4 at : SV_Position) : SV_Target { float2 pixel = at.xy; float4 o = ${l.unity}; return o; }`,
  );
  const spv = join(work, `${name}.spv`);
  run(process.env.GLSLANG ?? 'glslangValidator', ['-D', '-V', '-S', 'frag', '-e', 'main', '--amb', '--aml', `-I${root}/packages/unity/Assets/Shaders`, '-o', spv, hlsl]); // prettier-ignore
  const unity = run(process.env.SPIRV_CROSS ?? 'spirv-cross', [spv, '--es', '--version', '300'])
    .replace(/\b(\w+_)?(v\d|uv)\b(?=;|[^\w])/g, (m, pre, n) => (pre ? m : n === 'uv' ? 'vUv' : n))
    .replace(/precision mediump float;/, 'precision highp float;');
  return {
    name,
    v: l.v,
    web: `#version 300 es
precision highp float; precision highp int; precision highp sampler2D;
#define texture2D texture
${l.v.map((_, i) => `in vec4 v${i};`).join('')} in vec2 vUv;
out vec4 pdOut;
#define gl_FragColor pdOut
${l.head ?? ''}
${l.web.replace(/#include <\w+>/g, '').replace(/uniform highp/g, 'uniform')}`,
    unity,
    tex: l.tex ?? {},
    runs: Array.from({ length: l.runs }, (_, i) => {
      const u = l.set?.(i) ?? {};
      return {
        web: u,
        unity: l.say ? l.say(u) : u,
        lines: l.v.map(([lo, hi]) =>
          list(4, () => [(lo + hi) / 2 + (R(-0.3, 0.3) * (hi - lo)) / 2, (hi - lo) / 2, R(0, 6.28)]),
        ),
      };
    }),
  };
});
if (process.env.KEEP) for (const j of jobs) for (const k of ['web', 'unity']) writeFileSync(join(process.env.KEEP, `${j.name}.${k}.glsl`), j[k]); // prettier-ignore

// ---- both drawn by a real browser ----
const browser = await chromium.launch();
const page = await browser.newPage();
const said = await page.evaluate((jobs) => {
  const N = 256;
  const c = document.createElement('canvas');
  const gl = c.getContext('webgl2');
  gl.getExtension('EXT_color_buffer_float');
  gl.getExtension('OES_texture_float_linear');
  gl.bindVertexArray(gl.createVertexArray());
  const noise = (() => {
    let a = 5;
    return () => ((a = (a * 48271) % 2147483647) - 1) / 2147483646;
  })();
  const texture = (w, h, f, how = {}) => {
    const t = gl.createTexture();
    gl.bindTexture(gl.TEXTURE_2D, t);
    const d = new Float32Array(w * h * 4);
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) d.set(f(x, y), (y * w + x) * 4);
    gl.texImage2D(gl.TEXTURE_2D, 0, how.exact ? gl.RGBA32F : gl.RGBA16F, w, h, 0, gl.RGBA, gl.FLOAT, d);
    if (how.mips) gl.generateMipmap(gl.TEXTURE_2D);
    const smooth = how.mips ? gl.LINEAR_MIPMAP_LINEAR : how.exact ? gl.NEAREST : gl.LINEAR;
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, smooth);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, how.exact ? gl.NEAREST : gl.LINEAR);
    for (const k of ['S', 'T']) gl.texParameteri(gl.TEXTURE_2D, gl[`TEXTURE_WRAP_${k}`], gl.CLAMP_TO_EDGE);
    return t;
  };
  const blob = (x, y, k) => Math.sin(x * 0.11 * k + Math.sin(y * 0.07 * k)) * Math.cos(y * 0.09 * k);
  const pictures = {
    picture: texture(352, 460, (x, y) => [0.5 + 0.5 * blob(x, y, 1), 0.5 + 0.5 * blob(y, x, 1.3), (x % 16) / 16, blob(x, y, 0.4) > 0 ? 1 : 0], { mips: true }), // prettier-ignore
    scene: texture(256, 256, (x, y) => [0.35 + 0.35 * blob(x, y, 1), 0.3 + 0.3 * blob(y, x, 0.7), 0.2 + 0.2 * blob(x, y, 2), 1].map((v) => v * (blob(x, y, 0.5) > 0.7 ? 5 : 1)), { mips: true }), // prettier-ignore
    far: texture(256, 256, (x, y) => {
      const z = (blob(x, y, 0.5) > 0.2 ? 3 : 12) + x / 64;
      return [((400.03 - (2 * 0.03 * 400) / z) / 399.97 + 1) / 2, 0, 0, 1];
    }, { exact: true }), // prettier-ignore
    depths: texture(64, 64, (x, y) => [Math.max(0, 0.006 * blob(x, y, 4) + 0.002), 0, 0, 1]),
    moved: texture(102, 4, () => [noise(), noise(), noise(), noise()].map((v) => v * 2 - 1), { exact: true }), // prettier-ignore
    bones: texture(102, 4, (x) => (x < 97 ? [0, 0, 0, 0] : [noise() * 0.16 - 0.08, 0.1 + noise() * 0.2, noise() * 0.4 - 0.2, 0.03 + noise() * 0.05]), { exact: true }), // prettier-ignore
  };
  const program = (job, side) => {
    const p = gl.createProgram();
    const vs = `#version 300 es
${job.v.map((_, i) => `out highp vec4 v${i}; uniform vec3 l${i}[4];`).join('\n')} out highp vec2 vUv;
void main(){ vec2 q=vec2(gl_VertexID==1?3.:-1., gl_VertexID==2?3.:-1.); vUv=q*.5+.5; gl_Position=vec4(q,0.,1.);
${job.v.map((_, i) => `for(int k=0;k<4;k++) v${i}[k]=l${i}[k].x+l${i}[k].y*(q.x*cos(l${i}[k].z)+q.y*sin(l${i}[k].z));`).join('\n')} }`;
    for (const [kind, code] of [
      [gl.VERTEX_SHADER, vs],
      [gl.FRAGMENT_SHADER, job[side]],
    ]) {
      const s = gl.createShader(kind);
      gl.shaderSource(s, code);
      gl.compileShader(s);
      if (!gl.getShaderParameter(s, gl.COMPILE_STATUS))
        throw new Error(`${job.name}, ${side}: ${gl.getShaderInfoLog(s)}`);
      gl.attachShader(p, s);
    }
    gl.linkProgram(p);
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(`${job.name}, ${side}: ${gl.getProgramInfoLog(p)}`);
    return p;
  };
  const target = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, target);
  gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA32F, N, N);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, target, 0);
  gl.viewport(0, 0, N, N);
  const draw = (job, side, p, r) => {
    gl.useProgram(p);
    r.lines.forEach((l, i) => gl.uniform3fv(gl.getUniformLocation(p, `l${i}`), l));
    const missed = new Set(Object.keys(r[side]));
    const block = gl.getUniformBlockIndex(p, '_Global');
    let data = null;
    if (block !== gl.INVALID_INDEX)
      data = new Float32Array(gl.getActiveUniformBlockParameter(p, block, gl.UNIFORM_BLOCK_DATA_SIZE) / 4);
    let unit = 0;
    const unset = [];
    for (let i = 0; i < gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS); i++) {
      const a = gl.getActiveUniform(p, i);
      const name = a.name.replace(/\[0\]$/, '').replace(/^.*\./, '');
      if (/^l\d$/.test(name)) continue;
      const at = gl.getUniformLocation(p, a.name);
      if (a.type === gl.SAMPLER_2D) {
        const [, picture] = Object.entries(job.tex).find(([web, [unity]]) =>
          side === 'web' ? web === name : name.includes(unity),
        )[1]; // prettier-ignore
        gl.activeTexture(gl.TEXTURE0 + unit);
        gl.bindTexture(gl.TEXTURE_2D, pictures[picture]);
        gl.uniform1i(at, unit++);
        continue;
      }
      if (!(name in r[side])) {
        // Unity's side brings all of its settings along; only those it reads count.
        if (side === 'web' || job.unity.includes(`.${name}`)) unset.push(name);
        continue;
      }
      missed.delete(name);
      const v = [r[side][name]].flat();
      const size = { [gl.FLOAT]: 1, [gl.INT]: 1, [gl.FLOAT_VEC2]: 2, [gl.FLOAT_VEC3]: 3, [gl.FLOAT_VEC4]: 4, [gl.FLOAT_MAT4]: 16 }[a.type]; // prettier-ignore
      if (at) {
        if (a.type === gl.INT) gl.uniform1i(at, v[0]);
        else if (size === 16) gl.uniformMatrix4fv(at, false, v);
        else gl[`uniform${size}fv`](at, v);
        continue;
      }
      const ask = (k) => gl.getActiveUniforms(p, [i], gl[k])[0];
      const from = ask('UNIFORM_OFFSET') / 4;
      const step = ask('UNIFORM_ARRAY_STRIDE') / 4;
      for (let k = 0; k < v.length; k++)
        data[from + (size === 16 ? k : Math.floor(k / size) * step + (k % size))] = v[k]; // prettier-ignore
    }
    if (unset.length) throw new Error(`${job.name}, ${side}: nobody set ${unset}`);
    if (data) {
      const b = gl.createBuffer();
      gl.bindBufferBase(gl.UNIFORM_BUFFER, 0, b);
      gl.bufferData(gl.UNIFORM_BUFFER, data, gl.STREAM_DRAW);
      gl.uniformBlockBinding(p, block, 0);
    }
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    const out = new Float32Array(N * N * 4);
    gl.readPixels(0, 0, N, N, gl.RGBA, gl.FLOAT, out);
    if (gl.getError()) throw new Error(`${job.name}, ${side}: it would not draw`);
    return out;
  };
  return jobs.map((job) => {
    const [web, unity] = ['web', 'unity'].map((s) => program(job, s));
    const sheet = document.createElement('canvas');
    sheet.width = N * Math.min(12, job.runs.length);
    sheet.height = N * 2;
    const ink = sheet.getContext('2d');
    const runs = job.runs.map((r, n) => {
      const a = draw(job, 'web', web, r);
      const b = draw(job, 'unity', unity, r);
      let off = 0;
      let most = 0;
      let bad = 0;
      let [lo, hi] = [Infinity, -Infinity];
      for (let i = 0; i < a.length; i += 4) {
        let d = 0;
        for (let k = 0; k < 4; k++) {
          if (!Number.isFinite(a[i + k]) || !Number.isFinite(b[i + k])) bad++;
          d = Math.max(d, Math.abs(a[i + k] - b[i + k]));
        }
        if (d > 1 / 255) off++;
        most = Math.max(most, d);
        const l = a[i] + a[i + 1] + a[i + 2] + a[i + 3];
        lo = Math.min(lo, l);
        hi = Math.max(hi, l);
      }
      if (n < 12)
        [a, b].forEach((px, k) => {
          const im = ink.createImageData(N, N);
          for (let i = 0; i < px.length; i++) {
            const o = ((N - 1 - ((i >> 2) >> 8)) * N + ((i >> 2) & 255)) * 4 + (i & 3);
            im.data[o] = (i & 3) === 3 ? 255 : 255 * Math.min(1, Math.max(0, px[i])) ** (job.name === 'lens' ? 1 : 1 / 2.2); // prettier-ignore
          }
          ink.putImageData(im, n * N, k * N);
        });
      return { off: off / (N * N), most, bad, range: hi - lo };
    });
    return { name: job.name, runs, png: sheet.toDataURL().split(',')[1] };
  });
}, jobs);
await browser.close();

let wrong = 0;
for (const { name, runs, png } of said) {
  const off = Math.max(...runs.map((r) => r.off));
  const most = Math.max(...runs.map((r) => r.most));
  if (process.env.EACH) console.log(name, runs.map((r) => (r.off * 100).toFixed(2)).join(' '));
  const bad = runs.reduce((n, r) => n + r.bad, 0);
  // A raccoon's teeth, paws and shut mouth are plain; anything else that comes out as one colour was not tried at all.
  const flat = runs.filter(
    (r, i) => r.range < 0.01 && !(name === 'raccoon' && ([3, 5].includes(i % 9) || i === 8)),
  ).length;
  const fine = off <= 0.003 && !bad && !flat;
  if (!fine) wrong++;
  console.log(
    `${fine ? 'same ' : 'WRONG'} ${name.padEnd(8)} ${String(runs.length).padStart(2)} pictures, at most ${(off * 100).toFixed(3)}% of the pixels off, furthest ${most.toFixed(4)}${bad ? `, ${bad} are not numbers` : ''}${flat ? `, ${flat} are one plain colour` : ''}`,
  );
  if (process.argv[2]) {
    mkdirSync(process.argv[2], { recursive: true });
    writeFileSync(join(process.argv[2], `${name}.png`), Buffer.from(png, 'base64'));
  }
}
if (wrong) process.exit(1);
console.log(`All ${said.length} looks are the browser's.`);
