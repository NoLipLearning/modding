import type { Frame } from '@ci/sim';
import type { Vec3 } from '@ci/shared';
import { sfx } from './sfx';

type Prop = { id?: string | undefined; pos: Vec3; params?: Record<string, unknown> | undefined };

/**
 * What a scene's pieces sound like when an act changes them: a parked car's `flash` is the key fob's
 * double chirp, its `shut` is the door, and any piece can be `buzz` (a hedge trimmer), `knock` (stale bread on
 * a counter) or `bell` (the one over a shop door). Each change sounds once, and nothing that was already so when
 * the call (or the video) started makes a noise.
 */
export function createPieceSounds(): {
  update(props: readonly Prop[] | undefined, state: Frame['pieces'], t: number): void;
} {
  const heard = new Map<string, number>();
  return {
    update(props, state, t) {
      if (!state) return heard.clear();
      for (const [id, s] of Object.entries(state)) {
        if (heard.get(id) === s.t) continue;
        heard.set(id, s.t);
        if (Math.abs(t - s.t) > 0.5) continue;
        const p = props?.find((x) => x.id === id);
        if (!p) continue;
        // Something happened there that is heard more than seen.
        if (s.set === 'buzz') sfx.trimmer(p.pos);
        else if (s.set === 'knock') sfx.breadKnock(p.pos);
        else if (s.set === 'bell') sfx.shopBell(p.pos);
        if (p.params?.model !== 'parkedCar') continue;
        if (s.set === 'flash') sfx.fob(p.pos);
        else if (s.set === 'shut') sfx.door(p.pos, 'door', false);
      }
    },
  };
}
