import type { SimEvent } from '@ci/shared';
import type { Recording } from './recorder';

/**
 * End-of-shift awards (plan O9): one silly award per officer on a co-op shift, picked from what
 * each one actually did across the shift's calls. Pure, so every peer hands out the same ones.
 */
export type Award = { name: string; award: string; why: string };

type Tally = {
  shots: number;
  tasers: number;
  talk: number;
  hitsTaken: number;
  searches: number;
  downFor: number;
  partners: number;
};

/** The awards in the order they are handed out; each goes to the officer with the most of it. */
const AWARDS: readonly { award: string; of: (t: Tally) => number; why: (n: number) => string }[] = [
  {
    award: 'Friendly Fire Medal',
    of: (t) => t.partners,
    why: (n) => `Hit a partner ${times(n)}. HR has a folder now.`,
  },
  {
    award: 'Paid Leave',
    of: (t) => t.downFor,
    why: (n) => `Spent ${Math.round(n)} s on the ground, on the clock.`,
  },
  {
    award: 'Most Paperwork',
    of: (t) => t.shots,
    why: (n) => `${n} round${n === 1 ? '' : 's'} fired. Each one is a form.`,
  },
  {
    award: 'Human Shield',
    of: (t) => t.hitsTaken,
    why: (n) => `Took ${n} hit${n === 1 ? '' : 's'} so others didn't have to.`,
  },
  {
    award: 'Tase First',
    of: (t) => t.tasers,
    why: (n) => `Fired the taser ${times(n)}. Questions came later.`,
  },
  {
    award: 'Probable Cause',
    of: (t) => t.searches,
    why: (n) => `Patted down ${n} ${n === 1 ? 'person' : 'people'}. Found feelings.`,
  },
  {
    award: 'Community Relations',
    of: (t) => t.talk,
    why: (n) => `Said ${n} thing${n === 1 ? '' : 's'} out loud. A department record.`,
  },
];
/** For anyone left over: nothing stood out, which is its own kind of achievement. */
const LEFTOVER = [
  { award: 'Perfect Attendance', why: 'Was there. Allegedly.' },
  { award: 'Background Officer', why: 'Appears in the footage. Somewhere.' },
  { award: 'Moral Support', why: 'Stood near the incidents with intent.' },
  { award: 'Designated Driver', why: 'Drove the car. That was the whole contribution.' },
  { award: 'Snack Coordinator', why: 'Nobody saw what they did, but the donuts were gone.' },
];

const times = (n: number) => (n === 1 ? 'once' : n === 2 ? 'twice' : `${n} times`);

function tally(recs: readonly Recording[], count: number): Tally[] {
  const out: Tally[] = Array.from({ length: count }, () => ({
    shots: 0,
    tasers: 0,
    talk: 0,
    hitsTaken: 0,
    searches: 0,
    downFor: 0,
    partners: 0,
  }));
  for (const rec of recs) {
    const downAt = new Map<number, number>();
    for (const e of rec.events as SimEvent[]) {
      const t = out[e.oi ?? 0];
      if (!t) continue;
      if (e.type === 'shot' && e.by === 'officer') t.shots++;
      else if (e.type === 'taser' || (e.type === 'beanbag' && e.hit)) t.tasers++;
      else if (e.type === 'cmd' && e.group !== 'radio') t.talk++;
      else if (e.type === 'officerHit') {
        t.hitsTaken++;
        if (e.ff !== undefined && out[e.ff]) out[e.ff]!.partners++;
      } else if (e.type === 'search') t.searches++;
      else if (e.type === 'officerFell') downAt.set(e.oi ?? 0, e.t);
      else if (e.type === 'officerUp') {
        const at = downAt.get(e.oi ?? 0);
        if (at !== undefined) t.downFor += e.t - at;
        downAt.delete(e.oi ?? 0);
      }
    }
    for (const [oi, at] of downAt) out[oi]!.downFor += rec.duration - at;
  }
  return out;
}

/** One award per officer (names in officer order), all different. Empty for a solo shift. */
export function shiftAwards(recs: readonly Recording[], names: readonly string[]): Award[] {
  if (names.length < 2) return [];
  const t = tally(recs, names.length);
  const given = new Map<number, { award: string; why: string }>();
  for (const a of AWARDS) {
    let best = -1;
    let most = 0;
    t.forEach((x, i) => {
      const v = a.of(x);
      if (!given.has(i) && v > most) {
        best = i;
        most = v;
      }
    });
    if (best >= 0) given.set(best, { award: a.award, why: a.why(most) });
  }
  let left = 0;
  return names.map((name, i) => {
    const g = given.get(i) ?? LEFTOVER[left++ % LEFTOVER.length]!;
    return { name, award: g.award, why: g.why };
  });
}
