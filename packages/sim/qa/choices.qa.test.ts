import { describe, expect, it } from 'vitest';
import type { SceneNode, SceneScript } from '@ci/shared';
import { CATALOG } from '../test/content';

/**
 * Talk must keep the player in it (Eric, Dec 23: "it just plays without me", and "I don't have to always
 * choose what the officer says but there needs to be more player engagement"). In every ordinary call a
 * choice comes early, comes often, always has something to choose between, and nobody answers it for them. The Real Calls play a real video and keep their own rules.
 */
const FIRST = 15; // seconds of talk before the first choice
const LONGEST = 36; // seconds of talk without one

const RECORD = 'var:record=';
/** Whether something can happen when the name comes back from dispatch as `record`: it is only one thing at a time. */
const can = (cond: string | string[] | undefined, record: string): boolean =>
  [cond ?? []].flat().every((w) => !w.startsWith(RECORD) || w === RECORD + record);
const long = (n: SceneNode, record: string): number =>
  n.steps.reduce((t, s) => {
    if (!can(s.if, record)) return t;
    if ('say' in s) return t + 0.35 + Math.max(0.8, [s.say].flat()[0]!.length / 15);
    return t + ('wait' in s ? s.wait : 0);
  }, 0);
const after = (n: SceneNode, record: string): string[] =>
  n.next
    ? [n.next]
    : [...(n.branch ?? []).filter((b) => can(b.if, record)).map((b) => b.next), ...(n.random ?? [])];

/** Seconds of talk along every way from `from` until the next choice or the end of the scene. */
function stretches(scene: SceneScript, from: string): number[] {
  const out: number[] = [];
  const walk = (id: string, t: number, seen: string[], record: string): void => {
    if (seen.includes(id)) return;
    const n = scene.nodes.find((x) => x.id === id)!;
    const now = t + long(n, record);
    const to = n.fork ? [] : after(n, record);
    if (!to.length) out.push(now);
    for (const next of to) walk(next, now, [...seen, id], record);
  };
  const records = [...JSON.stringify(scene).matchAll(/"var:record=(\w+)"/g)].map((m) => m[1]!);
  for (const record of new Set(['', ...records])) walk(from, 0, [], record);
  return out;
}

const scenes = Object.values(CATALOG.incidents)
  .filter((i) => !i.real)
  .flatMap((i) => (i.scenes ?? []).map((scene) => ({ call: i.id, scene })))
  // A short word in passing (a witness pointing the way) has nothing to choose.
  .filter(({ scene }) => scene.nodes.some((n) => n.fork));

describe('the player keeps having a say', () => {
  it.each(scenes.map((s) => [`${s.call}/${s.scene.id}`, s] as const))('%s', (_, { scene }) => {
    const wrong: string[] = [];
    for (const t of stretches(scene, scene.start))
      if (t > FIRST) wrong.push(`first choice after ${t.toFixed(0)} s`);
    for (const n of scene.nodes) {
      if (!n.fork) continue;
      if (n.fork.silence) wrong.push(`${n.id}: goes on without the player`);
      if (n.fork.choices.length < 2) wrong.push(`${n.id}: nothing to choose between`);
      if (n.fork.choices.every((c) => c.once)) wrong.push(`${n.id}: every choice can run out`);
      for (const c of n.fork.choices)
        for (const t of stretches(scene, c.next))
          if (t > LONGEST) wrong.push(`${n.id} "${c.label}": ${t.toFixed(0)} s of talk without a choice`);
    }
    const found = [...new Set(wrong)];
    expect(found).toEqual([]);
  });
});
