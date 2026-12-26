import type { SimEvent, Vec3 } from '@ci/shared';
import { MESS, type Frame } from '@ci/sim';
import { playClip } from './clips';
import { sfx, synth } from './sfx';
import { sceneIsTalking } from './speech';
import { voicePick } from './voicePick';
import { effort, fireSlot, SHOUT } from './voiceTone';

/** Screams with no words in them, by who it is: mostly fear, some effort, nobody dignified. */
const SCREAMS = ['fear_squeal', 'surrender_wail', 'cuffed_tantrum', 'pain_high_voice', 'hit_yelp_sharp'];
const GRUNTS = ['resist_grunt', 'punch_effort', 'fear_gasp', 'pain_deep_man'];
/** Heard this far off before it starts to fade (metres). */
const LOUD = 10;
/** How long a hosed lens takes to clear (seconds). */
export const WET_S = 4.5;
/** Who a yell's caption says it is. */
export const yellerName = (man: number): string => (man === 0 ? 'FIRE CAPTAIN' : 'FIREFIGHTER');
/** They all shout at once, but no more of them than this. */
const AT_ONCE = 3;

/** What a fire and the fire department sound like, live and in the incident video. */
export function createFireSound(): {
  /** `call`: the call's id, which with somebody's name on it is their voice. */
  event(e: SimEvent, ear: Vec3, call: string): void;
  /** The steady noises: swells a quarter of a second apart that hand over, so they stop by themselves. */
  update(f: Frame): void;
} {
  let beat = -1;
  let busy: number[] = [];
  return {
    event(e, ear, call) {
      if (e.type === 'fire') {
        if (e.phase === 'out') sfx.fireOut(e.at);
        else sfx.fireUp(e.at);
      } else if (e.type === 'soaked') {
        synth.log('soaked');
        const d = synth.out({ ...e.at, y: 1 });
        synth.noiseHit(d, 0.5, 2600, 500, e.man === undefined ? 0.5 : 0.3, 'bandpass', 0.6);
      } else if (e.type === 'cough') {
        // The one wearing the camera coughs right behind the microphone.
        const own = e.who.startsWith('officer') && Math.hypot(e.at.x - ear.x, e.at.z - ear.z) < 0.6;
        const slot = e.who.startsWith('fire:') ? fireSlot(Number(e.who.slice(5))) : `${call}/${e.who}`;
        sfx.voice(['cough'], own ? undefined : e.at, own ? 0.5 : 0.75, 0, voicePick(slot));
      } else if (e.type === 'yell') {
        busy = busy.filter((t) => t > e.t && t < e.t + 8);
        if (busy.length >= AT_ONCE) return;
        busy.push(e.t + e.dur);
        const far = Math.hypot(e.at.x - ear.x, e.at.z - ear.z);
        // Somebody in the scene is saying something: they are still yelling, but behind it.
        const vol = Math.min(1, LOUD / Math.max(LOUD, far)) * (sceneIsTalking() ? 0.35 : 0.9);
        const slot = fireSlot(e.man);
        // Every word of theirs is yelled, also the ones without an exclamation mark.
        const how = { loud: Math.max(SHOUT, effort(e.words ?? '')) };
        if (e.words && playClip(e.words, 'civilian', vol, 0, 1, e.at, 0, slot, undefined, how)) return;
        const pick = voicePick(slot);
        // Not recorded yet, or no words in it.
        const n = Math.round(e.t * 10);
        sfx.voice(
          [(e.words ? GRUNTS : SCREAMS)[n % (e.words ? GRUNTS : SCREAMS).length]!],
          e.at,
          vol * 0.8,
          0,
          pick,
        );
      }
    },
    update(f) {
      const b = Math.floor(f.t * 4);
      if (b === beat) return;
      beat = b;
      for (const x of f.fires ?? [])
        if (!x.own && x.out === undefined) sfx.fireBurn({ x: x.x, y: x.y + 0.5, z: x.z });
      // Rubber on tarmac, on fire.
      for (const o of f.fireWays?.tyres ?? []) {
        const d = synth.out({ x: o.x, y: 0.4, z: o.z });
        synth.noiseSwell(d, 260, 'bandpass', 0.8, 0.05 * o.speed);
        synth.noiseSwell(d, 1100, 'bandpass', 0.5, 0.05);
      }
      // A hydrant that has lost its top.
      for (const h of f.mess ?? [])
        if (h.kind === 'hydrant' && h.age < MESS.spouts) {
          const d = synth.out({ x: h.x, y: 1.5, z: h.z });
          synth.noiseSwell(d, 2600, 'bandpass', 0.5, 0.2);
          synth.noiseSwell(d, 520, 'bandpass', 0.7, 0.16);
        }
      const jets = f.fireCrew?.jets ?? [];
      if (!jets.length) return;
      // One hiss for all the hoses, where they are between them.
      const mid = { x: 0, y: 1, z: 0 };
      for (const j of jets) {
        mid.x += j.x / jets.length;
        mid.z += j.z / jets.length;
      }
      const d = synth.out(mid);
      const k = 0.6 + 0.2 * jets.length;
      // The gun on the roof roars; foam only fizzes.
      if (jets.some((j) => j.man >= 20)) synth.noiseSwell(d, 180, 'lowpass', 0.7, 0.3);
      if (f.fireWays?.foamy) return synth.noiseSwell(d, 5200, 'bandpass', 0.4, 0.14 * k);
      synth.noiseSwell(d, 3200, 'bandpass', 0.5, 0.16 * k);
      synth.noiseSwell(d, 700, 'bandpass', 0.7, 0.12 * k);
    },
  };
}
