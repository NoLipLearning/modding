import type { Frame } from '@ci/sim';
import type { Vec3 } from '@ci/shared';
import { sfx } from './sfx';

type Prop = { id?: string | undefined; pos: Vec3; params?: Record<string, unknown> | undefined };

/**
 * What a scene's pieces sound like when an act changes them: a parked car's `flash` is the key fob's
 * double chirp, its `shut` is the door, and any piece can be `buzz` (a hedge trimmer), `knock` (stale bread on
 * a counter) or `bell` (the one over a shop door). Each change sounds once, and nothing that was already so when
 * the call (or the video) started makes a noise. A `groundFire` catches, burns and goes out: the burning is a
 * half-second swell every quarter second, so it stops by itself with the call, the pause key or the fire.
 */
export function createPieceSounds(): {
  update(props: readonly Prop[] | undefined, state: Frame['pieces'], t: number): void;
} {
  const heard = new Map<string, number>();
  /** The last quarter second each fire was heard burning in. */
  const burnt = new Map<string, number>();
  return {
    update(props, state, t) {
      if (!state) return heard.clear();
      for (const [id, s] of Object.entries(state)) {
        const fire = props?.find((x) => x.id === id && x.params?.model === 'groundFire');
        if (fire) {
          const lit = s.set !== 'gone' && s.set !== 'out';
          const beat = Math.floor(t * 4);
          if (lit && burnt.get(id) !== beat) sfx.fireBurn(fire.pos);
          burnt.set(id, beat);
          if (heard.get(id) !== s.t && Math.abs(t - s.t) <= 0.5 && s.set !== 'gone')
            if (lit) sfx.fireUp(fire.pos);
            else sfx.fireOut(fire.pos);
        }
        if (heard.get(id) === s.t) continue;
        heard.set(id, s.t);
        if (Math.abs(t - s.t) > 0.5) continue;
        const p = props?.find((x) => x.id === id);
        if (!p) continue;
        // Something happened there that is heard more than seen.
        if (s.set === 'buzz') sfx.trimmer(p.pos);
        else if (s.set === 'knock') sfx.breadKnock(p.pos);
        else if (s.set === 'bell') sfx.shopBell(p.pos);
        // A vault on a timer: it beeps, then the bolts and the heavy door. A dye pack: a bang and a long hiss.
        if (p.params?.model === 'bankVault' && s.set === 'open') {
          sfx.fob(p.pos);
          sfx.door(p.pos, 'gate', true);
        } else if (p.params?.model === 'dyeBag' && s.set === 'burst') {
          sfx.boom(p.pos);
          sfx.fireOut(p.pos);
        }
        // A lid that was stuck, and two pounds of powder.
        else if (p.params?.model === 'pinkCase' && s.set === 'open') {
          sfx.breadKnock(p.pos);
          sfx.fireOut(p.pos);
        }
        if (p.params?.model !== 'parkedCar') continue;
        if (s.set === 'flash') sfx.fob(p.pos);
        else if (s.set === 'shut') sfx.door(p.pos, 'door', false);
      }
    },
  };
}
