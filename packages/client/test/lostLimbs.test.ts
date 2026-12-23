import * as THREE from 'three';
import { describe, expect, test } from 'vitest';
import { createGroundLimbs } from '../src/render/groundLimbs';
import { createHumanView } from '../src/render/humanView';

// Trunk and long guns plan, step L8: what the picture does with a limb the rules took off.
const look = { skin: 0x8a5a3c, top: 0x2d3138, bottom: 0x2b3552, hair: 0x14110f };

describe('lost limbs on screen', () => {
  test('the forearm and what it held vanish, a stump shows, and it all comes back for the next call', () => {
    const h = createHumanView(look, new THREE.Group());
    h.setLost([{ limb: 'armR' }]);
    expect(h.pivots.elbowR!.scale.x).toBeLessThan(0.01);
    expect(h.pivots.elbowL!.scale.x).toBe(1);
    const stumps = () => h.pivots.shoulderR!.children.filter((o) => o.name === 'stump' && o.visible);
    expect(stumps().length).toBe(1);
    h.update(1);
    expect(stumps()[0]!.position.equals(h.pivots.elbowR!.position)).toBe(true);
    h.setLost(undefined);
    expect(h.pivots.elbowR!.scale.x).toBe(1);
    expect(stumps().length).toBe(0);
  });

  test('the limb lies where the rules say, once', () => {
    const scene = new THREE.Scene();
    const g = createGroundLimbs(scene);
    const lying = [{ limb: 'legL', at: { x: 3, z: -2 }, ry: 1, look }];
    g.apply(lying);
    g.apply(lying);
    const limb = g.group.children[0]!;
    expect(g.group.children.length).toBe(2);
    // The whole leg is centred on the spot, and rests on the ground.
    const box = new THREE.Box3().setFromObject(limb, true);
    const mid = box.getCenter(new THREE.Vector3());
    expect(Math.hypot(mid.x - 3, mid.z + 2)).toBeLessThan(0.12);
    expect(box.min.y).toBeGreaterThan(-0.03);
    expect(box.min.y).toBeLessThan(0.02);
    g.apply([]);
    expect(g.group.children.length).toBe(0);
  });
});
