import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import {
  allocGrid,
  carveGrid,
  soakColors,
  buildPalette,
  createSculptBody,
  getBuilt,
  meshGrid,
  SEGMENTS,
  Slot,
  setSculptQuality,
  variantFor,
  type Grid,
} from '../src/render/sculpt';

const look = { skin: 0xc08a66, top: 0x47618a, bottom: 0x2b3448, hair: 0x2a1c12 };

function sphereGrid(r: number, cell: number): Grid {
  const n = Math.ceil((2 * r) / cell) + 5;
  const o = -(n - 1) * 0.5 * cell;
  const g = allocGrid(n, n, n, o, o, o, cell);
  let i = 0;
  for (let y = 0; y < n; y++)
    for (let z = 0; z < n; z++)
      for (let x = 0; x < n; x++, i++) g.d[i] = Math.hypot(o + x * cell, o + y * cell, o + z * cell) - r;
  return g;
}

const inside = (g: Grid) => g.d.reduce((a, d) => a + (d < 0 ? 1 : 0), 0);

describe('surface nets mesher', () => {
  it('turns a sphere into a closed, outward-facing surface of sensible size', () => {
    const g = sphereGrid(0.1, 0.01);
    const m = meshGrid(g);
    // About 4 pi r^2 / cell^2 = 1257 surface cells.
    expect(m.vertexCount).toBeGreaterThan(900);
    expect(m.vertexCount).toBeLessThan(2000);
    expect(m.triangleCount).toBeGreaterThan(1800);
    // Closed: every edge belongs to exactly two triangles.
    const edges = new Map<string, number>();
    for (let t = 0; t < m.index.length; t += 3)
      for (let e = 0; e < 3; e++) {
        const a = m.index[t + e]!;
        const b = m.index[t + ((e + 1) % 3)]!;
        const key = a < b ? `${a}-${b}` : `${b}-${a}`;
        edges.set(key, (edges.get(key) ?? 0) + 1);
      }
    for (const n of edges.values()) expect(n).toBe(2);
    // Outward normals, vertices on the sphere.
    let worst = 0;
    for (let v = 0; v < m.vertexCount; v++) {
      const x = m.position[v * 3]!;
      const y = m.position[v * 3 + 1]!;
      const z = m.position[v * 3 + 2]!;
      worst = Math.max(worst, Math.abs(Math.hypot(x, y, z) - 0.1));
      const dot = (x * m.normal[v * 3]! + y * m.normal[v * 3 + 1]! + z * m.normal[v * 3 + 2]!) / 0.1;
      expect(dot).toBeGreaterThan(0.9);
    }
    expect(worst).toBeLessThan(0.006);
  });
});

