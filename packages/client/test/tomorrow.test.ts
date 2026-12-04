import { describe, expect, test } from 'vitest';
import { CASE_INCIDENTS } from '../src/content';
import { tomorrowLines } from '../src/ui/tomorrow';

describe('the Tomorrow strip', () => {
  test("names the next rank, how far, what it opens, and tomorrow's Daily", () => {
    const [rank, daily] = tomorrowLines(50, CASE_INCIDENTS, Date.UTC(2026, 11, 4, 12));
    expect(rank).toMatch(/^Next rank: .+ in 30 XP/);
    expect(daily).toMatch(/^Tomorrow's Daily: .+\.$/);
  });
});
