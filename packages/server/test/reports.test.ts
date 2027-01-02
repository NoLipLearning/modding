import { afterAll, beforeAll, describe, expect, test } from 'vitest';
import { startServer, type GameServer } from '../src/index';
import {
  REPORTS_PER_WINDOW,
  crashSignature,
  createReporter,
  issueFor,
  parseReport,
  type GitHub,
} from '../src/reports';

function fakeGitHub() {
  const issues: { n: number; title: string; body: string; labels: string[] }[] = [];
  const comments: { issue: number; body: string }[] = [];
  const gh: GitHub = {
    async createIssue(title, body, labels) {
      issues.push({ n: issues.length + 1, title, body, labels });
      return issues.length;
    },
    async comment(issue, body) {
      comments.push({ issue, body });
    },
    async findOpen(text) {
      return issues.find((i) => i.title.includes(text))?.n ?? null;
    },
  };
  return { gh, issues, comments };
}

const crash = (msg: string, line = 10) => ({
  kind: 'crash' as const,
  text: msg,
  stack: `TypeError: ${msg}\n    at stepDriver (https://x.onrender.com/assets/index-abc.js:4122:${line})\n    at step (x.js:1:1)`,
  context: { build: 'abc', call: 'traffic-stop', seed: 42 },
});

describe('bug and crash reports', () => {
  test('only well-formed reports get through', () => {
    expect(parseReport('nope')).toBeNull();
    expect(parseReport(JSON.stringify({ kind: 'spam', text: 'x' }))).toBeNull();
    expect(parseReport(JSON.stringify({ kind: 'bug', text: '   ' }))).toBeNull();
    expect(parseReport(JSON.stringify({ kind: 'bug', text: 'car flew', context: { call: 'x' } }))).toEqual({
      kind: 'bug',
      text: 'car flew',
      context: { call: 'x' },
    });
  });

  test("a friend's after-shift form becomes a feedback issue with the answers in its title", () => {
    const r = parseReport(
      JSON.stringify({
        kind: 'feedback',
        text: 'Laughed at: the guy in the trunk\nStuck: finding the radio',
        context: { name: 'Sam', shift: 2, laugh: 'out loud', tomorrow: 'yes', fun: 8 },
      }),
    )!;
    const i = issueFor(r);
    expect(i.labels).toEqual(['friend-feedback']);
    expect(i.title).toBe('[feedback] Sam, shift 2: laughed out loud, tomorrow yes, fun 8/10');
    expect(i.body).toContain('finding the radio');
  });

  test("Eric's voice cast notes become a voice-notes issue with the raw notes kept whole", () => {
    const notes = JSON.stringify({ 's-bar-fight': { v: 'recast', tags: ['too old'] } });
    const r = parseReport(
      JSON.stringify({
        kind: 'voices',
        text: 'Aggressor (Fight at The Anchor bar): RECAST. too old',
        context: { reviewed: 1, total: 154, notes },
      }),
    )!;
    const i = issueFor(r);
    expect(i.labels).toEqual(['voice-notes']);
    expect(i.title).toBe('[voices] 1 of 154 characters reviewed');
    expect(i.body).toContain(notes);
    expect(i.body).toContain('RECAST');
  });

  test('every call score goes into one issue, a comment each', async () => {
    const { gh, issues, comments } = fakeGitHub();
    const rep = createReporter(gh);
    const rating = (title: string, score: number) =>
      parseReport(
        JSON.stringify({
          kind: 'rating',
          text: 'He fell in the pool',
          context: { title, score, favorite: true },
        }),
      )!;
    expect(await rep.file(rating('Bar Fight', 9))).toEqual({ issue: 1, duplicate: false });
    expect(await rep.file(rating('Bake Sale', 3))).toEqual({ issue: 1, duplicate: false });
    // The server started again: it finds the issue instead of opening a second one.
    await createReporter(gh).file(rating('Donut Heist', 7));
    expect(issues.map((i) => i.labels[0])).toEqual(['call-rating']);
    expect(issues[0]!.body).toContain('**Bar Fight: 9 of 10** ★ favorite');
    expect(comments.map((c) => c.issue)).toEqual([1, 1]);
    expect(comments[0]!.body).toContain('Bake Sale: 3 of 10');
  });

  test('acted scenes go into one issue of their own, apart from the scores', async () => {
    const { gh, issues, comments } = fakeGitHub();
    const rep = createReporter(gh);
    const scene = (text: string) =>
      parseReport(
        JSON.stringify({ kind: 'scene', text, context: { spot: 'In the bank', role: 'A drunk' } }),
      )!;
    expect(await rep.file(scene('He paid with a fish'))).toEqual({ issue: 1, duplicate: false });
    expect(await rep.file(scene('He wanted the fish back'))).toEqual({ issue: 1, duplicate: false });
    expect(issues.map((i) => i.labels[0])).toEqual(['acted-scene']);
    expect(issues[0]!.body).toContain('**In the bank, with A drunk**');
    expect(comments).toHaveLength(1);
  });

  test('the same crash anywhere has the same signature; a different one does not', () => {
    expect(crashSignature(crash('a is undefined', 10))).toBe(crashSignature(crash('a is undefined', 99)));
    expect(crashSignature(crash('a is undefined'))).not.toBe(crashSignature(crash('b is null')));
  });

  test("player text can't break out of its quote block", () => {
    const { body } = issueFor({ kind: 'bug', text: 'hi ``` @everyone [x](y)' });
    expect(body).toContain("hi ''' @everyone");
    expect(body.match(/```/g)).toHaveLength(2);
  });

  test('a crash files one issue, and repeats become comments on it', async () => {
    const { gh, issues, comments } = fakeGitHub();
    const rep = createReporter(gh, () => {});
    expect(await rep.file(crash('a is undefined'))).toEqual({ issue: 1, duplicate: false });
    expect(await rep.file(crash('a is undefined', 77))).toEqual({ issue: 1, duplicate: true });
    expect(await rep.file({ kind: 'bug', text: 'suspect stuck in wall' })).toEqual({
      issue: 2,
      duplicate: false,
    });
    expect(issues.map((i) => i.labels[0])).toEqual(['crash', 'bug-report']);
    expect(issues[0]!.title).toMatch(/^\[crash [0-9a-f]{8}\] a is undefined$/);
    expect(comments).toHaveLength(1);
    expect(comments[0]!.body).toContain('call: traffic-stop');
  });

  test('without a token nothing is filed', async () => {
    const logs: string[] = [];
    const rep = createReporter(null, (s) => logs.push(s));
    expect(await rep.file({ kind: 'bug', text: 'x' })).toBeNull();
    expect(logs[0]).toContain('no GITHUB_TOKEN');
  });
});

describe('POST /report', () => {
  let server: GameServer;
  const fake = fakeGitHub();
  beforeAll(async () => {
    server = await startServer({ port: 0, host: '127.0.0.1', github: fake.gh });
  });
  afterAll(() => server.close());
  const post = (body: string) =>
    fetch(`http://127.0.0.1:${server.port}/report`, {
      method: 'POST',
      body,
      headers: { 'content-type': 'text/plain' },
    });

  test('files a report and says which issue', async () => {
    const res = await post(JSON.stringify({ kind: 'bug', text: 'the dog clipped through the fence' }));
    expect(res.status).toBe(200);
    expect(res.headers.get('access-control-allow-origin')).toBe('*');
    expect(await res.json()).toMatchObject({ ok: true, issue: 1 });
    expect((await post('garbage')).status).toBe(400);
  });

  test('a flood from one address is turned away', async () => {
    const statuses: number[] = [];
    for (let i = 0; i < REPORTS_PER_WINDOW + 2; i++)
      statuses.push((await post(JSON.stringify({ kind: 'bug', text: `x${i}` }))).status);
    // Somebody who reports everything he sees while he plays is no flood (Eric, Jan 2).
    expect(statuses.slice(0, 30).every((s) => s === 200)).toBe(true);
    expect(statuses).toContain(429);
  });
});
