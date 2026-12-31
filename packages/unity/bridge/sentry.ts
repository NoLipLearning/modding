/**
 * In place of the browser game's sentry.ts: crash reports and the video of a bug report. Unity sends them (Assets/Scripts/Net/Reports.cs).
 * Only on in a build that was given an address: `SENTRY_DSN=… node packages/unity/build/net.mjs`. Without one nothing is sent, and the
 * game says that the video is in the player's Downloads.
 */
import type { FilmBlob } from './record';

declare const __SENTRY__: string;
declare const __BUILD__: string;
type Host = {
  readonly On: boolean;
  Start(dsn: string, release: string): void;
  Film(
    text: string,
    path: string,
    name: string,
    tags: string,
    moreName: string,
    more: string,
    seconds: number,
  ): string;
  Took(id: string): number;
};
const host = () => (globalThis as unknown as { hosts?: { reports?: Host } }).hosts?.reports;

export const RELEASE: string | undefined = undefined;
export const sentryEnabled = (): boolean => !!host()?.On;
export async function startSentry(): Promise<void> {
  if (__SENTRY__) host()?.Start(__SENTRY__, `unity-${__BUILD__.split(' ')[0]}`);
}

export async function sendClipToSentry(
  text: string,
  clip: { blob: Blob },
  filename: string,
  tags: Record<string, string | number | boolean | undefined>,
  /** `data`: what `zipJson` of bugs.ts gave. Unity squeezes it. */
  more: { filename: string; data: unknown }[] = [],
  waitMs = 60_000,
): Promise<string | null> {
  const h = host();
  const { path } = clip.blob as unknown as FilmBlob;
  if (!h?.On || !path) return null;
  const all = JSON.stringify({ ...tags, clip: filename });
  const id = h.Film(
    text,
    path,
    filename,
    all,
    more[0]?.filename ?? '',
    String(more[0]?.data ?? ''),
    waitMs / 1000,
  );
  for (const until = performance.now() + waitMs; performance.now() < until;) {
    const took = h.Took(id);
    if (took) return took === 1 ? id : null;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}
