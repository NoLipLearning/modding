import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createTaserWires, type WireEnds } from '../src/render/taserWires';
import { createTaserRig, readoutText } from '../src/render/taserModel';

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const run = (w: ReturnType<typeof createTaserWires>, seconds: number, ends: () => WireEnds) => {
  for (let t = 0; t < seconds; t += 1 / 60) w.update(1 / 60, ends);
};
/** The lowest point of every line in the scene. */
const lowest = (scene: THREE.Scene) => {
  let y = Infinity;
  scene.traverse((o) => {
    if (!(o instanceof THREE.Line) || !o.visible) return;
    const p = o.geometry.attributes.position!;
    for (let i = 0; i < p.count; i++) y = Math.min(y, p.getY(i));
  });
  return y;
};

describe('taser wires', () => {
  test('a hit: the wires run from the taser to the probes and follow both ends', () => {
    const scene = new THREE.Scene();
    const w = createTaserWires(scene);
    const muzzle = v(0, 1.2, 0);
    const target = v(0, 1.1, -4);
    const ends = () => ({ muzzle, target, live: true, ground: 0 });
    w.fired(0, muzzle, target, true, false, 0);
    run(w, 0.2, ends);
    expect(w.look()).toHaveLength(1);
    expect(w.look()[0]).toMatchObject({ attached: true, held: true, live: true });
    // He falls and the officer steps sideways: both ends go with them.
    muzzle.set(1, 1.2, 0.5);
    target.set(0.3, 0.25, -4.2);
    run(w, 0.1, ends);
    expect(w.look()[0]!.a).toEqual(muzzle.toArray());
    expect(w.look()[0]!.b).toEqual(target.toArray());
    expect(lowest(scene)).toBeGreaterThan(0);
  });

  test('pulling the trigger again on wires that are in him sends nothing new', () => {
    const w = createTaserWires(new THREE.Scene());
    const ends = () => ({ muzzle: v(0, 1.2, 0), target: v(0, 1, -3), live: true, ground: 0 });
    w.fired(0, v(0, 1.2, 0), v(0, 1, -3), true, false, 0);
    run(w, 0.2, ends);
    w.fired(0, v(0, 1.2, 0), v(0, 0.3, -3), true, false, 0);
    run(w, 0.2, ends);
    expect(w.look()).toHaveLength(1);
    expect(w.lying()).toBe(0);
  });

  test('when the sim lets go, the wires fall and are left on the ground for a while', () => {
    const scene = new THREE.Scene();
    const w = createTaserWires(scene);
    let target: THREE.Vector3 | null = v(0, 1, -3);
    let muzzle: THREE.Vector3 | null = v(0, 1.2, 0);
    const ends = () => ({ muzzle, target, live: false, ground: 0 });
    w.fired(0, muzzle!, target!, true, false, 0);
    run(w, 0.2, ends);
    // He gets up and runs: the probes pull out, but the wires still hang from the taser.
    target = null;
    run(w, 1, ends);
    expect(w.look()[0]).toMatchObject({ attached: false, held: true });
    expect(w.look()[0]!.b[1]).toBeLessThan(0.02);
    // The cartridge comes off: now they are litter.
    muzzle = null;
    run(w, 1, ends);
    expect(w.look()).toHaveLength(0);
    expect(w.lying()).toBe(1);
    expect(lowest(scene)).toBeGreaterThan(0);
    expect(lowest(scene)).toBeLessThan(0.02);
    run(w, 31, ends);
    expect(w.lying()).toBe(0);
    expect(scene.children).toHaveLength(0);
  });

  test('a miss into the air drops to the ground; walking off the end of the wire pulls it off the taser', () => {
    const w = createTaserWires(new THREE.Scene());
    const muzzle = v(0, 1.2, 0);
    const ends = () => ({ muzzle, target: null, live: false, ground: 0 });
    w.fired(0, muzzle, v(0, 3, -9), false, true, 0);
    run(w, 1.5, ends);
    expect(w.look()[0]).toMatchObject({ attached: false, held: true, live: false });
    expect(w.look()[0]!.b[1]).toBeLessThan(0.02);
    muzzle.set(0, 1.2, 14);
    run(w, 0.1, ends);
    expect(w.look()).toHaveLength(0);
    expect(w.lying()).toBe(1);
  });

  test('a miss into a wall stays stuck there', () => {
    const w = createTaserWires(new THREE.Scene());
    const ends = () => ({ muzzle: v(0, 1.2, 0), target: null, live: false, ground: 0 });
    w.fired(0, v(0, 1.2, 0), v(0, 1.5, -4), false, false, 0);
    run(w, 2, ends);
    expect(w.look()[0]!.b).toEqual([0, 1.5, -4]);
  });

  test('no more than four sets of wires are left lying', () => {
    const scene = new THREE.Scene();
    const w = createTaserWires(scene);
    for (let i = 0; i < 7; i++) {
      w.fired(0, v(0, 1.2, 0), v(i, 3, -9), false, true, 0);
      run(w, 0.2, () => ({ muzzle: null, target: null, live: false, ground: 0 }));
    }
    expect(w.lying()).toBe(4);
    w.clear();
    expect(scene.children).toHaveLength(0);
  });

  test('each officer has their own wires', () => {
    const w = createTaserWires(new THREE.Scene());
    const ends = (oi: number) => ({ muzzle: v(oi, 1.2, 0), target: v(oi, 1, -3), live: oi === 1, ground: 0 });
    w.fired(0, v(0, 1.2, 0), v(0, 1, -3), true, false, 0);
    w.fired(1, v(1, 1.2, 0), v(1, 1, -3), true, false, 0);
    for (let i = 0; i < 20; i++) w.update(1 / 60, ends);
    expect(w.look().map((l) => [l.oi, l.live, l.a[0]])).toEqual([
      [0, false, 0],
      [1, true, 1],
    ]);
  });
});

