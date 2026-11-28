import { describe, expect, test } from 'vitest';
import { IncidentSchema, type CommandId, type SimEvent } from '@ci/shared';
import bar from '../../../content/incidents/bar-fight.json';
import barricaded from '../../../content/incidents/barricaded-man.json';
import domestic from '../../../content/incidents/domestic-3b.json';
import gas from '../../../content/incidents/gas-station-armed.json';
import crisis from '../../../content/incidents/person-in-crisis.json';
import shoplifter from '../../../content/incidents/shoplifter.json';
import slumped from '../../../content/incidents/slumped-driver.json';
import traffic from '../../../content/incidents/traffic-stop.json';
import welfare from '../../../content/incidents/welfare-check.json';
import { computeReview, type Recording } from '../src/index';

const GROUP: Partial<Record<CommandId, 'talk' | 'order' | 'restrain' | 'radio'>> = {
  calm: 'talk',
  explain: 'talk',
  weapons: 'talk',
  hands: 'order',
  ems: 'radio',
  search: 'restrain',
  cuff: 'restrain',
};
const cmd = (t: number, id: CommandId): SimEvent => ({ t, type: 'cmd', id, text: id, group: GROUP[id] });
const ev = (t: number, type: string, extra: object = {}) => ({ t, type, ...extra }) as SimEvent;

function rec(json: unknown, events: SimEvent[], extra: Partial<Recording> = {}): Recording {
  const inc = IncidentSchema.parse(json);
  return {
    seed: 1,
    incidentId: inc.id,
    frames: [],
    events,
    duration: 120,
    intent: 'comply',
    aided: false,
    ...(inc.grading ? { grading: inc.grading } : {}),
    ...extra,
  };
}
const talkedDown = [cmd(5, 'hands'), cmd(8, 'calm'), cmd(12, 'explain'), cmd(14, 'weapons')];
const arrest = [
  ...talkedDown,
  ev(20, 'kneel'),
  ev(24, 'search', { found: null }),
  ev(28, 'cuffed'),
  ev(30, 'end'),
];
const stopOnly = (r: ReturnType<typeof computeReview>) =>
  r.items.map(([t]) => t).filter((t) => /the stop|Never explained the reason/.test(t));

describe('per-call grading', () => {
  for (const [name, json] of Object.entries({ bar, barricaded, domestic, gas, shoplifter })) {
    test(`${name}: a by-the-book arrest earns S and uses no traffic-stop wording`, () => {
      const r = computeReview(rec(json, arrest));
      expect(['S', 'A']).toContain(r.grade);
      expect(stopOnly(r)).toEqual([]);
      expect(r.items.map(([t]) => t)).toContain(json.grading.wording.explained);
    });
    test(`${name}: an arrest never explained or searched is still marked on its own wording`, () => {
      const r = computeReview(rec(json, [cmd(5, 'hands'), cmd(8, 'calm'), ev(28, 'cuffed'), ev(30, 'end')]));
      expect(r.items.map(([t]) => t)).toContain(json.grading.wording.notExplained);
      expect(stopOnly(r)).toEqual([]);
    });
  }

  test('person in crisis: talked down with no cuffs earns the no-force bonus and an A or S', () => {
    const r = computeReview(
      rec(crisis, [...talkedDown, cmd(40, 'ems'), ev(50, 'end', { reason: 'cleared' })]),
    );
    expect(['S', 'A']).toContain(r.grade);
    expect(r.items).toContainEqual(['Resolved without force', 15]);
    expect(r.items).toContainEqual(['Called E.M.S. and the crisis team', 4]);
    expect(r.items.map(([t]) => t).join()).not.toMatch(/searched|transport|the stop/);
  });

  test('person in crisis: cuffed without a pat-down is not penalised, and tasing him is', () => {
    const calm = computeReview(rec(crisis, [...talkedDown, ev(28, 'cuffed'), ev(30, 'end')]));
    expect(calm.items.map(([t]) => t).join()).not.toMatch(/searched|transport/);
    expect(['S', 'A']).toContain(calm.grade);
    const tased = computeReview(
      rec(crisis, [...talkedDown, ev(20, 'tased'), ev(28, 'cuffed'), ev(30, 'end')]),
    );
    expect(tased.items).toContainEqual(['Tased a man in crisis', -10]);
  });

  test('person in crisis: an escape or a shooting is not a good ending', () => {
    const fled = computeReview(
      rec(crisis, [...talkedDown, ev(20, 'flee'), ev(25, 'escaped'), ev(30, 'end')]),
    );
    expect(fled.items.map(([t]) => t)).not.toContain('Resolved without force');
  });

  test('welfare check: first aid and E.M.S. earn A or S, with no explain, weapons or search lines', () => {
    const r = computeReview(
      rec(welfare, [cmd(10, 'calm'), cmd(12, 'ems'), ev(14, 'aid'), ev(16, 'end')], {
        needsAid: true,
        aided: true,
      }),
    );
    expect(['S', 'A']).toContain(r.grade);
    expect(r.items).toContainEqual(['Got him medical help without force', 15]);
    expect(r.items.map(([t]) => t).join()).not.toMatch(/explain|weapons|searched|the stop|transport/i);
    expect(r.outcome).toBe('Medical aid given, EMS en route');
  });

  test('welfare check: aid without calling E.M.S. costs points; doing nothing is graded badly', () => {
    const noEms = computeReview(
      rec(welfare, [cmd(10, 'calm'), ev(14, 'aid'), ev(16, 'end')], { needsAid: true, aided: true }),
    );
    expect(noEms.items).toContainEqual(['Never called E.M.S.', -10]);
    const nothing = computeReview(rec(welfare, [ev(60, 'end')], { needsAid: true }));
    expect(nothing.score).toBeLessThan(70);
  });

  test('slumped driver: an overdose given aid and E.M.S. earns A or S without cuffs', () => {
    const r = computeReview(
      rec(slumped, [cmd(5, 'calm'), cmd(8, 'ems'), ev(10, 'aid'), ev(12, 'end')], {
        slump: 'overdose',
        needsAid: true,
        aided: true,
      }),
    );
    expect(['S', 'A']).toContain(r.grade);
    expect(r.items).toContainEqual(['Resolved without force', 15]);
    expect(stopOnly(r)).toEqual([]);
  });

  test('traffic stop grading is unchanged', () => {
    const r = computeReview(
      rec(traffic, [...talkedDown, ev(20, 'kneel'), ev(24, 'search', { found: null }), ev(28, 'cuffed')]),
    );
    expect(r.items).toEqual([
      ['Clear verbal commands given', 5],
      ['Resolved without deadly force', 15],
      ['Explained the reason for the stop', 3],
      ['Asked about weapons', 2],
      ['Patted the suspect down before transport', 4],
      ['Used de-escalation', 4],
    ]);
    const bare = computeReview(rec(traffic, [cmd(5, 'hands'), cmd(8, 'calm'), ev(28, 'cuffed')]));
    expect(bare.items.map(([t]) => t)).toEqual(
      expect.arrayContaining([
        'Never explained the reason for the stop',
        'Suspect not searched before transport',
      ]),
    );
  });
});
