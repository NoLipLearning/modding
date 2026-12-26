import * as THREE from 'three';
import { footwear, out, type SegmentDef, type Variant } from './anatomy';
import type { MeshData } from './mesher';
import { Slot } from './palette';

/**
 * Clean edges between hair and skin, and between a neckline and skin. A body's corners are a centimetre apart, and
 * each was either one or the other, so those edges came out chewed and blurred. Here every corner is told how
 * far it is from the edge itself (`out.over`, `out.skin`). The colour then fades evenly across a few corners
 * (`slots`), and the shader draws the edge sharp where the fade is halfway. `pdEdge`: the colour of the hair or
 * cloth minus that of the skin, and how much of it this corner is.
 */
type Edge = { over: ReadonlySet<number>; skin: ReadonlySet<number>; plain: number; reach: number };
/** Half the width of the fade is `reach`, in cells. The brows, eyes and mouth in the sculpt are plain skin. */
const HAIR: Edge = {
  over: new Set([Slot.hair, Slot.hairDim, Slot.hat]),
  skin: new Set([Slot.skin, Slot.brow, Slot.pupil, Slot.mouth]),
  plain: Slot.hair,
  reach: 2.5,
};
const COLLAR: Edge = {
  over: new Set([Slot.topDark]),
  skin: new Set([Slot.skin]),
  plain: Slot.topDark,
  reach: 1.5,
};
/** A vest over a shirt: its arm holes and front edge. */
const VEST: Edge = {
  over: new Set([Slot.wear]),
  skin: new Set([Slot.top, Slot.topRing, Slot.topDark]),
  plain: Slot.wear,
  reach: 1.5,
};
const VESTS = new Set(['hivis', 'bartender', 'biker']);
/** The sole, laces and rubber toe of a shoe, and the bare foot in a low one, against its own colour. */
const SHOE: Edge = {
  over: new Set([Slot.sole, Slot.lace, Slot.skin]),
  skin: new Set([Slot.shoe]),
  plain: Slot.sole,
  reach: 1,
};
const LACED = new Set(['sneaker', 'boot', 'dress', 'flat', 'slipper']);
export const edgeOf = (seg: SegmentDef, v: Variant): Edge | null => {
  if (seg.head) return HAIR;
  if (v.bare) return null;
  if (seg.name === 'spine') return v.neckline ? COLLAR : VESTS.has(v.wear ?? '') && !v.vest ? VEST : null;
  if (seg.name === 'kneeL' || seg.name === 'kneeR')
    return LACED.has(footwear(v, seg.name === 'kneeL' ? 1 : -1)) ? SHOE : null;
  return null;
};

/** Sets how much of each there is at every corner by the edge. Wounds, hats and other clothes are left alone. */
export function setEdge(mesh: MeshData, seg: SegmentDef, v: Variant, cell: number): void {
  const e = edgeOf(seg, v);
  if (!e) return;
  const { position: p, slots } = mesh;
  const known = (s: number) => e.over.has(s) || e.skin.has(s);
  for (let i = 0; i < mesh.vertexCount; i++) {
    const a = slots[i * 3]!;
    const b = slots[i * 3 + 1]!;
    if (!known(a) || !known(b)) continue;
    seg.sample(p[i * 3]!, p[i * 3 + 1]!, p[i * 3 + 2]!, v);
    const much = Math.max(0, Math.min(1, 0.5 - (out.over - out.skin) / (2 * e.reach * cell)));
    const over = e.over.has(a) ? a : e.over.has(b) ? b : e === SHOE ? out.near : e.plain;
    const skin = e.skin.has(a)
      ? a
      : e.skin.has(b)
        ? b
        : e === SHOE
          ? Slot.shoe
          : e === VEST
            ? Slot.top
            : Slot.skin;
    if (!much && a === skin && e.skin.has(b)) continue;
    // The one there is most of comes first: the drawn face goes on every corner that is skin first.
    slots[i * 3] = much > 0.5 ? over : skin;
    slots[i * 3 + 1] = much > 0.5 ? skin : over;
    slots[i * 3 + 2] = much > 0.5 ? 1 - much : much;
  }
}

/** Fills `pdEdge`. `wet` (0 to 255, every fourth) is how bloody each corner is: no edge shows through that. */
export function edgeAttribute(
  geo: THREE.BufferGeometry,
  e: Edge,
  slots: ArrayLike<number>,
  palette: Float32Array,
  wet?: Uint8Array,
): void {
  const n = slots.length / 3;
  const old = geo.getAttribute('pdEdge') as THREE.BufferAttribute | undefined;
  const attr = old ?? new THREE.BufferAttribute(new Float32Array(n * 4), 4);
  const to = attr.array as Float32Array;
  for (let i = 0; i < n; i++) {
    const a = slots[i * 3]!;
    const b = slots[i * 3 + 1]!;
    const first = e.over.has(a);
    const on = (first && e.skin.has(b)) || (e.skin.has(a) && e.over.has(b));
    const over = (first ? a : b) * 3;
    // The face drawn on a head is over its skin; everywhere else the other colour is the one that is there.
    const under = (e === HAIR ? Slot.skin : first ? b : a) * 3;
    const show = on ? 1 - (wet ? wet[i * 4 + 3]! / 255 : 0) : 0;
    for (let k = 0; k < 3; k++) to[i * 4 + k] = show && show * (palette[over + k]! - palette[under + k]!);
    to[i * 4 + 3] = first ? 1 - slots[i * 3 + 2]! : slots[i * 3 + 2]!;
  }
  if (old) attr.needsUpdate = true;
  else geo.setAttribute('pdEdge', attr);
}

/** Draws those edges sharp. Parts without the attribute stay as they are. */
export function sharpEdges<T extends THREE.Material>(mat: T): T {
  const before = mat.onBeforeCompile;
  const was = mat.customProgramCacheKey();
  mat.onBeforeCompile = (s, r) => {
    before.call(mat, s, r);
    s.vertexShader =
      'attribute vec4 pdEdge; varying vec4 vEdge;\n' +
      s.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvEdge = pdEdge;');
    s.fragmentShader =
      'varying vec4 vEdge;\n' +
      s.fragmentShader.replace(
        '#include <color_fragment>',
        `#include <color_fragment>
{ float w = max(fwidth(vEdge.a) * .75, .01);
  diffuseColor.rgb = max(diffuseColor.rgb + vEdge.rgb * (smoothstep(.5 - w, .5 + w, vEdge.a) - vEdge.a), vec3(0.)); }`,
      );
  };
  mat.customProgramCacheKey = () => was + '/edge';
  return mat;
}
