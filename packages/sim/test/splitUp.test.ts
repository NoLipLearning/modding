import { describe, expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, sceneChoices, stepAll, type World } from '../src/index';
import { toWire, WireInputSchema } from '../src/net';
import { shadowed, type Bot } from '../qa/coopNew';
import { CATALOG } from './content';

/** Two officers on a call, each standing by somebody (Eric, Dec 25: "you take the husband, your friend takes the wife"). */
function call(id: string, two = true): World {
  const inc = CATALOG.incidents.find((i) => i.id === id)!;
  const w = createWorld(CATALOG.levels[inc.level]!, inc, { seed: 4, driverMode: 'comply' });
  if (two) addOfficer(w, 'Partner');
  return w;
}
const who = (w: World, id: string) => (id === 'driver' ? w.driver : w.civilians.find((c) => c.id === id)!);
/** Keeps officer `oi` an arm and a half from `id`, on the side it already is. */
function stay(w: World, oi: number, id: string): void {
  const p = who(w, id).pos;
  w.officers[oi]!.pos = { x: p.x + 1.3, y: p.y, z: p.z };
}
const open = (w: World, oi: number) => {
  const was = w.officer;
  w.officer = w.officers[oi]!;
  const c = sceneChoices(w);
  w.officer = was;
  return c;
};
type Said = { oi: number; label: string; t: number };
/** Both answer whatever they have in front of them, taking the first thing offered. */
function both(w: World, by: string[], secs: number, picks: Said[] = [], want: string[] = []): Said[] {
  for (let i = 0; i < secs * 30 && !w.mission.ended; i++) {
    by.forEach((id, oi) => stay(w, oi, id));
    const inputs = by.map((_x, oi) => {
      const c = i % 15 === oi * 7 ? open(w, oi) : [];
      const pick = c.find((x) => want.includes(x.choice.label)) ?? c[0];
      if (pick) picks.push({ oi, label: pick.choice.label, t: w.t });
      return { ...emptyInput(w, oi), ...(pick ? { ask: pick.id } : {}) };
    });
    stepAll(w, inputs);
  }
  return picks;
}
const lines = (w: World) => w.events.flatMap((e) => (e.type === 'speak' ? [e] : []));

/** Apartment 3B, up to where he has been sent out into the hall. */
function sentOut(two = true): World {
  const w = call('domestic-3b', two);
  const want = ['Troy, step out in the hall', "I'm not asking, Troy"];
  for (let k = 0; k < 90 && !w.mission.flags.includes('sentOut'); k++)
    both(w, two ? ['driver', 'driver'] : ['driver'], 1, [], want);
  expect(w.mission.flags).toContain('sentOut');
  // The neighbour has her say first.
  both(w, two ? ['kara', 'driver'] : ['kara'], 20);
  return w;
}

describe('two officers split up', () => {
  test('one has the wife and the other the husband, at the same time', () => {
    const w = sentOut();
    const from = 0;
    const picks = both(w, ['kara', 'driver'], 75);
    // Each has answers of their own, and they go back and forth.
    expect(picks.filter((p) => p.oi === 0).length).toBeGreaterThan(1);
    expect(picks.filter((p) => p.oi === 1).length).toBeGreaterThan(1);
    const turns = picks.filter((p, i) => i > 0 && p.oi !== picks[i - 1]!.oi).length;
    expect(turns).toBeGreaterThan(1);
    // What each says is said by the officer who picked it.
    const said = lines(w).filter((e) => e.t > from && e.who === 'officer');
    expect(new Set(said.map((e) => e.oi ?? 0))).toEqual(new Set([0, 1]));
    // He can't ask what she said: nobody has heard it yet.
    expect(lines(w).some((e) => e.text === "What'd she say?")).toBe(false);
    expect(w.mission.flags).toContain('karaTold');
  });

  test('alone it is one after the other, as it always was', () => {
    const w = sentOut(false);
    both(w, ['kara'], 75);
    expect(w.mission.flags).toContain('karaTold');
    both(w, ['driver'], 12);
    expect(lines(w).some((e) => e.text === "What'd she say?")).toBe(true);
  });

  test('a friend who leaves: the talk they had is still there for the one left', () => {
    const w = sentOut();
    both(w, ['kara', 'driver'], 6);
    expect(w.scene!.other).toBeDefined();
    w.officers[1]!.away = true;
    both(w, ['kara'], 60);
    both(w, ['driver'], 40);
    expect(w.scene!.other).toBeUndefined();
  });

  test.each([
    ['hedge-feud', 'sister'],
    ['barricaded-man', 'sister'],
    ['motel-noise', 'neighbor'],
  ])('%s: one with %s, one with him, and both talks come to an end', (id, other) => {
    const w = call(id);
    const picks: Said[] = [];
    let split = 0;
    for (let k = 0; k < 200; k++) {
      both(w, [other, 'driver'], 1, picks);
      if (w.scene!.other) split++;
    }
    // Both talks were really open at once, not one of them shared by the two officers.
    expect(split).toBeGreaterThan(5);
    expect(new Set(picks.map((p) => p.oi))).toEqual(new Set([0, 1]));
    const turns = picks.filter((p, i) => i > 0 && p.oi !== picks[i - 1]!.oi).length;
    expect(turns).toBeGreaterThan(1);
    expect(w.scene!.other).toBeUndefined();
    expect(w.scene!.done.length).toBeGreaterThan(1);
  });

  test('a copy rebuilt in the middle of it stays the same', () => {
    const w = sentOut();
    const stay2: Bot = (x, oi, tick) => {
      const c = tick % 15 === oi * 7 ? open(x, oi) : [];
      return c[0] ? { ask: c[0].id } : {};
    };
    stay(w, 0, 'kara');
    stay(w, 1, 'driver');
    const { rebuilt } = shadowed(w, 45, stay2, { rebuild: 40 });
    expect(rebuilt).toBeGreaterThan(10);
  });

  test('the game server takes every pick there is, also from the officer with the other talk', () => {
    const w = sentOut();
    // Both have the choice in front of them at the same time: the second one's is marked as the other talk's.
    let ids: string[] = [];
    for (let k = 0; k < 200 && !(ids.length > 1 && ids.some((id) => id.includes('~'))); k++) {
      both(w, ['kara', 'driver'], 0.2);
      ids = [0, 1].flatMap((oi) => open(w, oi).map((c) => c.id));
    }
    expect(ids.some((id) => id.includes('~'))).toBe(true);
    for (const inc of CATALOG.incidents)
      for (const def of inc.scenes ?? [])
        for (const n of def.nodes) n.fork?.choices.forEach((_c, i) => ids.push(`scene:~${n.id}:${i}`));
    const refused = ids.filter(
      (ask) => !WireInputSchema.safeParse(toWire({ ...emptyInput(w, 0), ask })).success,
    );
    expect(refused).toEqual([]);
  });

  test('a shot ends both talks', () => {
    const w = sentOut();
    both(w, ['kara', 'driver'], 6);
    expect(w.scene!.other).toBeDefined();
    w.events.push({ t: w.t, type: 'tased' } as never);
    both(w, ['kara', 'driver'], 0.2);
    expect(w.scene!.other).toBeUndefined();
  });
});
