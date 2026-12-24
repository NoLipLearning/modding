import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import * as THREE from 'three';
import { POSES } from '@ci/sim';
import { performanceAt } from '../src/render/expression';
import type { LipTrack } from '../src/audio/lipSync';
import { mimed } from '../src/audio/lipWorker';
import { MouthTrack } from '../src/audio/mouthTrack';
import { aim, createActor, EXPRESSIONS, pin, type ActorFrame, type Input } from '../src/render/faceActing';
import { bendPoint, bentMade, createBend } from '../src/render/faceBend';
import { createSlosh, drawEvery, facesDrawn, lookFrom } from '../src/render/faceRig';
import { createHumanView, type HumanColors } from '../src/render/humanView';
import { civFace, dropBody } from '../src/views';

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

  it('a face full of pepper spray keeps its eyes shut the whole time', () => {
    for (let seed = 1; seed < 12; seed++)
      for (const o of film(seed, 270, () => ({ mood: 'pain', under: 'pain', blind: true })).slice(40))
        expect(Math.max(o.el, o.er)).toBeLessThan(0.3);
  });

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

  it('do not bounce like a balloon in time with the steps', () => {
    // A walk's small rise and fall, at the head's own favourite rhythm.
    const swing = (bounce?: number) => {
      const s = createSlosh();
      const seen: number[] = [];
      for (let i = 0; i < 180; i++) {
        s.step(1 / 60, 0, 1.4 + 0.01 * Math.sin((25 * i) / 60), i / 30, bounce);
        if (i > 90) seen.push(Math.abs(s.off.y));
      }
      return Math.max(...seen);
    };
    expect(swing(0.2)).toBeLessThan(0.008);
    // Falling, all of it counts.
    expect(swing()).toBeGreaterThan(0.02);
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

describe('twice as many faces (Dec 23)', () => {
  const film = (seed: number, n: number, input: (i: number) => Input) => {
    const a = createActor(seed);
    return Array.from({ length: n }, (_, i) => a.update(1 / 60, input(i)));
  };
  afterEach(() => {
    delete pin.other;
    delete pin.hurt;
    delete pin.flinch;
  });

  it('are all different from each other: no two expressions rest on nearly the same face', () => {
    expect(EXPRESSIONS.length).toBeGreaterThanOrEqual(78);
    for (const a of EXPRESSIONS)
      for (const b of EXPRESSIONS) {
        if (a >= b) continue;
        const x = aim(a);
        const y = aim(b);
        const apart = (Object.keys(x) as (keyof typeof x)[]).reduce((n, k) => n + Math.abs(x[k] - y[k]), 0);
        expect(apart, `${a} and ${b}`).toBeGreaterThan(1.2);
      }
  });

  it('every mood can be worn two ways, and people keep the way they have', () => {
    for (const mood of ['calm', 'nervous', 'drunk', 'hostile', 'pain', 'out'] as const) {
      const [a, b] = [aim(mood), aim(mood, {}, true)];
      const apart = (Object.keys(a) as (keyof typeof a)[]).reduce((n, k) => n + Math.abs(a[k] - b[k]), 0);
      expect(apart, mood).toBeGreaterThan(0.7);
    }
    const f = film(3, 1800, () => ({ mood: 'nervous', under: 'nervous' })).slice(120);
    const smiles = f.map((x) => x.smile);
    expect(Math.max(...smiles) - Math.min(...smiles)).toBeLessThan(0.6);
  });

  it('a drunk who pulls a face is still a drunk', () => {
    pin.other = false;
    const plain = film(2, 200, () => ({ mood: 'smug', under: 'calm' })).at(-1)!;
    const drunk = film(2, 200, () => ({ mood: 'smug', under: 'drunk' })).at(-1)!;
    expect(drunk.drunk).toBeGreaterThan(0.8);
    expect(plain.drunk).toBeLessThan(0.05);
    expect(drunk.smile).toBeGreaterThan(0.5);
  });

  it('talk in the mood they are in, and the lips still close on an M', () => {
    const n = 200;
    const flat = (v: number) => new Float32Array(n).fill(v);
    const say = (mood: Input['mood'], sound: Partial<LipTrack>) => {
      const none = flat(0);
      const lips = { n, jaw: none, open: none, wide: none, round: none, shut: none, bite: none, teeth: none, tongue: none, loud: flat(0.7), phones: [], beats: [], ...sound } as LipTrack; // prettier-ignore
      return film(4, 90, (i) => ({ mood, under: 'calm', lips, at: i / 60 })).at(-1)!.lip;
    };
    const ah = { jaw: flat(0.8), open: flat(0.8) };
    expect(say('furious', ah).jaw).toBeLessThan(0.6);
    expect(say('furious', ah).teeth).toBeGreaterThan(0.5);
    expect(say('yelling', ah).jaw).toBeGreaterThan(0.95);
    expect(say('sheepish', ah).jaw).toBeLessThan(0.6);
    expect(say('amused', ah).wide).toBeGreaterThan(0.4);
    for (const mood of [...EXPRESSIONS, 'drunk', 'hostile', 'pain'] as const) {
      expect(say(mood, { shut: flat(1) }).shut, mood).toBeGreaterThan(0.9);
      expect(say(mood, { bite: flat(1) }).bite, mood).toBeGreaterThan(0.9);
    }
  });

  it('let go in order: the eyes are done with a smile before the mouth is', () => {
    let eyes = 0;
    let mouth = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const f = film(seed, 260, (i) => ({
        mood: 'starstruck',
        under: 'calm',
        level: i < 160 ? 1 : Math.max(0, 1 - (i - 160) / 12),
      }));
      const half = (k: 'white' | 'smile') => {
        const [a, b] = [f[159]![k], f[259]![k]];
        return f.findIndex((x, i) => i > 160 && Math.abs(x[k] - b) < Math.abs(a - b) / 2) - 160;
      };
      eyes += half('white');
      mouth += half('smile');
    }
    expect(eyes + 40).toBeLessThan(mouth);
  });

  it('come round from a tasing cross-eyed, once, and then get over it', () => {
    const f = film(6, 700, (i) => ({ mood: i < 90 ? 'pain' : 'calm', under: 'calm', shock: i < 90 }));
    expect(Math.max(...f.slice(110, 240).map((x) => x.cross))).toBeGreaterThan(0.5);
    expect(Math.max(...f.slice(420).map((x) => Math.abs(x.cross)))).toBeLessThan(0.1);
  });

  /** The biggest step any part of the face makes between two pictures. */
  const biggest = (f: ActorFrame[]) => {
    let most = 0;
    let where = '';
    for (let i = 1; i < f.length; i++)
      for (const [k, scale] of [
        ['smile', 1],
        ['open', 1],
        ['bl', 1],
        ['puffL', 1],
        ['pitch', 6],
        ['roll', 6],
        ['yaw', 6],
      ] as const) {
        // prettier-ignore
        const d = Math.abs(f[i]![k] - f[i - 1]![k]) * scale;
        if (d > most) [most, where] = [d, `${k} at ${(i / 60).toFixed(2)}`];
      }
    return { most, where };
  };

  it('never jump: every expression, held for twenty seconds', () => {
    for (const mood of EXPRESSIONS) {
      const { most, where } = biggest(film(5, 1200, () => ({ mood, under: 'calm' })).slice(90));
      expect(most, `${mood}: ${where}`).toBeLessThan(0.4); // a hard laugh reaches 0.33
    }
  });

  it('never jump: a drunk going in and out of an expression', () => {
    for (let seed = 1; seed <= 12; seed++) {
      const f = film(seed, 700, (i) => ({
        mood: i % 200 < 100 ? 'drunk' : 'proud',
        under: 'drunk',
      }));
      const { most, where } = biggest(f.slice(60));
      expect(most, where).toBeLessThan(0.26);
    }
  });

  it('a face that has faded stays faded when the next line starts', () => {
    const previous = { name: 'laughing', from: 0, until: 5, release: 5.6 } as const;
    const cue = { name: 'confused', from: 5.5, until: 8, previous } as const;
    let last = performanceAt(previous as never, 5.49)!.full;
    for (let t = 5.5; t < 6; t += 1 / 60) {
      const p = performanceAt(cue as never, t)!;
      if (p.name !== 'laughing') break;
      expect(p.full).toBeLessThanOrEqual(last + 0.02);
      last = p.full;
    }
  });

  it('a bystander who is shot stops pulling faces: hurt, then still', () => {
    expect(civFace(undefined, 9, true)).toBeUndefined();
    const hit = { hurt: 5, dead: 8 };
    expect([4, 6, 9].map((t) => civFace(hit, t, true))).toEqual([undefined, 'pain', 'out']);
  });

  it('killed while still dazed from a tasing: the face goes still', () => {
    const mood = (i: number) => (i < 90 ? 'pain' : i < 130 ? 'calm' : 'out');
    const f = film(6, 400, (i) => ({ mood: mood(i), under: mood(i), shock: i < 90 })).slice(200);
    for (const k of ['open', 'tongue', 'side', 'cross'] as const)
      expect(Math.max(...f.map((x) => x[k])) - Math.min(...f.map((x) => x[k])), k).toBeLessThan(0.08);
  });

  it('show the whites of eyes that look aside, so you can tell where they look', () => {
    const whites = (look: number) => {
      const f = film(4, 400, () => ({ mood: 'nervous', under: 'nervous', look })).slice(100);
      return f.reduce((n, x) => n + x.white, 0) / f.length;
    };
    const calm = (look: number) => {
      const f = film(4, 400, () => ({ mood: 'calm', under: 'calm', look })).slice(100);
      return f.reduce((n, x) => n + x.white, 0) / f.length;
    };
    expect(calm(0.9)).toBeGreaterThan(0.6);
    expect(calm(0)).toBeLessThan(0.3);
    expect(whites(0.9)).toBeGreaterThan(whites(0));
  });

  it('take a knock three different ways, and get over each', () => {
    for (const way of [0, 1, 2]) {
      pin.flinch = way;
      const a = createActor(5);
      const go = (n: number) =>
        Array.from({ length: n }, () => a.update(1 / 60, { mood: 'calm', under: 'calm' }));
      go(120);
      const [was] = go(1);
      a.flinch(1, 0, -1);
      const f = go(240);
      expect(Math.max(...f.slice(0, 30).map((x) => Math.abs(x.open - was!.open) + Math.abs(x.white - was!.white)))).toBeGreaterThan(0.3); // prettier-ignore
      expect(f.at(-1)!.open).toBeLessThan(0.2);
    }
  });
});
