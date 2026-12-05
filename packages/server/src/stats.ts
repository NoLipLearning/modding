/**
 * Anonymous beta numbers (friends-beta plan, B1 and B2). The game sends small counted events to
 * `POST /stats`; the server adds them up per day and keeps the totals in one GitHub issue ("Beta
 * numbers"), so they survive a restart of Render's free server, which forgets its disk. It uses the
 * same token as the bug reports: no new service and nothing to pay for.
 *
 * Nothing personal is kept: an event has a type, a few whitelisted fields (numbers or short ids
 * from a fixed list) and a random player id made by the game, which is only counted, never stored.
 */
import { createHash } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const STATS_TITLE = 'Beta numbers (kept by the server, do not edit)';
export const MAX_STATS_BYTES = 8 * 1024;
/** How often changed totals are written back to GitHub. */
export const FLUSH_MS = 5 * 60 * 1000;

/** Every event the game may send, and the one optional field each may carry. */
export const STAT_EVENTS = {
  /** The game opened (one a page load). */
  session: null,
  /** A shift or the ride-along started; `what` = 'ride' | 'shift' | 'daily' | 'case'. */
  start: 'what',
  /** A shift finished to its report; `n` = which shift of this player's (1, 2, 3...). */
  shiftDone: 'n',
  /** A call finished; `grade` = S..F. */
  callDone: 'grade',
  /** The page closed; `where` = menu | ride | shift | review | settings (the quit point). */
  quit: 'where',
  /** The laugh tap after a call: `answer` = yes | no. */
  laugh: 'answer',
  /** "Play again tomorrow?": `answer` = yes | maybe | no. */
  again: 'answer',
  /** The 1 to 10 fun score at the end of a session. */
  fun: 'score',
} as const;
export type StatEvent = keyof typeof STAT_EVENTS;

const WORDS: Record<string, readonly string[]> = {
  what: ['ride', 'shift', 'daily', 'case', 'quick'],
  grade: ['S', 'A', 'B', 'C', 'D', 'F'],
  where: ['menu', 'ride', 'shift', 'call', 'review', 'settings', 'other'],
  answer: ['yes', 'maybe', 'no'],
};

/** One day's totals. `players` holds short hashes of the random ids, only to count them. */
export type Day = {
  players: string[];
  counts: Record<string, number>;
  fun: { sum: number; n: number };
};
export type Totals = { days: Record<string, Day> };

export type StatsStore = {
  load(): Promise<Totals | null>;
  save(t: Totals): Promise<void>;
};

/** Cleans one batch: `{ id, events: [{ type, ...one field }] }`. Null when it isn't one. */
export function parseStats(
  raw: string,
): { id: string; events: { type: StatEvent; v?: string | number }[] } | null {
  let o: unknown;
  try {
    o = JSON.parse(raw);
  } catch {
    return null;
  }
  if (!o || typeof o !== 'object') return null;
  const b = o as { id?: unknown; events?: unknown };
  if (typeof b.id !== 'string' || !/^[a-z0-9]{8,40}$/i.test(b.id) || !Array.isArray(b.events)) return null;
  const events: { type: StatEvent; v?: string | number }[] = [];
  for (const e of b.events.slice(0, 50)) {
    if (!e || typeof e !== 'object') continue;
    const type = (e as { type?: unknown }).type;
    if (typeof type !== 'string' || !(type in STAT_EVENTS)) continue;
    const field = STAT_EVENTS[type as StatEvent];
    if (!field) {
      events.push({ type: type as StatEvent });
      continue;
    }
    const v = (e as Record<string, unknown>)[field];
    if (field === 'n' || field === 'score') {
      const n = Number(v);
      if (Number.isInteger(n) && n >= 1 && n <= (field === 'score' ? 10 : 99))
        events.push({ type: type as StatEvent, v: n });
    } else if (typeof v === 'string' && WORDS[field]!.includes(v))
      events.push({ type: type as StatEvent, v });
  }
  return { id: b.id, events };
}

const dayOf = (t: number) => new Date(t).toISOString().slice(0, 10);