describe('carving', () => {
  const seg = SEGMENTS.find((s) => s.name === 'spine')!;
  const pristine = () => {
    const g = getBuilt(seg, variantFor(look), 'high').grid;
    return { ...g, d: g.d.slice(), slot: g.slot.slice() };
  };

  it('same seed digs the identical hole, another seed a different one', () => {
    const a = pristine();
    const b = pristine();
    const c = pristine();
    carveGrid(a, 0.07, 0.3, 0.13, 0.03, 42);
    carveGrid(b, 0.07, 0.3, 0.13, 0.03, 42);
    carveGrid(c, 0.07, 0.3, 0.13, 0.03, 43);
    const ma = meshGrid(a);
    const mb = meshGrid(b);
    expect(Array.from(ma.position)).toEqual(Array.from(mb.position));
    expect(Array.from(ma.slots)).toEqual(Array.from(mb.slots));
    expect(Array.from(meshGrid(c).position)).not.toEqual(Array.from(ma.position));
  });

  it('removes volume and leaves red flesh behind', () => {
    const g = pristine();
    const before = inside(g);
    const tris = meshGrid(g).triangleCount;
    carveGrid(g, 0.07, 0.3, 0.13, 0.03, 1);
    expect(inside(g)).toBeLessThan(before);
    const m = meshGrid(g);
    expect(m.triangleCount).not.toBe(tris);
    // Some vertices now use the flesh or rim slots (23 and up).
    let red = 0;
    for (let v = 0; v < m.vertexCount; v++) if (m.slots[v * 3]! >= 23) red++;
    expect(red).toBeGreaterThan(20);
  });

  it('comes apart in layers: cloth rim, red flesh, then bone that cannot be dug out', () => {
    const g = pristine();
    const base = getBuilt(seg, variantFor(look), 'high').grid;
    const layers = { d0: base.d, slot0: base.slot, bone: seg.bone };
    const slotsOf = () => {
      const m = meshGrid(g);
      const seen = new Set<number>();
      for (let v = 0; v < m.vertexCount; v++) seen.add(m.slots[v * 3]!);
      return seen;
    };
    carveGrid(g, 0.07, 0.36, 0.125, 0.04, 1, layers);
    const first = slotsOf();
    expect(first.has(Slot.flesh) || first.has(Slot.fleshB)).toBe(true);
    expect(first.has(Slot.bone)).toBe(false);
    // The same place again, deeper: the ribs show.
    carveGrid(g, 0.07, 0.36, 0.08, 0.05, 2, layers);
    expect(slotsOf().has(Slot.bone)).toBe(true);
  });

  it('clothing round a wound darkens outward over about ten seconds', () => {
    const base = getBuilt(seg, variantFor(look), 'high');
    const pos = base.mesh.position;
    const slots = base.mesh.slots;
    const palette = buildPalette(look);
    const fresh = () => new Float32Array(pos.length).fill(0.5);
    const wound = [{ x: 0.07, y: 0.36, z: 0.125, t0: 100 }];
    const at = (t: number) => soakColors(fresh(), pos, slots, wound, palette, t);
    const start = at(100);
    const mid = at(105);
    const end = at(110);
    expect(start).toBeGreaterThan(0);
    expect(mid).toBeGreaterThan(start);
    expect(end).toBeGreaterThan(mid);
    // It stops spreading after that.
    expect(at(140)).toBe(end);
  });

  it('twenty shots into one forearm never split it', () => {
    const arm = SEGMENTS.find((s) => s.name === 'elbowL')!;
    const base = getBuilt(arm, variantFor(look), 'high').grid;
    const g = { ...base, d: base.d.slice(), slot: base.slot.slice() };
    const layers = { d0: base.d, slot0: base.slot, bone: arm.bone };
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4;
      carveGrid(g, Math.cos(a) * 0.04, -0.03 - (i % 10) * 0.025, Math.sin(a) * 0.04, 0.055, 100 + i, layers);
    }
    // Every slice along the arm still has something solid in it.
    for (let j = 0; j < g.ny; j++) {
      const y = g.oy + j * g.cell;
      if (y > -0.02 || y < -0.27) continue;
      let solid = 0;
      for (let k = 0; k < g.nz; k++)
        for (let i = 0; i < g.nx; i++) if (g.d[(j * g.nz + k) * g.nx + i]! < 0) solid++;
      expect(solid, `slice at ${y.toFixed(2)}`).toBeGreaterThan(0);
    }
    // And without the bone the same shots would have cut it.
    const bare = { ...base, d: base.d.slice(), slot: base.slot.slice() };
    for (let i = 0; i < 20; i++) {
      const a = i * 2.4;
      carveGrid(bare, Math.cos(a) * 0.04, -0.03 - (i % 10) * 0.025, Math.sin(a) * 0.04, 0.055, 100 + i);
    }
    let cut = false;
    for (let j = 0; j < bare.ny && !cut; j++) {
      const y = bare.oy + j * bare.cell;
      if (y > -0.02 || y < -0.27) continue;
      let solid = 0;
      for (let k = 0; k < bare.nz; k++)
        for (let i = 0; i < bare.nx; i++) if (bare.d[(j * bare.nz + k) * bare.nx + i]! < 0) solid++;
      cut = solid === 0;
    }
    expect(cut).toBe(true);
  });

  it('a body shares pristine geometry, carves per body and heals back to the shared geometry', () => {
    setSculptQuality('high');
    const names = SEGMENTS.map((s) => s.name);
    const mk = () => {
      const pivots: Record<string, THREE.Object3D> = {};
      for (const n of names) pivots[n] = new THREE.Group();
      return createSculptBody(look, pivots);
    };
    const a = mk();
    const b = mk();
    const pos = (s: typeof a) => s.head.geometry.getAttribute('position');
    expect(pos(a)).toBe(pos(b)); // shared between people
    const spineOf = (s: typeof a) => s.meshes[1]!;
    const shared = spineOf(a).geometry.getAttribute('position');
    const trisBefore = a.triangles();
    a.carve('spine', new THREE.Vector3(0.07, 0.3, 0.14), 0.027, 9);
    expect(a.carved()).toBe(1);
    expect(spineOf(a).geometry.getAttribute('position')).not.toBe(shared);
    expect(spineOf(b).geometry.getAttribute('position')).toBe(shared); // the other body is untouched
    expect(a.triangles()).not.toBe(trisBefore);
    a.heal();
    expect(a.carved()).toBe(0);
    expect(spineOf(a).geometry.getAttribute('position')).toBe(shared);
    expect(a.triangles()).toBe(trisBefore);
  });

  it("a shot's craters rebuild the mesh once, on the last carve or the next update", () => {
    const pivots: Record<string, THREE.Object3D> = {};
    for (const s of SEGMENTS) pivots[s.name] = new THREE.Group();
    const body = createSculptBody(look, pivots);
    const spine = body.meshes[1]!;
    const shared = spine.geometry;
    body.carve('spine', new THREE.Vector3(0.07, 0.3, 0.14), 0.04, 1, true);
    expect(spine.geometry).toBe(shared); // waiting
    body.carve('spine', new THREE.Vector3(0.05, 0.25, 0.14), 0.04, 2);
    const once = spine.geometry;
    expect(once).not.toBe(shared);
    body.carve('spine', new THREE.Vector3(0.0, 0.2, 0.14), 0.04, 3, true);
    body.update(1);
    expect(spine.geometry).not.toBe(once);
    // A suspect shot to pieces (many shots on every part) never throws.
    for (let i = 0; i < 200; i++) {
      const s = SEGMENTS[i % SEGMENTS.length]!;
      const a = i * 1.3;
      body.carve(
        s.name as 'spine',
        new THREE.Vector3(Math.cos(a) * 0.06, 0.05 + (i % 8) * 0.03, Math.sin(a) * 0.06),
        0.085,
        i,
        i % 5 !== 4,
      );
    }
    body.update(2);
    expect(body.triangles()).toBeGreaterThan(1000);
  });

  it('a carve is cheap', () => {
    const names = SEGMENTS.map((s) => s.name);
    const pivots: Record<string, THREE.Object3D> = {};
    for (const n of names) pivots[n] = new THREE.Group();
    const body = createSculptBody(look, pivots);
    const spots: [string, number[], number][] = [
      ['spine', [0.07, 0.3, 0.14], 0.027],
      ['neck', [0.05, 0.18, 0.11], 0.03],
      ['kneeL', [0, -0.1, 0.07], 0.027],
    ];
    const times: string[] = [];
    for (const [p, at, r] of spots) {
      body.carve(p as 'spine', new THREE.Vector3(...(at as [number, number, number])), r, 1); // warm up
      body.heal();
      // The quickest of three: a busy test machine can stall any one of them.
      let ms = Infinity;
      for (let i = 0; i < 3; i++) {
        const t0 = performance.now();
        body.carve(p as 'spine', new THREE.Vector3(...(at as [number, number, number])), r, 2);
        ms = Math.min(ms, performance.now() - t0);
        body.heal();
      }
      times.push(`${p} ${ms.toFixed(1)} ms`);
      expect(ms).toBeLessThan(40);
    }
    console.log('carve timings:', times.join(', '));
  });

  it('thirty rounds into the same spot stay quick (the wound bores deeper each time)', () => {
    const pivots: Record<string, THREE.Object3D> = {};
    for (const n of SEGMENTS.map((s) => s.name)) pivots[n] = new THREE.Group();
    const body = createSculptBody(look, pivots);
    const at = new THREE.Vector3(0.07, 0.3, 0.14);
    const dir = new THREE.Vector3(0, 0, -1);
    let worst = 0;
    let total = 0;
    for (let shot = 0; shot < 30; shot++) {
      const t0 = performance.now();
      // What gore.ts does for one repeat hit at its busiest: way in, way out, up to 12 bores, a
      // dark core, three rim bites and four exit bites, with one rebuild at the end.
      const n = 2 + Math.min(12, shot) + 1 + 3 + 4;
      for (let k = 0; k < n; k++)
        body.carve('spine', at.clone().addScaledVector(dir, k * 0.012), 0.035, shot * 31 + k, k < n - 1);
      const ms = performance.now() - t0;
      if (shot > 0) worst = Math.max(worst, ms);
      total += ms;
    }
    console.log(`30 rounds, same spot: worst ${worst.toFixed(1)} ms, mean ${(total / 30).toFixed(1)} ms`);
    // One frame at 30 a second is 33 ms; this machine is far slower than a player's.
    expect(worst).toBeLessThan(120);
  });
});

