// What the incident video wants to be heard, over whole recordings: once as today's player asks for it (the browser's own files, with
// bridge/nativeSound.ts turning it into a list for C#), once through Audio/VideoSound.cs. Every order for the mixer is compared,
// also those for the sound of a clip. The sounds behind both are the same C#; tools/unity/audio/live.mjs compares those.
import * as old from '../../../../packages/unity/bridge/nativeSound.ts';
import { musicPiece } from '../../../../packages/client/src/audio/pieceMusic.ts';
import { voicePick } from '../../../../packages/client/src/audio/voicePick.ts';
import { levelGeometry } from '@ci/shared';
import { writeLists } from '../../../../packages/unity/build/sound.mjs';
import { sources } from '../../play/sources.mjs';
import { CATALOG, CALLS, put, tape } from '../kit.mjs';
import { fileURLToPath } from 'node:url';

const lists = fileURLToPath(new globalThis.URL('../../../../artifact/replay/sounds', import.meta.url));
sources(lists);
writeLists(lists, () => true);

/** What went to C# in this picture, and the same said to VideoSound. */
let js = [];
let cs = [];
const answers = { play: 2, pcm: 1, reaction: true, 'sfx.voice': true, tape: true, settled: true };
globalThis.hosts = {
  audio: {
    All: () => true,
    World: () => {},
    Say: (id, pcm) => js.push({ said: id, pcm: [...pcm] }),
    Do(first, ms, game, calls, over) {
      const list = JSON.parse(calls);
      js.push(...list);
      return JSON.stringify(over ? { now: 0, mouths: [], news: [] } : (answers[list.at(-1)[0]] ?? null));
    },
  },
};
const vec = (p) => (p ? [p.x, p.y ?? 0, p.z] : null);
/** The browser's call, and VideoSound's method with what the C# player gives it. */
const both = (theirs, name, ...ours) => {
  cs.push([name, ...ours]);
  return theirs();
};

