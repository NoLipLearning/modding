import { readFileSync } from 'node:fs';
import { IncidentSchema, LevelSchema } from '@ci/shared';
import { describe, expect, test } from 'vitest';
import { createWorld, emptyInput, step, useHint, type World } from '../src';

/** Sergeant Biscuit after a runner (Eric's K9 plan, step 2): sent with F, gets him by the pants, holds him for the cuffs. */
const json = (dir: string, id: string): unknown =>
  JSON.parse(readFileSync(new URL(`../../../content/${dir}/${id}.json`, import.meta.url), 'utf8'));
const level = LevelSchema.parse(json('levels', 'route9'));
const incident = IncidentSchema.parse(json('incidents', 'traffic-stop'));
/** A stop with the dog there and the driver just off and running. */
function running(seed: number, k9 = true): World {
  const w = createWorld(level, incident, { seed, driverMode: 'flee', twists: 'none', k9 });
  for (let i = 0; i < 30 * 12; i++) step(w, emptyInput(w));
  const d = w.driver;
  d.pos = { x: -2, y: 0, z: 14 };
  d.fledOnce = true;
  d.state = 'flee';
  d.t = 0;
  return w;
}
const did = (w: World, r: string) => w.events.filter((e) => e.type === 'k9' && e.result === r).length;

describe('the K9 after a runner', () => {
  test('sent with F, he has him by the pants in seconds, and the man stays down for the cuffs', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const w = running(seed);
      expect(useHint(w), `seed ${seed}`).toBe('F  Send Sergeant Biscuit');
      step(w, { ...emptyInput(w), interact: true });
      expect(did(w, 'sent')).toBe(1);
      let far = 0;
      for (let i = 0; i < 30 * 12 && !did(w, 'grab'); i++) {
        const was = { ...w.k9!.dog.pos };
        step(w, emptyInput(w));
        far = Math.max(far, Math.hypot(w.k9!.dog.pos.x - was.x, w.k9!.dog.pos.z - was.z));
      }
      expect(did(w, 'grab'), `seed ${seed}`).toBe(1);
      expect(far).toBeLessThan(0.4);
      expect(w.driver.pantsDown).toBe(true);
      for (let i = 0; i < 30 * 8; i++) step(w, emptyInput(w));
      expect(w.driver.state).toBe('prone');
      expect(w.driver.escaped).toBe(false);
      const o = w.officer;
      for (let i = 0; i < 30 * 5 && w.driver.state !== 'cuffed'; i++) {
        o.pos.x = w.driver.pos.x + 0.6;
        o.pos.z = w.driver.pos.z;
        step(w, { ...emptyInput(w), interact: true });
      }
      expect(w.driver.state, `seed ${seed}`).toBe('cuffed');
      step(w, emptyInput(w));
      expect(w.k9!.chase).toBeUndefined();
    }
  });

  test('if nobody sends him, his handler does', () => {
    const w = running(3);
    for (let i = 0; i < 30 * 5; i++) step(w, emptyInput(w));
    expect(did(w, 'sent')).toBe(1);
  });

  test('never sent at a gun or a knife, and no dog means no offer', () => {
    for (const armed of ['gunOut', 'knifeOut'] as const) {
      const w = running(4);
      w.driver[armed] = true;
      expect(useHint(w)).not.toBe('F  Send Sergeant Biscuit');
    }
    const w = createWorld(level, incident, { seed: 4, driverMode: 'flee', twists: 'none', k9: false });
    step(w, emptyInput(w));
    w.driver.state = 'flee';
    expect(useHint(w)).not.toBe('F  Send Sergeant Biscuit');
  });
});
