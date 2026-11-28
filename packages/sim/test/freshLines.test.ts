import { describe, expect, test } from 'vitest';
import { readdirSync, readFileSync } from 'node:fs';
import { IncidentSchema } from '@ci/shared';
import type { World } from '../src/index';
import { createRng } from '../src/rng';
import { LINES, freshLine, linesOf, type LineSet } from '../src/driver/lines';

const dir = new URL('../../../content/incidents/', import.meta.url);
const incidents = readdirSync(dir)
  .filter((f) => f.endsWith('.json'))
  .map((f) => IncidentSchema.parse(JSON.parse(readFileSync(new URL(f, dir), 'utf8'))));
const keys = Object.keys(LINES) as LineSet[];

/** A bare world that records what the suspect says, the way driverSay does. */
function fakeWorld(incident: (typeof incidents)[number], seed: number) {
  return { incident, rng: createRng(seed), events: [], t: 0 } as unknown as World;
}
const say = (w: World, k: LineSet) => {
  const text = freshLine(w, k);
  w.events.push({ t: w.t, type: 'speak', who: 'driver', text });
  return text;
};

describe('suspect lines', () => {
  test.each(incidents.map((i) => [i.id, i] as const))(
    '%s: every mood has at least three lines',
    (_id, incident) => {
      const w = fakeWorld(incident, 1);
      for (const k of keys) {
        // The shoplifter is the only call that has a suspect who refuses to hand things over.
        if (k === 'refuse' && incident.lines && !incident.lines.refuse) continue;
        expect(linesOf(w, k).length, k).toBeGreaterThanOrEqual(3);
      }
    },
  );

  test.each(incidents.map((i) => [i.id, i] as const))(
    '%s: a line is not said again within the next few',
    (_id, incident) => {
      for (const k of keys) {
        const w = fakeWorld(incident, 7);
        const n = linesOf(w, k).length;
        const window = Math.min(n - 1, 4);
        const said: string[] = [];
        for (let i = 0; i < 40; i++) said.push(say(w, k));
        for (let i = 0; i < said.length; i++)
          for (let j = i + 1; j <= i + window && j < said.length; j++)
            expect(said[j], `${k} at ${j}`).not.toBe(said[i]);
      }
    },
  );

  test('when every line in a set was said lately, it still picks one', () => {
    const w = fakeWorld(
      incidents.find((i) => i.id === 'traffic-stop')!,
      3,
    );
    for (const text of LINES.refuse) w.events.push({ t: 0, type: 'speak', who: 'driver', text });
    expect(LINES.refuse).toContain(freshLine(w, 'refuse'));
  });
});
