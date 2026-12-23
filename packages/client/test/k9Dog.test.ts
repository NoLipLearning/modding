import { readFileSync } from 'node:fs';
import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { WRONG_THINGS } from '@ci/sim';
import { HOLD_KINDS } from '../src/render/carryKit';
import { gestureDur, gestureLook, petAt } from '../src/render/gestures';
import { readDog, wantFor, type DogMode } from '../src/render/dogView';
import { createDrool } from '../src/render/dogDrool';
import { dogMotion } from '../src/render/k9Motion';

/** Sergeant Biscuit moves like a dog: planted paws stay put, nothing snaps, and he stays out of the floor. */
const file = readFileSync(new URL('../public/models/k9.bin', import.meta.url));
const model = readDog(file.buffer.slice(file.byteOffset, file.byteOffset + file.length) as ArrayBuffer);
const PAWS = ['fcL', 'fcR', 'hdL', 'hdR'] as const;
const dt = 1 / 60;

describe('the K9 model', () => {
  it('has a prop for every wrong thing he can bring', () => {
    for (const k of [...Object.keys(WRONG_THINGS), 'baggie']) expect(HOLD_KINDS).toContain(k);
  });

  it('is small enough to load quickly and every point hangs on a real joint', () => {
    expect(file.length).toBeLessThan(700 * 1024);
    const joints = Object.keys(model.head.joints).length;
    for (const g of model.geos) {
      const w = g.attributes.skinWeight!,
        s = g.attributes.skinIndex!;
      for (let i = 0; i < w.count; i += 7) {
        expect(w.getX(i) + w.getY(i) + w.getZ(i) + w.getW(i)).toBeCloseTo(1, 1);
        expect(Math.max(s.getX(i), s.getY(i), s.getZ(i), s.getW(i))).toBeLessThan(joints);
      }
    }
  });

  it.each([0.4, 0.7, 1.1, 1.6, 2.1, 2.6, 6.6])('planted paws do not skate at %s m/s', (v) => {
    const dog = dogMotion(model.head.joints, model.head.size * 1.3);
    const at = new THREE.Vector3();
    const was = PAWS.map(() => new THREE.Vector3());
    let planted = [false, false, false, false],
      slide = 0,
      n = 0;
    for (let i = 0; i < 360; i++) {
      dog.root.position.z += v * dt;
      dog.step(dt, wantFor('walk', v, 0, i * dt, 0));
      dog.root.updateMatrixWorld(true);
      PAWS.forEach((k, p) => {
        dog.bone[k]!.getWorldPosition(at);
        if (i > 180 && planted[p] && dog.motion.down[p]) {
          slide += Math.abs(at.z - was[p]!.z) / dt;
          n++;
        }
        was[p]!.copy(at);
      });
      planted = [...dog.motion.down];
    }
    expect(n).toBeGreaterThan(50);
    expect(slide / n).toBeLessThan(v * 0.1);
  });

  it('changes between every pair of moves without a snap or a paw through the floor', () => {
    const modes: DogMode[] = [
      'stand',
      'walk',
      'sniff',
      'sit',
      'pet',
      'play',
      'bark',
      'tug',
      'lean',
      'drool',
      'low',
    ];
    const at = new THREE.Vector3();
    for (const a of modes)
      for (const b of modes) {
        const dog = dogMotion(model.head.joints, model.head.size * 1.3);
        const speed = (m: DogMode) => (m === 'walk' ? 6.6 : m === 'sniff' ? 1.1 : 0);
        let head: THREE.Vector3 | null = null;
        for (let i = 0; i < 150; i++) {
          const m = i < 60 ? a : b;
          dog.step(dt, wantFor(m, speed(m), 0, i * dt, 0.3));
          dog.root.updateMatrixWorld(true);
          for (const k of [...PAWS, 't2', 'head']) {
            dog.bone[k]!.getWorldPosition(at);
            expect(Number.isFinite(at.y)).toBe(true);
            expect(at.y, `${k} going ${a} to ${b}`).toBeGreaterThan(0.005);
          }
          if (head) expect(at.distanceTo(head), `head going ${a} to ${b}`).toBeLessThan(0.08);
          head = at.clone();
        }
      }
  });

  it('drools on his feet with his tail going, which nobody could take for the alert', () => {
    /** How far the tip of his tail travels in three seconds, and how high his hips are. */
    const seen = (m: DogMode) => {
      const dog = dogMotion(model.head.joints, model.head.size * 1.3);
      const tip = new THREE.Vector3();
      let was: THREE.Vector3 | null = null;
      let tail = 0;
      for (let i = 0; i < 360; i++) {
        dog.step(dt, wantFor(m, 0, 0, i * dt, 0));
        dog.root.updateMatrixWorld(true);
        dog.bone.t2!.getWorldPosition(tip);
        if (i > 180 && was) tail += Math.abs(tip.x - was.x);
        was = tip.clone();
      }
      return { tail, hips: dog.bone.pelvis!.getWorldPosition(tip).y };
    };
    const [drool, alert, low] = [seen('drool'), seen('sit'), seen('low')];
    expect(drool.hips).toBeGreaterThan(alert.hips + 0.1);
    expect(drool.tail).toBeGreaterThan(alert.tail * 1.5);
    expect(low.tail).toBeLessThan(alert.tail * 0.5);
  });

  it('has a drool that shows only for food, swings from his mouth and never reaches the floor', () => {
    const d = createDrool();
    const kids = d.root.children.length;
    d.update(0, false);
    expect(d.root.visible).toBe(false);
    let low = 0;
    for (let i = 0; i < 600; i++) {
      d.update(i * dt, true);
      expect(d.root.visible).toBe(true);
      d.root.updateMatrixWorld(true);
      for (const o of d.root.children) low = Math.min(low, o.position.y);
    }
    expect(d.root.children).toHaveLength(kids);
    expect(low).toBeLessThan(-0.2);
    // His head is about half a metre up.
    expect(low).toBeGreaterThan(-0.5);
    d.dispose();
    expect(d.root.parent).toBeNull();
  });

  it('leans to his left, where the leg is, with his paws where they were', () => {
    const at = (m: DogMode, k: string) => {
      const dog = dogMotion(model.head.joints, model.head.size * 1.3);
      for (let i = 0; i < 180; i++) dog.step(dt, wantFor(m, 0, 0, i * dt, 0));
      dog.root.updateMatrixWorld(true);
      return dog.bone[k]!.getWorldPosition(new THREE.Vector3());
    };
    // His head comes over against a thigh whose middle is about 0.27 m away, and not through it.
    const over = at('lean', 'head').x;
    expect(over).toBeGreaterThan(0.05);
    expect(over).toBeLessThan(0.18);
    for (const k of PAWS) expect(at('lean', k).distanceTo(at('sit', k)), k).toBeLessThan(0.03);
  });
});

describe('the hand that pets him', () => {
  it('ends up over his head wherever he looks, and never on an arm too long', () => {
    for (const x of [-0.1, 0, 0.1, 0.2])
      for (const y of [-0.45, -0.3])
        for (let u = 0.6; u < 2.2; u += 0.1) {
          const crown = { x, y, z: -0.45 };
          const [h] = petAt(gestureLook('pet', u), u, crown);
          // This is the wrist: the palm lies a hand's length further on.
          expect(Math.hypot(h!.x - x, h!.z - crown.z)).toBeLessThan(0.27);
          expect(h!.y).toBeGreaterThan(y);
          expect(Math.hypot(h!.x, h!.y, h!.z)).toBeLessThan(0.65);
        }
  });
  it('comes and goes without a jump', () => {
    const crown = { x: 0.2, y: -0.4, z: -0.45 };
    const at = (u: number) => petAt(gestureLook('pet', u), u, crown)[0];
    for (let u = 0; u + 1 / 60 < gestureDur('pet'); u += 1 / 60) {
      const a = at(u),
        b = at(u + 1 / 60);
      if (a && b) expect(Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)).toBeLessThan(0.06);
    }
  });
});
