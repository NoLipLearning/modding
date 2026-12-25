import { describe, expect, it } from 'vitest';
import { menuScale } from '../src/ui/uiScale';

const auto = { textAuto: true, textScale: 1 } as const;
const own = (textScale: 1 | 1.25 | 1.5) => ({ textAuto: false, textScale });

describe('menu size', () => {
  it('goes by the screen', () => {
    expect(menuScale(auto, 1280, 720)).toBe(1);
    expect(menuScale(auto, 1920, 1080)).toBe(1);
    expect(menuScale(auto, 2560, 1440)).toBe(1.25);
    expect(menuScale(auto, 3840, 2160)).toBe(1.5);
  });
  it("the player's own pick wins", () => {
    expect(menuScale(own(1), 3840, 2160)).toBe(1);
    expect(menuScale(own(1.5), 1920, 1080)).toBe(1.5);
  });
  it('never grows past what the window has room for', () => {
    expect(menuScale(own(1.5), 1280, 720)).toBeLessThan(1.1);
    expect(menuScale(own(1.5), 800, 500)).toBe(1);
    expect(menuScale(auto, 1000, 1900)).toBe(1);
  });
});
