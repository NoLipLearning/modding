import { describe, expect, test } from 'vitest';
import { createStats, issueStore, parseStats, STATS_TITLE } from '../src/stats';

/** A pretend GitHub that keeps issues in memory, like the real one keeps them between restarts. */
function fakeGitHub() {
  const issues = new Map<number, { title: string; body: string }>();
  return {
    issues,
    async findOpen(text: string) {
      for (const [n, i] of issues) if (i.title.includes(text)) return n;
      return null;
    },
    async createIssue(title: string, body: string) {
      const n = issues.size + 1;
      issues.set(n, { title, body });
      return n;
    },
    async readBody(n: number) {
      return issues.get(n)!.body;
    },
    async editBody(n: number, body: string) {
      issues.get(n)!.body = body;
    },
  };
}

describe('beta numbers (B1, B2)', () => {
  test('keeps only whitelisted events and fields, nothing personal', () => {
    const b = parseStats(
      JSON.stringify({
        id: 'abc123def456',
        name: 'Eric',
        events: [
          { type: 'session', email: 'x@y.z' },
          { type: 'callDone', grade: 'A', note: 'free text' },
          { type: 'quit', where: 'Main Street 12' },
          { type: 'fun', score: 8 },
          { type: 'fun', score: 99 },
          { type: 'hack' },
        ],
      }),
    )!;
    expect(b.events).toEqual([{ type: 'session' }, { type: 'callDone', v: 'A' }, { type: 'fun', v: 8 }]);
    expect(JSON.stringify(b)).not.toMatch(/Eric|x@y|free text|Main Street/);
    expect(parseStats('{"id":"no spaces allowed!","events":[]}')).toBeNull();
  });

  test('a test write survives a server restart', async () => {
    const gh = fakeGitHub();
    const now = () => Date.UTC(2026, 11, 6, 12);
    const a = createStats(issueStore(gh), now, () => undefined);
    await a.ready();
    a.add(
      parseStats(
        '{"id":"player0001","events":[{"type":"session"},{"type":"laugh","answer":"yes"},{"type":"fun","score":7}]}',
      )!,
    );
    a.add(parseStats('{"id":"player0002","events":[{"type":"session"}]}')!);
    await a.flush();
    expect([...gh.issues.values()][0]!.title).toBe(STATS_TITLE);
    // "Restart": a brand-new server reads the totals back from the issue.
    const b = createStats(issueStore(gh), now, () => undefined);
    await b.ready();
    const day = b.totals.days['2026-12-06']!;
    expect(day.players).toHaveLength(2);
    expect(day.counts).toMatchObject({ session: 2, 'laugh:yes': 1, fun: 1 });
    expect(day.fun).toEqual({ sum: 7, n: 1 });
    expect(day.players.join()).not.toContain('player0001');
    b.add(parseStats('{"id":"player0001","events":[{"type":"session"}]}')!);
    await b.flush();
    expect(gh.issues.size).toBe(1);
    const c = createStats(issueStore(gh), now, () => undefined);
    await c.ready();
    expect(c.totals.days['2026-12-06']!.counts.session).toBe(3);
    expect(c.totals.days['2026-12-06']!.players).toHaveLength(2);
  });

  test('with no GitHub set up it still counts, and saves nothing', async () => {
    const s = createStats(null);
    s.add(parseStats('{"id":"player0003","events":[{"type":"session"}]}')!);
    await s.flush();
    expect(Object.values(s.totals.days)[0]!.counts.session).toBe(1);
  });
});
