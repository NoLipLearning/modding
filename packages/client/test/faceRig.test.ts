import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import { mimed } from '../src/audio/lipWorker';
import { MouthTrack } from '../src/audio/mouthTrack';
import { createActor } from '../src/render/faceActing';
import { bendPoint, bentMade, createBend } from '../src/render/faceBend';
import { drawEvery, facesDrawn, lookFrom } from '../src/render/faceRig';
import { createHumanView, type HumanColors } from '../src/render/humanView';
import { dropBody } from '../src/views';

const LOOK: HumanColors = { skin: 0xd9a47c, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };
const STILL = { jaw: 0, st: 1, sq: 0, brow: 0, wob: 0, t: 0, puffL: 0, puffR: 0, pucker: 0, lean: 0 };

// Node has no canvas: one that takes every stroke and draws nothing.
beforeEach(() => {
  const g: object = new Proxy({}, { get: (_t, k) => (k === 'then' ? undefined : () => g), set: () => true });
  vi.stubGlobal('document', {
    createElement: () => ({ width: 0, height: 0, getContext: () => g }),
    createElementNS: () => ({ width: 0, height: 0, getContext: () => g }),
  });
});
afterEach(() => vi.unstubAllGlobals());

const play = (v: ReturnType<typeof createHumanView>, from: number, to: number, face?: 'pain' | 'out') => {
  for (let t = from; t < to; t += 1 / 30) {
    v.applyPose(POSES.idle);
    v.update(t);
    if (face) v.setFace(face);
  }
};

