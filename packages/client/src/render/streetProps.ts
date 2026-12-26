import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { paint, plainCopy, plainFlat, tiles } from './batch';
import { toonUnique } from './style';

const paints = new Map<string, THREE.MeshToonMaterial>();
/** The shared white material that takes its colour from the corners, for props seen from both sides or one. */
function propPaint(flat: boolean, side: THREE.Side): THREE.MeshToonMaterial {
  const key = `${flat}:${side}`;
  let m = paints.get(key);
  if (!m) {
    m = toonUnique({ color: 0xffffff, raw: true, smooth: !flat, side });
    m.vertexColors = true;
    paints.set(key, m);
  }
  return m;
}

let lampPaint: THREE.MeshToonMaterial | undefined;
/** Lamps and screens of props, each shining in the colour in its corners (`loadStreetProp` gives them 1.2). */
function shining(): THREE.MeshToonMaterial {
  if (lampPaint) return lampPaint;
  const m = toonUnique({ color: 0xffffff, raw: true, side: THREE.DoubleSide });
  m.vertexColors = true;
  m.onBeforeCompile = (s) => {
    s.fragmentShader = s.fragmentShader.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance += vColor.rgb * 1.2;',
    );
  };
  return (lampPaint = m);
}
const isLamp = (m: THREE.MeshToonMaterial) =>
  /^(lamp_|screen)/.test(m.name) && !m.map && !m.emissiveMap && !m.transparent;

/**
 * Street props that never move, glued together. Each comes out of Blender in three to eight colours, and
 * every colour of every bench and bin was a draw of its own: half of what a view of Main Street cost.
 * Here all the plain colours in a map tile are one draw and all the lamps and screens another; glass keeps its own material.
 */
export function glueProps(placed: readonly THREE.Object3D[], root: THREE.Object3D): void {
  const piles = new Map<THREE.Material, THREE.BufferGeometry[]>();
  for (const prop of placed) {
    prop.updateMatrixWorld(true);
    prop.traverse((o) => {
      const m = o as THREE.Mesh;
      if (!m.isMesh || !m.visible || Array.isArray(m.material)) return;
      const flat = plainFlat(m.material, m.material.side);
      const own = m.material as THREE.MeshToonMaterial;
      const lamp = flat === null && isLamp(own);
      const mat = lamp ? shining() : flat === null ? own : propPaint(flat, own.side);
      // A copy: the shape itself is shared by every prop of this kind.
      const g = plainCopy(m.geometry).applyMatrix4(m.matrixWorld);
      if (lamp || flat !== null) paint(g, own.color);
      const pile = piles.get(mat);
      if (pile) pile.push(g);
      else piles.set(mat, [g]);
    });
  }
  for (const [mat, geos] of piles)
    for (const tile of tiles(geos, mat.transparent ? Infinity : 0)) {
      const merged = tile.length === 1 ? tile[0]! : mergeGeometries(tile, false);
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.name = 'streetProps';
      m.castShadow = m.receiveShadow = true;
      root.add(m);
    }
}

/**
 * Like `propPaint`, and each corner also carries the light it gives off itself. A new one for every level, because
 * daylight turns the glow of a level's materials down for good (`dimLit`).
 */
function glowPaint(flat: boolean): THREE.MeshToonMaterial {
  const m = toonUnique({
    color: 0xffffff,
    raw: true,
    smooth: !flat,
    emissive: 0xffffff,
    emissiveIntensity: 1,
  });
  m.vertexColors = true;
  m.onBeforeCompile = (s) => {
    s.vertexShader = `attribute vec3 glow;\nvarying vec3 vGlow;\n${s.vertexShader}`.replace(
      '#include <color_vertex>',
      '#include <color_vertex>\n  vGlow = glow;',
    );
    s.fragmentShader = `varying vec3 vGlow;\n${s.fragmentShader}`.replace(
      '#include <emissivemap_fragment>',
      '#include <emissivemap_fragment>\n  totalEmissiveRadiance *= vGlow;',
    );
  };
  return m;
}

/** From here on nobody can make out a can on the sidewalk (m, from the middle of its map tile). */
export const LITTER_FAR = 80;
/**
 * The bottles, cans and lost phones on the sidewalks. They were a draw for every colour in every map tile, seen
 * from anywhere: a quarter of what a street view cost. Now one draw a tile, and none for the far ones.
 */
export function glueLitter(
  parts: readonly { mat: THREE.Material; geo: THREE.BufferGeometry }[],
  root: THREE.Object3D,
): void {
  const piles = new Map<THREE.Material, THREE.BufferGeometry[]>();
  const glows = new Map<boolean, THREE.Material>();
  for (const { mat, geo } of parts) {
    const flat = plainFlat(mat, THREE.FrontSide, true);
    const own = mat as THREE.MeshToonMaterial;
    const g = plainCopy(geo);
    if (flat !== null) {
      paint(g, own.emissive.clone().multiplyScalar(own.emissiveIntensity));
      g.setAttribute('glow', g.attributes.color!);
      paint(g, own.color);
    }
    if (flat !== null && !glows.has(flat)) glows.set(flat, glowPaint(flat));
    const to = flat === null ? mat : glows.get(flat)!;
    const pile = piles.get(to);
    if (pile) pile.push(g);
    else piles.set(to, [g]);
  }
  for (const [mat, geos] of piles)
    for (const tile of tiles(geos, 0)) {
      const merged = mergeGeometries(tile, false);
      if (!merged) continue;
      const m = new THREE.Mesh(merged, mat);
      m.name = 'litter';
      m.castShadow = m.receiveShadow = !mat.transparent;
      root.add(roomUpClose(m, LITTER_FAR));
    }
}

/** From here on a furnished room is empty: at this distance its window is a few pixels (m, from its middle). */
export const ROOM_FAR = 60;
/** Set pieces that are the inside of a building with walls of its own (`setKit.ts`). */
export const ROOMS: ReadonlySet<string> = new Set([
  'stationWest',
  'stationLobby',
  'stationEast',
  'courtRoom',
  'courtChambers',
  'jailRoom',
  'bankLobby',
  'bankTellers',
  'bankOffice',
  'bankVault',
  'queueRope',
]);
/** Something whose own (0, 0, 0) is where it stands, not drawn from further than `far`. */
export function upClose(thing: THREE.Object3D, far = ROOM_FAR): THREE.LOD {
  const lod = new THREE.LOD().addLevel(thing, 0, 0.06).addLevel(new THREE.Group(), far, 0.06);
  // Rays reach it as a child already; the picker's own pass would hit it twice.
  lod.raycast = () => {};
  return lod;
}
/** Wraps a placed room so that it is not drawn from far away; three.js picks for each camera by itself. */
export function roomUpClose(room: THREE.Object3D, far = ROOM_FAR): THREE.LOD {
  room.updateMatrixWorld(true);
  const mid = new THREE.Box3().setFromObject(room).getCenter(new THREE.Vector3());
  const near = new THREE.Group().add(room);
  const lod = upClose(near, far);
  lod.position.set(mid.x, 1.4, mid.z);
  near.position.copy(lod.position).negate();
  return lod;
}
