/**
 * Bug and crash reports from players, sent to the game server's `POST /report`, which files them as
 * GitHub issues (see packages/server/src/reports.ts). Crash reports only go out from the hosted
 * game, never from a local dev build or a test run.
 */
import { serverUrl } from './net/coop';
import { ONLINE_GAME } from './ui/coopOnline';

declare const __BUILD__: string | undefined;
/** The commit and date this page was built from (set by vite.config.ts; 'dev' in tests). */
export const BUILD_ID: string = typeof __BUILD__ === 'string' ? __BUILD__ : 'dev';

export type ReportContext = Record<string, string | number | boolean | undefined>;
export type ReportResult = { ok: true; issue: number | null } | { ok: false; reason: string };

/** Where reports go: the game server this page plays co-op on (or the online game's, from the claude.ai page). */
export function reportUrl(
  loc: Location = location,
  doc: Document | null = globalThis.document ?? null,
): string {
  const meta = doc?.querySelector('meta[name="coop-server"]')?.getAttribute('content');
  if (meta !== 'same-origin' && ONLINE_GAME && !new URLSearchParams(loc.search).get('server'))
    return `${ONLINE_GAME.replace(/\/$/, '')}/report`;
  return serverUrl(loc, doc).replace(/^ws/, 'http').replace(/\/ws$/, '/report');
}

/** True on the hosted game (the server served this page), where crashes are worth reporting. */
export function isHostedGame(doc: Document | null = globalThis.document ?? null): boolean {
  return doc?.querySelector('meta[name="coop-server"]')?.getAttribute('content') === 'same-origin';
}

export async function sendReport(
  report: {
    kind: 'bug' | 'crash' | 'rating' | 'scene';
    text: string;
    stack?: string;
    context?: ReportContext;
  },
  url = reportUrl(),
  fetcher: typeof fetch = fetch,
): Promise<ReportResult> {
  try {
    // text/plain keeps it a "simple" request: no CORS preflight to the server.
    const res = await fetcher(url, {
      method: 'POST',
      body: JSON.stringify(report),
      headers: { 'content-type': 'text/plain' },
    });
    const j = (await res.json().catch(() => ({}))) as {
      ok?: boolean;
      issue?: number | null;
      reason?: string;
    };
    if (res.ok && j.ok) return { ok: true, issue: j.issue ?? null };
    return { ok: false, reason: j.reason ?? `The server answered ${res.status}.` };
  } catch {
    return { ok: false, reason: "Couldn't reach the game server." };
  }
}

/** Most crash reports one page sends, so a crash in a loop doesn't flood the server. */
export const MAX_CRASHES = 3;

/**
 * Sends uncaught errors as crash reports, each different error once per page, with the context the
 * game gives at that moment. Returns a function that stops it.
 */
export function installCrashReporter(
  context: () => ReportContext,
  send: typeof sendReport = sendReport,
  target: Pick<Window, 'addEventListener' | 'removeEventListener'> = window,
): () => void {
  const sent = new Set<string>();
  const report = (message: string, stack?: string) => {
    if (!message || sent.has(message) || sent.size >= MAX_CRASHES) return;
    sent.add(message);
    let ctx: ReportContext = {};
    try {
      ctx = context();
    } catch {
      // The context itself may be what's broken.
    }
    void send({ kind: 'crash', text: message, ...(stack ? { stack } : {}), context: ctx });
  };
  const onError = (e: Event) => {
    const ev = e as ErrorEvent;
    const err = ev.error as Error | undefined;
    // Resource loading errors (a missing image) are not crashes.
    if (!ev.message && !err) return;
    report(err?.message ?? ev.message, err?.stack);
  };
  const onRejection = (e: Event) => {
    const r = (e as PromiseRejectionEvent).reason as unknown;
    if (r instanceof Error) report(r.message, r.stack);
    else if (typeof r === 'string') report(r);
  };
  target.addEventListener('error', onError);
  target.addEventListener('unhandledrejection', onRejection);
  return () => {
    target.removeEventListener('error', onError);
    target.removeEventListener('unhandledrejection', onRejection);
  };
}
