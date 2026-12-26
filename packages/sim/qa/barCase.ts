import { addOfficer, createWorld, emptyInput, sceneChoices, stepAll, type World } from '../src/index';
import { isHeld } from '../src/driver/pull';
import { CATALOG } from '../test/content';

/** Plays the bar fight as Eric laid it out (Dec 26): pull them apart, split them up, hear them out, charge one. */
const BAR = CATALOG.incidents.find((i) => i.id === 'bar-fight')!;
export function theBar(officers: number, version: string): World {
  for (let seed = 1; ; seed++) {
    const w = createWorld(CATALOG.levels[BAR.level]!, BAR, { seed, driverMode: 'comply' });
    if (w.driver.story?.cast !== version) continue;
    for (let i = 1; i < officers; i++) addOfficer(w, `P${i}`);
    return w;
  }
}
const MEN = ['driver', 'birthdayBoy', 'otherMan', 'fisherman'];
const TELL: Record<string, string> = {
  chargeHim: 'driver',
  chargeNobody: 'driver',
  chargeNose: 'otherMan',
  chargeBoy: 'birthdayBoy',
  chargeFish: 'fisherman',
};
const at = (w: World, id: string) =>
  id === 'driver' ? w.driver.pos : w.civilians.find((c) => c.id === id)!.pos;

/** Every officer goes to somebody who still has something to say, and says the first thing in `picks`, or anything.
 * `rude`: as soon as he has heard what he came for he walks off, in the middle of the talk. */
export function playBar(w: World, picks: string[], secs = 300, rude = false): string[] {
  const has = (f: string) => w.mission.flags.includes(f);
  const job = (oi: number): string => {
    if (w.driver.brawl) return MEN[oi]!;
    if (!has('apart')) return 'driver';
    const told = Object.keys(TELL).find(has);
    if (told) return TELL[told]!;
    const left = [!has('heardHis') && 'driver', !has('heardNose') && 'otherMan'].filter((x) => x !== false);
    return left[oi % left.length] ?? 'bartender';
  };
  for (let i = 0; i < secs * 30 && !w.mission.ended && !has('settled'); i++) {
    if (i % 15 === 0)
      w.officers.forEach((o, oi) => {
        const id = job(oi);
        if (w.driver.brawl && isHeld(w, id)) return;
        const on = w.scene?.on ?? -1;
        const mine = !rude && on >= 0 && oi === w.scene!.by && !w.driver.brawl;
        const p = at(w, mine ? (w.incident.scenes![on]!.with ?? 'driver') : id);
        o.pos = { x: p.x + 1.1, y: p.y, z: p.z + oi * 0.25 };
        o.yaw = Math.PI / 2;
      });
    const pull = !!w.driver.brawl && w.officers.length > 1 && i % 10 === 0;
    stepAll(
      w,
      w.officers.map((_o, oi) => {
        const was = w.officer;
        w.officer = w.officers[oi]!;
        const open = i % 20 === oi * 5 ? sceneChoices(w) : [];
        w.officer = was;
        const pick = open.find((c) => picks.includes(c.choice.label)) ?? open[0];
        return { ...emptyInput(w, oi), interact: pull, ...(pick ? { ask: pick.id } : {}) };
      }),
    );
  }
  return w.mission.flags;
}
