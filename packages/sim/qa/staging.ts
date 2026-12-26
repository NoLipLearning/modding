import { describe, expect, test } from 'vitest';
import { dressSite, IncidentSchema, MOVES, siteLevel, stagePeople } from '@ci/shared';
import { CATALOG } from '../test/content';
import { findPath } from '../src/nav';
import { createWorld, emptyInput, runAct, stateHash, step } from '../src/index';
import { restore, snapshot } from '../src/snapshot';

/**
 * Calls dressed with their own pieces and moves (Dec 22, docs/staging.md). A dressed call must stay
 * playable: nobody starts inside a piece or walled in, whatever people are doing gives way to an
 * order or a shot, and both co-op players see the same scene.
 */
const neighborhood = CATALOG.levels['neighborhood']!;
/** Where a call is played: in town, or in a place of its own (the data center's roof). */
const levelOf = (kind: string, id: string) =>
  neighborhood.sites!.some((s) => s.kinds.includes(kind as never)) ? neighborhood : CATALOG.levels[id]!;
const staged = CATALOG.incidents.filter((i) => i.stage);
/** A call with every kind of stage thing in it, so this checks something whatever the calls use. */
const sample = IncidentSchema.parse({
  ...CATALOG.incidents.find((i) => i.id === 'bar-fight')!,
  id: 'staging-sample',
  // Its things to find lie among the pieces that are swapped out here.
  crew: undefined,
  stage: {
    pieces: [{ id: 'stool', kind: 'stoolDown', at: 'suspectStart', off: { x: 1 } }],
    people: {
      driver: { do: 'sit', h: 0.75, hold: 'glass' },
      otherMan: { do: 'sitFloor', arms: 'holdNose' },
      bartender: { arms: 'foldArms', to: 'driver', shy: true },
    },
  },
});
const calls = [sample, ...staged];

/** The dressed calls, part `part` of three, so the parts play side by side. */
export function stagedCalls(part: number): void {
  describe.each(calls.filter((_, n) => n % 3 === part).map((c) => [c.id, c] as const))('%s', (_, call) => {
    const town = levelOf(call.site.kind, call.level);
    const sites = (town.sites ?? []).filter((s) => s.kinds.includes(call.site.kind));

    test('everyone starts clear of walls and pieces, and can be reached', () => {
      expect(sites.length, 'a place to play it').toBeGreaterThan(0);
      for (const s of sites) {
        const site = dressSite(town, s, call)!;
        const level = siteLevel(town, site);
        const starts = [
          call.roles.driver.onFoot ? call.roles.driver.seat : undefined,
          ...(call.roles.extras ?? []).map((e) => e.start),
          ...(call.civilians ?? []).map((c) => c.start),
        ];
        const from = site.points!['playerStart'] ?? level.points['playerStart']!;
        for (const k of starts) {
          const p = k && (site.points![k] ?? level.points[k]);
          if (!p) continue;
          const box = level.solids.find((b) => p.x > b.minX && p.x < b.maxX && p.z > b.minZ && p.z < b.maxZ);
          expect(box, `${k} at ${s.id}`).toBeUndefined();
          const free = { ...level, doors: [] };
          expect(findPath(free, from, p), `${k} at ${s.id}`).not.toBeNull();
        }
      }
    });

    test('stays in sync with a player who joins, orders and shots end what they were doing', () => {
      const w = createWorld(town, call, { seed: 5, driverMode: 'comply' });
      for (const who of stagePeople(call)) runAct(w, { who, do: 'walk', to: 'officer', stop: 2 });
      for (let i = 0; i < 60; i++) step(w, emptyInput(w));
      const copy = restore(town, call, snapshot(w));
      for (let i = 0; i < 30 * 20; i++) {
        const input = emptyInput(w);
        if (i === 200) input.fire = true;
        if (i % 90 === 30) input.command = 'hands';
        step(w, input);
        step(copy, input);
      }
      expect(stateHash(copy)).toBe(stateHash(w));
      for (const c of w.civilians) if (c.scared) expect(c.stage?.busy ?? false, c.id).toBe(false);
      // Somebody found sitting on the floor stays sitting until he is hit (homeCalls.qa.test.ts).
      if (w.driver.state !== 'standing' && !call.roles.driver.startsDown)
        expect(w.driver.stage?.busy ?? false).toBe(false);
    });
  });
}

export function stagedMoves(): void {
  describe('whole-body moves and faces the script asks for', () => {
    const start = () => createWorld(neighborhood, sample, { seed: 5, driverMode: 'comply' });
    const run = (w: ReturnType<typeof start>, secs: number) => {
      for (let i = 0; i < secs * 30; i++) step(w, emptyInput(w));
    };

    test('every move plays standing, face down and in cuffs, the same for a player who joins midway', () => {
      for (const state of ['standing', 'prone', 'cuffed'] as const) {
        const w = start();
        run(w, 1);
        w.driver.state = state;
        for (const name of MOVES) {
          runAct(w, { who: 'driver', do: name, face: 'yelling' });
          run(w, 0.5);
          const at = `${name} while ${state}`;
          expect(w.driver.stage?.move?.name, at).toBe(name);
          expect(w.driver.pose.every(Number.isFinite), at).toBe(true);
          const copy = restore(neighborhood, sample, snapshot(w));
          run(w, 0.2);
          run(copy, 0.2);
          expect(stateHash(copy), at).toBe(stateHash(w));
        }
      }
    });

    test('a face stays on until the next one, and a new state ends the move but not the face', () => {
      const w = start();
      run(w, 1);
      runAct(w, { who: 'driver', do: 'elbow', face: 'defiant' });
      run(w, 20);
      const shown = () => w.frames.at(-1)!.driver.expression;
      expect(shown()?.name).toBe('defiant');
      runAct(w, { who: 'driver', do: 'foldArms' });
      expect(w.driver.stage?.move).toBeUndefined();
      runAct(w, { who: 'driver', face: 'smug' });
      run(w, 0.2);
      expect(shown()).toMatchObject({ name: 'smug', previous: { name: 'defiant' } });
      runAct(w, { who: 'driver', face: null });
      run(w, 2);
      expect(shown()?.held).toBeUndefined();
    });
  });
}
