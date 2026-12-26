import { describe, expect, it } from 'vitest';
import {
  addOfficer,
  createWorld,
  emptyInput,
  MUCK,
  sceneChoices,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { placeOf } from '../src/stage';
import { CATALOG } from './content';

/** The donut heist for a crew (Dec 26): his hat, Deb's box, the man with the pizza, and a case that is stuck. */
const CALL = CATALOG.incidents.find((i) => i.id === 'donut-heist')!;
const has = (w: World, f: string) => w.mission.flags.includes(f);
const heard = (w: World, bit: string) => w.events.some((e) => e.type === 'speak' && e.text.includes(bit));

type Extra = (w: World, inputs: PlayerInput[]) => void;
/** Everybody in the shop: officer 1 talks, and `extra` moves the rest. */
function shop(crew: number, wants: string[], till: (w: World) => boolean, extra?: Extra, seed = 3) {
  const w = createWorld(CATALOG.levels.neighborhood!, CALL, { seed, driverMode: 'comply' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  const at = w.site!.points!.clerkStart!;
  w.officers.forEach((o, i) => {
    o.hp = 1e6;
    o.pos = { x: at.x + 1.6 + i, y: 0, z: at.z - 3.6 };
  });
  const offered = new Set<string>();
  let most = 0;
  for (let n = 0; n < 220 * 30 && !till(w) && !w.mission.ended; n++) {
    const inputs = w.officers.map((_, i) => emptyInput(w, i));
    const open = sceneChoices(w);
    most = Math.max(most, open.length);
    open.forEach((c) => offered.add(c.choice.label));
    const say = open.filter((c) => !c.choice.use);
    const pick = wants.map((x) => say.find((c) => c.choice.label === x)).find(Boolean) ?? say[0];
    // Pulling it open is nicer than waiting for her to punch it.
    if (pick && n % 15 === 0 && !(has(w, 'stuck') && !has(w, 'caseOpen'))) inputs[0]!.ask = pick.id;
    extra?.(w, inputs);
    stepAll(w, inputs);
  }
  return { w, offered, most };
}
const press = (w: World, inputs: PlayerInput[], i: number, what: string, off: number) => {
  const p = placeOf(w, what)!;
  w.officers[i]!.pos = { x: p.x + (i - 1.5) * 0.7, y: 0, z: p.z - off };
  inputs[i]!.interact = Math.round(w.t * 30) % 30 === i * 7;
};
const GIVE = "Ma'am, just give him the donuts.";
const all = (w: World) => w.officers.map((_, i) => i);

describe('the donut heist, for a crew and alone', () => {
  it.each([1, 2, 4])('%i: the case comes open, and it snows on everybody', (crew) => {
    const { w } = shop(
      crew,
      [GIVE],
      (x) => heard(x, "They're strawberry."),
      (x, inputs) => {
        if (has(x, 'stuck') && !has(x, 'caseOpen')) for (const i of all(x)) press(x, inputs, i, 'case', 1.1);
      },
    );
    expect(has(w, 'caseOpen')).toBe(true);
    expect(heard(w, "They're strawberry.")).toBe(true);
    const pulls = w.events.flatMap((e) => (e.type === 'heave' ? [e.n] : []));
    expect(pulls).toEqual(crew > 1 ? all(w).map((i) => i + 1) : []);
    // They keep pressing while he shouts about it, and nobody ends up on the floor.
    expect(w.events.some((e) => e.type === 'takedown')).toBe(false);
    const lost = w.events.filter((e) => e.type === 'splat');
    expect(lost).toHaveLength(crew);
    expect(lost[0]).toMatchObject({ what: 'sugar', for: crew > 1 ? MUCK.wears : MUCK.alone });
  });

  it('she opens it herself when she is told to', () => {
    const { w } = shop(
      1,
      [GIVE],
      (x) => heard(x, "They're strawberry."),
      (x, inputs) => {
        const told = sceneChoices(x).find((c) => c.choice.label === "Ma'am, open the case");
        if (told) inputs[0]!.ask = told.id;
      },
    );
    expect(heard(w, 'You have to punch it')).toBe(true);
    expect(heard(w, "They're strawberry.")).toBe(true);
  });

  it.each([1, 2])('%i: his hat goes back on his head, and Deb sells him her own', (crew) => {
    const finder = crew - 1;
    const { w, offered, most } = shop(
      crew,
      ['Is this your hat?', "Who's Deb?", 'Sell him yours'],
      (x) => heard(x, "They're strawberry."),
      (x, inputs) => {
        const next = !has(x, 'hatFound') ? 'hat' : !has(x, 'debFound') ? 'debBox' : undefined;
        if (x.t > 12 && next) press(x, inputs, finder, next, next === 'hat' ? 0.5 : 0.95);
        else if (x.t > 12 && crew === 1) x.officers[0]!.pos.z = x.site!.points!.clerkStart!.z - 3.6;
      },
    );
    expect(offered).toContain('Is this your hat?');
    expect(offered).toContain("Who's Deb?");
    expect(most).toBeLessThanOrEqual(4);
    expect(has(w, 'hatOn') && has(w, 'debSold')).toBe(true);
    expect(w.driver.stage?.wear).toContain('partyHat');
    expect(has(w, 'caseOpen')).toBe(false);
  });

  it('a second officer signs for the pizza while the first one talks', () => {
    const { w } = shop(
      3,
      [GIVE],
      (x) => has(x, 'signed') && x.events.some((e) => e.type === 'civilianLeft'),
      (x, inputs) => {
        const p = x.civilians.find((c) => c.id === 'pizza');
        if (heard(x, 'Happy birthday, Donut!')) x.officers[1]!.pos = { ...x.officers[0]!.pos };
        if (!p || !has(x, 'pizzaHere') || has(x, 'signed')) return;
        x.officers[1]!.pos = { x: p.pos.x + 0.9, y: 0, z: p.pos.z - 0.9 };
        const mine = sceneChoices({ ...x, officer: x.officers[1]! });
        if (mine[0] && Math.round(x.t * 30) % 15 === 7) inputs[1]!.ask = mine[0].id;
      },
    );
    expect(has(w, 'signed')).toBe(true);
    expect(heard(w, 'Happy birthday, Donut!')).toBe(true);
    // With three of them he tries to leave with one.
    expect(has(w, 'sneaking')).toBe(true);
  });
});
