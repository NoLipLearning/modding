import type { VoiceAction } from '../voiceCommands';
import { speechCtor } from '../voiceCommands';
import { createCapture, rms, type Clip } from './capture';
import { interpret } from './intent';
import { createOfflineListener, type Listener } from './offline';

/** Mic mode: hold the mic key, say it, let go. See docs/mic-mode.md. */

/** A recognised phrase must arrive within this long after you let go, or the suspect says "...what?". */
const DEADLINE_MS = 900;
/** The offline listener thinks on this computer; a slow laptop's first phrase can take a moment. */
const OFFLINE_DEADLINE_MS = 2500;
/** The pick-a-line menu plays its highlighted line by itself after this long. */
const MENU_S = 4;
/** A press shorter than this is a tap (it confirms the menu) rather than a talk. */
const TAP_MS = 220;
const REPORTS = 'ci.micReports';

export type MicHud = {
  /** Why mic mode can't work right now, if so. */
  problem?: 'denied' | 'none' | 'unsupported';
  /** The offline listener is still downloading (0..100); talking waits for it. */
  loading?: number;
  /** The offline listener is turning what you said into words. */
  thinking: boolean;
  holding: boolean;
  /** 0..1 loudness for the level meter. */
  level: number;
  /** What was heard (live while talking). */
  text: string;
  /** The suspect's answer when nothing was understood. */
  what: boolean;
  /** The best-guess menu. */
  menu: { labels: string[]; sel: number } | null;
  /** The order that was understood, shown for a moment before the reply. */
  chip: string | null;
  /** Too quiet to hear. */
  quiet: boolean;
  /** Wrong-order report was just sent. */
  reported: boolean;
};

export type MicDeps = {
  enabled: () => boolean;
  key: () => string;
  /** Orders that make sense right now. */
  allowed: (a: VoiceAction) => boolean;
  /** The words an order is said with, for the chip and the menu. */
  label: (a: VoiceAction) => string;
  /** An order was understood: say it (with the player's voice if there is a clip). */
  act: (a: VoiceAction, clip: Clip | null, heard: string) => void;
  /** True while the game is paused or the officer is down. */
  blocked: () => boolean;
  /** Which listener the player chose (Settings). Default: offline, on this computer. */
  listener?: () => 'offline' | 'browser';
  /** Tests: a stand-in for the offline listener. */
  offline?: Listener;
};

