import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import {
  addOfficer,
  choicesFor,
  createWorld,
  DUEL,
  emptyInput,
  losing,
  setOfficerAway,
  stateHash,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { contentFolder } from './content';

/** Rock, paper, scissors on "In Use": everybody plays, and the loser does it. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const CALL = REAL.incidents.find((i) => i.id === 'real-in-use')!;
/** The call at the moment they play for it. */
function atDuel(crew: number, seed = 1, node = 'duel'): World {
  const w = createWorld(REAL.levels[CALL.level]!, CALL, { seed, driverMode: 'asHappened' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  tick(w, 5);
  Object.assign(w.scene!, {
    on: CALL.scenes!.findIndex((s) => s.id === 'room'),
    node,
    i: 0,
    at: w.t,
    forkAt: -1,
  });
  return w;
}
function tick(w: World, n: number, asks: (string | undefined)[] = []): void {
  for (let i = 0; i < n; i++) {
    const ins = w.officers.map((_o, oi): PlayerInput => {
      const o = choicesFor(w, oi).find((c) => c.choice.label === asks[oi]);
      return { ...emptyInput(w), ...(i === 0 && o ? { ask: o.id } : {}) };
    });
    stepAll(w, ins);
  }
}
const labels = (w: World, oi: number) => choicesFor(w, oi).map((c) => c.choice.label);
const duels = (w: World) => w.events.flatMap((e) => (e.type === 'duel' ? [e] : []));

describe('rock paper scissors', () => {
  it('knows which hand loses', () => {
    expect(losing([0, 1])).toBe(0);
    expect(losing([1, 2])).toBe(1);
    expect(losing([2, 0, 0])).toBe(2);
    expect(losing([1, 1])).toBeUndefined();
    expect(losing([0, 1, 2])).toBeUndefined();
  });

  it('two play, nobody hears a pick before both are in, and only the loser gets the pat-down', () => {
    const w = atDuel(2);
    tick(w, 5);
    expect(labels(w, 0)).toEqual(['Rock', 'Paper', 'Scissors']);
    tick(w, 5, ['Rock']);
    expect(labels(w, 0)).toEqual([]);
    expect(labels(w, 1)).toHaveLength(3);
    expect(duels(w)).toHaveLength(0);
    tick(w, 5, [undefined, 'Paper']);
    expect(duels(w)).toMatchObject([{ shown: [0, 1], still: [0], loser: 0 }]);
    for (let i = 0; i < 40 * 30 && !labels(w, 0).length; i++) tick(w, 1);
    expect(labels(w, 0)).toEqual(['Pat him down']);
    expect(labels(w, 1)).toEqual([]);
  });

  it('a draw goes again, and four draws in a row are settled for them', () => {
    const w = atDuel(2);
    for (let i = 0; i < 120 * 30 && !duels(w).some((e) => e.loser !== undefined); i++)
      tick(w, 1, ['Rock', 'Rock']);
    expect(duels(w)).toHaveLength(DUEL.draws);
  });

  it('with four, the losing hands play on until one is left', () => {
    const w = atDuel(4);
    tick(w, 5);
    tick(w, 5, ['Rock', 'Paper', 'Rock', 'Paper']);
    expect(duels(w)).toMatchObject([{ still: [0, 2] }]);
    for (let i = 0; i < 20 * 30 && !labels(w, 0).length; i++) tick(w, 1);
    expect(labels(w, 1)).toEqual([]);
    tick(w, 5, ['Scissors', undefined, 'Paper']);
    expect(duels(w)[1]).toMatchObject({ shown: [2, -1, 1, -1], loser: 2 });
  });

  it('nobody has to press anything, and a loser who leaves lets the other one do it', () => {
    const quiet = atDuel(2);
    tick(quiet, (DUEL.wait + 1) * 30);
    expect(duels(quiet)).toHaveLength(1);
    expect(duels(quiet)[0]!.loser).toBeDefined();
    const w = atDuel(2);
    tick(w, 5);
    tick(w, 5, [undefined, 'Paper']);
    tick(w, (DUEL.wait + 1) * 30);
    expect(duels(w).at(-1)).toMatchObject({ loser: 0 });
    setOfficerAway(w, 0, true);
    for (let i = 0; i < 40 * 30 && !labels(w, 1).length; i++) tick(w, 1);
    expect(labels(w, 1)).toEqual(['Pat him down']);
  });

  it('plays the same on both computers', () => {
    const run = () => {
      const w = atDuel(3, 7);
      tick(w, 5);
      tick(w, 900, ['Rock', 'Rock', 'Rock']);
      return stateHash(w);
    };
    expect(run()).toBe(run());
  });

  it('alone it is still Unit 14 on the radio', () => {
    const w = atDuel(1, 1, 'out');
    for (let i = 0; i < 90 * 30 && w.scene!.node !== 'ask14pat'; i++) tick(w, 1);
    expect(w.scene!.node).toBe('ask14pat');
    expect(duels(w)).toHaveLength(0);
  });
});
