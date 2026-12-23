import { describe, expect, test } from 'vitest';
import { AFTERMATHS } from '../src/aftermath';
import { createWorld, emptyInput, sceneChoices, step, type DriverMode, type World } from '../src/index';
import { CATALOG } from '../test/content';

/**
 * The four calls a chase can end in (Dec 23): each is one man's conversation beside the wrecked car.
 * Every choice is played, and has to lead somewhere.
 */
const town = CATALOG.levels['neighborhood']!;
const callOf = (id: string) => CATALOG.incidents.find((i) => i.id === id)!;

/** Walks up, stays near him, and takes the choice labelled `want` whenever it is offered. */
export function talkAt(id: string, want: string, mode: DriverMode = 'comply', record = 'clean'): World {
  const w = createWorld(town, callOf(id), {
    seed: 2,
    driverMode: mode,
    site: 'elm-motel',
    storyVars: { record },
  });
  for (let i = 0; i < 30 * 200 && !w.mission.ended && !w.scene?.done.length; i++) {
    const input = emptyInput(w);
    const dx = w.driver.pos.x - w.officer.pos.x;
    const dz = w.driver.pos.z - w.officer.pos.z;
    input.yaw = Math.atan2(-dx, -dz);
    if (Math.hypot(dx, dz) > 1.9) input.move = { x: 0, z: 1 };
    const open = sceneChoices(w);
    if (open.length) input.ask = (open.find((o) => o.choice.label === want) ?? open[0]!).id;
    step(w, input);
  }
  for (let i = 0; i < 30 * 10 && !w.mission.ended; i++) step(w, emptyInput(w));
  return w;
}
const said = (w: World) => w.events.flatMap((e) => ('text' in e && e.text ? [e.text] : []));

describe('where a chase ends', () => {
  for (const id of AFTERMATHS) {
    const scene = callOf(id).scenes![0]!;
    test(`${id}: every choice is reached and answered`, () => {
      for (const n of scene.nodes)
        for (const c of n.fork?.choices ?? []) {
          const w = talkAt(id, c.label);
          if (c.say) expect(said(w), c.label).toContain(c.say);
          const next = scene.nodes.find((x) => x.id === c.next)!;
          if (next.end) expect(w.mission.endReason, c.label).toBe(next.reason);
        }
    });
    test(`${id}: one who means to run does`, () => {
      const w = talkAt(id, 'nothing in particular', 'flee', 'warrant');
      expect(w.events.some((e) => e.type === 'flee')).toBe(true);
    });
  }
});
