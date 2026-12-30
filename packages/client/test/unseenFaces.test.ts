import * as THREE from 'three';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { POSES } from '@ci/sim';
import { createHumanView, type HumanColors } from '../src/render/humanView';
import { drawnFrom, lens } from '../src/render/unseen';

// Dec 28: on patrol a seventh of every picture went into the faces of people behind the officer's back.
const LOOK: HumanColors = { skin: 0xd9a47c, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };
const DT = 1 / 50;

beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  const made = () => ({ width: 0, height: 0, getContext: () => g });
  vi.stubGlobal('document', { createElement: made, createElementNS: made });
});
afterEach(() => vi.unstubAllGlobals());

type Mood = 'pain' | undefined;
/** Somebody walking about at x = 0, z = 8. `turned`: whether the lens faces them. `cut`: only when it is drawn. */
function film(seconds: number, turned: (t: number) => boolean, mood: (t: number) => Mood, guess = turned) {
  const scene = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(75, 16 / 9, 0.1, 200);
  const aim = (at: boolean) => {
    cam.position.set(0, 1.6, 0);
    cam.lookAt(0, 1.6, at ? 8 : -8);
    cam.updateMatrixWorld();
  };
  const v = createHumanView(LOOK, scene);
  const step = vi.spyOn(v.rig!, 'step');
  const pictures: { t: number; moved: boolean; a: Record<string, number>; shown: Record<string, number> }[] =
    [];
  for (let k = 0; k < seconds / DT; k++) {
    const t = 10 + k * DT;
    aim(guess(t - 10));
    lens(cam);
    v.root.position.set(1.4 * (t - 10), 0, 8);
    v.applyPose(POSES.idle);
    v.update(t);
    const had = step.mock.calls.length;
    v.setFace(mood(t - 10));
    aim(turned(t - 10));
    drawnFrom(cam);
    scene.updateMatrixWorld();
    pictures.push({
      t: t - 10,
      moved: step.mock.calls.length > had,
      a: { ...v.rig!.frame } as never,
      shown: { ...v.rig!.shown } as never,
    });
  }
  return pictures;
}
const calm = (): Mood => undefined;

it('a face behind the lens moves a few times a second, one in front of it in every picture', () => {
  const n = (p: ReturnType<typeof film>) => p.filter((x) => x.t > 2 && x.moved).length;
  expect(n(film(6, () => true, calm))).toBeGreaterThan(195);
  expect(n(film(6, () => false, calm))).toBeLessThan(14);
});

it('is right in the first picture that shows it, also when the picture jumps there', () => {
  const at = (t: number) => t >= 4.13;
  for (const guess of [at, (t: number) => t >= 4.13 + DT]) {
    const was = film(5, () => true, calm);
    const now = film(5, at, calm, guess);
    const k = now.findIndex((p) => p.t >= 4.13);
    expect(now[k]!.moved).toBe(true);
    // Nothing swings that hangs still on somebody who was watched all along.
    for (let i = k; i < now.length; i++) {
      expect(now[i]!.moved).toBe(true);
      for (const c of ['lean', 'sway', 'flap', 'st'])
        expect(Math.abs(now[i]!.shown[c]! - was[i]!.shown[c]!), `${c} at ${now[i]!.t}`).toBeLessThan(0.02);
    }
  }
});

it('what somebody feels goes on behind your back', () => {
  const pain = (t: number): Mood => (t > 3 ? 'pain' : undefined);
  const was = film(5, () => true, pain);
  const now = film(5, (t) => t >= 4.8, pain);
  const k = now.findIndex((p) => p.t >= 4.8);
  expect(now.filter((p) => p.t > 3.05 && p.t < 4.4).every((p) => p.moved)).toBe(true);
  expect(Math.abs(now[k]!.shown.brow! - was[k]!.shown.brow!)).toBeLessThan(0.25);
  expect(was[k]!.shown.brow! + was[k]!.shown.sq!).not.toBeCloseTo(
    was[100]!.shown.brow! + was[100]!.shown.sq!,
    1,
  );
});
