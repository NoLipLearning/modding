import { afterEach, expect, test } from 'vitest';
import { actorKey, lineKey, suspectSlot, voiceCast } from '@ci/shared';
import type { World } from '../src/index';
import { lineSeconds } from '../src/dialogue/floor';
import { reactSeconds } from '../src/dialogue/beats';

/**
 * ChatGPT's bug list (Dec 19): a suspect with their own voice actor had reaction lines timed by the
 * generic recording, so a longer take was cut short by the next line.
 */
const TEXT = 'Oh come ON.';
afterEach(() => {
  for (const k of Object.keys(voiceCast.slots)) delete voiceCast.slots[k];
  for (const k of Object.keys(voiceCast.seconds)) delete voiceCast.seconds[k];
});

test("a cast suspect's reaction is timed by their own take", () => {
  const w = { incident: { id: 'bar-fight' } } as World;
  const generic = lineSeconds(TEXT, 'driver');
  const slot = suspectSlot(w.incident.id);
  voiceCast.slots[slot] = 'test-actor';
  voiceCast.seconds[actorKey(slot, 'driver', lineKey(TEXT))!] = generic + 2.5;
  expect(reactSeconds(w, { who: 'driver', text: TEXT })).toBeCloseTo(generic + 2.5);
  expect(reactSeconds(w, { who: 'officer', text: TEXT })).toBeCloseTo(lineSeconds(TEXT, 'officer'));
});

test("a traffic-stop driver's reaction is timed by his own type's take", () => {
  const w = { incident: { id: 'traffic-stop' }, driver: { personality: { id: 'stoner' } } } as World;
  const generic = lineSeconds(TEXT, 'driver');
  const slot = suspectSlot('traffic-stop', 0, 'stoner');
  voiceCast.slots[slot] = 'p-stoner';
  voiceCast.seconds[actorKey(slot, 'driver', lineKey(TEXT))!] = generic + 2;
  expect(reactSeconds(w, { who: 'driver', text: TEXT })).toBeCloseTo(generic + 2);
});
