import type { SimEvent } from '@ci/shared';

type Shot = Extract<SimEvent, { type: 'shot' }>;

/**
 * A shotgun's other pellets, each as a shot of its own, so the code that draws one bullet's wound,
 * blood, wall chip and body jolt draws every pellet the same way. Empty for anything else.
 */
export function pelletShots(e: SimEvent): Shot[] {
  if (e.type !== 'shot' || !e.pellets?.length) return [];
  const { pellets, si: _si, ...rest } = e;
  return pellets.map((p) => {
    const si = p.hit?.kind === 'driver' ? p.hit.si : undefined;
    return { ...rest, dir: p.dir, hit: p.hit, ...(si ? { si } : {}) };
  });
}
