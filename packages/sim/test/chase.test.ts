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
import {
  CHASE_ENDINGS,
  chaseEnding,
  createShift,
  emptyInput,
  pendingCall,
  stepShift,
  type ChaseFacts,
  type PlayerInput,
  type Shift,
} from '../src/index';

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
  [trafficJson],
);
const hood = cat.levels.neighborhood!;
const run = (shift: Shift, seconds: number, input: Partial<PlayerInput> = {}) => {
  for (let i = 0; i < seconds * 30 && !shift.ended; i++)
    stepShift(
      shift,
      shift.patrol.officers.map((_o, k) => ({ ...emptyInput(shift.patrol, k), ...(k === 0 ? input : {}) })),
    );
};
const facts = (f: Partial<ChaseFacts>): ChaseFacts => ({
  outcome: 'spiked',
  target: '',
  name: '',
  copSpiked: false,
  civSpiked: false,
  what: 'a van',
  ...f,
});

describe('the Spike Strip mission', () => {
  test('the pursuit is the first call, within seconds, and nothing else is ever sent', () => {
    const shift = createShift(hood, { seed: 5, incidents: cat.incidents, pursuitRun: true });
    run(shift, 6);
    const c = pendingCall(shift)!;
    expect(c.pursuit).toBe(true);
    expect(c.state).toBe('offered');
    run(shift, 1 / 30, { answer: true });
    run(shift, 150);
    expect(shift.patrol.pursuit?.phase).toBe('over');
    expect(shift.chase?.outcome).toBe('missed');
    expect(shift.calls.every((x) => x.pursuit || x.kind === 'Crash')).toBe(true);
  });

  test('ignore the radio and the run ends on its own, with an ending', () => {
    const shift = createShift(hood, { seed: 9, incidents: cat.incidents, pursuitRun: true });
    run(shift, 120);
    expect(shift.ended).toBe(true);
    expect(shift.endReason).toBe('Chase over.');
    expect(shift.chaseEnding?.id).toBe('unanswered');
  });

  test('every ending can be reached, and each reads as a finished sentence', () => {
    const cases: Partial<ChaseFacts>[] = [
      { copSpiked: true },
      { civSpiked: true },
      { outcome: 'unanswered' },
      { outcome: 'missed', target: 'pawn', name: 'Pawn & Order' },
      { target: 'donuts' },
      { target: 'pd' },
      { target: 'dale-east' },
      { target: 'bail' },
      { target: 'motel-back' },
      { target: 'church-sign', name: 'the church sign' },
      { target: 'house-alder' },
      { target: 'vape', name: 'Vape Escape' },
    ];
    const got = cases.map((f) => chaseEnding(facts(f)));
    expect(new Set(got.map((e) => e.id)).size).toBe(CHASE_ENDINGS.length);
    for (const e of got) {
      expect(e.text).not.toContain('{');
      expect(e.text).toMatch(/^[A-Z].*\.$/);
    }
  });
});
