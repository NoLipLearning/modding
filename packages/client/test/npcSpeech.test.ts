import { describe, expect, it } from 'vitest';
import {
  lineKey,
  voiceCast,
  actorFor,
  actorKey,
  actorTake,
  speakerSlot,
  suspectSlot,
  type VoiceCast,
} from '@ci/shared';
import { castTone, setSlotSex, clearSlotSexes, UP, DOWN } from '../src/audio/voiceTone';
import { lineSeconds } from '@ci/sim';
import { LIPS, MouthTrack, mouthShape, mouthStep } from '../src/audio/mouthTrack';
import { createHumanView } from '../src/render/humanView';
import * as THREE from 'three';

const cast: VoiceCast = {
  slots: { 'bake/driver': 'delphine', 'bake/extra0': 'lookout', 'bake/choir': 'witness' },
  seconds: { 'delphine/driver/hello': 1.5 },
};
describe('NPC identity and speech', () => {
  it('keeps actor keys stable across snapshots and separates roles and extras', () => {
    const e = { type: 'speak', who: 'driver', text: 'Hello', t: 0 } as const;
    expect(speakerSlot('bake', e)).toBe('bake/driver');
    expect(speakerSlot('bake', JSON.parse(JSON.stringify({ ...e, si: 1 })))).toBe('bake/extra0');
    expect(speakerSlot('bake', { ...e, who: 'civilian', civ: 'choir' })).toBe('bake/choir');
    expect(speakerSlot('bake', { ...e, who: 'officer' })).toBeUndefined();
    expect(speakerSlot('bake', { type: 'radio', t: 1, from: 'UNIT 14', text: 'Wait' })).toBe('unit14');
    expect(actorFor(suspectSlot('bake', 1), cast)).toBe('lookout');
    expect(actorFor(suspectSlot('other'), cast)).toBeUndefined();
    expect(actorKey('bake/driver', 'driver', 'hello', cast)).toBe('delphine/driver/hello');
    expect(actorKey('bake/driver', 'reaction', 'yelp', cast)).toBe('delphine/reaction/yelp');
    expect(actorKey('bake/driver', 'officer', 'hello', cast)).toBeUndefined();
  });
  it('plays an actor only where they have a take, so a missing line falls back to the shared voice', () => {
    expect(actorTake('bake/driver', 'driver', 'hello', cast)).toBe('delphine/driver/hello');
    expect(actorTake('bake/driver', 'driver', 'not-made-yet', cast)).toBeUndefined();
    expect(actorTake('bake/driver', 'reaction', 'scream', cast)).toBeUndefined();
    expect(actorTake('other/driver', 'driver', 'hello', cast)).toBeUndefined();
  });
  it('plays the narrator from his own voice, though he stands nowhere and has no slot', () => {
    const c: VoiceCast = { slots: { narrator: 'narrator' }, seconds: { 'narrator/narrator/hello': 1 } };
    expect(actorTake(undefined, 'narrator', 'hello', c)).toBe('narrator/narrator/hello');
    expect(actorTake(undefined, 'narrator', 'not-made-yet', c)).toBeUndefined();
    expect(actorTake(undefined, 'officer', 'hello', c)).toBeUndefined();
  });
  it('pitches a cast take only when the body is the other sex', () => {
    const c: VoiceCast = { ...cast, sexes: { delphine: 'f' } };
    try {
      setSlotSex('bake/driver', 'f');
      expect(castTone('bake/driver', c)).toBe(1);
      setSlotSex('bake/driver', 'm');
      expect(castTone('bake/driver', c)).toBe(DOWN);
      setSlotSex('bake/extra0', 'f');
      expect(castTone('bake/extra0', c)).toBe(UP); // lookout has no sex listed: a man's voice
      expect(castTone('nobody/driver', c)).toBe(1);
    } finally {
      clearSlotSexes();
    }
  });
  it('uses measured timing only for the bound actor', () => {
    const text = 'New timing test';
    const id = 'testactor/driver/' + lineKey(text);
    const normal = lineSeconds(text, 'driver');
    voiceCast.slots['test-call/driver'] = 'testactor';
    voiceCast.seconds[id] = 3.456;
    try {
      expect(lineSeconds(text, 'driver', 'test-call/driver')).toBe(3.456);
      expect(lineSeconds(text, 'driver', 'other/driver')).toBe(normal);
    } finally {
      delete voiceCast.slots['test-call/driver'];
      delete voiceCast.seconds[id];
    }
  });
  it('uses audio time including trim and rate, ignores silence, and cannot clear a replacement', () => {
    const pcm = new Float32Array(1000);
    pcm.fill(0.24, 300, 500);
    expect(mouthStep(pcm, 1000, 0)).toBe(0);
    expect(mouthStep(pcm, 1000, 0.4)).toBe(3);
    const m = new MouthTrack();
    let now = 3;
    const clock = () => now;
    const old = m.start('driver', clock, pcm, 1000, 0.2, 0.6, 2);
    expect(m.read('driver')).toBe(0);
    now += 0.1;
    expect(m.read('driver')).toBe(3);
    expect(m.read('extra0')).toBe(0);
    const stop = m.start('driver', clock, pcm, 1000, 0.35, 0.1, 1);
    old();
    expect(m.read('driver')).toBe(3);
    now += 0.11;
    expect(m.read('driver')).toBe(0);
    stop();
    expect(m.read('driver')).toBe(0);
    m.start('driver', clock, pcm, 1000, 0.35, 0.1, 1);
    m.clear();
    expect(m.read('driver')).toBe(0);
  });
  it('reuses the head and face material, restores the mood, and leaves the out face still', () => {
    const h = createHumanView({ skin: 0x933f20, hair: 0x222222, top: 0x0, bottom: 0x0 }, new THREE.Scene());
    const face = h.head.children.find((x) => x instanceof THREE.Mesh) as THREE.Mesh;
    h.setFace('nervous');
    const resting = face.material;
    const geo = face.geometry;
    h.setFace('nervous', 2);
    const open = face.material;
    expect(open).not.toBe(resting);
    for (let n = 0; n < 100; n++) {
      h.setFace('nervous');
      expect(face.material).toBe(resting);
      h.setFace('nervous', 2);
      expect(face.material).toBe(open);
    }
    expect(face.geometry).toBe(geo);
    h.setFace('out');
    const out = face.material;
    h.setFace('out', 3);
    expect(face.material).toBe(out);
  });
});

