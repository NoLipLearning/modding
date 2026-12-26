import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { TILE } from '../src/render/batch';
import { dimLit } from '../src/render/dayLook';
import { itemParts, type ItemKind } from '../src/render/itemModels';
import { glueLitter, glueProps, LITTER_FAR, ROOM_FAR, roomUpClose, ROOMS } from '../src/render/streetProps';
import { toonUnique } from '../src/render/style';
import bank from '../../../content/levels/bank.json';
import courthouse from '../../../content/levels/courthouse.json';
import jail from '../../../content/levels/jail.json';
import station from '../../../content/levels/station-lobby.json';

/** What is drawn from `from`: three.js swaps the far copies in the same way before every picture. */
function drawn(root: THREE.Object3D, from: THREE.Vector3): THREE.Mesh[] {
  const cam = new THREE.PerspectiveCamera();
  cam.position.copy(from);
  cam.updateMatrixWorld();
  root.updateMatrixWorld(true);
  root.traverse((o) => o instanceof THREE.LOD && o.update(cam));
  const out: THREE.Mesh[] = [];
  root.traverseVisible((o) => o instanceof THREE.Mesh && out.push(o));
  return out;
}
const near = new THREE.Vector3(10, 1.6, 10);

describe('street props cost few draws', () => {
  it('draws twenty props of four colours in one go, each colour kept', () => {
    const colours = [0xaa2020, 0x20aa20, 0x2020aa, 0x888888].map((color) => toonUnique({ color, raw: true }));
    const shape = new THREE.BoxGeometry(1, 1, 1);
    const props = Array.from({ length: 20 }, (_, i) => {
      const g = new THREE.Group();
      for (const m of colours) g.add(new THREE.Mesh(shape, m));
      g.position.set(1 + i, 0, 10);
      return g;
    });
    const root = new THREE.Group();
    glueProps(props, root);
    const all = drawn(root, near);
    expect(all).toHaveLength(1);
    const c = all[0]!.geometry.attributes.color as THREE.BufferAttribute;
    const seen = new Set(Array.from({ length: c.count }, (_, i) => [c.getX(i), c.getY(i), c.getZ(i)].join()));
    expect(seen.size).toBe(4);
    expect(new THREE.Box3().setFromObject(root).max.x).toBeCloseTo(20.5);
  });

  it('draws a patch of litter in one go, still glowing, and not at all from down the road', () => {
    const kinds: ItemKind[] = ['bottle', 'can', 'phone', 'wallet'];
    const parts = kinds.flatMap((k, i) =>
      itemParts(k).map((p) => ({ mat: p.mat, geo: p.geo.translate(5 + i, 0, 10) })),
    );
    expect(new Set(parts.map((p) => p.mat)).size).toBeGreaterThan(8);
    const root = new THREE.Group();
    glueLitter(parts, root);
    const all = drawn(root, near);
    expect(all.length).toBeLessThanOrEqual(3);
    const glow = all.map((m) => m.geometry.attributes.glow).find(Boolean)!;
    expect(Math.max(...glow.array)).toBeGreaterThan(0.5);
    // Daylight switches off everything that glows, a lost phone's screen too.
    dimLit(root, 0, new Set());
    for (const m of all) expect((m.material as THREE.MeshToonMaterial).emissiveIntensity).toBe(0);
    expect(drawn(root, new THREE.Vector3(10 + LITTER_FAR + TILE, 1.6, 10))).toHaveLength(0);
  });

  it('leaves a furnished room out from far away and brings it back up close', () => {
    const room = new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(4, 2, 4)));
    room.position.set(30, 0, 10);
    const root = new THREE.Group().add(roomUpClose(room));
    expect(drawn(root, near)).toHaveLength(1);
    expect(drawn(root, new THREE.Vector3(30 + ROOM_FAR + 5, 1.6, 10))).toHaveLength(0);
    expect(new THREE.Box3().setFromObject(room).getCenter(new THREE.Vector3()).x).toBeCloseTo(30);
  });

  it('knows every furnished room of the town by name', () => {
    // The fronts face the street and stay; everything else a building is made of is behind its walls.
    const inside = [bank, courthouse, jail, station]
      .flatMap((l) => l.props as { kind: string; params?: { model?: string } }[])
      .filter((p) => p.kind === 'set')
      .map((p) => String(p.params?.model))
      .filter((m) => /^(station|court|jail|bank)/.test(m) && !/(Front|Lot)$/.test(m));
    expect(inside.length).toBeGreaterThan(5);
    for (const m of inside) expect(ROOMS.has(m), m).toBe(true);
  });
});
