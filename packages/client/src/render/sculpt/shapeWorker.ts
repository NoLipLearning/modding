/** Sculpts the bodies of people who may turn up mid-call off the game's own thread, so no frame waits for them. */
import { clothesOf, shapesOf, type ShapeAnswer, type SculptQuality } from './body';
import type { SculptColors } from './palette';

/** `clothes`: of these only the clothes, and before anybody else. */
export type ShapeJob = { clothes: SculptColors[]; looks: SculptColors[]; quality: SculptQuality };

/** Only the bits of a worker used here: the worker's own types would replace the page's everywhere. */
type Me = {
  onmessage: ((e: MessageEvent<ShapeJob>) => void) | null;
  postMessage(a: ShapeAnswer | null): void;
};

const me = globalThis as unknown as Me;
me.onmessage = ({ data }) => {
  for (const a of clothesOf(data.clothes, data.quality)) me.postMessage(a);
  const sent = new Set<string>();
  for (const look of data.looks)
    for (const a of shapesOf(look, data.quality)) {
      if (sent.has(a.key + a.tileKey)) continue;
      sent.add(a.key + a.tileKey);
      me.postMessage(a);
    }
  me.postMessage(null); // that was all
};
