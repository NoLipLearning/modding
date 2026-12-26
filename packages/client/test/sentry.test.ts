import { afterEach, describe, expect, it, vi } from 'vitest';
import { sentryEnabled } from '../src/sentry';

describe('sentry switch', () => {
  it('stays off without a DSN and on test pages', () => {
    expect(sentryEnabled(undefined, '')).toBe(false);
    expect(sentryEnabled('https://k@o1.ingest.sentry.io/1', '?test=1')).toBe(false);
    expect(sentryEnabled('https://k@o1.ingest.sentry.io/1', '?horde=1')).toBe(true);
  });
});

/** A Sentry client that hands over the event, then says how the upload went. */
describe('a film counts as sent only when Sentry took it', () => {
  type After = (event: { event_id: string }, answer: { statusCode?: number }) => void;
  const upload = async (answer: { statusCode?: number } | null) => {
    vi.resetModules();
    vi.stubEnv('VITE_SENTRY_DSN', 'http://standin@localhost:1/1');
    vi.stubGlobal('location', { search: '', hostname: 'localhost' });
    const after = new Set<After>();
    vi.doMock('@sentry/browser', () => ({
      init: () => {},
      setUser: () => {},
      browserTracingIntegration: () => ({}),
      consoleLoggingIntegration: () => ({}),
      getClient: () => ({
        on: (_name: string, f: After) => {
          after.add(f);
          return () => after.delete(f);
        },
      }),
      captureFeedback: () => {
        // Another report's answer in between says nothing about this one.
        setTimeout(() => after.forEach((f) => f({ event_id: 'other' }, { statusCode: 200 })), 1);
        if (answer) setTimeout(() => after.forEach((f) => f({ event_id: 'film1' }, answer)), 5);
        return 'film1';
      },
    }));
    const s = await import('../src/sentry');
    await s.startSentry();
    const id = await s.sendClipToSentry(
      'words',
      { blob: new Blob(['film']), type: 'video/mp4' },
      'scene.mp4',
      {},
      [],
      50,
    );
    expect(after.size).toBe(0);
    return id;
  };
  afterEach(() => {
    vi.doUnmock('@sentry/browser');
    vi.unstubAllEnvs();
    vi.unstubAllGlobals();
  });
  it('taken: its id comes back', async () => {
    expect(await upload({ statusCode: 200 })).toBe('film1');
  });
  it('refused, too big, no connection, or no answer at all: nothing was sent', async () => {
    expect(await upload({ statusCode: 500 })).toBeNull();
    expect(await upload({ statusCode: 413 })).toBeNull();
    expect(await upload({})).toBeNull();
    expect(await upload(null)).toBeNull();
  });
});
