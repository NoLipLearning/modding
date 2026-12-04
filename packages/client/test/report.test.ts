import { describe, expect, test, vi } from 'vitest';
import { installCrashReporter, MAX_CRASHES, reportUrl, sendReport } from '../src/report';

const loc = (href: string) => new URL(href) as unknown as Location;
const docWith = (meta: string | null) =>
  ({
    querySelector: () => (meta ? { getAttribute: () => meta } : null),
  }) as unknown as Document;

describe('bug and crash reports from the game', () => {
  test('go to the server this page plays co-op on', () => {
    expect(reportUrl(loc('https://critical-incident.onrender.com/'), docWith('same-origin'))).toBe(
      'https://critical-incident.onrender.com/report',
    );
    expect(reportUrl(loc('http://localhost:5173/'), docWith(null))).toBe('http://localhost:8787/report');
  });

  test("say plainly why a report wasn't sent", async () => {
    const down = (() => Promise.reject(new Error('offline'))) as unknown as typeof fetch;
    expect(await sendReport({ kind: 'bug', text: 'x' }, 'http://x/report', down)).toEqual({
      ok: false,
      reason: "Couldn't reach the game server.",
    });
    const noToken = (async () =>
      new Response(JSON.stringify({ ok: false, reason: 'Reports are not set up on this server yet.' }), {
        status: 503,
      })) as typeof fetch;
    expect(await sendReport({ kind: 'bug', text: 'x' }, 'http://x/report', noToken)).toEqual({
      ok: false,
      reason: 'Reports are not set up on this server yet.',
    });
    const filed = (async () => new Response(JSON.stringify({ ok: true, issue: 12 }))) as typeof fetch;
    expect(await sendReport({ kind: 'bug', text: 'x' }, 'http://x/report', filed)).toEqual({
      ok: true,
      issue: 12,
    });
  });

  test('each different crash is sent once, with context, and a loop of crashes is capped', () => {
    const target = new EventTarget();
    const send = vi.fn(async (_r: { kind: string; text: string; context?: object }) => ({
      ok: true as const,
      issue: 1,
    }));
    const stop = installCrashReporter(
      () => ({ call: 'traffic-stop', seed: 4 }),
      send,
      target as unknown as Window,
    );
    const boom = (msg: string) => {
      const ev = new Event('error') as Event & { message: string; error: Error };
      ev.message = msg;
      ev.error = new Error(msg);
      target.dispatchEvent(ev);
    };
    boom('a is undefined');
    boom('a is undefined');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]![0]).toMatchObject({
      kind: 'crash',
      text: 'a is undefined',
      context: { call: 'traffic-stop' },
    });
    for (let i = 0; i < 10; i++) boom(`other ${i}`);
    expect(send).toHaveBeenCalledTimes(MAX_CRASHES);
    // A broken image isn't a crash.
    target.dispatchEvent(new Event('error'));
    stop();
    boom('after stop');
    expect(send).toHaveBeenCalledTimes(MAX_CRASHES);
  });
});
