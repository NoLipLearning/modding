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
import { doorDistance } from '../src/doors';
import { placeOf } from '../src/stage';
import { CATALOG } from './content';

/** The barricaded man for a crew (Dec 26): his window, his boots for his sister, and a door that has to be lifted. */
const CALL = CATALOG.incidents.find((i) => i.id === 'barricaded-man')!;
const has = (w: World, f: string) => w.mission.flags.includes(f);
const heard = (w: World, bit: string) => w.events.some((e) => e.type === 'speak' && e.text.includes(bit));
const bedroom = (w: World) => w.level.doors!.findIndex((d) => d.id.endsWith(':bed2Door'));

type Extra = (w: World, inputs: PlayerInput[]) => void;
/** Officer 1 sits in the hall and talks through the door; `extra` moves the rest. */
function house(crew: number, wants: string[], till: (w: World) => boolean, extra?: Extra, seed = 3) {
  const w = createWorld(CATALOG.levels.neighborhood!, CALL, { seed, driverMode: 'comply' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  const at = w.site!.points!.suspectStart!;
  w.officers.forEach((o, i) => {
    o.hp = 1e6;
    o.pos = { x: at.x + 1.5 + i * 0.8, y: 0, z: at.z - 0.3 };
  });
  const offered = new Set<string>();
  for (let n = 0; n < 240 * 30 && !till(w) && !w.mission.ended; n++) {
    const inputs = w.officers.map((_, i) => emptyInput(w, i));
    const open = sceneChoices(w);
    open.forEach((c) => offered.add(c.choice.label));
    const say = open.filter((c) => !c.choice.use);
    const pick = wants.map((x) => say.find((c) => c.choice.label === x)).find(Boolean) ?? say[0];
    if (pick && n % 15 === 0 && !(has(w, 'stuck') && !has(w, 'doorOff'))) inputs[0]!.ask = pick.id;
    extra?.(w, inputs);
    stepAll(w, inputs);
  }
  return { w, offered };
}
/** Officer `i` stands at a piece and presses the use key now and then. */
const press = (w: World, inputs: PlayerInput[], i: number, what: string, dx: number, dz: number) => {
  const p = placeOf(w, what)!;
  w.officers[i]!.pos = { x: p.x + dx, y: 0, z: p.z + dz };
  inputs[i]!.interact = Math.round(w.t * 30) % 30 === i * 7;
};
const lift: Extra = (x, inputs) => {
  if (!has(x, 'stuck') || has(x, 'doorOff')) return;
  x.officers.forEach((_, i) => press(x, inputs, i, 'bedroomDoor', 0.7 + i * 0.45, i % 2 ? 0.3 : -0.4));
};

describe('the barricaded man, for a crew and alone', () => {
  it.each([1, 2, 4])('%i: he gives up, and the door has to be lifted off', (crew) => {
    const { w } = house(crew, [], (x) => heard(x, "That's the whole door."), lift);
    expect(has(w, 'doorOff')).toBe(true);
    const i = bedroom(w);
    expect(w.doors[i]!.off).toBe(1);
    // There is only a doorway now: nothing to bump into and nothing to open.
    expect(doorDistance(w, i, w.officers[0]!.pos)).toBe(Infinity);
    expect(w.events.some((e) => e.type === 'takedown')).toBe(false);
    const pulls = w.events.flatMap((e) => (e.type === 'heave' ? [e.n] : []));
    expect(pulls).toEqual(crew === 1 ? [] : [...Array(crew).keys()].map((n) => n + 1));
  });

  it('nobody has to lift it: he gets it off himself', () => {
    const { w } = house(
      2,
      [],
      (x) => heard(x, "That's the whole door."),
      (x, inputs) => {
        const wait = sceneChoices(x).find((c) => c.choice.label === 'Take your time');
        if (wait) inputs[0]!.ask = wait.id;
      },
    );
    expect(heard(w, "I'm trying to surrender!")).toBe(true);
    expect(has(w, 'doorOff')).toBe(true);
  });

  it('one takes his boots out to his sister, and the one at the door can say so', () => {
    const { w, offered } = house(
      2,
      ["She's got your boots on"],
      (x) => heard(x, 'For the bus.'),
      (x, inputs) => {
        if (!has(x, 'bootsFound')) press(x, inputs, 1, 'boots', 0, -0.7);
        else {
          const s = x.civilians.find((c) => c.id === 'sister')!.pos;
          x.officers[1]!.pos = { x: s.x + 1.2, y: 0, z: s.z };
          const mine = sceneChoices({ ...x, officer: x.officers[1]! })[0];
          if (mine && Math.round(x.t * 30) % 20 === 0) inputs[1]!.ask = mine.id;
        }
      },
    );
    expect(has(w, 'booted')).toBe(true);
    expect(w.civilians.find((c) => c.id === 'sister')!.stage?.wear).toEqual(
      expect.arrayContaining(['bootL', 'bootR']),
    );
    expect(offered.has("Yeah. She's got no shoes on.")).toBe(false);
    expect(heard(w, 'For the bus.')).toBe(true);
  });

  it('one at his window is seen, and stands in his tomatoes', () => {
    const { w } = house(
      2,
      ['Look at your window'],
      (x) => heard(x, "It's November, Mark."),
      (x, inputs) => press(x, inputs, 1, 'tomatoes', -0.6, 0),
    );
    expect(heard(w, "There's somebody at my window!")).toBe(true);
    expect(heard(w, "It's November, Mark.")).toBe(true);
  });

  it('alone, the stapler still turns out to be Dennis', () => {
    const { w, offered } = house(
      1,
      ["Who's Dennis?"],
      (x) => heard(x, "Dennis's stapler?"),
      (x, inputs) => {
        const at = x.site!.points!.suspectStart!;
        if (!has(x, 'staplerFound')) press(x, inputs, 0, 'stapler', 0.2, -1);
        else x.officers[0]!.pos = { x: at.x + 1.5, y: 0, z: at.z - 0.3 };
      },
    );
    expect(heard(w, "Dennis's stapler?")).toBe(true);
    expect(offered.has('Look at your window')).toBe(false);
  });
});
