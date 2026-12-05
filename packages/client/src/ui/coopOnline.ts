import { serverUrl } from '../net/coop';

/**
 * The online game's address (set at build time with VITE_GAME_URL, e.g. the Render link). Pages
 * that can't reach a co-op server point players there.
 */
export const ONLINE_GAME: string = (import.meta.env.VITE_GAME_URL as string | undefined) ?? '';

/** The health check next to a co-op WebSocket address: ws(s)://host/ws -> http(s)://host/health. */
export function healthUrl(ws: string): string {
  const u = new URL(ws);
  u.protocol = u.protocol === 'wss:' ? 'https:' : 'http:';
  u.pathname = u.pathname.replace(/\/ws\/?$/, '') + '/health';
  u.search = '';
  return u.toString();
}

export type ServerState = 'checking' | 'waking' | 'ready' | 'missing';

/**
 * The top of the Co-op screen: whether the co-op server is up. A free hosted server sleeps when
 * nobody plays and takes about a minute to wake, so this keeps checking for a while before it
 * says the server can't be found.
 */
export function bindCoopOnline(
  el: HTMLElement,
  opts: { url?: () => string; fetch?: typeof fetch; every?: number; tries?: number } = {},
): { state(): ServerState; check(): void } {
  const url = opts.url ?? (() => serverUrl());
  const get = opts.fetch ?? ((u: string, i?: RequestInit) => fetch(u, i));
  const every = opts.every ?? 5000;
  // A hosted server (this page came from it, or ?server= names one) may be asleep: keep trying for
  // about 90 s, longer than a free server takes to wake. Elsewhere one try is enough.
  const hosted =
    document.querySelector('meta[name="coop-server"]')?.getAttribute('content') === 'same-origin' ||
    new URLSearchParams(location.search).has('server');
  const tries = opts.tries ?? (hosted ? 18 : 1);
  let state: ServerState = 'checking';
  let timer: ReturnType<typeof setTimeout> | null = null;
  let run = 0;
  /** When this wake-up started, for the seconds counter; and the timer that ticks it. */
  let wakeAt = 0;
  let tick: ReturnType<typeof setInterval> | null = null;

  const draw = () => {
    el.hidden = false;
    el.dataset.state = state;
    const dot = document.createElement('span');
    dot.className = 'dot';
    const text = document.createElement('span');
    text.className = 'txt';
    const lines: Record<ServerState, string> = {
      checking: 'Looking for the co-op server…',
      waking: `Waking the co-op server up (${Math.round((Date.now() - wakeAt) / 1000)} s). It naps when nobody plays and usually needs under a minute.`,
      ready: 'Co-op server online. Host a room and send your friends the invite link.',
      missing: ONLINE_GAME
        ? 'Co-op isn’t available on this page. Play co-op on the online game:'
        : 'No co-op server found. Co-op needs the online game, or the server running on this computer.',
    };
    text.textContent = lines[state];
    const parts: Node[] = [dot, text];
    if (state === 'missing' && ONLINE_GAME) {
      const a = document.createElement('a');
      a.href = ONLINE_GAME;
      a.target = '_blank';
      a.rel = 'noopener';
      a.textContent = ONLINE_GAME.replace(/^https?:\/\//, '').replace(/\/$/, '');
      parts.push(a);
    }
    if (state === 'missing') {
      const retry = document.createElement('button');
      retry.type = 'button';
      retry.className = 'btn2';
      retry.textContent = 'Try again';
      retry.addEventListener('click', () => check());
      parts.push(retry);
    }
    el.replaceChildren(...parts);
  };

  async function ping(): Promise<boolean> {
    try {
      const ctl = new AbortController();
      const t = setTimeout(() => ctl.abort(), 8000);
      const res = await get(healthUrl(url()), { signal: ctl.signal, cache: 'no-store' });
      clearTimeout(t);
      return res.ok;
    } catch {
      return false;
    }
  }

  function check(): void {
    if (timer) clearTimeout(timer);
    const mine = ++run;
    let n = 0;
    wakeAt = Date.now();
    state = 'checking';
    draw();
    const step = async () => {
      const ok = await ping();
      if (mine !== run) return;
      n++;
      if (ok) state = 'ready';
      else if (n >= tries) state = 'missing';
      else state = 'waking';
      if (state === 'waking' && !tick) tick = setInterval(() => state === 'waking' && draw(), 1000);
      if (state !== 'waking' && tick) {
        clearInterval(tick);
        tick = null;
      }
      draw();
      if (state === 'waking') timer = setTimeout(() => void step(), every);
    };
    void step();
  }

  check();
  return { state: () => state, check };
}
