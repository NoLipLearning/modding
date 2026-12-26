import { CATALOG } from './content';
import { createShift, emptyInput, shiftWorld, stepShift } from '../src/index';

export const incs = Object.values(CATALOG.incidents).filter((i) => i.site && !i.case && !i.tutorial);

/** Every call the shifts with these seeds put on the radio in seven minutes. */
export const offered = (early: boolean, from: number, to: number) => {
  const ids: string[] = [];
  for (let seed = from; seed <= to; seed++) {
    const s = createShift(CATALOG.levels.neighborhood!, { seed, incidents: incs, length: 900, early });
    // Never answer: offers come and go, so the shift shows what it would pick.
    for (let i = 0; i < 30 * 420; i++) stepShift(s, [emptyInput(shiftWorld(s))]);
    ids.push(...s.calls.map((c) => c.incidentId));
  }
  return ids;
};
