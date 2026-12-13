// Server crash reports to Sentry. Only on when SENTRY_DSN is set (the Render service); local runs
// and tests send nothing. No personal data: no IP addresses, request bodies or player names.
import * as Sentry from '@sentry/node';

const dsn = process.env.SENTRY_DSN;
export const sentryOn = !!dsn;
if (dsn)
  Sentry.init({
    dsn,
    release: process.env.RENDER_GIT_COMMIT,
    environment: process.env.RENDER ? 'production' : 'local',
    tracesSampleRate: 0.05,
    integrations: [Sentry.consoleLoggingIntegration({ levels: ['warn', 'error'] })],
  });

/** Send what's waiting before the process stops (Render redeploys stop it with SIGTERM). */
export function flushSentry(): Promise<unknown> {
  return dsn ? Sentry.flush(2000) : Promise.resolve();
}
