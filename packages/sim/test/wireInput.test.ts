import { describe, expect, test } from 'vitest';
import { InputQueue, WireInputSchema, toWire, type PlayerInput } from '../src/index';

/** Every key a player can press, all at once: whatever `toWire` writes, the server must accept. */
const everything: PlayerInput = {
  move: { x: 1, z: -1 },
  yaw: 1.5,
  pitch: -0.2,
  sprint: true,
  crouchToggle: true,
  aim: true,
  fire: true,
  weapon: 2,
  reload: true,
  flashlightToggle: true,
  command: 'hands',
  ask: 'accuse',
  firm: true,
  interact: true,
  aid: true,
  clear: true,
  lean: 1,
  peek: true,
  kick: true,
  answer: true,
  siren: true,
  carRadio: true,
  trunkGun: 'shotgun',
  bandage: true,
  shove: true,
  jump: true,
};

describe('co-op wire input', () => {
  test('every key toWire can write passes the server schema (a rejected input loses that tick)', () => {
    const wire = toWire(everything);
    const parsed = WireInputSchema.safeParse(wire);
    expect(parsed.success, JSON.stringify(parsed.success ? '' : parsed.error.issues)).toBe(true);
    expect(wire).toMatchObject({ fm: 1, crd: 1, sv: 1, jp: 1, bd: 1 });
  });

  test('held keys (bandage, shove) carry across a gap; presses (jump, radio, firm) do not repeat', () => {
    const q = new InputQueue();
    q.push(toWire(everything));
    q.take();
    const gap = q.take();
    expect(gap.bd).toBe(1);
    expect(gap.sv).toBe(1);
    expect(gap.jp).toBeUndefined();
    expect(gap.crd).toBeUndefined();
    expect(gap.fm).toBeUndefined();
  });

  test('a squashed backlog keeps the jump, the radio, a firm order and a trunk gun', () => {
    const q = new InputQueue();
    q.push({ y: 0, p: 0, jp: 1, crd: 1, fm: 1, tg: 'rifle', cmd: 'hands' });
    for (let i = 0; i < InputQueue.MAX; i++) q.push({ y: 0, p: 0 });
    const first = q.take();
    expect(first).toMatchObject({ jp: 1, crd: 1, fm: 1, tg: 'rifle', cmd: 'hands' });
  });
});
