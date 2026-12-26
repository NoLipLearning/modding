import { ACT_ROLES, addOfficer, createWorld, emptyInput, stepAll } from '@ci/sim';
import { describe, expect, test } from 'vitest';
import { CATALOG } from '../src/content';
import { actLines, actSleeve, sendScene, type ActedFilm } from '../src/ui/actScene';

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

describe('sending the film of a scene', () => {
  const clip = (seconds: number) => ({ blob: new Blob(['x']), seconds, ext: 'mp4', type: 'video/mp4' });
  const acted = (...seconds: number[]): ActedFilm => ({
    film: Promise.resolve(seconds.map(clip)),
    spot: 'Bank',
    role: 'A drunk',
    sent: new Map(),
  });
  test('a film that did not arrive says so, and no words go without it', async () => {
    const said: string[] = [];
    const r = await sendScene(acted(90), 'hi', {
      film: async () => null,
      words: async (f) => (said.push(f), { ok: true }),
    });
    expect(r).toMatchObject({ ok: false, message: expect.stringContaining('could not be sent') });
    expect(said).toEqual([]);
  });
  test('trying again sends only what is still missing, never the same film twice', async () => {
    const a = acted(90, 40);
    const films: number[] = [];
    const words: string[] = [];
    // First the second part fails, then the words, then all is well.
    const answers = ['one', null, 'two'];
    const d = {
      film: async (c: { seconds: number }) => (films.push(c.seconds), answers.shift() ?? null),
      words: async (f: string) =>
        words.push(f) < 2 ? { ok: false as const, reason: 'No server.' } : { ok: true as const },
    };
    expect((await sendScene(a, 'hi', d)).ok).toBe(false);
    const second = await sendScene(a, 'hi', d);
    expect(second).toEqual({
      ok: false,
      message: 'The film arrived, your words did not. No server. Press Send it again.',
    });
    expect((await sendScene(a, 'hi', d)).ok).toBe(true);
    expect(films).toEqual([90, 40, 40]);
    expect(words[1]).toBe('130 s, Sentry feedback one, two');
  });
  test('no film at all', async () => {
    const d = { film: async () => 'x', words: async () => ({ ok: true as const }) };
    expect((await sendScene(acted(), 'hi', d)).ok).toBe(false);
    expect((await sendScene(null, 'hi', d)).ok).toBe(false);
  });
});
