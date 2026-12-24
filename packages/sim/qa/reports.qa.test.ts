import { describe, expect, it } from 'vitest';
import { buildCatalog } from '@ci/shared';
import { contentFolder } from '../test/content';

/** Things Eric reported from inside the game, so they can't come back. */
const REAL = buildCatalog(contentFolder('levels'), contentFolder('real')).incidents;
type Step = Record<string, unknown>;

describe('reports from the game', () => {
  it('a call that skips ahead says to when, not that the officer switched the camera off (417)', () => {
    let jumps = 0;
    for (const call of REAL)
      for (const scene of call.scenes ?? [])
        for (const node of scene.nodes) {
          let off: Step | undefined;
          for (const step of node.steps as Step[]) {
            if (step.cam === 'off') off = step;
            else if (step.cam === 'on') off = undefined;
            else if ('place' in step && step.clock) {
              jumps++;
              expect(off?.later, `${call.id} ${scene.id}/${node.id}`).toMatch(/^\d+:\d\d [AP]M, ./);
            }
          }
        }
    expect(jumps).toBeGreaterThan(6);
  });

  it('the ticket is written where you can see it: the book is held out, signed, and he is left with it (413)', () => {
    const call = REAL.find((i) => i.id === 'real-ten-dollars-of-regular')!;
    const steps = call.scenes!.flatMap((s) => s.nodes.flatMap((n) => n.steps)) as Step[];
    const holds = steps.map((s) => (s.act as Step | undefined) ?? {});
    const signing = holds.findIndex((a) => a.arms === 'signing' && a.hold === 'ticketBook');
    const keeps = holds.findIndex((a) => a.hold === 'ticket');
    expect(signing).toBeGreaterThan(-1);
    expect(keeps).toBeGreaterThan(signing);
    expect(JSON.stringify(steps)).toContain('"hands":"ticket"');
  });
});
