import * as THREE from 'three';
import type { Built } from './body';
import { sampleGrid } from './carve';
import type { SegmentName } from './anatomy';
import { jeans, Slot, SLOT_COUNT, type SculptColors } from './palette';
import { BOX, CYL_FROM, PARTS, RECT } from './paint';

/**
 * What clothes are made of (Eric, Dec 24: "update all of their clothes to be higher quality ... so it still
 * works with our current ragdoll and gore settings"). It is all in how the body's surface is drawn: the
 * crisp seams, pockets and trims come from a painted picture (`paint.ts`), and the folds and the weave are
 * worked out here for each pixel. No shape, hit zone or joint knows about it, and wounded skin and meat
 * have none of it (`dress`), so everything that tears, bleeds and falls does so as before.
 */

/** Cotton, denim, wool, and how it shines (leather, nylon, tape): 0 to 1 each. */
type Fabric = readonly [cotton: number, denim: number, wool: number, shine: number];
const NONE: Fabric = [0, 0, 0, 0];
const COTTON: Fabric = [1, 0, 0, 0];
const TWILL: Fabric = [0.5, 0.45, 0, 0];
const DENIM: Fabric = [0, 1, 0, 0];
const WOOL: Fabric = [0, 0, 1, 0];
const LEATHER: Fabric = [0.35, 0, 0, 1];
const NYLON: Fabric = [0.5, 0, 0, 0.55];
const TAPE: Fabric = [0, 0, 0, 0.8];

/** The fabric of each colour slot, for what they wear. */
export function fabricOf(c: SculptColors, slot: number): Fabric {
  const o = c.vest ? undefined : c.outfit;
  switch (slot) {
    case Slot.top:
    case Slot.topDark:
    case Slot.topRing:
    case Slot.topStitch:
      if (c.bare) return NONE;
      if (o === 'hoodie' || o === 'sweatshirt' || o === 'robe' || o === 'cardigan') return WOOL;
      if (o === 'turnout' || o === 'workwear' || o === 'medic' || c.vest) return TWILL;
      return COTTON;
    case Slot.bottom:
    case Slot.bottomSeam:
    case Slot.bottomHem:
    case Slot.stitch:
      if (c.bare) return NONE;
      return jeans(c) ? DENIM : o === 'jogger' || o === 'robe' ? COTTON : TWILL;
    case Slot.wear:
    case Slot.wearDark:
      if (c.bare) return NONE;
      return o === 'biker'
        ? LEATHER
        : o === 'quilted'
          ? NYLON
          : o === 'hivis' || o === 'turnout'
            ? TAPE
            : COTTON;
    case Slot.wearLight:
    case Slot.wearAccent:
      return o === 'hivis' || o === 'turnout' ? TAPE : COTTON;
    case Slot.vest:
      return NYLON;
    case Slot.belt:
      return LEATHER;
    default:
      return NONE;
  }
}
/** Knitted bands that stretch: the cuffs, neck and hem of these. */
const RIBBED = new Set(['hoodie', 'sweatshirt', 'cardigan']);

const SHOE = new Set<number>([Slot.shoe, Slot.sole, Slot.lace]);
const PAINTED = new Set<number>([
  Slot.top,
  Slot.topDark,
  Slot.topRing,
  Slot.bottom,
  Slot.bottomSeam,
  Slot.bottomHem,
  Slot.belt,
  Slot.buckle,
  Slot.vest,
  Slot.wear,
  Slot.wearDark,
  Slot.wearLight,
  Slot.wearAccent,
  Slot.skin,
]);

/**
 * The two attributes the cloth shader reads. `cloth`: the four fabrics. `paint`: which picture the part
 * takes its colours from, how much of the picture shows, how ribbed it is, and how bloody (`soakColors`
 * writes that: the stain is in the corner colours, so the picture gives way to them). Where a wound has changed
 * the surface the picture is off and the wound's own colours show.
 */
