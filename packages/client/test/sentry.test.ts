import { describe, expect, it } from 'vitest';
import { sentryEnabled } from '../src/sentry';

describe('sentry switch', () => {
  it('stays off without a DSN and on test pages', () => {
    expect(sentryEnabled(undefined, '')).toBe(false);
    expect(sentryEnabled('https://k@o1.ingest.sentry.io/1', '?test=1')).toBe(false);
    expect(sentryEnabled('https://k@o1.ingest.sentry.io/1', '?horde=1')).toBe(true);
  });
});
