/**
 * Bug reports and crash reports from players: `POST /report` turns each into a GitHub issue (with
 * `GITHUB_TOKEN` and `GITHUB_REPO` set on the server, e.g. in Render's Environment tab). The same
 * crash from many players becomes one issue with a comment counting each new sighting, not a pile
 * of duplicates. Without a token the server logs the report and answers 503, and the game offers
 * to copy the report instead.
 */
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const MAX_REPORT_BYTES = 24 * 1024;
/** Reports one address may send in REPORT_WINDOW_MS. It was 6: Eric's seventh in ten minutes of playing was refused. */
export const REPORTS_PER_WINDOW = 40;
export const REPORT_WINDOW_MS = 10 * 60 * 1000;

export type Report = {
  /** feedback = a friend's after-shift form (public/friends.html); voices = Eric's notes from the voice cast sheet (public/cast/);
   *  rating = a score for one call (Rate the calls), all kept together in one issue; scene = a scene two
   *  friends acted out (Act out a scene), also all in one issue. */
  kind: 'bug' | 'crash' | 'feedback' | 'voices' | 'rating' | 'scene';
  /** What the player typed (bug), or the error message (crash). */
  text: string;
  /** The error's stack (crash only). */
  stack?: string;
  /** Game build, page, browser, call, seed, fps, lag... whatever the game attached. */
  context?: Record<string, unknown>;
};

export type GitHub = {
  createIssue(title: string, body: string, labels: string[]): Promise<number>;
  comment(issue: number, body: string): Promise<void>;
  /** An open issue whose title contains `text`, if any. */
  findOpen(text: string): Promise<number | null>;
  /** An issue's body, and replacing it (the beta numbers live in one issue). */
  readBody?(issue: number): Promise<string>;
  editBody?(issue: number, body: string): Promise<void>;
  /** Open bug and crash reports, newest first (Eric's numbers page). */
  openReports?(): Promise<{ number: number; title: string; url: string }[]>;
};

const KINDS: readonly Report['kind'][] = ['bug', 'crash', 'feedback', 'voices', 'rating', 'scene'];
/** The one issue every call score goes into, a comment each. */
export const RATINGS_TITLE = '[ratings] Scores for the calls';
/** The one issue every acted scene goes into, a comment each. */
export const SCENES_TITLE = '[scenes] Scenes acted out by players';

/** Parses and cleans a report; null when it isn't one. */
export function parseReport(raw: string): Report | null {
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!KINDS.includes(o.kind as Report['kind'])) return null;
  const text = typeof o.text === 'string' ? o.text.trim().slice(0, 4000) : '';
  if (!text) return null;
  const r: Report = { kind: o.kind as Report['kind'], text };
  if (typeof o.stack === 'string') r.stack = o.stack.slice(0, 6000);
  if (o.context && typeof o.context === 'object' && !Array.isArray(o.context))
    r.context = o.context as Record<string, unknown>;
  return r;
}

/** The same crash from anyone, anywhere, gets the same short signature: message + first own frame. */
export function crashSignature(r: Report): string {
  const msg = r.text.replace(/\d+/g, 'N').slice(0, 200);
  const frame =
    (r.stack ?? '')
      .split('\n')
      .map((l) => l.trim())
      .find((l) => l.startsWith('at ') || l.includes('@'))
      ?.replace(/:\d+:\d+\)?$/, '')
      .replace(/\?[^\s)]*/g, '') ?? '';
  return createHash('sha1').update(`${msg}|${frame}`).digest('hex').slice(0, 8);
}