export function dress(
  geo: THREE.BufferGeometry,
  c: SculptColors,
  name: SegmentName,
  position: Float32Array,
  slots: Float32Array,
  built: Built,
  wounded: boolean,
  /** Pants round the ankles: bare shins. */
  bareShins = false,
): void {
  const n = slots.length / 3;
  const cloth = new Uint8Array(n * 4);
  const paint = new Uint8Array(n * 4);
  const part = PARTS.indexOf(name);
  const shin = name.startsWith('knee');
  // Per slot: its four fabrics, whether the picture has it, and whether it is ribbed.
  const kinds = new Float32Array(SLOT_COUNT * 4);
  const shown = new Uint8Array(SLOT_COUNT);
  const ribs = new Uint8Array(SLOT_COUNT);
  for (let q = 0; q < SLOT_COUNT; q++) {
    kinds.set(bareShins && q !== Slot.bottomHem ? NONE : fabricOf(c, q), q * 4);
    shown[q] = PAINTED.has(q) && !(shin && (q === Slot.skin || bareShins)) ? 255 : 0;
  }
  if (RIBBED.has(c.outfit ?? '') && !c.vest) ribs[Slot.topDark] = 255;
  const g = built.grid;
  for (let i = 0; i < n; i++) {
    const a = slots[i * 3]!;
    const b = slots[i * 3 + 1]!;
    const w = slots[i * 3 + 2]!;
    for (let k = 0; k < 4; k++) {
      const from = kinds[a * 4 + k]!;
      cloth[i * 4 + k] = 255 * (from + (kinds[b * 4 + k]! - from) * w);
    }
    paint[i * 4] = part;
    let on = shown[a]! & shown[b]!;
    // The picture has the edge where a trouser leg meets the shoe as well: without it that edge is a smear.
    if (shin && (shown[a] || shown[b]) && (SHOE.has(a) || SHOE.has(b))) on = 255;
    if (on && wounded) {
      const deep = sampleGrid(g, position[i * 3]!, position[i * 3 + 1]!, position[i * 3 + 2]!);
      if (Math.abs(deep) > g.cell * 0.3) on = 0;
    }
    paint[i * 4 + 1] = on;
    paint[i * 4 + 2] = ribs[a]! + (ribs[b]! - ribs[a]!) * w;
  }
  geo.setAttribute('pdCloth4', new THREE.BufferAttribute(cloth, 4, true));
  geo.setAttribute('pdPaint', new THREE.BufferAttribute(paint, 4));
}

const f = (x: number) => x.toFixed(5);
const vec4s = (name: string, list: readonly (readonly number[])[]) =>
  `const vec4 ${name}[${list.length}] = vec4[](${list.map((v) => `vec4(${v.map(f).join(',')})`).join(',')});`;

const NOISE = `
float clHash(vec3 p){ p = fract(p * vec3(.1031, .1030, .0973)); p += dot(p, p.yxz + 33.33); return fract((p.x + p.y) * p.z); }
float clNoise(vec3 p){
  vec3 i = floor(p), u = fract(p); u = u*u*u*(u*(u*6.-15.)+10.);
  return mix(mix(mix(clHash(i),clHash(i+vec3(1,0,0)),u.x),mix(clHash(i+vec3(0,1,0)),clHash(i+vec3(1,1,0)),u.x),u.y),
    mix(mix(clHash(i+vec3(0,0,1)),clHash(i+vec3(1,0,1)),u.x),mix(clHash(i+vec3(0,1,1)),clHash(i+vec3(1,1,1)),u.x),u.y),u.z);
}
/** 1 while a pattern of this many turns a pixel can be seen, 0 once it would only flicker. */
float clSeen(vec2 turns){ vec2 w = fwidth(turns); return 1. - smoothstep(.22, .5, max(w.x, w.y)); }
/** The weave: how much lighter or darker the cloth is here. \`m\` is in metres along the surface. */
float clWeave(vec4 k, vec2 m, vec3 at){
  float soft = clNoise(at * 26.) - .5;
  float grain = (clNoise(at * 210.) - .5) * clSeen(m * 210.);
  vec2 d = vec2((m.x + m.y) * 120., 0.);
  float twill = (abs(fract(d.x) - .5) * 2. - .5) * clSeen(d);
  vec2 s = m * vec2(84., 100.);
  float knit = (abs(fract(s.y + abs(fract(s.x) - .5)) - .5) * 2. - .5) * clSeen(s);
  return k.x * (grain * .13 + soft * .05) + k.y * (twill * .13 + grain * .15 + soft * .17)
    + k.z * (knit * .15 + grain * .12 + soft * .07) + k.w * soft * .08;
}
`;
/** The same for the vertex side: the folds each part has, by how high up it a spot is. */
const VERT_HEAD = `
attribute vec4 pdCloth4; attribute vec4 pdPaint;
varying vec3 clAt; varying vec3 clM; varying vec3 clN; varying vec4 clKind; varying vec3 clPaint;
`;
const VERT = `
clAt = position; clN = normal; clKind = pdCloth4; clPaint = vec3(pdPaint.x, pdPaint.yz / 255.); clPaint.y *= 1. - pdPaint.w / 255.;
clM = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));
`;
const FRAG_HEAD = `
varying vec3 clAt; varying vec3 clM; varying vec3 clN; varying vec4 clKind; varying vec3 clPaint;
uniform sampler2D uPaint;
float clAmt = 0.;
${vec4s('CL_BOX', BOX)}
${vec4s('CL_RECT', RECT)}
${NOISE}
/** How creased the cloth is at height \`y\` of a part: most by the joints, where it bunches. */
float clCrease(int part, float y){
  if (part == 0) return .15 + .6 * smoothstep(.3, .08, y);
  if (part == 1) return .55;
  if (part < 4) return .2 + .8 * smoothstep(-.1, -.28, y);
  if (part < 6) return .3 + .7 * smoothstep(-.14, -.01, y);
  if (part < 8) return .35 + .65 * max(smoothstep(-.12, .02, y), smoothstep(-.26, -.42, y));
  return .3 + .7 * max(smoothstep(-.12, .0, y), smoothstep(-.2, -.31, y));
}
`;
const COLOR = `
int clPart = int(clPaint.x + .5);
{
  vec4 box = CL_BOX[clPart]; vec4 r = CL_RECT[clPart];
  float side = clPart > 1 && (clPart & 1) == 1 ? -1. : 1.;
  vec2 uv = vec2((clAt.x - box.x) / box.y, (clAt.y - box.z) / box.w);
  vec2 along = clM.xy;
  float flat_ = 1.;
  if (clPart < ${CYL_FROM}) {
    if (clN.z < 0.) r.x += r.z; // the back has a picture of its own
    flat_ = smoothstep(.12, .4, abs(clN.z));
    along.x += clM.z * .8;
  } else {
    float a = atan(clAt.x * side, clAt.z);
    // (Not quite to the edge: the white cuff of the next picture showed up the inside of a black sleeve.)
    uv.x = clamp(a / 6.2831853 + .5, .018, .982);
    along.x = a * .09;
  }
  vec2 gx = dFdx(uv), gy = dFdy(uv);
  gx.x -= floor(gx.x + .5); gy.x -= floor(gy.x + .5);
  uv = clamp(uv, vec2(.004), vec2(.996));
  vec4 made = textureGrad(uPaint, r.xy + uv * r.zw, gx * r.zw, gy * r.zw);
  diffuseColor.rgb = mix(diffuseColor.rgb, made.rgb, made.a * smoothstep(.4, .95, clPaint.y) * flat_);
  clAmt = clamp(clKind.x + clKind.y + clKind.z + clKind.w * .6, 0., 1.);
  if (clAmt > .01) {
    diffuseColor.rgb *= 1. + clWeave(clKind, along, clM);
    float ribs = along.x * 95.;
    diffuseColor.rgb *= 1. - .2 * clPaint.z * step(.5, fract(ribs)) * clSeen(vec2(ribs, 0.));
    // Folds run round a limb and slant; on the trunk they hang.
    vec3 q = clPart == 0 ? vec3(clM.x * 4.5, clM.y * 15. + clM.x * 7., clM.z * 4.5) : clM * vec3(6., 19., 6.);
    q.y += 1.6 * clNoise(clM * 7. + float(clPart) * 3.7);
    q += float(clPart) * 9.1;
    // Lit from above, in steps like everything else: a pale top to each fold and a dark underside.
    float slope = (clNoise(q) - clNoise(q + vec3(0., .3, 0.))) * clCrease(clPart, clAt.y) * clAmt;
    float soft = fwidth(slope) + .004;
    diffuseColor.rgb *= 1. + .11 * smoothstep(.07 - soft, .07 + soft, slope)
      - .13 * smoothstep(.07 - soft, .07 + soft, -slope) - .13 * smoothstep(.15 - soft, .15 + soft, -slope);
  }
}
`;
const SHINE = `
if (clKind.w > .01) {
  float gl = dot(normal, normalize(vec3(-.3, .75, 0.) + normalize(vViewPosition)));
  diffuseColor.rgb += (diffuseColor.rgb * .55 + .035) * clKind.w * smoothstep(.9, .925, gl);
}
`;

