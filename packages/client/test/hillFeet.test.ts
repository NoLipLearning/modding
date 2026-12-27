// Both feet stand on a slope (Dec 26: sideways on a steep little hill one hung in the air and the other was in it).
// Measured on the shoes as drawn, against the ground under them.
import { heightAt, type Level } from '@ci/shared';
import { POSES } from '@ci/sim';
import * as THREE from 'three';
import { afterAll, describe, expect, it } from 'vitest';
import { CATALOG } from '../../sim/test/content';
import { createHumanView, type HumanView } from '../src/render/humanView';
import { createHillFeet } from '../src/render/hillFeet';
import { setTerrain } from '../src/render/terrain';

const town = CATALOG.levels.neighborhood as Level;
const woods = CATALOG.levels.hillside as Level;
/** The steepest spot of each level's hills, and which way is up from there. */
const steepest = (l: Level, x0: number, x1: number, z0: number, z1: number) => {
  let best = { x: 0, z: 0, slope: 0, up: 0 };
  for (let x = x0; x <= x1; x += 0.25)
    for (let z = z0; z <= z1; z += 0.25) {
      const gx = (heightAt(l, x + 0.3, z) - heightAt(l, x - 0.3, z)) / 0.6;
      const gz = (heightAt(l, x, z + 0.3) - heightAt(l, x, z - 0.3)) / 0.6;
      const slope = Math.hypot(gx, gz);
      // (Not on the edge of a drop or a ridge: the slope is the same a step further on.)
      const bend = heightAt(l, x + 0.6, z) + heightAt(l, x - 0.6, z) + heightAt(l, x, z + 0.6) + heightAt(l, x, z - 0.6); // prettier-ignore
      if (Math.abs(bend / 4 - heightAt(l, x, z)) > 0.03) continue;
      if (slope > best.slope && slope < 0.6) best = { x, z, slope, up: Math.atan2(gx, gz) };
    }
  return best;
};
const SPOTS = {
  town: [town, steepest(town, -91, -79, -35, -23)],
  woods: [woods, steepest(woods, -10, 20, -20, 10)],
} as const;

/** Heel, ball and toe under each shoe (as in steps.test.ts). */
const SOLE = [-0.07, 0.17, 0.25];
const soles = (h: HumanView): THREE.Vector3[][] => {
  h.root.updateMatrixWorld(true);
  return (['kneeL', 'kneeR'] as const).map((name, leg) => {
    const mesh = h.pivots[name]!.children.find(
      (c): c is THREE.SkinnedMesh =>
        c instanceof THREE.SkinnedMesh &&
        !!c.geometry.attributes.color &&
        c.geometry.attributes.position!.count > 200,
    )!;
    return SOLE.map((along) =>
      new THREE.Vector3(0, -0.501, along / mesh.scale.z)
        .applyMatrix4(mesh.skeleton.bones[leg + 1]!.matrixWorld)
        .applyMatrix4(mesh.matrixWorld),
    );
  });
};
const person = () =>
  createHumanView({ skin: 0xc68642, top: 0x336699, bottom: 0x222233, hair: 0x111111 }, new THREE.Scene());
const put = (h: HumanView, l: Level, x: number, z: number, yaw: number, t: number, pose = POSES.idle) => {
  h.root.position.set(x, heightAt(l, x, z), z);
  h.root.rotation.set(0, yaw, 0);
  h.applyLivePose(pose, { t, x, z, yaw, lookAt: null });
};

afterAll(() => setTerrain({ ...town, hills: undefined, terrain: undefined } as Level));

describe.each(['town', 'woods'] as const)('on the steepest hill of the %s', (name) => {
  const [level, at] = SPOTS[name];

  it.each([
    ['up it', 0],
    ['down it', Math.PI],
    ['sideways', Math.PI / 2],
    ['sideways, the other way', -Math.PI / 2],
    ['across a corner', 0.8],
  ])('standing, facing %s: no sole in the air or in the ground', (_way, turn) => {
    setTerrain(level);
    expect(at.slope).toBeGreaterThan(0.3);
    const h = person();
    for (let k = 0; k < 45; k++) put(h, level, at.x, at.z, at.up + turn, k / 30);
    const off = soles(h).map((f) => f.map((p) => p.y - heightAt(level, p.x, p.z)));
    for (const o of off.flat()) expect(Math.abs(o), JSON.stringify(off)).toBeLessThan(0.025);
  });

  it('walking over it: nobody snaps or bobs, and feet that are down are on the ground', () => {
    setTerrain(level);
    const h = person();
    const was: { hips: number; knees: number[] } = { hips: NaN, knees: [] };
    let jerk = 0;
    let turn = 0;
    let deep = 0;
    let low = 0;
    for (let k = 0; k < 150; k++) {
      const s = -2 + k * (1.3 / 30);
      const [x, z] = [at.x + Math.sin(at.up) * s, at.z + Math.cos(at.up) * s];
      put(h, level, x, z, at.up, k / 30);
      const feet = soles(h);
      const hips = h.pivots.hips!.position.y;
      const knees = [h.pivots.kneeL!.rotation.x, h.pivots.kneeR!.rotation.x];
      if (k > 10) {
        jerk = Math.max(jerk, Math.abs(hips - was.hips));
        low = Math.max(low, 0.57 - hips);
        knees.forEach((v, i) => (turn = Math.max(turn, Math.abs(v - was.knees[i]!))));
        for (const p of feet.flat()) deep = Math.max(deep, heightAt(level, p.x, p.z) - p.y);
      }
      Object.assign(was, { hips, knees });
    }
    // (On flat ground: 0.02, and 1.36 while a foot swings through.)
    expect(jerk, 'hips, in one picture').toBeLessThan(0.04);
    expect(turn, 'a knee, in one picture (radians)').toBeLessThan(1.6);
    expect(low, 'how far the hips come down').toBeLessThan(0.12);
    expect(deep, 'a shoe in the ground').toBeLessThan(0.05);
  });
});

it('on flat ground nothing at all is touched', () => {
  const nowhere = { ...town, hills: undefined, terrain: undefined } as Level;
  // The flat part of the town, and a level without any hill.
  expect(heightAt(town, 0, 0)).toBe(0);
  for (const l of [town, nowhere]) {
    setTerrain(l);
    const h = person();
    const p = h.pivots;
    const legs = [
      { hip: p.hipL!, knee: p.kneeL! },
      { hip: p.hipR!, knee: p.kneeR! },
    ];
    const ankles = [new THREE.Quaternion(0.1, 0, 0, 1).normalize(), new THREE.Quaternion()];
    const all = () =>
      [p.hips!, ...legs.flatMap((g) => [g.hip, g.knee])]
        .flatMap((o) => [...o.position.toArray(), ...o.quaternion.toArray()])
        .concat(ankles.flatMap((q) => q.toArray()));
    const hill = createHillFeet();
    for (let k = 0; k < 30; k++) {
      put(h, l, 0, k / 25, 0.3, k / 30);
      const was = all();
      const feet = [0.1, -0.1].map((x) => ({ x, z: k / 25, hold: 1 }));
      hill.undo(ankles);
      hill.apply(h.root, p.hips!, legs, ankles, feet, k / 30);
      expect(all()).toEqual(was);
    }
  }
});
