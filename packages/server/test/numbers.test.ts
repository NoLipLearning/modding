import { describe, expect, test } from 'vitest';
import { numbersPage } from '../src/numbers';
import type { Totals } from '../src/stats';

// A made-up test wave: three friends over two days.
const wave: Totals = {
  days: {
    '2026-12-01': { players: ['old'], counts: { session: 9 }, fun: { sum: 0, n: 0 } },
    '2026-12-06': {
      players: ['a1', 'b2'],
      counts: {
        session: 4,
        'start:ride': 2,
        'start:shift': 3,
        'shiftDone:1': 2,
        'shiftDone:3': 1,
        'callDone:A': 5,
        'callDone:F': 1,
        'quit:menu': 1,
        'quit:call': 3,
        'laugh:yes': 3,
        'laugh:no': 1,
        'again:yes': 1,
        'again:maybe': 1,
        fun: 2,
      },
      fun: { sum: 15, n: 2 },
    },
    '2026-12-07': { players: ['b2', 'c3'], counts: { session: 2, 'start:daily': 1 }, fun: { sum: 0, n: 0 } },
  },
};

describe("Eric's numbers page (B7)", () => {
  test("shows a test wave's numbers correctly", () => {
    const html = numbersPage(
      wave,
      [{ number: 42, title: '[bug] <b>door</b> stuck', url: 'https://x/42' }],
      '2026-12-06',
    );
    const stat = (label: string) => new RegExp(`<b>([^<]*)</b><span>${label}</span>`).exec(html)?.[1];
    expect(stat('players')).toBe('3');
    expect(stat('games opened')).toBe('6');
    expect(stat('shifts started')).toBe('4');
    expect(stat('shifts finished')).toBe('3');
    expect(stat('reached a 3rd shift')).toBe('1');
    expect(stat('calls finished')).toBe('6');
    expect(stat('average fun \\(1 to 10\\)')).toBe('7.5');
    // The biggest quit point comes first.
    expect(html.indexOf('In the middle of a call')).toBeLessThan(html.indexOf('On the menu'));
    expect(html).toContain('Yes (75%)');
    expect(html).toContain('Maybe (50%)');
    // Player text is shown as text, never as markup.
    expect(html).toContain('&lt;b&gt;door&lt;/b&gt;');
    expect(html).toContain('name="viewport"');
  });

  test('an empty server says so plainly', () => {
    const html = numbersPage({ days: {} }, null);
    expect(html).toContain('No numbers yet');
    expect(html).toContain('Bug reports are not set up');
  });
});
