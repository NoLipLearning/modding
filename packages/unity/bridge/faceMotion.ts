// One round trip after posing everyone, before the scene matrices are built. No blur or game rules here.
import { Vector3, type Object3D } from 'three';
import { faceMotion, type FaceRequest } from '../../client/src/render/faceRig';
import {
  aim,
  BLINKS,
  mannerOf,
  sayAs,
  REST,
  type Mouth,
  type Controls,
} from '../../client/src/render/faceActing';
import { readLip } from '../../client/src/audio/lipSync';

type Host = { Move(seed: number, tick: number, count: number, rows: Float32Array): void };
type People = () => ({ root: Object3D } | null | undefined)[];
const keys = Object.keys(REST) as (keyof Controls)[];
const sounds = ['jaw', 'open', 'wide', 'round', 'shut', 'bite', 'teeth', 'tongue', 'loud'] as const;
const stride = 68;
const pending = new Map<Object3D, FaceRequest>();
let seed = 0,
  tick = 0;
let rows = new Float32Array(0);
let flush: (() => void) | undefined;
export function startFaces(people: People) {
  const host = (globalThis as unknown as { hosts?: { faceMotion?: Host } }).hosts?.faceMotion;
  if (!host) return;
  faceMotion.current = {
    begin(s, t) {
      pending.clear();
      seed = s | 0;
      tick = t;
    },
    add(r) {
      pending.set(r.root, r);
    },
  };
  flush = () => {
    if (!pending.size) return;
    const slots = new Map(people().map((h, i) => [h?.root, i]));
    if (rows.length < pending.size * stride) rows = new Float32Array(stride * Math.max(16, pending.size * 2));
    let n = 0;
    for (const r of pending.values()) {
      const b = n * stride;
      const i = r.input,
        under = i.under ?? 'calm',
        level = i.level ?? 1;
      const pose = aim(i.mood, r.rest);
      if (under !== i.mood) {
        const base = aim(under, r.rest);
        for (const key of keys) pose[key] = base[key] + (pose[key] - base[key]) * level;
        if (under === 'drunk') pose.drunk = base.drunk;
      }
      const at = i.at ?? 0,
        track = i.lips;
      const on = track && at >= -0.15 && at < track.n / 100 && i.mood !== 'out';
      const rough = i.mood === 'out' ? 0 : (i.rough ?? 0);
      const mouth: Mouth = {
        jaw: rough * 0.75,
        open: rough * 0.85,
        loud: rough,
        wide: 0,
        round: 0,
        shut: 0,
        bite: 0,
        teeth: 0,
        tongue: 0,
      };
      if (on)
        for (const k of sounds) mouth[k] = readLip(track[k], Math.max(0, at)) * Math.min(1, 1 + at / 0.15);
      const how = mannerOf(i.mood) ?? mannerOf(under);
      if (how && (on || rough)) sayAs(mouth, pose, how, Math.min(1, level), tick / 30);
      const [often, slow] = BLINKS[i.mood] ?? [1, 1];
      // FaceMotion.cs: 41 controls, 9 mouth sounds, identity and cues, skull position and impulse.
      for (let k = 0; k < keys.length; k++) rows[b + k] = pose[keys[k]!];
      for (let k = 0; k < sounds.length; k++) rows[b + 41 + k] = mouth[sounds[k]!];
      rows.set(
        [
          slots.get(r.root) ?? -1 - n,
          i.look ?? 0,
          i.lookY ?? 0,
          often,
          slow,
          +!!i.shock,
          +!!i.blind,
          i.hurtL ?? 0,
          i.hurtR ?? 0,
          +(i.mood === 'out'),
          +(!!on || rough > 0),
          +(i.mood === 'eyeRoll'),
        ],
        b + 50,
      );
      r.position.toArray(rows, b + 62);
      r.kick.toArray(rows, b + 65);
      r.kick.setScalar(0);
      n++;
    }
    host.Move(seed, tick, n, rows);
    let b = 0;
    for (const r of pending.values()) {
      const controls = { ...REST },
        lip = {} as Mouth;
      for (let k = 0; k < keys.length; k++) controls[keys[k]!] = rows[b + k]!;
      for (let k = 0; k < sounds.length; k++) lip[sounds[k]!] = rows[b + 41 + k]!;
      r.show(
        { ...controls, lip, shake: rows[b + 50]!, talk: rows[b + 51]!, t: tick / 30 },
        new Vector3().fromArray(rows, b + 52),
      );
      b += stride;
    }
    pending.clear();
  };
}
export function finishFaces() {
  flush?.();
}