import { eyeState, listenNod } from '../src/render/attention';
describe('listening', () => {
  it('tracks either side, blinks, and replays the same glance', () => {
    const sample = (t: number, x = 0) => eyeState(t, 0, { x: 0, z: 0 }, 0, { x, z: 2 }, 'nervous');
    expect(sample(0.5, 1)).toBe(1);
    expect(sample(0.5, -1)).toBe(-1);
    expect(sample(0.08)).toBe(3);
    expect(sample(0.5)).toBe(0);
    expect(sample(1.2)).toBe(1);
    expect(sample(0.08)).toBe(3);
    expect(listenNod(0.4, 'nervous')).toBeGreaterThan(listenNod(0.4, 'bored'));
    expect(listenNod(1, 'nervous')).toBe(0);
  });

  it('gives each kind of traffic-stop driver his own voice', () => {
    const c: VoiceCast = {
      slots: { 'traffic-stop/driver#stoner': 'p-stoner', 'traffic-stop/driver#chief': 'p-chief' },
      seconds: { 'p-stoner/driver/hello': 1 },
      sexes: { 'p-stoner': 'm' },
    };
    const e = { type: 'speak', t: 1, who: 'driver', text: 'Hello' } as Parameters<typeof speakerSlot>[1];
    const stoner = speakerSlot('traffic-stop', e, 'stoner');
    expect(actorFor(stoner, c)).toBe('p-stoner');
    expect(actorTake(stoner, 'driver', 'hello', c)).toBe('p-stoner/driver/hello');
    expect(actorFor(suspectSlot('traffic-stop', 0, 'chief'), c)).toBe('p-chief');
    expect(actorFor(suspectSlot('traffic-stop', 0, 'bored'), c)).toBeUndefined();
    // A passenger is not the driver, and a voice bound to the plain slot still covers every type.
    expect(suspectSlot('traffic-stop', 1, 'stoner')).toBe('traffic-stop/extra0');
    expect(actorFor(stoner, { slots: { 'traffic-stop/driver': 'any' }, seconds: {} })).toBe('any');
    try {
      setSlotSex('traffic-stop/driver', 'f'); // the body's sex is known by the plain slot
      expect(castTone(stoner, c)).toBe(UP);
    } finally {
      clearSlotSexes();
    }
  });
});

describe('lips that fit the words', () => {
  it('shuts them on an M and rounds them on an O', () => {
    const m = new MouthTrack();
    let now = 0;
    const stop = m.mime('her', 'mo', 1, () => now);
    now = 0.1;
    expect(m.read('her')).toBe(0);
    now = 0.9;
    expect(mouthShape(m.read('her'))).toEqual({ open: 2, lips: LIPS.round });
    now = 1.2;
    expect(m.read('her')).toBe(0);
    stop();
    expect(m.read('her')).toBe(0);
  });
});
