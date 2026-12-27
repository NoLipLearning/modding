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
  return { input, key, win, doc, canvas };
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

describe('the click on Play', () => {
  beforeEach(() => vi.useFakeTimers({ toFake: ['performance'] }));
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  it('a mouse moved while a slow computer builds the shift does not turn the view; later moves do', () => {
    const { input, win } = fakePage();
    const move = (movementX: number, movementY: number) =>
      win.dispatchEvent(Object.assign(new Event('mousemove'), { movementX, movementY }));
    input.begin(1);
    // Four seconds without a picture, then the moves made meanwhile all arrive at once.
    vi.advanceTimersByTime(4000);
    move(-342, -233);
    input.tick(4);
    move(-342, -233);
    expect(input.build()).toMatchObject({ yaw: 1, pitch: 0 });
    // The mouse was never caught (an embedded page): it aims freely soon after.
    for (let i = 0; i < 10; i++) input.tick(0.05);
    move(-10, 0);
    expect(input.build().yaw).toBeCloseTo(1.022);
  });
  it('the jump of the mouse to the middle of the screen as the browser catches it does not turn the view', () => {
    const { input, win, doc, canvas } = fakePage();
    const move = (movementX: number, movementY: number) =>
      win.dispatchEvent(Object.assign(new Event('mousemove'), { movementX, movementY }));
    const caught = () => {
      Object.assign(doc, { pointerLockElement: canvas });
      doc.dispatchEvent(new Event('pointerlockchange'));
    };
    input.begin(1);
    // From the Play button to the middle of the picture, told only once the mouse is caught.
    caught();
    move(297, 127);
    expect(input.build()).toMatchObject({ yaw: 1, pitch: 0 });
    // The same from a browser that takes its time.
    Object.assign(doc, { pointerLockElement: null });
    input.begin(1);
    for (let i = 0; i < 20; i++) input.tick(0.05);
    caught();
    move(297, 127);
    expect(input.build()).toMatchObject({ yaw: 1, pitch: 0 });
    // A moment later the mouse is the player's.
    for (let i = 0; i < 10; i++) input.tick(1 / 60);
    move(-10, 0);
    expect(input.build().yaw).toBeCloseTo(1.022);
  });
});