describe('faces', () => {
  const headSeg = SEGMENTS.find((s) => s.name === 'neck')!;
  const count = (q: 'high' | 'low', slot: number) => {
    const m = getBuilt(headSeg, variantFor(look), q).mesh;
    let n = 0;
    for (let v = 0; v < m.vertexCount; v++) if (m.slots[v * 3] === slot) n++;
    return n;
  };
  it('bean eyes, brows and mouth show at both qualities', () => {
    for (const q of ['high', 'low'] as const) {
      // Toy faces since playtest round 2: dark bean eyes, no whites (those read as a creepy stare).
      expect(count(q, Slot.eyeWhite), `${q} whites`).toBe(0);
      expect(count(q, Slot.pupil), `${q} eyes`).toBeGreaterThan(2);
      expect(count(q, Slot.brow), `${q} brows`).toBeGreaterThan(3);
      expect(count(q, Slot.mouth), `${q} mouth`).toBeGreaterThan(2);
    }
  });
  it('keeps a short neck: the chin still clears the shoulders', () => {
    const m = getBuilt(
      headSeg,
      { ...variantFor(look), hair: 'bald', beard: false, stache: false },
      'high',
    ).mesh;
    // Neck pivot is at rig y 1.65; the chin sits a little above the shoulder line (about y 1.64).
    // The chunky proportions halved the neck, so it is about 2.5 cm now, not 5.
    let chin = 9;
    for (let v = 0; v < m.vertexCount; v++) {
      const z = m.position[v * 3 + 2]!;
      if (z > 0.085) chin = Math.min(chin, m.position[v * 3 + 1]!);
    }
    expect(chin + 1.65).toBeGreaterThan(1.655);
    expect(chin + 1.65).toBeLessThan(1.69);
  });
});

it('the brow ridge follows the skull into the temple instead of ending in a shelf', () => {
  const head = SEGMENTS.find((s) => s.name === 'neck')!;
  const v = variantFor({ ...look, sex: 'm', hairdo: 'bald' } as never);
  /** How far forward the bald head comes, seen from the front, at each spot across the brow. */
  const front = (x: number, y: number) => {
    let z = 0.2;
    while (z > -0.1 && head.sample(x, y, z, v) > 0) z -= 0.0005;
    return z;
  };
  // At the edge of the face the head has already turned away, well behind the middle of the brow.
  for (const y of [0.225, 0.235]) expect(front(0.05, y) - front(0.104, y)).toBeGreaterThan(0.06);
});
