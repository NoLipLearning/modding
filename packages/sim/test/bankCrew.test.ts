import { describe, expect, it } from 'vitest';
import {
  addOfficer,
  createWorld,
  emptyInput,
  MUCK,
  muckAt,
  sceneChoices,
  stepAll,
  useHint,
  type DriverMode,
  type PlayerInput,
  type World,
} from '../src/index';
import { placeOf } from '../src/stage';
import { CATALOG } from './content';

/** The bank for a crew (Dec 26): the big gun takes everybody, his plant and notes, dye on the lens, people sneaking off. */
const CALL = CATALOG.incidents.find((i) => i.id === 'bank-heist')!;
const has = (w: World, f: string) => w.mission.flags.includes(f);
const heard = (w: World, bit: string) => w.events.some((e) => e.type === 'speak' && e.text.includes(bit));

type Extra = (w: World, inputs: PlayerInput[]) => void;
/** Everybody inside from the start: officer 1 talks, and `extra` moves the rest. */
function bank(crew: number, mode: DriverMode, wants: string[], till: (w: World) => boolean, extra?: Extra) {
  const w = createWorld(CATALOG.levels.neighborhood!, CALL, { seed: 5, driverMode: mode });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  const at = w.site!.points!;
  w.officers.forEach((o, i) => {
    o.hp = 1e6;
    o.pos = { x: at.suspectStart!.x + 2.2 * (i % 2 ? 1 : -1) * i, y: 0, z: at.suspectStart!.z + 2.6 };
  });
  const offered = new Set<string>();
  let most = 0;
  for (let n = 0; n < 200 * 30 && !till(w) && !w.mission.ended; n++) {
    const inputs = w.officers.map((_, i) => emptyInput(w, i));
    const open = sceneChoices(w);
    most = Math.max(most, open.length);
    open.forEach((c) => offered.add(c.choice.label));
    const say = open.filter((c) => !c.choice.use);
    const pick = wants.map((x) => say.find((c) => c.choice.label === x)).find(Boolean) ?? say[0];
    if (pick && n % 15 === 0) inputs[0]!.ask = pick.id;
    extra?.(w, inputs);
    stepAll(w, inputs);
  }
  return { w, offered, most };
}
/** Stands next to somebody or something and presses F, once a second. */
const press = (w: World, inputs: PlayerInput[], i: number, what: string, off = 1.2) => {
  const p = placeOf(w, what)!;
  w.officers[i]!.pos = { x: p.x + (i % 2 ? off : -off) * 0.8, y: 0, z: p.z + off * 0.8 };
  inputs[i]!.interact = Math.round(w.t * 30) % 30 === 0;
  return useHint({ ...w, officer: w.officers[i]! });
};
const WAIT = ['Big guy. Put that gun down.', 'How long is left on it?', "Fine. I'll wait."];

