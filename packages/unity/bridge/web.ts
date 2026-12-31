/**
 * What play.ts needs from a web page beyond page.ts: keys and a mouse, clocks that really ring, and content.ts's list
 * of files. page.ts stands still where nobody asked for more; this file goes over it, so it has to be imported first.
 */
import { filmed } from './record';
import { Canvas, clock } from './page';

type Any = Record<string, unknown>;
type Hear = (e: Any) => void;
const g = globalThis as unknown as Any;

// The engine in Unity has a console of its own that nobody can read: what the game tells it goes to Unity instead.
const say = (...a: unknown[]) =>
  (g.host as { Log(s: string): void } | undefined)?.Log(
    a.map((x) => (x instanceof Error ? (x.stack ?? x.message) : String(x))).join(' '),
  );
/** What the game calls an error is one for the crash reports too, where there are any (bridge/sentry.ts). */
const wrong = (...a: unknown[]) => {
  say(...a);
  const e = a.find((x) => x instanceof Error) as Error | undefined;
  (g.hosts as { reports?: { Crash(what: string, where: string): void } } | undefined)?.reports?.Crash(
    e ? `${e.name}: ${e.message}` : a.map(String).join(' '),
    e?.stack ?? '',
  );
};
if (g.host) g.console = { log: say, info: say, warn: say, error: wrong, debug: () => {} };

/** Something that can be listened to, like the page, the window and the screen. */
function ears() {
  const by = new Map<string, Set<Hear>>();
  return {
    addEventListener: (type: string, f: Hear) =>
      void (by.get(type) ?? by.set(type, new Set()).get(type)!).add(f),
    removeEventListener: (type: string, f: Hear) => void by.get(type)?.delete(f),
    dispatchEvent(e: Any) {
      for (const f of [...(by.get(e.type as string) ?? [])]) f(e);
      return true;
    },
  };
}

// ---- Clocks. Unity's own time moves them (`ring`), so a paused or slowly filmed game stays in step. ----
type Alarm = { at: number; f: () => void; every: number };
const alarms = new Map<number, Alarm>();
let frames: (() => void)[] = [];
let ids = 0;
const wait = (f: unknown, ms: unknown, again: boolean) => {
  if (typeof f !== 'function') return 0;
  const every = Math.max(again ? 4 : 0, Number(ms) || 0);
  alarms.set(++ids, { at: clock.now * 1000 + every, f: f as () => void, every: again ? every : -1 });
  return ids;
};
/** A fault in one alarm is told, and does not stop the others: a web page does the same. */
const safely = (f: () => void) => {
  try {
    f();
  } catch (e) {
    (g.console as Console).error(e);
  }
};
export function ring(now: number): void {
  clock.now = now;
  const ms = now * 1000;
  const due = [...alarms].filter(([, a]) => a.at <= ms).sort((a, b) => a[1].at - b[1].at);
  for (const [id, a] of due) {
    if (alarms.get(id) !== a) continue; // called off by one before it
    if (a.every < 0) alarms.delete(id);
    else a.at = Math.max(a.at + a.every, ms);
    safely(a.f);
  }
  const next = frames;
  frames = [];
  for (const f of next) safely(f);
}
const stop = (id: unknown) => void alarms.delete(id as number);
Object.assign(g, {
  setTimeout: (f: unknown, ms: unknown) => wait(f, ms, false),
  setInterval: (f: unknown, ms: unknown) => wait(f, ms, true),
  clearTimeout: stop,
  clearInterval: stop,
  requestAnimationFrame: (f: (t: number) => void) => frames.push(() => f(clock.now * 1000)),
});

// ---- The page, the window and the picture you click on. ----
export const screen = Object.assign(new Canvas(), ears(), {
  captureStream: filmed,
  requestPointerLock() {
    page.pointerLockElement = screen;
    page.dispatchEvent({ type: 'pointerlockchange' });
  },
  /** The picture with the display on it, as large as fits in the middle of the window (HudUnity.cs). */
  getBoundingClientRect() {
    const [w, h] = [(g.innerWidth as number) || 1280, (g.innerHeight as number) || 720];
    const size = Math.min(w / 1280, h / 720);
    const [x, y, width, height] = [(w - 1280 * size) / 2, (h - 720 * size) / 2, 1280 * size, 720 * size];
    return { x, y, width, height, left: x, top: y, right: x + width, bottom: y + height };
  },
});
const page = Object.assign(g.document as Any, ears(), {
  pointerLockElement: null as unknown,
  exitPointerLock() {
    if (!page.pointerLockElement) return;
    page.pointerLockElement = null;
    page.dispatchEvent({ type: 'pointerlockchange' });
  },
});
const view = ears();
Object.assign(g, view, { window: g, screen: { width: 1280, height: 720 }, devicePixelRatio: 1 });
g.location ??= { search: '', href: '', hostname: '', origin: '' };
g.navigator ??= { userAgent: '', platform: '', language: 'en' };
g.AbortSignal ??= { any: () => ({}), timeout: () => ({}) };
/** The settings somebody can put behind the web address. There is no address here, so there are none. */
g.URLSearchParams ??= class {
  get = () => null;
  has = () => false;
};

const send = (to: ReturnType<typeof ears>, type: string, more: Any) => {
  const e = {
    type,
    timeStamp: clock.now * 1000,
    target: null,
    preventDefault() {},
    stopPropagation() {},
    ...more,
  };
  to.dispatchEvent(e);
  if (to === screen) view.dispatchEvent(e);
};
/** What the player does, by the names a browser gives it: `KeyW`, `Space`; buttons 0 left, 1 middle, 2 right. */
export const hands = {
  key: (code: string, down: boolean, repeat = false) =>
    send(view, down ? 'keydown' : 'keyup', { code, repeat }),
  button: (button: number, down: boolean) => send(screen, down ? 'mousedown' : 'mouseup', { button }),
  move: (movementX: number, movementY: number) => send(screen, 'mousemove', { movementX, movementY }),
  scroll: (deltaY: number) => send(screen, 'wheel', { deltaY }),
  /** Another window came to the front: every key is let go. */
  away: () => send(view, 'blur', {}),
  /** The game is about to end: a browser says so to a page that closes. */
  leave: () => send(view, 'pagehide', {}),
  /** The mouse got free without the game asking for it. */
  loose: () => (page.exitPointerLock as () => void)(),
};
/** Is the mouse held by the game (Unity hides it and keeps it in the window)? */
export const held = (): boolean => !!page.pointerLockElement;
