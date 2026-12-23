import { describe, expect, test } from 'vitest';
import { loadLevel, type Intent } from '@ci/shared';
import lines from '../../../content/voices/lines.json';
import neighborhoodJson from '../../../content/levels/neighborhood.json';
import { createWorld, emptyInput, step, type Driver, type World } from '../src/index';
import { questionsFor, rollStory, storyText } from '../src/dialogue/story';
import { callOuts } from '../src/dialogue/talk';
import { quickLines } from '../src/menu';
import { heard, run } from './helpers';
import { callLooks } from '../src/looks';
import { ALL_INCIDENTS, CATALOG } from './content';

/** Every call's story (docs/dialogue.md): data that holds together, and witnesses that can be asked. */

const incidents = ALL_INCIDENTS
  // The ride-along tutorial is a scripted copy of the traffic stop with an honest driver.
  .filter((i) => !i.tutorial);
const withStory = incidents.filter((i) => i.story);
const INTENTS: Intent[] = ['fight', 'comply', 'flee'];

describe('call stories', () => {
  test('every call with someone to talk to has a story', () => {
    // The welfare check's resident is on the floor the whole call (and in calls built on it): nothing to ask him.
    expect(withStory.map((i) => i.id).sort()).toEqual(
      incidents
        .filter(
          (i) =>
            i.id !== 'welfare-check' &&
            (i.from !== 'welfare-check' || i.id === 'room-four') &&
            i.id !== 'case-the-will',
        )
        .map((i) => i.id)
        .sort(),
    );
  });

  test('every full name a driver can have is one the voice list knows', () => {
    // First and last name used to be rolled apart: a hundred names per call, most of them never recorded.
    const listed = new Set(lines.filter((l) => l.voice === 'driver').map((l) => l.text));
    const incident = incidents.find((i) => i.id === 'traffic-stop')!;
    const level = CATALOG.levels[incident.level]!;
    const names = new Set<string>();
    for (let seed = 1; seed <= 400; seed++) {
      const w = createWorld(level, incident, { seed, driverMode: INTENTS[seed % 3]! });
      const { first, last } = w.driver.story!.vars;
      names.add(`${first} ${last}`);
    }
    expect(names.size).toBeLessThan(20);
    expect([...names].filter((n) => !listed.has(`It's ${n}.`))).toEqual([]);
  });

  test.each(withStory.map((i) => [i.id, i] as const))(
    '%s: questions, witnesses and facts refer to things that exist',
    (_id, incident) => {
      const def = incident.story!;
      const facts = new Set(def.facts.map((f) => f.id));
      const qs = questionsFor({ incident } as World);
      const ids = new Set(qs.map((q) => q.id));
      expect(qs.length).toBeGreaterThan(2);
      for (const q of qs) {
        if (q.fact) expect(facts.has(q.fact), `${q.id} asks about ${q.fact}`).toBe(true);
        for (const o of [...(q.opens ?? []), ...(q.needs ?? [])])
          expect(ids.has(o), `${q.id} -> ${o}`).toBe(true);
      }
      // Every fact can be asked about.
      for (const f of facts)
        expect(
          qs.some((q) => q.fact === f),
          f,
        ).toBe(true);
      const civs = new Set((incident.civilians ?? []).map((c) => c.id));
      for (const c of Object.keys(def.witnesses ?? {})) expect(civs.has(c), `witness ${c}`).toBe(true);
    },
  );

  test.each(withStory.map((i) => [i.id, i] as const))(
    '%s: every roll fills in all its text, and some suspects lie',
    (_id, incident) => {
      let lies = 0;
      for (let seed = 1; seed <= 40; seed++)
        for (const intent of INTENTS) {
          const world = { incident, seed, twists: [] } as unknown as World;
          const story = rollStory(world, { intent } as Driver, 0)!;
          for (const f of story.facts) {
            for (const s of [f.truth, f.claim, ...f.ev.map((e) => e.text)])
              expect(s, f.id).not.toMatch(/[{}]/);
            if (f.lying) lies++;
          }
          for (const q of questionsFor(world)) {
            const fact = story.facts.find((f) => f.id === q.fact);
            for (const line of [q.text, ...q.truth, ...(q.lie ?? [])])
              expect(storyText(story, line, fact), q.id).not.toMatch(/[{}]/);
          }
          for (const lines of Object.values(incident.story!.witnesses ?? {}))
            for (const l of lines) expect(storyText(story, l)).not.toMatch(/[{}]/);
        }
      // The actor on the floor of room 4 answers questions but has nothing to lie about.
      if (incident.story!.facts.length) expect(lies).toBeGreaterThan(10);
    },
  );
});

describe('witnesses', () => {
  const bar = withStory.find((i) => i.id === 'bar-fight')!;
  const level = loadLevel(neighborhoodJson);
  const world = (seed: number) => createWorld(level, bar, { seed, driverMode: 'fight' });
  /** A bar fight where the aggressor lies about who started it. */
  const seed = (() => {
    for (let s = 1; s < 300; s++)
      if (world(s).driver.story!.facts.find((f) => f.id === 'started')!.lying) return s;
    throw new Error('no liar');
  })();

  function faceBartender(w: World): void {
    const c = w.civilians.find((x) => x.id === 'bartender')!;
    w.officer.pos = { x: c.pos.x + 1.5, y: 0, z: c.pos.z };
    w.officer.yaw = Math.atan2(1.5, 0);
  }

  test('the bartender is offered "What did you see?" first, once', () => {
    const w = world(seed);
    w.floor.buttAt = 9999; // the angry one cutting into the question is interrupt.test.ts's business
    run(w, 1);
    faceBartender(w);
    expect(quickLines(w)[0]).toBe('ask:witness');
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, ask: 'witness' });
    expect(quickLines(w)).not.toContain('ask:witness');
    heard(w);
    // The next thing said after the question is the bartender's account.
    const asked = w.events.findIndex((e) => e.type === 'ask' && e.id === 'witness');
    const said = w.events.slice(asked).find((e) => e.type === 'speak') as { civ: string };
    expect(said.civ).toBe('bartender');
  });

  test("the bartender's account catches the lie, and it can be called out", () => {
    const w = world(seed);
    run(w, 1);
    const started = w.driver.story!.facts.find((f) => f.id === 'started')!;
    started.said = true; // He already told the officer his side.
    faceBartender(w);
    step(w, { ...emptyInput(w), yaw: w.officer.yaw, ask: 'witness' });
    expect(started.ev.map((e) => e.src)).toContain('witness');
    expect(w.events.some((e) => e.type === 'note' && e.src === 'witness')).toBe(true);
    expect(callOuts(w).map((f) => f.id)).toContain('started');
  });
});

describe('looks', () => {
  test('each run brings new faces, but the dispatcher’s description holds', () => {
    const shop = incidents.find((i) => i.id === 'shoplifter')!;
    const tops = new Set<number>();
    const skins = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const l = callLooks(shop, seed);
      expect(l.driver.top).toBe(0x6e7076); // "grey hoodie"
      skins.add(l.driver.skin);
      for (const c of l.civilians) tops.add(c.top);
    }
    expect(skins.size).toBeGreaterThan(3);
    expect(tops.size).toBeGreaterThan(1);
    expect(callLooks(shop, 7)).toEqual(callLooks(shop, 7));
  });
});