describe('the bank, for a crew', () => {
  it('nobody takes the big gun alone: it goes once all three have hold of it', () => {
    let hint = '';
    const counts: number[] = [];
    const { w } = bank(
      3,
      'fight',
      ['Big guy. Put that gun down.'],
      (x) => has(x, 'boydEmpty'),
      (x, inputs) => {
        if (!has(x, 'boydAsked') || x.scene!.forkAt < 0) return;
        // The third is slow, and the other two keep pressing: that throws nobody on the floor.
        const third = x.scene!.heave ? x.t - x.scene!.heave.since > 3.5 : false;
        for (const i of third ? [0, 1, 2] : [0, 1]) {
          delete inputs[i]!.ask;
          hint = press(x, inputs, i, 'extra1') ?? hint;
        }
      },
    );
    for (const e of w.events) if (e.type === 'heave') counts.push(e.n);
    expect(hint).toContain('of 3');
    expect(counts).toEqual([1, 2, 3]);
    expect(has(w, 'boydEmpty')).toBe(true);
    expect(w.events.some((e) => e.type === 'takedown')).toBe(false);
    // The man they are holding is the one who says so.
    const more = w.events.find((e) => e.type === 'speak' && e.text === "Oh, there's more of you.");
    expect(more).toMatchObject({ si: 1 });
    expect(w.litter?.map((l) => l.item)).toContain('lmg');
  });

  it('the last hand counts while he is still talking about the others', () => {
    const { w } = bank(
      3,
      'fight',
      ['Big guy. Put that gun down.'],
      (x) => has(x, 'boydEmpty'),
      (x, inputs) => {
        if (!has(x, 'boydAsked') || x.scene!.forkAt < 0) return;
        const said = x.events.filter((e) => e.type === 'speak' && e.text.startsWith('Oh, there')).at(-1);
        const third = !!said && x.t - said.t > 0.8;
        for (const i of third ? [0, 1, 2] : [0, 1]) {
          delete inputs[i]!.ask;
          press(x, inputs, i, 'extra1');
        }
      },
    );
    expect(w.events.flatMap((e) => (e.type === 'heave' ? [e.n] : []))).toEqual([1, 2, 3]);
    expect(has(w, 'boydEmpty')).toBe(true);
  });

  it('his plant makes him give up, also the man who came to fight, and also for one officer', () => {
    for (const crew of [1, 2]) {
      const finder = crew - 1;
      const { w, offered, most } = bank(
        crew,
        'fight',
        [...WAIT, 'Put it down or the plant gets it'],
        (x) => x.driver.state === 'hands_up' || x.driver.state === 'armed',
        (x, inputs) => {
          for (const id of ['practiceNotes', 'deskPlant'])
            if (x.t > 12 && x.t < 40 && !has(x, id === 'deskPlant' ? 'plantFound' : 'practice')) {
              press(x, inputs, finder, id, 0.9);
              return;
            }
          if (x.t < 41 && crew === 1) {
            const p = x.driver.pos;
            x.officers[0]!.pos = { x: p.x, y: 0, z: p.z + 2.6 };
          }
        },
      );
      expect(offered).toContain('Whose plant is this?');
      expect(offered).toContain('Did you practice this note?');
      expect(most).toBeLessThanOrEqual(4);
      expect(w.driver.state).toBe('hands_up');
      expect(heard(w, 'the plant gets it')).toBe(true);
      expect(w.events.some((e) => e.type === 'shot')).toBe(false);
    }
  });

  it('the dye pack covers the camera of whoever stands close, until a partner wipes it', () => {
    const { w } = bank(2, 'comply', WAIT, (x) => has(x, 'burst') && x.officers.some((o) => o.muck));
    // Officer 2 stood by the bag.
    const me = w.officers.findIndex((o) => o.muck);
    const mate = 1 - me;
    for (let i = 0; i < 10; i++)
      stepAll(
        w,
        w.officers.map((_, k) => emptyInput(w, k)),
      );
    expect(muckAt(w.events, me, w.t)).toEqual({ what: 'dye', k: 1 });
    delete w.officers[mate]!.muck;
    const p = w.officers[me]!.pos;
    w.officers[mate]!.pos = { x: p.x + 1.1, y: 0, z: p.z };
    expect(useHint({ ...w, officer: w.officers[mate]! })).toBe("F  Wipe your partner's camera");
    const inputs = w.officers.map((_, k) => emptyInput(w, k));
    inputs[mate]!.interact = true;
    stepAll(w, inputs);
    expect(w.officers[me]!.muck).toBeUndefined();
    expect(muckAt(w.events, me, w.t + 0.5)).toBeNull();
  });

  it('alone it clears by itself', () => {
    const { w } = bank(1, 'comply', WAIT, (x) => has(x, 'burst') && !!x.officer.muck);
    for (let i = 0; i < 30 * (MUCK.alone + 0.5); i++) stepAll(w, [emptyInput(w)]);
    expect(w.officer.muck).toBeUndefined();
    expect(muckAt(w.events, 0, w.t)).toBeNull();
  });

  it('with three, somebody tries to go home, but not before the bag goes off', () => {
    const { w } = bank(3, 'comply', ["Ma'am", ...WAIT, "It's over. Put it down."], (x) => has(x, 'sneaking'));
    const at = (f: string) => w.events.find((e) => e.type === 'flag' && e.name === f)!.t;
    expect(at('sneaking')).toBeGreaterThan(at('burst') + 10);
  });
});
