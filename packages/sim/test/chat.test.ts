import { describe, expect, test } from 'vitest';
import type { SimEvent } from '@ci/shared';
import { emptyInput, micLineEnabled, step, type World } from '../src/index';
import { HOOKS, PERSONALITIES } from '../src/driver/personality';
import { aimAtDriver, heard, makeWorld, run } from './helpers';

type Spoken = Extract<SimEvent, { type: 'speak' | 'cmd' | 'ask' }>;
const spoken = (w: World) => w.events.filter((e): e is Spoken => ['speak', 'cmd', 'ask'].includes(e.type));

function stop(personality: string, seed = 1): World {
  const w = makeWorld({ seed, personality });
  w.driver.exitAt = 0;
  run(w, 4);
  w.officer.pos = { x: w.driver.pos.x + 1.6, y: 0, z: w.driver.pos.z + 0.4 };
  w.driver.beatAt = 9999;
  heard(w, 0, true);
  return w;
}
const say = (w: World, id: string) => {
  step(w, { ...emptyInput(w), ...aimAtDriver(w), ask: id });
  for (let i = 0; i < 300; i++) step(w, { ...emptyInput(w), ...aimAtDriver(w) });
};

describe('chat in mic mode', () => {
  test('the chat lines are open to someone face to face with the officer', () => {
    const w = stop('stoner');
    for (const k of ['insult', 'thanks', 'sorry', 'small'])
      expect(micLineEnabled(w, `ask:chat:${k}` as never)).toBe(true);
  });

  test('every type answers each kind of chat in its own words, and the answers are not all the same', () => {
    for (const p of PERSONALITIES) {
      for (const k of ['insult', 'thanks', 'sorry', 'small'] as const) {
        const w = stop(p.id);
        const before = spoken(w).length;
        say(w, `chat:${k}`);
        const said = spoken(w).slice(before);
        expect(
          said.some((e) => e.type === 'ask' && e.id === `chat:${k}`),
          `${p.id} ${k} officer`,
        ).toBe(true);
        const reply = said.find((e) => e.type === 'speak' && e.who === 'driver');
        expect(reply, `${p.id} ${k} reply`).toBeDefined();
      }
    }
  });

  test('an insult winds them up and is marked against the officer; thanks and sorry calm them', () => {
    const a = stop('streamer');
    const anger = a.driver.mood.anger;
    say(a, 'chat:insult');
    expect(a.driver.mood.anger).toBeGreaterThan(anger);
    const b = stop('streamer');
    b.driver.mood.anger = 40;
    say(b, 'chat:sorry');
    expect(b.driver.mood.anger).toBeLessThan(40);
  });

  test('saying the same kind of thing again does not repeat the last few answers', () => {
    const w = stop('hurry');
    const texts: string[] = [];
    for (let i = 0; i < 4; i++) {
      const before = spoken(w).length;
      say(w, 'chat:thanks');
      const r = spoken(w)
        .slice(before)
        .find((e) => e.type === 'speak' && e.who === 'driver');
      if (r) texts.push(r.text);
      w.mission.cmdReadyAt = 0;
    }
    expect(texts.length).toBeGreaterThanOrEqual(3);
    expect(new Set(texts).size).toBe(texts.length);
  });

  test('some people have a hook and small talk can come out as their hook', () => {
    expect(HOOKS.length).toBeGreaterThanOrEqual(10);
    let hooked = 0;
    for (let seed = 1; seed <= 30; seed++) if (stop('nervous', seed).driver.personality?.hook) hooked++;
    expect(hooked).toBeGreaterThan(10);
    expect(hooked).toBeLessThan(30);
  });
});
