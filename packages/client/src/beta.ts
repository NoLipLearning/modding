/**
 * Anonymous beta numbers (friends-beta plan, B2): the game counts a few events and sends them in
 * small batches to the server's `POST /stats` (see packages/server/src/stats.ts). Nothing personal:
 * an event is a type and at most one word or number from a fixed list, plus a random id made once
 * per browser. Settings > "Share anonymous numbers" turns it off, and then nothing is sent at all.
 */
import { reportUrl } from './report';

export type BetaEvent =
  | { type: 'session' }
  | { type: 'start'; what: 'ride' | 'shift' | 'daily' | 'case' | 'quick' }
  | { type: 'shiftDone'; n: number }
  | { type: 'callDone'; grade: string }
  | { type: 'quit'; where: string }
  | { type: 'laugh' | 'again'; answer: 'yes' | 'maybe' | 'no' }
  | { type: 'fun'; score: number };

const ID_KEY = 'ci-beta-id';
export const NOTICE_KEY = 'ci-beta-notice';
/** Seconds between batches while playing. */
export const SEND_EVERY = 30;

type Sender = (url: string, body: string, closing: boolean) => void;
const defaultSender: Sender = (url, body, closing) => {
  // The page is closing: sendBeacon still gets it out. Otherwise a plain text/plain fetch (no preflight).
  if (closing && navigator.sendBeacon?.(url, new Blob([body], { type: 'text/plain' }))) return;
  void fetch(url, { method: 'POST', body, headers: { 'content-type': 'text/plain' }, keepalive: true }).catch(
    () => undefined,
  );
};

function storedId(store: Storage | null): string {
  try {
    const had = store?.getItem(ID_KEY);
    if (had && /^[a-z0-9]{8,40}$/.test(had)) return had;
    const id = Array.from(crypto.getRandomValues(new Uint8Array(12)), (b) => (b % 36).toString(36)).join('');
    store?.setItem(ID_KEY, id);
    return id;
  } catch {
    return 'nostorage0';
  }
}

export function createBeta(opts: {
  enabled: () => boolean;
  url?: string;
  send?: Sender;
  store?: Storage | null;
}) {
  const store = opts.store === undefined ? (globalThis.localStorage ?? null) : opts.store;
  const send = opts.send ?? defaultSender;
  const url = opts.url ?? reportUrl().replace(/\/report$/, '/stats');
  let queue: BetaEvent[] = [];
  let id: string | null = null;
  const flush = (closing = false) => {
    if (!queue.length) return;
    const events = queue;
    queue = [];
    if (!opts.enabled()) return;
    id ??= storedId(store);
    send(url, JSON.stringify({ id, events }), closing);
  };
  return {
    /** Counts one event (dropped at once when sharing is off). */
    track(e: BetaEvent): void {
      if (!opts.enabled()) return;
      queue.push(e);
      if (queue.length >= 40) flush();
    },
    flush,
    /** The page is closing: the quit point, then everything left. */
    close(where: string): void {
      if (!opts.enabled()) return;
      queue.push({ type: 'quit', where });
      flush(true);
    },
    get pending(): number {
      return queue.length;
    },
  };
}

/** Where a player was when they closed the game, in the words the server knows. */
export function quitWhere(mode: string, onShift: boolean, rideAlong: boolean, onCall: boolean): string {
  if (mode === 'play') return rideAlong ? 'ride' : onShift ? (onCall ? 'call' : 'shift') : 'call';
  if (mode === 'review' || mode === 'video') return 'review';
  if (mode === 'menu') return 'menu';
  return 'other';
}
