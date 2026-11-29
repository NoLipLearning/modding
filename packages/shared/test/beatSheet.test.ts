import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { incidentFromBeatSheet, parseBeatSheet } from '../src/index';

const template = readFileSync(new URL('../../../docs/beat-sheet-template.md', import.meta.url), 'utf8');

describe('beat sheets', () => {
  test('an optional Grading section becomes the incident grading block', () => {
    expect(incidentFromBeatSheet(template).grading).toEqual({
      procedure: { search: false },
      goodEndings: ['cuffed', 'aided'],
      wording: { explained: 'Explained why you were there' },
      extras: [{ event: 'cmd', where: { id: 'ems' }, text: 'Called E.M.S.', pts: 4 }],
    });
    const bad = parseBeatSheet(template.replace('- skip: search', '- nonsense'));
    expect(bad.errors.join()).toMatch(/grading line/);
  });

  test('the template turns into a valid incident', () => {
    const r = parseBeatSheet(template);
    expect(r.errors).toEqual([]);
    const inc = incidentFromBeatSheet(template);
    expect(inc).toMatchObject({
      id: 'gas-station-armed',
      title: 'Armed man at the gas station',
      mission: 3,
      site: { kind: 'gasStation' },
      level: 'neighborhood',
      reachItem: { fight: 'gun' },
      roles: { driver: { onFoot: true, onSight: true, fleeTo: 'backYard', seat: 'suspectStart' } },
    });
    expect(inc.intents).toEqual({ fight: 0.35, comply: 0.4, flee: 0.25 });
    expect(inc.dispatch[0]).toEqual({
      at: 1,
      text: 'Unit 12, armed subject at the Quik Fuel on Alder. Clerk says he showed a handgun.',
    });
    expect(inc.intro).toMatch(/^Paid Leave Police Department\. /);
    expect(inc.beats[0]!.after).toEqual([12, 17]);
    expect(inc.lines?.agit).toEqual(["Back up! I'm not doing this!"]);
    expect(inc.civilians![0]).toMatchObject({ id: 'clerk', odds: { calm: 0.4, freeze: 0.4, panic: 0.2 } });
    expect(inc.objectives!.map((o) => o.id)).toEqual([
      'contact',
      'victim-clerk',
      'custody',
      'search',
      'home',
    ]);
    expect(inc.triggers![0]).toMatchObject({ do: [{ radio: 'Unit 14 is two minutes out.' }] });
    expect(inc.twists).toEqual([
      { id: 'fakeSurrender', odds: 0.3, intents: ['fight'] },
      { id: 'stall', odds: 0.25, intents: ['fight', 'comply', 'flee'] },
    ]);
    // Rows it can't turn into game data are kept as notes for the hand-made parts.
    expect(r.notes.some((n) => n.includes('ducks behind the counter'))).toBe(true);
  });

  test('mistakes come back as plain errors, not a broken incident', () => {
    const r = parseBeatSheet(`# Bad call
id: bad
weapon: bat
odds: fight 50, comply 20

## Timeline
| t | who | what |
| soon | dispatch | hello |
| 3 | suspect shout | hey |

## Objectives
- win: Win the call
`);
    expect(r.errors).toEqual(
      expect.arrayContaining([
        'missing "kind:" line at the top',
        'missing "level:" line at the top',
        'weapon must be gun or knife, not "bat"',
        'timeline time "soon" isn\'t seconds or m:ss',
        'the timeline needs at least one "dispatch" row',
        'objective "win: Win the call" must start with one of: contact, custody, search, clear, victim, home',
        'odds: give fight, comply and flee, adding up to 100',
      ]),
    );
    expect(r.errors.some((e) => e.startsWith('"suspect shout"'))).toBe(true);
    expect(() => incidentFromBeatSheet('# x')).toThrow();
  });
});
