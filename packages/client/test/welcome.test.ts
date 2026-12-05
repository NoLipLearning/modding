import { describe, expect, it } from 'vitest';
import { browserWarnings, stampText, WHATS_NEW, whatsNewFor } from '../src/ui/welcome';

describe('getting in (B4)', () => {
  it('stamps the build when there is one', () => {
    expect(stampText('abc1234 2026-12-05')).toBe('Beta · build abc1234 · Fictional agency');
    expect(stampText('dev')).toBe('Beta · Fictional agency');
  });
  it("shows what's new only to returning players who haven't seen it", () => {
    const top = WHATS_NEW[0]!;
    expect(whatsNewFor(null, true)).toBe(top);
    expect(whatsNewFor('old', true)).toBe(top);
    expect(whatsNewFor(top.id, true)).toBeNull();
    expect(whatsNewFor(null, false)).toBeNull();
  });
  it('warns plainly about what the browser lacks', () => {
    expect(browserWarnings({ webgl2: true, recorder: true, mic: true })).toEqual([]);
    const w = browserWarnings({ webgl2: false, recorder: false, mic: false });
    expect(w).toHaveLength(3);
    expect(w[0]).toMatch(/WebGL 2/);
  });
});
