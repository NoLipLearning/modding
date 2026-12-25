// Crash reports to Sentry (errors, a few performance traces, warnings and errors from the log).
// Only on when the build was given a VITE_SENTRY_DSN (the hosted game on Render); local, desktop and
// test builds send nothing. The existing bug button still files GitHub issues through our server.
// Privacy: no IP address, no cookies, no names; only the game's build and the error itself.

declare const __RELEASE__: string | undefined;

/** The commit the game was built from: Sentry matches it to the uploaded source maps. */
export const RELEASE: string | undefined = typeof __RELEASE__ === 'string' ? __RELEASE__ : undefined;

export function sentryEnabled(dsn: string | undefined, search: string): boolean {
  // `?test=1` pages are our own browser tests: never report them.
  return !!dsn && !new URLSearchParams(search).has('test');
}

/** Set once Sentry is running (only on the hosted game). */
let sentry: typeof import('@sentry/browser') | null = null;

export async function startSentry(): Promise<void> {
  const dsn = import.meta.env.VITE_SENTRY_DSN as string | undefined;
  if (!sentryEnabled(dsn, location.search)) return;
  const Sentry = await import('@sentry/browser');
  Sentry.init({
    dsn,
    release: RELEASE,
    environment: location.hostname === 'localhost' ? 'local' : 'production',
    integrations: [
      Sentry.browserTracingIntegration(),
      Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] }),
    ],
    // Free plan: keep the share small. Every error is still sent; only traces are sampled.
    tracesSampleRate: 0.05,
    beforeSend(event) {
      if (event.user) delete event.user.ip_address;
      return event;
    },
  });
  // Tell Sentry not to guess the player's IP address from the request.
  Sentry.setUser({ ip_address: null as unknown as string });
  sentry = Sentry;
}

/**
 * Sends a bug report's video to Sentry as a "user feedback" entry with the clip attached (GitHub
 * issues can't hold video). Returns the feedback's id, which goes into the GitHub issue, or null
 * where Sentry is off (local and test builds).
 */
export async function sendClipToSentry(
  text: string,
  clip: { blob: Blob; type: string },
  filename: string,
  tags: Record<string, string | number | boolean | undefined>,
  more: { filename: string; data: Uint8Array; contentType: string }[] = [],
): Promise<string | null> {
  if (!sentry) return null;
  try {
    const data = new Uint8Array(await clip.blob.arrayBuffer());
    const clean = Object.fromEntries(Object.entries(tags).filter(([, v]) => v !== undefined)) as Record<
      string,
      string | number | boolean
    >;
    const id = sentry.captureFeedback(
      { message: text.slice(0, 4000), source: 'bug-clip', tags: { ...clean, clip: filename } },
      { attachments: [{ filename, data, contentType: clip.type.split(';')[0] }, ...more] },
    );
    return id || null;
  } catch {
    return null;
  }
}
