import { readFileSync } from 'node:fs';
import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel, type Intent, type SimEvent } from '@ci/shared';
import { createWorld, emptyInput, step, type World } from '../src/index';
import { computeReview } from '../src/review';
import { toRecording } from '../src/recorder';

/**
 * Dec 20 audit: real players got an F on 27 of 41 calls and Internal Affairs said "Demoted". Eric:
 * the game must stop punishing the fun play. Chaos now gets paid leave and a cover story written
 * from what actually happened; "Fired" is kept for a partner, a medic or a killing without cause.
 */

const json = (dir: string, id: string) =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));
const call = (id: string, level: string, intent: Intent, seed = 3): World =>
  createWorld(loadLevel(json('levels', level)), IncidentSchema.parse(json('incidents', id)), {
    seed,
    driverMode: intent,
    twists: 'none',
  });
const run = (w: World, s: number) => {
  for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
};
const push = (w: World, e: Record<string, unknown>) => w.events.push({ t: w.t, ...e } as SimEvent);
const zero = { x: 0, y: 0, z: 0 };

describe('chaos gets a reaction, not a scolding', () => {
  test('tasing the driver four times before a word: paid leave and a cover story, never demoted or fired', () => {
    const w = call('traffic-stop', 'route9', 'comply');
    run(w, 4);
    for (let i = 0; i < 4; i++) {
      push(w, { type: 'taser', hit: true, a: zero, b: zero });
      push(w, { type: 'tased' });
    }
    const r = computeReview(toRecording(w));
    const ia = r.ia!;
    expect(ia.consequence).not.toBe('Fired');
    expect(ia.consequence as string).not.toBe('Demoted');
    expect(ia.cover).toBeTruthy();
    expect(ia.cover).toMatch(/4|questions|talking/);
    if (ia.consequence === 'Paid leave') expect(ia.memo).toMatch(/paid leave/i);
  });

  test('tasing a bystander: the cover story names them', () => {
    const w = call('domestic-3b', 'apartment', 'comply');
    run(w, 2);
    const { id, name } = w.civilians[0]!;
    push(w, { type: 'civilianHit', id, zone: 'torso', dead: false, by: 'officer', weapon: 'taser' });
    const r = computeReview(toRecording(w));
    expect(r.ia!.consequence).toBe('Paid leave');
    expect(r.ia!.cover).toContain(name);
    expect(r.ia!.weeks).toBeGreaterThanOrEqual(1);
  });

  test('a quiet call gets suspicion, and every IA verdict is one of the five left', () => {
    const w = call('traffic-stop', 'route9', 'comply', 11);
    run(w, 3);
    const ia = computeReview(toRecording(w)).ia!;
    expect(['Promoted', 'Commended', 'Cleared', 'Paid leave', 'Fired']).toContain(ia.consequence);
    expect(ia.cover!.length).toBeGreaterThan(10);
  });
});
