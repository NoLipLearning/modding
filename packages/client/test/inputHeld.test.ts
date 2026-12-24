import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { DEFAULT_KEYS } from '../src/keys';
import { createInput, type WheelHooks } from '../src/input';

/** A page with nothing on it: enough of `window` and `document` for the input code. */
function fakePage() {
  const win = new EventTarget();
  const doc = Object.assign(new EventTarget(), { pointerLockElement: null, exitPointerLock() {} });
  vi.stubGlobal('window', win);
  vi.stubGlobal('document', doc);
  const canvas = Object.assign(new EventTarget(), { requestPointerLock: () => undefined });
  const wheel = {
    open: false,
    close() {},
    show() {},
    update() {},
    gear: { open: false, close() {} },
    quick: { scroll() {} },
  };
  const hooks = { wheel, world: () => null, smart: () => null, skip: () => false } as unknown as WheelHooks;
  const input = createInput(
    canvas as unknown as HTMLCanvasElement,
    () => 1,
    hooks,
    () => ({
      keys: DEFAULT_KEYS,
      invertY: false,
      aimToggle: false,
    }),
  );
  const key = (type: 'keydown' | 'keyup', code: string) =>
    win.dispatchEvent(Object.assign(new Event(type), { code, repeat: false }));
  return { input, key, win };
}

describe('keys held when the game stops listening', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['performance'] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('alt-tab with Space and W held: neither is still held afterwards', () => {
    const { input, key, win } = fakePage();
    input.begin(0);
    key('keydown', 'KeyW');
    key('keydown', 'Space');
    expect(input.build()).toMatchObject({ jump: true, move: { z: 1 } });
    win.dispatchEvent(new Event('blur'));
    const after = input.build();
    expect(after.jump).toBeUndefined();
    expect(after.move).toEqual({ x: 0, z: 0 });
  });
  it('the light key held as one call ends does not start the siren in the next', () => {
    const { input, key } = fakePage();
    input.begin(0);
    key('keydown', 'KeyL');
    input.end();
    key('keyup', 'KeyL');
    input.begin(0);
    vi.advanceTimersByTime(2000);
    input.tick(0.03);
    expect(input.build().siren).toBeUndefined();
  });
});
