/** Grows the finest raccoon skins off the game's own thread, so the call never waits for them. */
import { joints, raccoonGeometry, type Look } from './raccoonMesh';

export type SkinJob = { id: number; tier: number; look: Look; fine: number };
export type SkinAnswer = {
  id: number;
  tier: number;
  index: Uint32Array;
  parts: Record<string, [ArrayLike<number>, number]>;
};

/** Only the bits of a worker used here: the worker's own types would replace the page's everywhere. */
type Me = { onmessage: ((e: MessageEvent<SkinJob>) => void) | null; postMessage(a: SkinAnswer): void };

const me = globalThis as unknown as Me;
me.onmessage = ({ data }) => {
  const g = raccoonGeometry(joints(data.look), data.fine);
  me.postMessage({
    id: data.id,
    tier: data.tier,
    index: Uint32Array.from(g.index!.array),
    parts: Object.fromEntries(Object.entries(g.attributes).map(([k, a]) => [k, [a.array, a.itemSize]])),
  });
};
