import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import { mimed } from '../src/audio/lipWorker';
import { MouthTrack } from '../src/audio/mouthTrack';
import { createActor, EXPRESSIONS, type ActorFrame, type Input } from '../src/render/faceActing';
import { bendPoint, bentMade, createBend } from '../src/render/faceBend';
import { createSlosh, drawEvery, facesDrawn, lookFrom } from '../src/render/faceRig';
import { createHumanView, type HumanColors } from '../src/render/humanView';
import { dropBody } from '../src/views';

const LOOK: HumanColors = { skin: 0xd9a47c, top: 0x5a6a8a, bottom: 0x2a3550, hair: 0x202020, sex: 'm' };
const STILL = {
  jaw: 0,
  st: 1,
  sq: 0,
  brow: 0,
  wob: 0,
  t: 0,
  puffL: 0,
  puffR: 0,
  pucker: 0,
  lean: 0,
  sway: 0,
  flap: 0,
};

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

describe('how the faces move', () => {
  const film = (seed: number, n: number, input: (i: number) => Input) => {
    const a = createActor(seed);
    return Array.from({ length: n }, (_, i) => a.update(1 / 60, input(i)));
  };
  const turn = (seed: number, mood: Input['mood'], n = 180) =>
    film(seed, n, (i) => ({ mood: i < 60 ? 'calm' : mood, under: 'calm' }));

  it('change in order: the brows are well on their way before the mouth, the mouth before the head', () => {
    let brow = 0;
    let mouth = 0;
    let head = 0;
    const half = (f: ActorFrame[], k: 'bl' | 'smile' | 'pitch') => {
      const end = f[179]![k];
      const start = f[60]![k];
      return f.findIndex((x, i) => i > 60 && (x[k] - start) / (end - start) > 0.5) - 60;
    };
    for (let seed = 1; seed <= 12; seed++) {
      const f = turn(seed, 'furious');
      brow += half(f, 'bl');
      mouth += half(f, 'smile');
      head += half(f, 'pitch');
    }
    expect(brow).toBeLessThan(mouth);
    expect(mouth).toBeLessThan(head);
  });

  it('scrunch up before a fright, and never blink straight after it', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const f = turn(seed, 'terrified');
      expect(Math.min(...f.slice(60, 72).map((x) => x.st))).toBeLessThan(0.95);
      expect(Math.max(...f.slice(70, 90).map((x) => x.st))).toBeGreaterThan(1.1);
      expect(Math.min(...f.slice(84, 140).map((x) => x.el))).toBeGreaterThan(0.9);
    }
  });

  it('let a finished expression go: what has faded out does not flare up again', () => {
    for (const mood of ['laughing', 'terrified', 'furious'] as const) {
      const f = film(5, 200, (i) =>
        i < 120
          ? { mood, under: 'calm', level: Math.min(1, Math.max(0, (118 - i) / 18)) }
          : { mood: 'calm', under: 'calm' },
      );
      const off = (x: ActorFrame) => Math.abs(x.smile - f[199]!.smile) + Math.abs(x.open - f[199]!.open);
      const left = off(f[124]!);
      expect(Math.max(...f.slice(126, 160).map(off)), mood).toBeLessThan(left + 0.12);
    }
  });

  it('stay dead: the tongue and jaw of a body stop where they fell', () => {
    for (let seed = 1; seed < 9; seed++) {
      const f = film(seed, 900, () => ({ mood: 'out', under: 'out' })).slice(120);
      for (const k of ['tongue', 'open', 'el'] as const)
        expect(Math.max(...f.map((x) => x[k])) - Math.min(...f.map((x) => x[k])), k).toBeLessThan(0.01);
    }
  });

  it('ride along quietly at a steady run when the pictures come unevenly, and through a small jump', () => {
    const v = createHumanView(LOOK, new THREE.Scene());
    let t = 1;
    let most = 0;
    for (let i = 0; i < 240; i++) {
      const dt = i % 7 ? 1 / 60 : 1 / 30;
      t += dt;
      if (i === 200) t -= 1; // the replay wound back, and they were half a step away
      v.root.position.x += i === 200 ? -0.4 : 4 * dt;
      v.applyPose(POSES.idle);
      v.update(t);
      v.root.updateMatrixWorld(true); // drawn
      if (i > 120) most = Math.max(most, Math.abs(v.rig!.shown.sway));
    }
    expect(most).toBeLessThan(0.02);
  });

  it('keep moving while an expression is held, whichever it is', () => {
    for (const mood of EXPRESSIONS) {
      const f = turn(4, mood, 420).slice(180);
      const range = (k: 'st' | 'pitch' | 'roll' | 'yaw' | 'bl') =>
        Math.max(...f.map((x) => x[k])) - Math.min(...f.map((x) => x[k]));
      expect(range('st') + range('pitch') + range('roll') + range('yaw') + range('bl'), mood).toBeGreaterThan(
        0.12,
      );
    }
  });

  it('never jump: no control crosses more than a fraction of its range in one picture', () => {
    const moods = [...EXPRESSIONS, 'nervous', 'drunk', 'hostile', 'pain', 'out'] as const;
    const f = film(9, moods.length * 40, (i) => ({ mood: moods[Math.floor(i / 40)]!, under: 'calm' }));
    for (let i = 2; i < f.length; i++) {
      const where = `${moods[Math.floor(i / 40)]} ${i % 40}`;
      expect(Math.abs(f[i]!.st - f[i - 1]!.st), where).toBeLessThan(0.05);
      expect(Math.abs(f[i]!.pitch - f[i - 1]!.pitch), where).toBeLessThan(0.05);
      expect(Math.abs(f[i]!.open - f[i - 1]!.open), where).toBeLessThan(0.16);
      expect(Math.abs(f[i]!.smile - f[i - 1]!.smile), where).toBeLessThan(0.25);
    }
  });

  it('snap back when hit from the front, swing, and come to rest; thirty hits are no wilder than a few', () => {
    const a = createActor(3);
    const go = (n: number) =>
      Array.from({ length: n }, () => a.update(1 / 60, { mood: 'pain', under: 'pain' }));
    go(120);
    a.flinch(1, 0, -1);
    const f = go(90);
    expect(Math.min(...f.slice(0, 15).map((x) => x.pitch))).toBeLessThan(-0.12);
    expect(Math.min(...f.slice(0, 20).map((x) => x.st))).toBeLessThan(0.95);
    for (let i = 0; i < 30; i++) {
      a.flinch(1.3, 0, -1);
      for (const x of go(4)) {
        expect(Math.abs(x.pitch)).toBeLessThan(1.2);
        expect(x.st).toBeGreaterThan(0.5);
      }
    }
    const rest = go(240).slice(180);
    expect(Math.max(...rest.map((x) => Math.abs(x.pitch)))).toBeLessThan(0.4);
  });

  it('are left behind by a head that sets off, swing past when it stops, and ride along at a steady pace', () => {
    for (const fps of [30, 60, 144]) {
      const s = createSlosh();
      let x = 0;
      const run = (v: number, secs: number) => {
        const seen: number[] = [];
        for (let i = 0; i < secs * fps; i++) {
          x += v / fps;
          s.step(1 / fps, x, 1.4, 0);
          seen.push(s.off.x);
        }
        return seen;
      };
      run(0, 0.2);
      expect(Math.min(...run(2, 0.3))).toBeLessThan(-0.03);
      expect(Math.abs(run(2, 2).at(-1)!)).toBeLessThan(0.003);
      expect(Math.max(...run(0, 0.3))).toBeGreaterThan(0.03);
      // Moved somewhere else altogether: nothing trails across the map.
      x += 50;
      s.step(1 / fps, x, 1.4, 0);
      expect(s.off.length()).toBeLessThan(0.121);
    }
  });

  it('keep the eyes on whoever they are watching', () => {
    const v = createHumanView(LOOK, new THREE.Scene());
    const cam = new THREE.PerspectiveCamera();
    const mean = (x: number) => {
      cam.position.set(x, 1.3, 2);
      cam.updateMatrixWorld();
      let sum = 0;
      for (let i = 0; i < 90; i++) {
        lookFrom(cam);
        v.applyPose(POSES.idle);
        v.root.updateMatrixWorld(true);
        v.update((x + 5) * 10 + i / 30);
        v.setFace(undefined, 0, 0, undefined, { gaze: { x, z: 2 } });
        sum += v.rig!.frame!.gx;
      }
      return sum / 90;
    };
    expect(mean(1.2)).toBeGreaterThan(0.3);
    expect(mean(-1.2)).toBeLessThan(-0.3);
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