describe('the taser in the hand', () => {
  test('the readout: ready, the seconds left, zero while the wires are still in, dashes when spent', () => {
    expect(readoutText({ armed: true, linked: false, left: 0 }, 0)).toBe('RDY');
    expect(readoutText({ armed: false, linked: true, left: 5.5 }, 0)).toBe('5.5');
    expect(readoutText({ armed: false, linked: true, left: 0.04 }, 0)).toBe('0.0');
    expect(readoutText({ armed: false, linked: true, left: 0 }, 0)).toBe('0.0');
    expect(readoutText({ armed: false, linked: false, left: 0 }, 0)).toBe('---');
    expect(readoutText({ armed: false, linked: false, left: 0 }, 0.4)).toBe('LOAD');
  });

  test('the arc runs for the whole cycle and at no other time', () => {
    const rig = createTaserRig();
    let seen = 0;
    for (let i = 0; i < 60; i++) {
      rig.update({ armed: false, linked: true, left: 3 }, 0, 1 / 60);
      if (rig.look().arc) seen++;
    }
    expect(seen).toBeGreaterThan(15);
    for (let i = 0; i < 60; i++) {
      const r = rig.update({ armed: false, linked: true, left: 0 }, 0, 1 / 60);
      expect(rig.look().arc).toBe(false);
      expect(r.buzz).toBe(0);
    }
  });

  test('the reload: the spent cartridge leaves, the hand brings a fresh one with its doors shut', () => {
    const rig = createTaserRig();
    const spent = { armed: false, linked: false, left: 0 };
    const cart = () => rig.group.children.find((c) => c instanceof THREE.Group && c.children.length > 1)!;
    rig.update(spent, 0, 0);
    expect(rig.look().doors).toBe(false);
    expect(cart().position.length()).toBe(0);
    rig.update(spent, 0.3, 0);
    expect(cart().position.y).toBeLessThan(-0.1);
    expect(rig.update(spent, 0.39, 0).carryW).toBe(0);
    expect(cart().visible).toBe(false);
    const up = rig.update(spent, 0.6, 0);
    expect(up.carryW).toBe(1);
    expect(cart().visible).toBe(true);
    expect(rig.look().doors).toBe(true);
    expect(
      rig.carry.distanceTo(
        cart()
          .position.clone()
          .add(v(0, -0.008, -0.126)),
      ),
    ).toBeLessThan(1e-9);
    rig.update({ ...spent, armed: true }, 0.95, 0);
    expect(cart().position.length()).toBe(0);
    expect(rig.look().doors).toBe(true);
  });
});
