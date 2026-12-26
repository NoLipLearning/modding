import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  createWorld,
  emptyInput,
  sceneChoices,
  stepAll,
  useHint,
  type PlayerInput,
  type World,
} from '../src/index';
import { placeOf } from '../src/stage';
import { contentFolder } from './content';

/** "Third Time Today" for a crew: three small things to fetch, that he is then given in the talk (Dec 26). */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-third-time-today')!;
const flag = (w: World, f: string) => w.mission.flags.includes(f);

/** What is fetched: where it can be reached, what it gives to say, and what that leads to. */
const JOBS = [
  { id: 'napkins', from: '', label: 'Show her his napkins', gives: 'toldNurse' },
  { id: 'bag', from: 'atRoad', label: 'Hand him his bag', gives: 'gaveHim' },
  { id: 'blanket', from: 'atHouse', label: 'Put the blanket on him', gives: 'sat' },
] as const;
const REST = [
  'Tell them just like that',
  'You have to wear them',
  'You have to go back in',
  'Tell her what he told you',
  'Let him look',
  'Stop there',
];

/** Plays to the end of the day: officer 1 stays beside him, `fetcher` picks up what there is. */
function day(crew: number, fetcher: number | null, seed = 1) {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  const offered = new Set<string>();
  const hints: string[] = [];
  const worn = new Set<string>();
  for (let n = 0; n < 900 * 30 && !w.mission.ended && !flag(w, 'sat'); n++) {
    const first = w.officers[0]!;
    if (flag(w, 'atHouse') && !w.scene?.dark && w.t % 1 < 0.04) {
      // Round the house on the hill, and near him once he is out.
      first.pos = flag(w, 'putDown')
        ? { x: w.driver.pos.x + 3.4, y: 0, z: w.driver.pos.z - 2 }
        : { x: 5.2, y: 0, z: -7 };
    } else if (
      !flag(w, 'atHouse') &&
      Math.hypot(first.pos.x - w.driver.pos.x, first.pos.z - w.driver.pos.z) > 2.6
    )
      first.pos = { x: w.driver.pos.x, y: first.pos.y, z: w.driver.pos.z + 2 };
    const inputs: PlayerInput[] = w.officers.map((o, i) => ({
      ...emptyInput(w, i),
      yaw: Math.atan2(o.pos.x - w.driver.pos.x, o.pos.z - w.driver.pos.z),
    }));
    const job = JOBS.find((j) => !flag(w, j.id) && (!j.from || flag(w, j.from)));
    const here = job && (job.id !== 'napkins' || !flag(w, 'atRoad'));
    if (fetcher !== null && job && here && !w.scene?.dark && n % 30 === 0) {
      const o = w.officers[fetcher]!;
      const at = placeOf(w, job.id)!;
      const back = { ...o.pos };
      // From the side that is open: the blanket lies on the car.
      o.pos = { ...o.pos, x: at.x - 1.2, z: at.z };
      const hint = useHint({ ...w, officer: o });
      if (hint) hints.push(hint);
      inputs[fetcher]!.interact = true;
      stepAll(w, inputs);
      o.pos = back;
      continue;
    }
    const open = sceneChoices(w);
    open.forEach((c) => offered.add(c.choice.label));
    const mine =
      open.find((c) => JOBS.some((j) => j.label === c.choice.label)) ??
      open.find((c) => REST.includes(c.choice.label)) ??
      open[0];
    if (mine) inputs[0]!.ask = mine.id;
    stepAll(w, inputs);
    w.driver.stage?.wear?.forEach((x) => worn.add(x));
  }
  return { w, offered, hints, worn };
}

describe('third time today, for a crew', () => {
  it.each([
    ['alone', 1, 0],
    ['with a partner who fetches', 2, 1],
    ['with four of them', 4, 3],
  ])('all three things can be fetched and given to him: %s', (_name, crew, who) => {
    const { w, offered, hints, worn } = day(crew, who);
    for (const j of JOBS) {
      expect(flag(w, j.id), `${j.id} at ${w.t.toFixed(0)} ${w.scene?.node}`).toBe(true);
      expect([...offered]).toContain(j.label);
      expect(flag(w, j.gives)).toBe(true);
    }
    expect(hints.join()).toContain('Get his bag');
    expect(worn).toContain('blanket');
    // His bag did not follow him into the clinic, over the gown.
    expect(w.driver.stage?.wear).not.toContain('backpack');
  });

  it('nobody has to fetch anything: nothing is offered that nobody has, and the day goes on', () => {
    const { w, offered } = day(1, null);
    expect(flag(w, 'sat')).toBe(true);
    for (const j of JOBS) expect([...offered]).not.toContain(j.label);
    // Alone, the list of things to do stays as short as it was.
    expect(flag(w, 'wantsBag') || flag(w, 'wantsBlanket')).toBe(false);
  });
});
