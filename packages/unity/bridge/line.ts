/**
 * The line to a co-op server: a stand-in for the browser's `WebSocket`, so net/coop.ts runs unchanged. Unity's side of it is
 * `globalThis.hosts.net` (Assets/Scripts/Net/Sockets.cs).
 */
import { clock } from './page';

type Host = {
  Open(url: string): number;
  Send(id: number, text: string): void;
  Close(id: number, code: number, why: string): void;
  Take(id: number): string | null;
  Random(bytes: number): string;
  readonly Waited: number;
};
type Any = Record<string, unknown>;
/** Which rules this game has (build/version.mjs). A server may turn away a player whose rules are not its own. */
declare const __RULES__: string;
const g = globalThis as unknown as Any;
const host = () => (g.hosts as { net?: Host } | undefined)?.net;

/** The part of a browser's `WebSocket` that coop.ts uses. What comes in is heard at the start of a picture. */
export class Line {
  static readonly CONNECTING = 0;
  static readonly OPEN = 1;
  static readonly CLOSING = 2;
  static readonly CLOSED = 3;
  readyState = Line.CONNECTING;
  onopen: ((e: Any) => void) | null = null;
  onmessage: ((e: Any) => void) | null = null;
  onclose: ((e: Any) => void) | null = null;
  onerror: ((e: Any) => void) | null = null;
  private readonly id: number;
  private readonly look: ReturnType<typeof setInterval>;
  constructor(readonly url: string) {
    const to = host();
    if (!to) throw new Error('co-op needs hosts.net');
    this.id = to.Open(`${url}${url.includes('?') ? '&' : '?'}rules=${__RULES__}`);
    this.look = setInterval(() => this.hear(to), 0);
  }
  private hear(from: Host): void {
    for (let s = from.Take(this.id); s !== null && s !== undefined; s = from.Take(this.id)) {
      // Heard now, but it came a moment ago: a ping must not count the wait for this picture.
      const now = clock.now;
      clock.now -= Math.min(from.Waited / 1000, 0.25);
      try {
        this.happened(s);
      } finally {
        clock.now = now;
      }
    }
  }
  private happened(s: string): void {
    if (s[0] === 'm') {
      if (this.readyState === Line.OPEN) this.onmessage?.({ type: 'message', data: s.slice(1) });
      return;
    }
    if (s[0] === 'o') {
      if (this.readyState !== Line.CONNECTING) return;
      this.readyState = Line.OPEN;
      this.onopen?.({ type: 'open' });
      return;
    }
    clearInterval(this.look);
    this.readyState = Line.CLOSED;
    const [, code, reason] = /^c(\d+) ?([^]*)$/.exec(s)!;
    if (code === '1006') this.onerror?.({ type: 'error' });
    this.onclose?.({ type: 'close', code: Number(code), reason, wasClean: code !== '1006' });
  }
  send(text: string): void {
    if (this.readyState === Line.CONNECTING) throw new Error('the line is not open yet');
    if (this.readyState === Line.OPEN) host()?.Send(this.id, text);
  }
  close(code = 1000, why = ''): void {
    if (this.readyState >= Line.CLOSING) return;
    this.readyState = Line.CLOSING;
    host()?.Close(this.id, code, why);
  }
}
g.WebSocket ??= Line;
/** Only for the secret of your seat (savedSeat.ts). */
g.crypto ??= {
  getRandomValues(to: Uint8Array) {
    const hex = host()!.Random(to.length);
    for (let i = 0; i < to.length; i++) to[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
    return to;
  },
};

/** Does a server answer there? A line to it tells the same as its own health page. */
export const answers = (url: string): Promise<boolean> =>
  new Promise((ok) => {
    const to = new Line(url);
    const end = (yes: boolean) => (ok(yes), to.close());
    to.onopen = () => end(true);
    to.onclose = () => end(false);
    setTimeout(() => end(false), 8000);
  });
