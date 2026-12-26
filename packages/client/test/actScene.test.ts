import { ACT_ROLES, addOfficer, createWorld, emptyInput, stepAll } from '@ci/sim';
import { describe, expect, test } from 'vitest';
import { CATALOG } from '../src/content';
import { actLines, actSleeve } from '../src/ui/actScene';

const world = () => {
  const inc = CATALOG.incidents.find((i) => i.id === 'traffic-stop')!;
  const w = createWorld(CATALOG.levels.neighborhood!, inc, {
    seed: 1,
    driverMode: 'comply',
    patrol: true,
    act: { spot: 'bank', role: 'drunk' },
  });
  w.officers[0]!.name = 'Ana';
  addOfficer(w, 'Bo');
  return w;
};
const press = (w: ReturnType<typeof world>, who: number) =>
  stepAll(
    w,
    w.officers.map((_o, i) => ({ ...emptyInput(w, i), interact: i === who })),
  );

describe('acting out a scene: what the screen says', () => {
  test('it says who is who, and that it films, before anybody agrees', () => {
    const w = world();
    const l = actLines(w, 0, 'F', false)!;
    expect(l.head).toBe('Press F to start the scene');
    expect(l.text).toContain('You are the officer. Bo is a drunk.');
    expect(l.text).toContain("everybody's voice are recorded");
    expect(actLines(w, 1, 'F', false)!.text).toContain('You are a drunk. Ana is the officer.');
    expect(actLines(w, 1, 'F', true)!.text).toContain('Your microphone is off');
  });
  test('then it waits for the other one, then the clock runs', () => {
    const w = world();
    press(w, 0);
    expect(actLines(w, 0, 'F', false)!.text).toContain('1 of 2 said yes');
    press(w, 1);
    expect(actLines(w, 0, 'F', false)).toMatchObject({ head: 'FILMING 3:00', rolling: true });
  });
  test('nothing on any other call', () => {
    expect(actLines(null, 0, 'F', false)).toBeNull();
  });
});

test('whoever plays somebody else sees that person’s sleeves: a robe has them, a tank top does not', () => {
  const look = (id: string) => ACT_ROLES.find((r) => r.id === id)!.look;
  expect(actSleeve(look('drunk'))).toBe(look('drunk').skin);
  expect(actSleeve(look('neighbor'))).toBe(look('neighbor').top);
});