/** Adds batches up in memory and writes the totals to the store when they changed. */
export function createStats(store: StatsStore | null, now: () => number = Date.now, log = console.log) {
  let totals: Totals = { days: {} };
  let ready: Promise<void> = store
    ? store.load().then(
        (t) => {
          if (t) totals = merge(t, totals);
        },
        (e) => log(`stats: could not read the totals (${String(e)})`),
      )
    : Promise.resolve();
  let dirty = false;
  return {
    get totals() {
      return totals;
    },
    ready: () => ready,
    add(batch: NonNullable<ReturnType<typeof parseStats>>): void {
      const day = (totals.days[dayOf(now())] ??= { players: [], counts: {}, fun: { sum: 0, n: 0 } });
      const who = createHash('sha1').update(batch.id).digest('hex').slice(0, 10);
      if (!day.players.includes(who)) day.players.push(who);
      for (const e of batch.events) {
        if (e.type === 'fun') {
          day.fun.sum += e.v as number;
          day.fun.n++;
        }
        const key = e.v === undefined || e.type === 'fun' ? e.type : `${e.type}:${e.v}`;
        day.counts[key] = (day.counts[key] ?? 0) + 1;
      }
      dirty = true;
    },
    /** Writes the totals if anything changed (called every few minutes and on shutdown). */
    async flush(): Promise<void> {
      if (!store || !dirty) return;
      await ready;
      dirty = false;
      try {
        await store.save(totals);
      } catch (e) {
        dirty = true;
        log(`stats: could not save the totals (${String(e)})`);
      }
    },
    /** Test only: start over from what the store holds. */
    reload() {
      totals = { days: {} };
      ready = store ? store.load().then((t) => void (t && (totals = t))) : Promise.resolve();
      return ready;
    },
  };
}

/** Totals read back while some were added before the read finished: both kept. */
function merge(a: Totals, b: Totals): Totals {
  const out: Totals = { days: { ...a.days } };
  for (const [k, d] of Object.entries(b.days)) {
    const o = out.days[k];
    if (!o) {
      out.days[k] = d;
      continue;
    }
    for (const p of d.players) if (!o.players.includes(p)) o.players.push(p);
    for (const [c, n] of Object.entries(d.counts)) o.counts[c] = (o.counts[c] ?? 0) + n;
    o.fun.sum += d.fun.sum;
    o.fun.n += d.fun.n;
  }
  return out;
}

/** The totals kept as a JSON block in one GitHub issue's body (made on the first save). */
export function issueStore(gh: {
  findOpen(text: string): Promise<number | null>;
  createIssue(title: string, body: string, labels: string[]): Promise<number>;
  readBody(issue: number): Promise<string>;
  editBody(issue: number, body: string): Promise<void>;
}): StatsStore {
  let issue: number | null = null;
  const body = (t: Totals) =>
    `The game server keeps the anonymous beta numbers here so they survive a restart. Eric's page shows them at \`/numbers\`.\n\n\`\`\`json\n${JSON.stringify(t)}\n\`\`\`\n`;
  return {
    async load() {
      issue = await gh.findOpen(STATS_TITLE);
      if (!issue) return null;
      const m = /```json\n([\s\S]*?)\n```/.exec(await gh.readBody(issue));
      return m ? (JSON.parse(m[1]!) as Totals) : null;
    },
    async save(t) {
      if (issue) await gh.editBody(issue, body(t));
      else issue = await gh.createIssue(STATS_TITLE, body(t), ['beta-numbers']);
    },
  };
}

/** `POST /stats` (text/plain JSON, no preflight). Always answers 204 so the game never waits on it. */
export function statsRoute(stats: ReturnType<typeof createStats>) {
  return (req: IncomingMessage, res: ServerResponse): boolean => {
    if (!req.url?.startsWith('/stats')) return false;
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': 'content-type' };
    if (req.method !== 'POST') {
      res
        .writeHead(req.method === 'OPTIONS' ? 204 : 405, { ...cors, 'access-control-allow-methods': 'POST' })
        .end();
      return true;
    }
    let size = 0;
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => {
      size += c.length;
      if (size <= MAX_STATS_BYTES) chunks.push(c);
    });
    req.on('end', () => {
      if (size <= MAX_STATS_BYTES) {
        const b = parseStats(Buffer.concat(chunks).toString('utf8'));
        if (b && b.events.length) stats.add(b);
      }
      res.writeHead(204, cors).end();
    });
    return true;
  };
}
