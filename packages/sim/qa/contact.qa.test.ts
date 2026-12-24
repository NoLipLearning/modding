import { describe, expect, it } from 'vitest';
import { talkAt } from './talkAt';

/**
 * "Get Glenn to talk to you" was ticked off the moment the officer spoke to his sister on the lawn, and
 * "Talk to the guest" when he called a room clear. The job is done when he has spoken to that person.
 */
describe('the talk-to-him objective waits for him', () => {
  it.each([
    ['hedge-feud', 'contact', 'door'],
    ['motel-noise', 'contact', 'door'],
    ['noise-complaint', 'contact', 'party'],
    ['barricaded-man', 'contact', 'door'],
    ['person-in-crisis', 'talk', 'pond'],
    ['checkout-time', 'contact', 'bathroom'],
  ])('%s', (id, objective, scene) => {
    let began = Infinity;
    const w = talkAt(
      id,
      (open, now) => {
        const on = now.incident.scenes![now.scene!.on]!.id;
        if (on === scene) began = Math.min(began, now.t);
        return open[0]!.id;
      },
      'comply',
      'clean',
      '',
      { seed: 5, briefed: true },
      true,
    );
    const done = w.events.find((e) => e.type === 'objective' && e.id === objective && e.status === 'done');
    expect(done, 'it is ticked off in the end').toBeDefined();
    // The scene's own first words come a little before its first choice.
    expect(done!.t).toBeGreaterThan(began - 12);
    const said = w.events.filter((e) => e.type === 'speak' && e.who === 'officer' && e.t <= done!.t).at(-1);
    expect(said).toMatchObject({ to: 'driver' });
  });
});
