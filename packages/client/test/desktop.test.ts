import { afterEach, describe, expect, test, vi } from 'vitest';
import { bindQuit, desktop } from '../src/desktop';

/** Just enough of a button for bindQuit. */
function fakeButton() {
  const on: Record<string, () => void> = {};
  return {
    hidden: true,
    addEventListener: (type: string, fn: () => void) => (on[type] = fn),
    click: () => on.click?.(),
  };
}

afterEach(() => vi.unstubAllGlobals());

describe('desktop bridge (plan D2)', () => {
  test('in a browser there is no bridge and Quit stays hidden', () => {
    vi.stubGlobal('window', {});
    const b = fakeButton();
    bindQuit(b as unknown as HTMLElement);
    expect(desktop()).toBeNull();
    expect(b.hidden).toBe(true);
  });

  test('inside the app Quit shows and closes the app', () => {
    const quit = vi.fn();
    // The game looks the bridge up on the global object (the same thing as `window` in the app).
    vi.stubGlobal('ciDesktop', { platform: 'win32', quit, setFullScreen() {} });
    const b = fakeButton();
    bindQuit(b as unknown as HTMLElement);
    expect(b.hidden).toBe(false);
    b.click();
    expect(quit).toHaveBeenCalledOnce();
  });
});
