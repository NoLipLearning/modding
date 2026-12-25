import type { Frame, LimpBody } from '@ci/sim';

/** The neck and the hips in a limp body's list of numbers (x, y, z). */
export const NECK = 3;
export const HIPS = 6;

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