/** Issue title and body for a report. Player text is quoted, never formatted as markdown. */
export function issueFor(r: Report): { title: string; body: string; labels: string[] } {
  const ctx = r.context ?? {};
  const table = Object.entries(ctx)
    .filter(([, v]) => v !== undefined && v !== null && v !== '')
    .map(([k, v]) => `| ${k} | ${cell(typeof v === 'string' ? v : JSON.stringify(v))} |`);
  const context = table.length ? `| | |\n|---|---|\n${table.join('\n')}` : '_none_';
  if (r.kind === 'crash') {
    const sig = crashSignature(r);
    return {
      title: `[crash ${sig}] ${oneLine(r.text, 90)}`,
      body: `A player's game hit an error.\n\n\`\`\`\n${fence(r.text)}\n${fence(r.stack ?? '(no stack)')}\n\`\`\`\n\n### Where\n\n${context}\n`,
      labels: ['crash'],
    };
  }
  if (r.kind === 'rating')
    return {
      title: RATINGS_TITLE,
      body: `**${oneLine(String(ctx.title ?? ctx.call ?? '?'), 60)}: ${oneLine(String(ctx.score ?? '?'), 4)} of 10**${ctx.favorite === true ? ' ★ favorite' : ''}\n\n\`\`\`text\n${fence(r.text)}\n\`\`\`\n\n${context}\n`,
      labels: ['call-rating'],
    };
  if (r.kind === 'scene')
    return {
      title: SCENES_TITLE,
      body: `**${oneLine(String(ctx.spot ?? '?'), 60)}, with ${oneLine(String(ctx.role ?? '?'), 60)}**\n\n\`\`\`text\n${fence(r.text)}\n\`\`\`\n\n${context}\n`,
      labels: ['acted-scene'],
    };
  if (r.kind === 'feedback') {
    const pick = (k: string) =>
      typeof ctx[k] === 'string' || typeof ctx[k] === 'number' ? String(ctx[k]) : '?';
    return {
      title: `[feedback] ${oneLine(pick('name'), 24)}, shift ${pick('shift')}: laughed ${pick('laugh')}, tomorrow ${pick('tomorrow')}, fun ${pick('fun')}/10`,
      body: `A friend filled in the after-shift form.\n\n\`\`\`text\n${fence(r.text)}\n\`\`\`\n\n### Answers\n\n${context}\n`,
      labels: ['friend-feedback'],
    };
  }
  if (r.kind === 'voices') {
    const pick = (k: string) =>
      typeof ctx[k] === 'string' || typeof ctx[k] === 'number' ? String(ctx[k]) : '?';
    const notes = typeof ctx.notes === 'string' ? ctx.notes : '{}';
    return {
      title: `[voices] ${pick('reviewed')} of ${pick('total')} characters reviewed${ctx.part ? `, part ${pick('part')}` : ''}`,
      body: `Notes from the voice cast sheet (cast/).\n\n\`\`\`text\n${fence(r.text)}\n\`\`\`\n\n### Raw notes (for Claude)\n\n\`\`\`json\n${fence(notes)}\n\`\`\`\n`,
      labels: ['voice-notes'],
    };
  }
  return {
    title: `[bug] ${oneLine(r.text, 90)}`,
    body: `A player sent a bug report from the game.\n\n\`\`\`text\n${fence(r.text)}\n\`\`\`\n\n### Where\n\n${context}\n`,
    labels: ['bug-report'],
  };
}

/** Files reports with `gh`, deduplicating crashes; remembers which crash went to which issue. */
export function createReporter(gh: GitHub | null, log: (s: string) => void = console.log) {
  const crashes = new Map<string, number>();
  const seen = new Map<string, number>();
  /** The issues that collect one comment after another, by title. */
  const collected = new Map<string, number>();
  return {
    configured: !!gh,
    async file(r: Report): Promise<{ issue: number; duplicate: boolean } | null> {
      const { title, body, labels } = issueFor(r);
      if (!gh) {
        log(`report (no GITHUB_TOKEN set, not filed): ${title}`);
        return null;
      }
      if (r.kind === 'crash') {
        const sig = crashSignature(r);
        const known = crashes.get(sig) ?? (await gh.findOpen(`[crash ${sig}]`));
        if (known) {
          crashes.set(sig, known);
          const n = (seen.get(sig) ?? 1) + 1;
          seen.set(sig, n);
          await gh.comment(
            known,
            `Seen again${n > 2 ? ` (${n} times since the server started)` : ''}.\n\n${contextLine(r)}`,
          );
          return { issue: known, duplicate: true };
        }
        const issue = await gh.createIssue(title, body, labels);
        crashes.set(sig, issue);
        return { issue, duplicate: false };
      }
      if (r.kind === 'rating' || r.kind === 'scene') {
        const known = collected.get(title) ?? (await gh.findOpen(title));
        if (known) await gh.comment(known, body);
        const issue = known ?? (await gh.createIssue(title, body, labels));
        collected.set(title, issue);
        return { issue, duplicate: false };
      }
      return { issue: await gh.createIssue(title, body, labels), duplicate: false };
    },
  };
}

