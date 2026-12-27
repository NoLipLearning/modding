import { describe, expect, it } from 'vitest';
import {
  addOfficer,
  createWorld,
  emptyInput,
  sceneChoices,
  stepAll,
  type PlayerInput,
  type World,
} from '../src/index';
import { placeOf } from '../src/stage';
import { shooterOf, shooterTick } from '../src/driver/shootout';
import { CATALOG } from './content';

/** The armed robbery for a crew (Dec 26): the window, the clerk, his phone, and Ray, who comes back with tacos. */
const CALL = CATALOG.incidents.find((i) => i.id === 'robbery-in-progress')!;
const has = (w: World, f: string) => w.mission.flags.includes(f);
const heard = (w: World, bit: string) => w.events.some((e) => e.type === 'speak' && e.text.includes(bit));

type Extra = (w: World, inputs: PlayerInput[]) => void;
function robbery(crew: number, seed = 3) {
  const w = createWorld(CATALOG.levels.neighborhood!, CALL, { seed, driverMode: 'comply' });
  for (let i = 1; i < crew; i++) addOfficer(w, `Officer ${i + 1}`);
  for (const o of w.officers) o.hp = 1e6;
  return w;
}
function play(w: World, secs: number, till: (w: World) => boolean, extra: Extra): World {
  for (let n = 0; n < secs * 30 && !till(w) && !w.mission.ended; n++) {
    const inputs = w.officers.map((_, i) => emptyInput(w, i));
    extra(w, inputs);
    stepAll(w, inputs);
  }
  return w;
}
const stand = (w: World, i: number, at: { x: number; z: number }, dx: number, dz: number) => {
  w.officers[i]!.pos = { x: at.x + dx, y: 0, z: at.z + dz };
};
/** Officer `i` answers with the first of `wants` on offer, or else the first there is. */
const answer = (w: World, inputs: PlayerInput[], i: number, wants: string[] = []) => {
  if (Math.round(w.t * 30) % 20) return;
  const open = sceneChoices({ ...w, officer: w.officers[i]! }).filter((c) => !c.choice.use);
  const pick = wants.map((x) => open.find((c) => c.choice.label === x)).find(Boolean) ?? open[0];
  if (pick) inputs[i]!.ask = pick.id;
};
const TEXTS = ['Your phone keeps buzzing', 'Should I answer him?'];

describe('the armed robbery, for a crew and alone', () => {
  it.each([1, 2])('%i: she comes out from under the counter', (crew) => {
    const w = robbery(crew);
    const by = crew - 1;
    play(
      w,
      60,
      (x) => x.events.some((e) => e.type === 'civilianLeft' && e.id === 'clerk'),
      (x, inputs) => {
        const c = x.civilians.find((p) => p.id === 'clerk')!;
        if (!has(x, 'clerkGo')) stand(x, by, c.pos, 0.9, 0.5);
        answer(x, inputs, by, ['How many are there?', 'They took the register']);
      },
    );
    expect(heard(w, 'He gets the blue slush')).toBe(true);
    expect(heard(w, "If anybody calls, I'm on break.")).toBe(true);
    expect(w.events.some((e) => e.type === 'civilianLeft' && e.id === 'clerk')).toBe(true);
  });

  it('somebody at the window is waved at', () => {
    const w = robbery(2);
    play(
      w,
      40,
      (x) => heard(x, 'I already did.'),
      (x) => stand(x, 1, placeOf(x, 'slush')!, -0.5, 0),
    );
    expect(heard(w, "They're waving.")).toBe(true);
    expect(heard(w, 'I already did.')).toBe(true);
  });

  it.each([1, 2, 4])('%i: Ray is texted, and he comes back with tacos', (crew) => {
    const w = robbery(crew);
    w.driver.state = 'cuffed';
    w.driver.pos = { x: w.site!.points!.storeExit!.x - 1, y: 0, z: w.site!.points!.storeExit!.z };
    w.mission.flags.push('phoneFound');
    w.events.push({ t: w.t, type: 'shot', by: 'driver' } as never);
    play(
      w,
      110,
      (x) => heard(x, 'I got mild.'),
      (x, inputs) => {
        const ray = x.civilians.find((p) => p.id === 'ray')!;
        const all = x.officers.map((_, i) => i);
        if (!has(x, 'grabRay')) {
          all.forEach((i) => stand(x, i, x.driver.pos, 1.2, i * 0.8 - 1));
          return answer(x, inputs, 0, TEXTS);
        }
        if (has(x, 'rayCaught')) return;
        all.forEach((i) => {
          stand(x, i, ray.pos, i % 2 ? 1 : -1, i > 1 ? 0.8 : -0.4);
          inputs[i]!.interact = Math.round(x.t * 30) % 30 === i * 7;
        });
      },
    );
    expect(heard(w, 'Okay, who had the number four?')).toBe(true);
    expect(heard(w, 'How many of you are there?')).toBe(crew > 2);
    expect(heard(w, 'Did you get hot sauce?')).toBe(true);
    expect(has(w, 'rayCaught')).toBe(true);
  });

  it('officers on two sides of a gunman shake him; two standing together do not', () => {
    const lost = (apart: boolean) => {
      const w = robbery(2);
      const d = w.driver;
      d.state = 'armed';
      d.gunOut = true;
      d.pos = { x: 20, y: 0, z: -10 };
      w.officer = w.officers[0]!;
      stand(w, 0, d.pos, -6, 0);
      stand(w, 1, d.pos, apart ? 0 : -6, apart ? -6 : 1);
      const before = shooterOf(w, d).nerve;
      shooterTick(w, 0, () => {});
      return before - d.shooter!.nerve;
    };
    expect(lost(false)).toBe(0);
    expect(lost(true)).toBeGreaterThan(20);
  });
});
