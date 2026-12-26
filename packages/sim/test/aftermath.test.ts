import { describe, expect, test } from 'vitest';
import { buildCatalog } from '@ci/shared';
import route9Json from '../../../content/levels/route9.json';
import apartmentJson from '../../../content/levels/apartment.json';
import houseJson from '../../../content/levels/house.json';
import donutJson from '../../../content/levels/donut-shop.json';
import motelJson from '../../../content/levels/motel-room.json';
import lobbyJson from '../../../content/levels/station-lobby.json';
import bankJson from '../../../content/levels/bank.json';
import courthouseJson from '../../../content/levels/courthouse.json';
import jailJson from '../../../content/levels/jail.json';
import cartelJson from '../../../content/levels/cartel-yard.json';
import hoodJson from '../../../content/levels/neighborhood.json';
import trafficJson from '../../../content/incidents/traffic-stop.json';
import a1 from '../../../content/incidents/aftermath-drive-through.json';
import a2 from '../../../content/incidents/aftermath-flip-flops.json';
import a3 from '../../../content/incidents/aftermath-receipt.json';
import a4 from '../../../content/incidents/aftermath-gnomes.json';
import {
  AFTERMATHS,
  aftermathFor,
  computeReview,
  createShift,
  emptyInput,
  pendingCall,
  stepShift,
  toRecording,
  type PlayerInput,
  type Shift,
} from '../src/index';

// Trunk and spike strip plan, step K5: the pursuit's aftermath.
const cat = buildCatalog(
  [
    route9Json,
    apartmentJson,
    houseJson,
    donutJson,
    motelJson,
    lobbyJson,
    bankJson,
    courthouseJson,
    jailJson,
    cartelJson,
    hoodJson,
  ],
  [trafficJson, a1, a2, a3, a4],
);
const hood = cat.levels.neighborhood!;

const run = (shift: Shift, seconds: number, input: Partial<PlayerInput> = {}) => {
  for (let i = 0; i < seconds * 30 && !shift.ended; i++)
    stepShift(
      shift,
      shift.patrol.officers.map((_o, k) => ({ ...emptyInput(shift.patrol, k), ...(k === 0 ? input : {}) })),
    );
};

describe('the pursuit aftermath', () => {
  test('each shift seed picks one, never the same as the seed before, and every one comes up', () => {
    const seen = new Set<string>();
    let last = '';
    for (let seed = 1; seed <= 40; seed++) {
      const id = aftermathFor(seed, cat.incidents)!.id;
      expect(id).not.toBe(last);
      last = id;
      seen.add(id);
    }
    expect([...seen].sort()).toEqual([...AFTERMATHS].sort());
  });

  test('dispatch never sends one as an ordinary call, and each has its own lines', () => {
    for (const id of AFTERMATHS) {
      const inc = cat.incidents.find((i) => i.id === id)!;
      expect(inc.site.kind).toBe('crashSite');
      expect(Object.values(inc.lines ?? {}).flat().length).toBeGreaterThanOrEqual(4);
    }
  });

  test('after the chase, the unit is sent to the crash, and the call there is staged on the wreck', () => {
    const shift = createShift(hood, { seed: 3, incidents: cat.incidents, spike: 'always', length: 900 });
    for (let i = 0; i < 30 * 200 && pendingCall(shift)?.state !== 'offered'; i++) run(shift, 1 / 30);
    run(shift, 1 / 30, { answer: true });
    run(shift, 120);
    expect(shift.patrol.pursuit?.phase).toBe('over');
    const c = pendingCall(shift)!;
    expect(AFTERMATHS).toContain(c.incidentId);
    expect(c.state).toBe('enRoute');
    expect(shift.radio.some((l) => /stopped at .+ Go make contact/.test(l.text))).toBe(true);
    const o = shift.patrol.officers[0]!;
    o.seated = false;
    shift.patrol.cars.forEach((car) => (car.seats = car.seats.map(() => -1)));
    o.pos = { ...c.at };
    run(shift, 1 / 30);
    expect(c.state).toBe('onScene');
    expect(shift.patrol.cars.some((car) => car.id === 'runner')).toBe(false);
    expect(shift.call!.opts.storyVars?.crash).toBe(c.address);
    // The building the runner went into is still smashed in the call's own world.
    expect(shift.call!.crashes?.length).toBe(shift.patrol.crashes?.length);
    expect(shift.call!.crashes![0]!.t).toBeLessThan(shift.call!.t);
    const r = computeReview(toRecording(shift.call!));
    expect(r.items.some(([t]) => t.startsWith('Property damage: one (1)'))).toBe(true);
  });
});