/** Puts the cloth on a body material. `picture` is this person's own; bodies without one keep plain colours. */
export function clothed<T extends THREE.Material>(mat: T, picture: { value: THREE.Texture | null }): T {
  return patch(mat, '/cloth', (s) => {
    s.uniforms.uPaint = picture;
    s.vertexShader =
      VERT_HEAD + s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n' + VERT);
    s.fragmentShader =
      FRAG_HEAD +
      s.fragmentShader
        .replace('#include <color_fragment>', '#include <color_fragment>\n' + COLOR)
        .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n' + SHINE);
  });
}

/** The same weave on cloth that hangs free of the body: the skirt of a robe, an apron, a coat. */
export function hanging<T extends THREE.Material>(mat: T, kind: 'wool' | 'cotton' | 'twill'): T {
  const k = { wool: WOOL, cotton: COTTON, twill: TWILL }[kind];
  return patch(mat, '/hang', (s) => {
    s.uniforms.uKind = { value: new THREE.Vector4(...k) };
    s.vertexShader =
      'varying vec3 clM;\n' +
      s.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
clM = position * vec3(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz), length(modelMatrix[2].xyz));`,
      );
    s.fragmentShader =
      `varying vec3 clM; uniform vec4 uKind;\n${NOISE}` +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
diffuseColor.rgb *= 1. + clWeave(uKind, vec2(clM.x + clM.z * .8, clM.y), clM);`,
      );
  });
}

function patch<T extends THREE.Material>(
  mat: T,
  key: string,
  f: (s: THREE.WebGLProgramParametersWithUniforms) => void,
): T {
  const before = mat.onBeforeCompile;
  const was = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    f(s);
  };
  mat.customProgramCacheKey = () => was + key;
  return mat;
}
