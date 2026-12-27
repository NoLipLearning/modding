import { describe, expect, it } from 'vitest';
import {
  addOfficer,
  createWorld,
  emptyInput,
  sceneChoices,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { placeOf } from '../src/stage';
import { CATALOG } from './content';

/** The flamingos for a crew (Dec 26): count them, look round her car, and push the flock together until it is one. */
const CALL = CATALOG.incidents.find((i) => i.id === 'flamingo-violation')!;
const has = (w: World, f: string) => w.mission.flags.includes(f);
const heard = (w: World, bit: string) => w.events.some((e) => e.type === 'speak' && e.text.includes(bit));

type Extra = (w: World, inputs: PlayerInput[]) => void;
/** Officer 1 talks on the lawn; `wants` are the choices to take when they come up, `extra` moves the rest. */
function lawn(crew: number, wants: string[], till: (w: World) => boolean, extra?: Extra) {
  const w = createWorld(CATALOG.levels.neighborhood!, CALL, {
    seed: 2,
    driverMode: 'comply',
    twists: 'none',
  });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  const step = placeOf(w, 'frontStep')!;
  w.officers.forEach((o, i) => {
    o.hp = 1e6;
    o.pos = { x: step.x + 3.2, y: 0, z: step.z + 1 + i * 0.8 };
  });
  const offered = new Set<string>();
  for (let n = 0; n < 200 * 30 && !till(w) && !w.mission.ended; n++) {
    const inputs = w.officers.map((_, i) => emptyInput(w, i));
    const open = sceneChoices(w);
    open.forEach((c) => offered.add(c.choice.label));
    const pick = wants.map((x) => open.find((c) => c.choice.label === x)).find(Boolean) ?? open[0];
    // Hands first where there is something to push: nobody talks over that unless the test asks for it.
    const busy =
      ['less_7a', 'fallen'].includes(w.scene?.node ?? '') && !wants.includes(pick?.choice.label ?? '');
    if (pick && n % 15 === 0 && !busy && !pick.choice.use) inputs[0]!.ask = pick.id;
    extra?.(w, inputs);
    stepAll(w, inputs);
  }
  return { w, offered };
}
const press = (w: World, inputs: PlayerInput[], i: number, what: string, dx: number, dz: number) => {
  const p = placeOf(w, what)!;
  w.officers[i]!.pos = { x: p.x + dx, y: 0, z: p.z + dz };
  inputs[i]!.interact = Math.round(w.t * 30) % 30 === i * 7;
};
/** Everybody round the lawn whenever there is something to push. */
const shove: Extra = (w, inputs) => {
  if (!['less_7a', 'fallen'].includes(w.scene?.node ?? '')) return;
  w.officers.forEach((_, i) => press(w, inputs, i, 'flock', i % 2 ? 1.6 : -1.6, i > 1 ? 1 : -1));
};
const CLOSER = [
  'Give it back to him',
  "He still can't have forty-two",
  'What if they all moved closer together?',
];

describe('the flamingos, for a crew and alone', () => {
  it.each([1, 2, 4])('%i: pushed together, over they go, and stood up as one flock', (crew) => {
    const { w } = lawn(crew, CLOSER.slice(1), (x) => heard(x, 'One ornament.'), shove);
    expect(heard(w, "Well, now they're litter.")).toBe(true);
    expect(w.pieces!.flock!.set).toBe('tight');
    expect(has(w, 'oneFlock')).toBe(true);
    const n = w.events.filter((e) => e.type === 'heave').length;
    expect(n).toBe(crew === 1 ? 0 : crew * 2);
    // They have hold of its edge, not of the bird in the middle.
    for (const e of w.events) if (e.type === 'heave') expect(e.at!.r).toBeGreaterThan(1.5);
  });

  it('it can be done after she has brought Gloria back too, or left alone', () => {
    const wants = ['Give it back to him', 'What if they stood closer together?', 'Forget it'];
    const { w } = lawn(1, wants, () => false);
    expect(has(w, 'gloriaHome')).toBe(true);
    expect(has(w, 'pushing')).toBe(false);
    expect(heard(w, "I said I'd have to look at the file.")).toBe(true);
    expect(heard(w, 'give him that one back')).toBe(false);
    expect(w.mission.ended).toBeTruthy();
  });

  it('one counts them and one looks round her car, and the one on the lawn can say so', () => {
    const { w, offered } = lawn(
      3,
      [
        "How do you know it's forty-two?",
        'I got thirty-nine',
        "I've got the file",
        'Do you want to press charges?',
        'This doormat?',
      ],
      (x) => heard(x, 'My mother gave me that!'),
      (x, inputs) => {
        if (!has(x, 'counted')) press(x, inputs, 1, 'flock', 1.8, 1.4);
        if (!has(x, 'fileFound')) press(x, inputs, 2, 'file', -1.3, 0);
        else if (!has(x, 'matFound')) press(x, inputs, 2, 'mat', 0, 0.8);
      },
    );
    expect(offered.has('I got thirty-nine')).toBe(true);
    expect(heard(w, "That's a draft.")).toBe(true);
    expect(heard(w, 'My mother gave me that!')).toBe(true);
    expect(heard(w, 'Look how many of you came.')).toBe(true);
    // Counting them does not take them away.
    expect(w.pieces?.flock).toBeUndefined();
    expect(w.pieces?.mat?.set).toBe('gone');
  });

  it('alone, nobody counted, and nobody says they did', () => {
    const { offered } = lawn(1, ["How do you know it's forty-two?"], (x) => heard(x, 'look at the file'));
    expect(offered.has('I got thirty-nine')).toBe(false);
    expect(offered.has("I've got the file")).toBe(false);
  });

  it('her car stands clear of the house and the tree next to it', () => {
    const w = createWorld(CATALOG.levels.neighborhood!, CALL, {
      seed: 2,
      driverMode: 'comply',
      twists: 'none',
    });
    const p = placeOf(w, 'car')!;
    const solid = CALL.stage!.pieces!.find((x) => x.id === 'car')!.solid as { w: number; d: number };
    const inIt = CATALOG.levels.neighborhood!.colliders.filter(
      (c) =>
        ['house', 'tree'].includes(c.tag ?? '') &&
        Math.abs(c.center.x - p.x) < c.half.x + solid.w / 2 &&
        Math.abs(c.center.z - p.z) < c.half.z + solid.d / 2,
    );
    expect(inIt).toEqual([]);
  });
});
