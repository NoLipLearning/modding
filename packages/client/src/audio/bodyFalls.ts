import type { Frame, LimpBody } from '@ci/sim';
import type { Vec3 } from '@ci/shared';

/** The neck and the hips in a limp body's list of numbers (x, y, z): somebody sitting falls neck first. */
const NECK = 3;
const HIPS = 6;
/** A body that was coming down at least this fast (m/s), and is down to this, has met the ground. */
const FALLING = 1;
const STOPPED = 0.45;
/** The bodies are read this often at most (s): between two steps of the game they stand still. */
const STEP = 1 / 31;
/** A gap longer than this is a jump in the recording: nothing fell meanwhile. */
const GAP = 0.5;
/** One body lands once in this long, and no more than this many bodies in one step. */
const AGAIN = 0.8;
const AT_ONCE = 3;

type Seen = { neck: number; hips: number; fell: number; heard: number };

/** Everybody lying about as a limp body, whoever they are. */
export function* limpBodies(f: Frame): Generator<[id: string, body: LimpBody]> {
  const list = (
    name: string,
    all: readonly ({ body?: LimpBody | undefined; ragdoll?: LimpBody | null } | null | undefined)[] = [],
  ): [string, LimpBody][] =>
    all.flatMap((x, i) => {
      const b = x?.body ?? x?.ragdoll;
      return b ? [[`${name}:${i}`, b] as [string, LimpBody]] : [];
    });
  yield* list('officer', [f.officer, ...(f.others ?? [])]);
  yield* list('suspect', [f.driver, ...(f.extras ?? [])]);
  yield* list('civ', f.civilians);
  yield* list('walker', f.walkers);
  yield* list('medic', f.ems?.medics);
  yield* list('handler', [f.k9?.handler]);
  for (const m of f.fireCrew?.men ?? []) if (m.body) yield [`fire:${m.i}`, m.body];
}

/**
 * The sound of a body hitting the ground, for everybody who can fall, at the moment the picture shows it: the
 * falling body itself is watched, so no kind of person and no way of going down can be left out.
 */
export function createBodyFalls(thud: (at: Vec3, f: Frame) => void): { update(f: Frame): void } {
  let seen = new Map<string, Seen>();
  let last = NaN;
  return {
    update(f) {
      const dt = f.t - last;
      if (dt >= 0 && dt < STEP) return;
      const jumped = !(dt > 0 && dt < GAP);
      last = f.t;
      const next = new Map<string, Seen>();
      let now = 0;
      for (const [id, body] of limpBodies(f)) {
        const neck = body[NECK + 1]!;
        const hips = body[HIPS + 1]!;
        const was = jumped ? undefined : seen.get(id);
        const s: Seen = was ? { ...was, neck, hips } : { neck, hips, fell: 0, heard: -Infinity };
        next.set(id, s);
        if (!was) continue;
        const down = Math.max(was.neck - neck, was.hips - hips) / dt;
        s.fell = Math.max(s.fell, down);
        if (s.fell < FALLING || down > STOPPED) continue;
        s.fell = 0;
        if (f.t - s.heard < AGAIN || ++now > AT_ONCE) continue;
        s.heard = f.t;
        thud({ x: body[HIPS]!, y: hips, z: body[HIPS + 2]! }, f);
      }
      seen = next;
    },
  };
}