export function createMic(d: MicDeps) {
  const cap = createCapture();
  const Ctor = speechCtor();
  const offline = d.offline ?? createOfflineListener();
  /** How this talk will be heard: on this computer, by the browser, wait for the download, or not at all. */
  const route = (): 'offline' | 'browser' | 'wait' | 'none' => {
    const want = d.listener?.() ?? 'offline';
    if (want === 'offline' && offline.state === 'ready') return 'offline';
    if (Ctor) return 'browser';
    if (want === 'offline' && offline.state !== 'failed') return 'wait';
    return 'none';
  };
  let using: 'offline' | 'browser' | 'wait' = 'browser';
  let thinking = false;
  let down = 0;
  let rec: { stop(): void; abort?(): void } | null = null;
  let text = '';
  let alts: string[] = [];
  let finish: (() => void) | null = null;
  let misses = 0;
  let what = 0;
  let chip: { label: string; until: number } | null = null;
  let menu: { opts: VoiceAction[]; sel: number; left: number; clip: Clip | null; heard: string } | null =
    null;
  let quiet = 0;
  let reported = 0;
  let last: { heard: string; action: VoiceAction | null; at: number } | null = null;
  let t = 0;

  function listen(): void {
    text = '';
    alts = [];
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = 'en-US';
    r.continuous = false;
    r.interimResults = true;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        text = res[0]?.transcript?.trim() ?? text;
        alts = [];
        for (let k = 0; k < res.length; k++) alts.push(res[k]!.transcript);
      }
    };
    r.onerror = () => {};
    r.onend = () => {
      if (rec === r) rec = null;
      finish?.();
    };
    rec = r;
    try {
      r.start();
    } catch {
      rec = null;
    }
  }

  function resolve(clip: Clip | null): void {
    const heard = text;
    if (!heard) {
      // Heard nothing at all: too quiet (mic OK but no level) or just a miss.
      if (!clip || clip.seconds < 0.25) return;
      misses += 1;
      what = t + 1.6;
      return;
    }
    // The best of the recogniser's alternatives that means something.
    let verdict = interpret(heard, d.allowed, misses);
    for (const alt of alts) {
      if (verdict.kind === 'match') break;
      const v = interpret(alt, d.allowed, misses);
      if (v.kind === 'match') verdict = v;
    }
    if (verdict.kind === 'match') {
      misses = 0;
      last = { heard, action: verdict.action, at: t };
      chip = { label: d.label(verdict.action), until: t + 1.5 };
      d.act(verdict.action, clip, heard);
    } else if (verdict.kind === 'menu') {
      last = { heard, action: null, at: t };
      menu = { opts: verdict.options, sel: 0, left: MENU_S, clip, heard };
    } else {
      misses += 1;
      last = { heard, action: null, at: t };
      what = t + 1.6;
    }
  }

  function press(): void {
    if (!d.enabled() || d.blocked()) return;
    down = performance.now();
    void cap.open().then((ok) => {
      if (!ok || !down) return;
      cap.begin();
      const r = route();
      using = r === 'offline' || r === 'wait' ? r : 'browser';
      text = '';
      alts = [];
      if (r === 'browser') listen();
    });
  }

  function release(): void {
    const held = down ? performance.now() - down : 0;
    down = 0;
    if (!cap.holding) return;
    if (held < TAP_MS) {
      cap.end();
      rec?.abort?.();
      rec = null;
      if (menu) confirm();
      return;
    }
    const clip = cap.end();
    // Still downloading the listener and no browser one to borrow: the HUD says so, nothing is judged.
    if (using === 'wait') return;
    const tooQuiet = !!clip && rms(clip.samples) < 0.01;
    if (tooQuiet) quiet = t + 2.5;
    if (using === 'offline' && route() === 'offline') {
      // Silence makes small models invent words, so a near-silent or tiny clip is never sent.
      if (!clip || tooQuiet || clip.seconds < 0.25) return resolve(clip);
      thinking = true;
      let settled = false;
      const done = (heard: string | null) => {
        if (settled) return;
        settled = true;
        thinking = false;
        text = heard ?? '';
        alts = text ? [text] : [];
        resolve(clip);
      };
      setTimeout(() => done(null), OFFLINE_DEADLINE_MS);
      void offline.hear(clip).then(done);
      return;
    }
    let done = false;
    const go = () => {
      if (done) return;
      done = true;
      finish = null;
      resolve(clip);
    };
    finish = go;
    if (!rec) go();
    else {
      rec.stop();
      setTimeout(go, DEADLINE_MS);
    }
  }

  function confirm(): void {
    if (!menu) return;
    const m = menu;
    menu = null;
    const a = m.opts[m.sel];
    if (a && d.allowed(a)) {
      misses = 0;
      last = { heard: m.heard, action: a, at: t };
      chip = { label: d.label(a), until: t + 1.5 };
      d.act(a, m.clip, m.heard);
    }
  }

  function report(): void {
    if (!last || t - last.at > 8) return;
    try {
      const all = JSON.parse(localStorage.getItem(REPORTS) ?? '[]') as unknown[];
      all.push({ ...last, at: Date.now() });
      localStorage.setItem(REPORTS, JSON.stringify(all.slice(-50)));
    } catch {
      /* private window: the report is lost */
    }
    reported = t + 1.5;
    last = null;
  }

  const isTarget = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    return !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  };
  window.addEventListener('keydown', (e) => {
    if (isTarget(e)) return;
    if (e.code === d.key() && !e.repeat) press();
    else if (e.code === 'Backspace' && d.enabled()) report();
  });
  window.addEventListener('keyup', (e) => {
    if (e.code === d.key()) release();
  });
  window.addEventListener('blur', () => {
    if (cap.holding) release();
  });

  return {
    /** Per frame. */
    update(dt: number): void {
      t += dt;
      cap.decay(dt);
      if (d.enabled() && (d.listener?.() ?? 'offline') === 'offline') offline.warm();
      if (menu) {
        menu.left -= dt;
        if (menu.left <= 0 || d.blocked()) confirm();
      }
      if (!d.enabled() && cap.state === 'ready' && !cap.holding) cap.close();
    },
    /** Mouse wheel while the menu is open: true if it was used here. */
    scroll(dir: number): boolean {
      if (!menu || !dir) return false;
      menu.sel = (menu.sel + (dir > 0 ? 1 : -1) + menu.opts.length) % menu.opts.length;
      menu.left = MENU_S;
      return true;
    },
    get menuOpen(): boolean {
      return !!menu;
    },
    /** Opens the mic ahead of time (the test screen asks after a click). */
    open: () => cap.open(),
    get captureState() {
      return cap.state;
    },
    get level() {
      return cap.level;
    },
    get supported() {
      return route() !== 'none';
    },
    /** Which listener a talk would use right now (for tests and the dev menu). */
    get route() {
      return route();
    },
    hud(): MicHud {
      const r = route();
      const problem: MicHud['problem'] =
        cap.state === 'denied'
          ? 'denied'
          : cap.state === 'none'
            ? 'none'
            : r === 'none'
              ? 'unsupported'
              : undefined;
      return {
        ...(problem ? { problem } : {}),
        ...(r === 'wait' ? { loading: offline.progress } : {}),
        thinking,
        holding: cap.holding,
        level: cap.level,
        text,
        what: what > t,
        menu: menu ? { labels: menu.opts.map((a) => d.label(a)), sel: menu.sel } : null,
        chip: chip && chip.until > t ? chip.label : null,
        quiet: quiet > t,
        reported: reported > t,
      };
    },
    /** Tests: feeds a finished phrase as if it had been heard. */
    _hear(heard: string, clip: Clip | null = null): void {
      text = heard;
      alts = [heard];
      resolve(clip);
    },
    close: () => cap.close(),
  };
}
export type Mic = ReturnType<typeof createMic>;