for (const call of [
  ...CALLS,
  'data-center',
  'real-drone-shoplifters',
  'real-raccoon-flood',
  'grill-incident',
  'bar-fight',
])
  for (const seed of [1, 7]) {
    const { rec } = tape(call, seed, { officers: seed === 7 ? 2 : 1 });
    const incident = CATALOG.incidents.find((x) => x.id === call);
    const level = CATALOG.levels[incident.level];
    const fire = old.createFireSound();
    const fleet = old.createFleetSound();
    const fpv = old.createFpvSound();
    const swarm = old.createSwarmSound();
    const music = old.createPieceMusic();
    const pieces = old.createPieceSounds();
    const falls = old.createBodyFalls(old.fallSound(() => level));
    const pictures = [];
    const next = () => {
      old.sends();
      pictures.push({ js, cs });
      js = [];
      cs = [];
      old.begins();
    };
    old.starts();
    both(() => old.initAudio(), '*init');
    both(() => old.setVolumes({ master: 0.8 }), '*volumes');
    both(() => old.setScene('world'), '*scene');
    both(() => old.resetReactions(), 'ResetReactions');
    next();
    let film = null;
    let ei = 0;
    rec.frames.forEach((f, n) => {
      const inside = [];
      const at = { x: f.officer.pos.x, y: 1.5, z: f.officer.pos.z };
      const one = (theirs, name, ...ours) =>
        film ? inside.push([theirs, name, ours]) : both(theirs, name, ...ours);
      if (n === 500) {
        cs.push(['Tape', 8]);
        film = old.createClipTape(8);
        both(() => film.footage(true), 'tape.Footage', true);
      }
      if (n === 700) {
        both(() => void film.finish(), 'tape.Finish');
        film = null;
      }
      const s = old.sfx;
      while (ei < rec.events.length && rec.events[ei].t <= f.t) {
        const k = ei++;
        const e = rec.events[k];
        const ev = { e: k };
        const p = vec(at);
        one(() => fire.event(e, at, rec.incidentId), 'FireEvent', ev, p, rec.incidentId);
        one(() => fleet.event(e, (e.oi ?? 0) === 0), 'FleetEvent', ev, (e.oi ?? 0) === 0);
        one(() => fpv.event(e, 0), 'FpvEvent', ev, 0);
        one(() => swarm.event(e), 'SwarmEvent', ev);
        one(() => old.smallSound(e, at), 'Small', ev, p);
        if (e.type.startsWith('critter') || e.type === 'k9Hit') one(() => old.raccoonEvent(e), 'Animal', ev);
        if (e.type === 'scene') one(() => old.sceneSound(e), 'SceneSound', ev);
        if (e.type === 'emsBoom') one(() => old.boomSound(e), 'EmsBoom', ev);
        if (e.type === 'punch') one(() => old.fistSound(e, at, undefined), 'Fist', ev, p, null);
        if (e.type === 'speak' || e.type === 'radio' || e.type === 'cmd') {
          const voice = e.type === 'radio' ? 'dispatch' : e.type === 'cmd' ? 'officer' : 'driver';
          const slot = voice === 'driver' ? `${rec.incidentId}/driver` : undefined;
          one(() => void old.clipSoon(e.text, voice, slot, e), 'Fetch', e.text, voice, slot ?? null, ev);
          one(
            () => {
              const c = old.playClip(
                e.text,
                voice,
                0.8,
                voice === 'officer' ? undefined : 0,
                e.rate ?? 1,
                voice === 'driver' ? at : undefined,
                0.2,
                slot,
                undefined,
                e,
                5,
              );
              c.level(0.3);
              if (k % 3 === 0) c.stop();
            },
            'Play',
            e.text,
            voice,
            0.8,
            voice === 'officer' ? null : 0,
            e.rate ?? 1,
            voice === 'driver' ? p : null,
            0.2,
            slot ?? null,
            ev,
            5,
            k % 3 === 0,
          );
        }
      }
      one(() => old.raccoonChatter(f.critters, f.t, f.officer.pos), 'Chatter', 'f');
      one(() => swarm.update(f, at), 'Swarm', 'f', vec(at));
      one(
        () => old.setListener(at, { x: 0, y: 0, z: -1 }, { x: 0, y: 1, z: 0 }),
        'Listener',
        vec(at),
        [0, 0, -1],
        [0, 1, 0],
      );
      const dark = n % 400 > 380;
      one(
        () => music.update(dark ? undefined : musicPiece(level.props), f.pieces, at),
        'Music',
        dark ? null : 'speaker',
        'f',
        vec(at),
      );
      one(() => old.carSounds(f, dark), 'Cars', 'f', dark);
      if (!dark) {
        one(() => pieces.update(level.props, f.pieces, f.t), 'Pieces', 'call', 'f');
        one(() => fire.update(f), 'Fires', 'f');
        one(() => fleet.update(f), 'Fleet', 'f');
        one(() => fpv.update(f, n > 300 ? 0 : -1), 'Fpv', 'f', n > 300 ? 0 : -1);
        one(() => falls.update(f), 'Falls', 'f');
      }
      // The sounds a video asks for by name, one after the other.
      const spot = n % 2 ? at : undefined;
      const q = vec(spot);
      const single = [
        [() => s.shot(spot), 'Shot', q], [() => s.boom(spot), 'Boom', q], [() => s.taser(), 'Taser'], [() => s.spray(), 'Spray'], [() => s.extinguisher(), 'Extinguisher'],
        [() => s.punch(spot), 'Punch', q], [() => s.radio(0.9), 'Radio', 0.9], [() => s.crash(at), 'Crash', vec(at)], [() => s.carCrash(spot, 7), 'CarCrash', q, 7], [() => s.carCrash(spot, undefined), 'CarCrash', q, null],
        [() => s.carGlass(spot), 'CarGlass', q], [() => s.thud(spot), 'Thud', q], [() => s.kick(spot), 'Kick', q],
        [() => s.voice(['fear_squeal', 'hit_yelp_sharp', 'pain_high_voice'], at, 1, 0.3), 'Squeal', vec(at)],
        ...['slam', 'wedge', 'creak'].map((how) => [() => s.stickyDoor(spot, how), 'StickyDoor', q, how]),
        ...['gate', 'door'].flatMap((kind) => [[() => s.door(spot, kind, true, false), 'Door', q, kind, true, false], [() => s.door(spot, kind, false, true), 'Door', q, kind, false, true]]),
        [() => s.cuff(spot), 'Cuff', q], [() => s.camOff(), 'CamOff'], [() => s.tasedScream(spot, 1.6), 'TasedScream', q, 1.6], [() => s.tyre(at), 'Tyre', vec(at)], [() => s.strip(at), 'Strip', vec(at)], [() => s.whiz(), 'Whiz'],
        [() => old.actorReaction(`${rec.incidentId}/driver`, 'scream', spot), 'Scream', `${rec.incidentId}/driver`, q], [() => old.lastBreath(at, voicePick('burl')), 'LastBreath', vec(at), 'burl'],
        ...['draw', 'holster', 'slideLock', 'slide', 'magOut', 'magIn', 'guard', 'taserArc', 'taserTick', 'wire'].map((t) => [() => old.toolSounds[t](), 'Tool', `tool:${t}`, 0.5]), [() => old.toolSounds.casing('road'), 'Tool', 'tool:casing:road', 0.5],
        [() => old.setSilenced(n % 100 < 50), 'SetSilenced', n % 100 < 50], [() => void old.say('He would regret this.', 'narrator', true), 'Narrate', 'He would regret this.', true, 'said'], [() => void old.say('Unit twelve.', 'dispatch', false, 1, undefined, 'dispatch'), 'Dispatch', 'Unit twelve.'],
        [() => old.stopSpeech(), 'StopSpeech'], [() => music.stop(), 'MusicStop'],
        ...(film ? [[() => old.playPcm(Float32Array.from({ length: 800 }, (_, i) => Math.sin(i / 9)), 16000, 1, 'Hands up!'), 'SayOwn', 'Hands up!', 'mine', true]]
          : [[() => old.sayMic('Hands up!', { samples: Float32Array.from({ length: 800 }, (_, i) => Math.sin(i / 9)), rate: 16000 }), 'SayOwn', 'Hands up!', 'mine', false]]),
      ]; // prettier-ignore
      if (n % 5 === 0) one(...single[(n / 5) % single.length]);
      if (film) {
        both(() => void film.to((n - 500) / 30), 'tape.To', (n - 500) / 30);
        cs.push(['tape.Run', inside.map(([, name, ours]) => [name, ...ours])]);
        film.run(() => inside.forEach(([theirs]) => theirs()));
      }
      next();
    });
    const blocks = levelGeometry(level).colliders.filter((c) => c.tag);
    const ground = { blocks: blocks.map((c) => ({ tag: c.tag, center: c.center, half: c.half })), edges: (level.edges ?? []).filter((e) => e.area).map((e) => ({ kind: e.kind, area: e.area })) }; // prettier-ignore
    const props = (level.props ?? []).map((p) => ({ id: p.id, model: p.params?.model, pos: p.pos }));
    put(`${call} ${seed}`, { lists, rec, ground, call: { props }, pictures }, 'same');
  }
