import { describe, expect, it } from 'vitest';
import { buildCatalog, lineKey, speakerSlot, takeKey, voiceCast } from '@ci/shared';
import { createWorld, emptyInput, lineSeconds, sceneAhead, step, type World } from '../src/index';
import { contentFolder } from './content';

/** How a scene's lines are said: which recording, and how loud (the $80 fight measured too calm, Dec 23). */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = 'real-eighty-dollar-ticket';
const call = Object.values(REAL.incidents).find((i) => i.id === CALL)!;

function said(steps: object[], talk?: number): World {
  const inc = structuredClone(call);
  inc.scenes = [
    { id: 't', start: 'a', within: 99, talk, nodes: [{ id: 'a', steps, done: true }] },
  ] as unknown as typeof inc.scenes;
  const w = createWorld(REAL.levels[inc.level]!, inc, { seed: 1, driverMode: 'asHappened' });
  for (let i = 0; i < 30 * 12; i++) step(w, emptyInput(w));
  return w;
}
const spoken = (w: World) => w.events.flatMap((e) => (e.type === 'speak' && e.who === 'officer' ? [e] : []));

describe('how a scene line is said', () => {
  it('passes on which recording and how loud, and warns the client of the recording', () => {
    const steps = [
      { who: 'officer', say: 'Now!', loud: 3 },
      { who: 'officer', say: 'Now!', loud: 3, take: 2 },
    ];
    expect(spoken(said(steps)).map((e) => [e.text, e.take, e.loud])).toEqual([
      ['Now!', undefined, 3],
      ['Now!', 2, 3],
    ]);
    const inc = structuredClone(call);
    inc.scenes = [
      { id: 't', start: 'a', nodes: [{ id: 'a', steps, done: true }] },
    ] as unknown as typeof inc.scenes;
    const w = createWorld(REAL.levels[inc.level]!, inc, { seed: 1, driverMode: 'asHappened' });
    expect(sceneAhead(w).map((e) => e.take)).toEqual([undefined, 2]);
  });

  it('plain talk in a scene is as loud as plain talk anywhere else: only the words decide', () => {
    const w = said(
      [
        { who: 'officer', say: 'Hello.' },
        { who: 'officer', say: 'Now!' },
      ],
      0.5,
    );
    expect(spoken(w).map((e) => e.loud)).toEqual([undefined, undefined]);
  });

  it('a take nobody has recorded lasts as long as the nearest calmer one, which plays in its place', () => {
    // Six takes of this one are recorded, and only one of the other.
    expect(lineSeconds('Get out of the car!', 'officer', undefined, 9)).toBe(
      lineSeconds('Get out of the car!', 'officer', undefined, 6),
    );
    expect(lineSeconds("You're under arrest.", 'officer', undefined, 9)).toBe(
      lineSeconds("You're under arrest.", 'officer'),
    );
  });

  it('a recorded take is timed by its own length', () => {
    const slot = `${CALL}/driver`;
    const key = `${voiceCast.slots[slot]}/driver/${takeKey(lineKey('Said twice.'), 2)}`;
    voiceCast.seconds[key] = 7.7;
    try {
      expect(speakerSlot(CALL, { t: 0, type: 'speak', who: 'driver', text: '' })).toBe(slot);
      expect(lineSeconds('Said twice.', 'driver', slot, 2)).toBe(7.7);
    } finally {
      delete voiceCast.seconds[key];
    }
  });
});

describe('the $80 fight', () => {
  const lines = call.scenes!.flatMap((s) =>
    s.nodes.flatMap((n) => n.steps.flatMap((x) => ('say' in x ? [{ ...x, scene: s }] : []))),
  );
  it('every order shouted in the yard is far over the talk, and none is the same recording twice', () => {
    const shouts = lines.filter(
      (l) => l.scene.id === 'yard' && l.who === 'officer' && String(l.say).endsWith('!'),
    );
    expect(shouts.length).toBeGreaterThan(10);
    for (const l of shouts) expect(l.loud, String(l.say)).toBeGreaterThanOrEqual(3);
    const takes = shouts.map((l) => `${String(l.say)}#${l.take ?? 1}`);
    expect(new Set(takes).size).toBe(takes.length);
  });
});

describe('cutting in', () => {
  it('a face pulled on the way, or the next part of the script, does not hold up somebody cutting in', () => {
    const inc = structuredClone(call);
    const long = 'All right, I got E.M.S. on the way. Just hang tight.';
    inc.scenes = [
      {
        id: 't',
        start: 'a',
        within: 99,
        nodes: [
          {
            id: 'a',
            steps: [
              { who: 'officer', say: long },
              { act: { who: 'driver', face: 'furious' } },
              { who: 'driver', say: "No, I'm not.", over: 0.8 },
              { who: 'officer', say: long },
            ],
            next: 'b',
          },
          { id: 'b', steps: [{ who: 'driver', say: "No, I'm not.", over: 0.8 }], done: true },
        ],
      },
    ] as unknown as typeof inc.scenes;
    const w = createWorld(REAL.levels[inc.level]!, inc, { seed: 1, driverMode: 'asHappened' });
    for (let i = 0; i < 30 * 15; i++) step(w, emptyInput(w));
    const l = w.events.flatMap((e) => (e.type === 'speak' ? [e] : []));
    expect(l.length).toBe(4);
    for (const i of [1, 3]) expect(l[i]!.t - (l[i - 1]!.t + l[i - 1]!.dur!)).toBeCloseTo(-0.8, 0);
    for (const i of [1, 3]) expect(l[i]!.over).toBe(true);
  });
});
