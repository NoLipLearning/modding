import { describe, expect, test } from 'vitest';
import { IncidentSchema, loadLevel } from '@ci/shared';
import { createWorld, emptyInput, step } from '@ci/sim';
import levelJson from '../../../content/levels/route9.json';
import incidentJson from '../../../content/incidents/traffic-stop.json';
import { createHints, hintsNow, HINT_USES, isDark, type HintId, type HintStore } from '../src/hud/hints';
import { fillKeys } from '../src/hud/tutorial';
import { resolveKeys } from '../src/keys';
import { emptySave, hintUses, parseSave, rideAlongDone, withTutorial } from '../src/saves';

const level = loadLevel(levelJson);
const incident = IncidentSchema.parse(incidentJson);
const world = () => createWorld(level, incident, { seed: 3, driverMode: 'comply', twists: 'none' });
const run = (w: ReturnType<typeof world>, n: number) => {
  for (let i = 0; i < n; i++) step(w, emptyInput(w));
};
const keys = resolveKeys({});

function store(on = true) {
  const uses = new Map<HintId, number>();
  const s: HintStore = {
    enabled: () => on,
    uses: (id) => uses.get(id) ?? 0,
    use: (id) => uses.set(id, (uses.get(id) ?? 0) + 1),
  };
  return { s, uses };
}

describe('key hints', () => {
  test('the night call is dark, a noon one is not', () => {
    expect(isDark(world())).toBe(true);
    const w = world();
    w.incident = { ...w.incident, clock: '12:00:00' };
    expect(isDark(w)).toBe(false);
  });

  test('offers the flashlight only when it is off and dark', () => {
    const w = world();
    run(w, 120);
    expect(hintsNow(w, false)).not.toContain('light');
    w.officer.fl = false;
    expect(hintsNow(w, false)).toContain('light');
  });

  test('does not offer to talk to a driver who is dead at the wheel', () => {
    const w = world();
    run(w, 5);
    const d = w.driver;
    const o = w.officer;
    o.pos = { ...d.pos, x: d.pos.x + 1.5 };
    o.yaw = Math.PI / 2;
    expect(hintsNow(w, false)).toContain('talk');
    d.hp = 0;
    expect(hintsNow(w, false)).not.toContain('talk');
  });

  test('offers reload only with an empty weapon and a spare mag', () => {
    const w = world();
    run(w, 5);
    w.officer.weapon = 1;
    w.officer.ammo = 0;
    expect(hintsNow(w, false)).toContain('reload');
    w.officer.mags = 0;
    expect(hintsNow(w, false)).not.toContain('reload');
  });

  test('the new hints show only when they apply', () => {
    const w = world();
    run(w, 300);
    expect(hintsNow(w, false)).not.toContain('crouch');
    w.events.push({ t: w.t, type: 'shot', by: 'driver' } as never);
    expect(hintsNow(w, false)).toContain('crouch');
    w.officer.crouch = true;
    expect(hintsNow(w, false)).not.toContain('crouch');
    w.driver.state = 'flee';
    w.driver.pos = { x: w.officer.pos.x + 10, y: 0, z: w.officer.pos.z };
    expect(hintsNow(w, false)).toContain('sprint');
    // Cuffed and close: pat down first, then Code 4.
    w.driver.state = 'cuffed';
    w.driver.pos = { x: w.officer.pos.x + 1, y: 0, z: w.officer.pos.z };
    expect(hintsNow(w, false)).toContain('search');
    expect(hintsNow(w, false)).not.toContain('codeFour');
    w.events.push({ t: w.t, type: 'search', found: null } as never);
    expect(hintsNow(w, false)).not.toContain('search');
    expect(hintsNow(w, false)).toContain('codeFour');
  });

  test('shows after it has held a moment, with the real key, and not when switched off or busy', () => {
    const w = world();
    run(w, 120);
    w.officer.fl = false;
    const { s } = store();
    const h = createHints(s);
    const ctx = { keys: { ...keys, light: 'KeyK' }, notesOpen: false, busy: false };
    expect(h.update(w, 0.2, ctx)).toBeNull();
    expect(h.update(w, 0.9, ctx)).toMatchObject({ id: 'light', key: 'K' });
    expect(h.update(w, 0.1, { ...ctx, busy: true })).toBeNull();
    const off = createHints(store(false).s);
    expect(off.update(w, 2, ctx)).toBeNull();
  });

  test('retires after the action has been used a few times', () => {
    const w = world();
    run(w, 120);
    const { s, uses } = store();
    const h = createHints(s);
    const ctx = { keys, notesOpen: false, busy: false };
    w.officer.fl = false;
    h.update(w, 1, ctx);
    for (let i = 0; i < HINT_USES; i++) {
      w.officer.fl = true; // the player turns it on...
      h.update(w, 0.1, ctx);
      w.officer.fl = false; // ...and off again
      h.update(w, 0.1, ctx);
    }
    expect(uses.get('light')).toBe(HINT_USES);
    expect(h.update(w, 2, ctx)?.id).not.toBe('light');
  });

  test('each hint shows for a few seconds per call, then keeps quiet', () => {
    const w = world();
    run(w, 120);
    w.officer.fl = false;
    const h = createHints(store().s);
    const ctx = { keys, notesOpen: false, busy: false };
    let shown = 0;
    for (let i = 0; i < 400; i++) if (h.update(w, 0.1, ctx)?.id === 'light') shown += 0.1;
    expect(shown).toBeGreaterThan(5);
    expect(shown).toBeLessThan(14);
  });
});

describe('tutorial text and save', () => {
  test('{key} words become the player keys', () => {
    expect(fillKeys('Press {light}, {notes}, {use}. Move {move}.', keys)).toBe('Press L, J, F. Move WASD.');
    const own = resolveKeys({ light: 'KeyK', forward: 'ArrowUp' });
    expect(fillKeys('{light} {move} {nope}', { ...own, forward: 'KeyZ' })).toBe('K ZASD {nope}');
  });

  test('hint counts and ride-along progress live in the save', () => {
    let s = emptySave();
    expect(rideAlongDone(s)).toBe(false);
    expect(hintUses(s, 'talk')).toBe(0);
    s = withTutorial(withTutorial(s, 'hint.talk', 2), 'rideAlong', true);
    const back = parseSave(JSON.parse(JSON.stringify(s)));
    expect(rideAlongDone(back)).toBe(true);
    expect(hintUses(back, 'talk')).toBe(2);
  });
});