describe('rubber faces on the people in the game', () => {
  it('leave a resting head alone, and carry the chin down with the jaw', () => {
    const p = new THREE.Vector3(0.03, 0.02, 0.1);
    expect(bendPoint(STILL, p.clone()).distanceTo(p)).toBeLessThan(1e-9);
    expect(bendPoint({ ...STILL, jaw: 0.04 }, p.clone()).y).toBeLessThan(p.y - 0.02);
    const crown = new THREE.Vector3(0, 0.3, 0);
    expect(bendPoint({ ...STILL, jaw: 0.04 }, crown.clone()).distanceTo(crown)).toBeLessThan(1e-9);
  });

  it('bend the hat with the head, and let it go stiff once it is knocked off', () => {
    const v = createHumanView({ ...LOOK, hat: 'cap' }, new THREE.Scene());
    play(v, 0, 0.2);
    const bent = (o: THREE.Object3D) => {
      let n = 0;
      o.traverse((m) => {
        const mat = (m as THREE.Mesh).material as THREE.Material | undefined;
        if (mat && !Array.isArray(mat) && mat.customProgramCacheKey().endsWith('/bend')) n++;
      });
      return n;
    };
    const before = bent(v.pivots.neck!);
    expect(before).toBeGreaterThan(2);
    expect(v.knockOff(0.2, 0, 1, 'all')).toBe(true);
    play(v, 0.2, 0.4);
    const after = bent(v.pivots.neck!);
    expect(after).toBeLessThan(before);
    // Nothing outside the head is left bent, the hat in the air included.
    let top: THREE.Object3D = v.root;
    while (top.parent) top = top.parent;
    expect(bent(top)).toBe(after);
  });

  it('are handed on, not rebuilt: thirty bodies coming and going cost no more than the first', () => {
    const scene = new THREE.Scene();
    const one = (i: number) => {
      const v = createHumanView({ ...LOOK, hat: 'cap', glasses: true }, scene);
      play(v, i, i + 0.1);
      v.carve('neck', new THREE.Vector3(0.05, 0.3, 0.2), 0.04, i);
      play(v, i + 0.1, i + 0.2, 'pain');
      dropBody(v);
    };
    one(1);
    one(2);
    const made = bentMade();
    for (let i = 3; i < 33; i++) one(i);
    expect(bentMade()).toBe(made);
  });

  it('react to a hole in the head: the eye beside it shuts, and it heals', () => {
    const v = createHumanView(LOOK, new THREE.Scene());
    play(v, 0, 1, 'pain');
    const k = 2;
    v.carve('neck', new THREE.Vector3(0.06 * k, 0.17 * k, 0.1 * k), 0.05, 3);
    let left = 0;
    let right = 0;
    for (let t = 1; t < 5; t += 1 / 30) {
      play(v, t, t + 0.01, 'pain');
      left += v.rig!.frame!.el;
      right += v.rig!.frame!.er;
    }
    expect(left).toBeLessThan(right * 0.8);
  });

  it('keep the blood on the face when the replay is wound back to after the shot', () => {
    const v = createHumanView(LOOK, new THREE.Scene());
    play(v, 60, 60.2, 'pain');
    v.heal();
    v.setClock(8);
    v.carve('neck', new THREE.Vector3(0.12, 0.34, 0.2), 0.05, 3);
    play(v, 10, 10.2, 'pain');
    expect(v.rig!.hurts()).toHaveLength(1);
    expect(v.rig!.hurts()[0]!.t).toBe(8);
    v.heal();
    expect(v.rig!.hurts()).toHaveLength(0);
  });

  it('bend unlit parts too (a headlamp beam), where the normals are never worked out', () => {
    const src = new THREE.MeshBasicMaterial();
    const neck = new THREE.Group();
    const m = new THREE.Mesh(new THREE.BoxGeometry(), src);
    neck.add(m);
    createBend().dress(neck, neck);
    const s = { uniforms: {}, vertexShader: THREE.ShaderLib.basic!.vertexShader };
    (m.material as THREE.Material).onBeforeCompile(s as never, undefined as never);
    expect(s.vertexShader.indexOf('bQ=bendHead')).toBeLessThan(s.vertexShader.indexOf('#if defined'));
    expect(s.vertexShader.match(/vec3 bP=/g)).toHaveLength(1);
  });

  it('lie still when out, blink and look about when idle', () => {
    const range = (mood: 'out' | 'calm') => {
      const a = createActor(5);
      const seen: number[] = [];
      for (let i = 0; i < 600; i++) {
        const f = a.update(1 / 30, { mood, under: mood, level: 1, lips: null, at: 0, rough: 0 });
        if (i > 90) seen.push(f.el + f.yaw + f.pitch);
      }
      return Math.max(...seen) - Math.min(...seen);
    };
    expect(range('out')).toBeLessThan(0.01);
    expect(range('calm')).toBeGreaterThan(0.2);
  });

  it('draw the near ones every picture and the far ones in turns', () => {
    expect(drawEvery(2, true)).toBe(0);
    expect(drawEvery(30, true)).toBeGreaterThan(drawEvery(8, true));
    expect(drawEvery(8, false)).toBeGreaterThan(drawEvery(8, true));
    const scene = new THREE.Scene();
    const cam = new THREE.PerspectiveCamera();
    cam.position.set(0, 1.3, 15);
    const crowd = Array.from({ length: 30 }, () => createHumanView(LOOK, scene));
    const round = (from: number, n: number) => {
      const had = facesDrawn();
      for (let i = 0; i < n; i++) {
        lookFrom(cam);
        for (const v of crowd) {
          v.applyPose(POSES.idle);
          v.update(from + i / 60);
        }
      }
      return facesDrawn() - had;
    };
    round(1, 30);
    const drawn = round(1.5, 60);
    expect(drawn).toBeLessThanOrEqual(60 * 8);
    expect(drawn).toBeGreaterThan(30 * 4);
  });
});

describe('lips', () => {
  it('spread the sounds of a line nobody has recorded over its length', () => {
    const t = mimed('Bob, my map', 2);
    expect(t.phones.at(-1)!.to).toBeCloseTo(2, 3);
    expect(t.phones.filter((p) => ['B', 'M', 'P'].includes(p.p)).length).toBeGreaterThanOrEqual(4);
  });

  it('go by loudness until the sounds are known, and stop with the line', () => {
    const m = new MouthTrack();
    let now = 0;
    const stop = m.start('a', () => now, new Float32Array(48000).fill(0.5), 48000, 0, 1, 1, 'Hello', 'k');
    now = 0.3;
    expect(m.speaking('a')).toMatchObject({ track: null });
    expect(m.speaking('a')!.at).toBeCloseTo(0.325, 3);
    stop();
    expect(m.speaking('a')).toBeUndefined();
  });
});