/** GitHub's REST API with a token (issues: write on one repository is all it needs). */
export function githubApi(token: string, repo: string, fetcher: typeof fetch = fetch): GitHub {
  const base = `https://api.github.com/repos/${repo}`;
  const call = async (path: string, init?: RequestInit) => {
    const res = await fetcher(path.startsWith('http') ? path : `${base}${path}`, {
      ...init,
      headers: {
        accept: 'application/vnd.github+json',
        authorization: `Bearer ${token}`,
        'user-agent': 'critical-incident-server',
        'content-type': 'application/json',
      },
    });
    if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
    return res.json() as Promise<Record<string, unknown>>;
  };
  return {
    async createIssue(title, body, labels) {
      const j = await call('/issues', { method: 'POST', body: JSON.stringify({ title, body, labels }) });
      return Number(j.number);
    },
    async comment(issue, body) {
      await call(`/issues/${issue}/comments`, { method: 'POST', body: JSON.stringify({ body }) });
    },
    async findOpen(text) {
      const q = encodeURIComponent(`repo:${repo} is:issue is:open in:title "${text}"`);
      const j = await call(`https://api.github.com/search/issues?q=${q}&per_page=1`);
      const items = j.items as { number: number }[] | undefined;
      return items?.[0]?.number ?? null;
    },
    async readBody(issue) {
      const j = await call(`/issues/${issue}`);
      return String(j.body ?? '');
    },
    async editBody(issue, body) {
      await call(`/issues/${issue}`, { method: 'PATCH', body: JSON.stringify({ body }) });
    },
    async openReports() {
      const out: { number: number; title: string; url: string }[] = [];
      for (const label of ['bug-report', 'crash', 'friend-feedback']) {
        const res = await fetcher(`${base}/issues?state=open&labels=${label}&per_page=30`, {
          headers: {
            accept: 'application/vnd.github+json',
            authorization: `Bearer ${token}`,
            'user-agent': 'critical-incident-server',
          },
        });
        if (!res.ok) throw new Error(`GitHub answered ${res.status}`);
        for (const i of (await res.json()) as { number: number; title: string; html_url: string }[])
          out.push({ number: i.number, title: i.title, url: i.html_url });
      }
      return out.sort((a, b) => b.number - a.number);
    },
  };
}

/** The HTTP side: `POST /report` (text/plain JSON, so browsers send it with no preflight). */
export function reportRoute(reporter: ReturnType<typeof createReporter>, now: () => number = Date.now) {
  const recent = new Map<string, number[]>();
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    if (!req.url?.startsWith('/report')) return false;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
    if (req.method === 'OPTIONS') {
      res.writeHead(204, { ...cors, 'access-control-allow-methods': 'POST' }).end();
      return true;
    }
    const reply = (status: number, body: object) => {
      res.writeHead(status, { ...cors, 'content-type': 'application/json' });
      res.end(JSON.stringify(body));
    };
    if (req.method !== 'POST') {
      reply(405, { ok: false });
      return true;
    }
    const who = String(req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '?')
      .split(',')[0]!
      .trim();
    const t = now();
    const mine = (recent.get(who) ?? []).filter((x) => t - x < REPORT_WINDOW_MS);
    if (mine.length >= REPORTS_PER_WINDOW) {
      reply(429, { ok: false, reason: 'Too many reports from here. Try again in a few minutes.' });
      return true;
    }
    mine.push(t);
    recent.set(who, mine);
    let size = 0;
    const chunks: Buffer[] = [];
    let tooBig = false;
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size > MAX_REPORT_BYTES) tooBig = true;
      else chunks.push(c);
    });
    req.on('end', () => {
      if (tooBig) return reply(413, { ok: false, reason: 'Report too long.' });
      const r = parseReport(Buffer.concat(chunks).toString('utf8'));
      if (!r) return reply(400, { ok: false, reason: 'Not a report.' });
      if (!reporter.configured) {
        void reporter.file(r);
        return reply(503, { ok: false, reason: 'Reports are not set up on this server yet.' });
      }
      reporter.file(r).then(
        (out) => reply(200, { ok: true, issue: out?.issue ?? null, duplicate: out?.duplicate ?? false }),
        (e: Error) => reply(502, { ok: false, reason: `Couldn't file it: ${e.message}` }),
      );
    });
    return true;
  };
}

const oneLine = (s: string, n: number) => {
  const t = s.replace(/\s+/g, ' ').trim();
  return t.length > n ? `${t.slice(0, n - 1)}…` : t;
};
const fence = (s: string) => s.replace(/```/g, "'''");
const cell = (s: string) => oneLine(s, 300).replace(/\|/g, '\\|');
const contextLine = (r: Report) =>
  Object.entries(r.context ?? {})
    .filter(([k]) => ['build', 'call', 'seed', 'browser', 'mode'].includes(k))
    .map(([k, v]) => `${k}: ${cell(String(v))}`)
    .join(' · ');
