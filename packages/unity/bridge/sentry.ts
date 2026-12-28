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
  Film(text: string, path: string, name: string, tags: string, moreName: string, more: string): string;
  Took(id: string): number;
};
const host = () => (globalThis as unknown as { hosts?: { reports?: Host } }).hosts?.reports;

export const RELEASE: string | undefined = undefined;
export const sentryEnabled = (): boolean => !!host()?.On;
export async function startSentry(): Promise<void> {
  if (__SENTRY__) host()?.Start(__SENTRY__, `unity-${__BUILD__.split(' ')[0]}`);
}

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';
export function base64(b: Uint8Array): string {
  const out: string[] = [];
  for (let i = 0; i < b.length; i += 3) {
    const n = (b[i]! << 16) | ((b[i + 1] ?? 0) << 8) | (b[i + 2] ?? 0);
    const four = [18, 12, 6, 0].map((s) => LETTERS[(n >> s) & 63]!);
    if (i + 1 >= b.length) four[2] = '=';
    if (i + 2 >= b.length) four[3] = '=';
    out.push(four.join(''));
  }
  return out.join('');
}

export async function sendClipToSentry(
  text: string,
  clip: { blob: Blob },
  filename: string,
  tags: Record<string, string | number | boolean | undefined>,
  more: { filename: string; data: Uint8Array }[] = [],
  waitMs = 60_000,
): Promise<string | null> {
  const h = host();
  const { path } = clip.blob as unknown as FilmBlob;
  if (!h?.On || !path) return null;
  const all = JSON.stringify({ ...tags, clip: filename });
  const id = h.Film(text.slice(0, 4000), path, filename, all, more[0]?.filename ?? '', more[0] ? base64(more[0].data) : '');
  for (const until = performance.now() + waitMs; performance.now() < until;) {
    const took = h.Took(id);
    if (took) return took === 1 ? id : null;
    await new Promise((r) => setTimeout(r, 100));
  }
  return null;
}
