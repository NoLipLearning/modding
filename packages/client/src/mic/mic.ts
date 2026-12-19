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
/** An unconfirmed suggestion expires without taking action. */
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

export type LocalRecognizer = (clip: Clip, signal: AbortSignal) => Promise<string> | string;
export type MicDeps = {
  context?: (text: string) => VoiceAction | null;
  session?: () => unknown;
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
    if (local || externalInput) return 'offline';
    const want = d.listener?.() ?? 'offline';
    if (want === 'offline' && offline.state === 'ready') return 'offline';
    if (Ctor) return 'browser';
    if (want === 'offline' && offline.state !== 'failed') return 'wait';
    return 'none';
  };
  let using: 'offline' | 'browser' | 'wait' = 'browser';
  let thinking = false;
  let down = 0;
  let epoch = 0;
  let local: LocalRecognizer | undefined;
  let request: AbortController | undefined;
  let session: unknown;
  function cancel() {
    thinking = false;
    request?.abort();
    request = undefined;
    epoch++;
    down = 0;
    finish = null;
    const r = rec;
    rec = null;
    r?.abort?.();
    if (cap.holding) cap.end();
    text = '';
    alts = [];
    menu = null;
    misses = 0;
    chip = null;
    last = null;
    what = 0;
  }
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
    const token = epoch;
    text = '';
    alts = [];
    if (local || !Ctor) return;
    const r = new Ctor();
    r.lang = 'en-US';
    r.continuous = false;
    r.interimResults = true;
    r.maxAlternatives = 3;
    r.onresult = (e) => {
      if (token !== epoch || rec !== r) return;
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const res = e.results[i]!;
        text = res[0]?.transcript?.trim() ?? text;
        alts = [];
        for (let k = 0; k < res.length; k++) alts.push(res[k]!.transcript);
      }
    };
    r.onerror = () => {};
    r.onend = () => {
      if (token !== epoch || rec !== r) return;
      rec = null;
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
    const match = (words: string) => {
      const contextual = d.context?.(words);
      return contextual && d.allowed(contextual)
        ? { kind: 'match' as const, action: contextual, guess: false }
        : interpret(words, d.allowed, misses);
    };
    let verdict = match(heard);
    for (const alt of alts) {
      if (verdict.kind === 'match') break;
      const v = match(alt);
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
    thinking = false;
    request?.abort();
    request = undefined;
    const token = ++epoch;
    const old = rec;
    rec = null;
    old?.abort?.();
    finish = null;
    session = d.session?.();
    down = performance.now();
    void cap.open().then((ok) => {
      if (!ok || token !== epoch || !down || d.blocked() || !d.enabled()) return;
      cap.begin();
      const r = route();
      using = r === 'offline' || r === 'wait' ? r : 'browser';
      text = '';
      alts = [];
      if (r === 'browser') listen();
    });
  }

  function release(): void {
    if (d.blocked() || !d.enabled() || session !== d.session?.()) {
      cancel();
      return;
    }
    const held = down ? performance.now() - down : 0;
    down = 0;
    if (!cap.holding) return;
    if (held < TAP_MS) {
      cap.end();
      ++epoch;
      rec?.abort?.();
      rec = null;
      if (menu) confirm();
      return;
    }
    menu = null;
    const clip = cap.end();
    const token = epoch;
    // Still downloading the listener and no browser one to borrow: the HUD says so, nothing is judged.
    if (using === 'wait') return;
    const tooQuiet = !!clip && rms(clip.samples) < 0.01;
    if (tooQuiet) quiet = t + 2.5;
    if (!local && using === 'offline' && route() === 'offline') {
      // Silence makes small models invent words, so a near-silent or tiny clip is never sent.
      if (!clip || tooQuiet || clip.seconds < 0.25) return resolve(clip);
      thinking = true;
      let settled = false;
      const done = (heard: string | null) => {
        if (settled || token !== epoch) return;
        settled = true;
        thinking = false;
        if (session !== d.session?.() || d.blocked() || !d.enabled()) return;
        text = heard ?? '';
        alts = text ? [text] : [];
        resolve(clip);
      };
      setTimeout(() => done(null), OFFLINE_DEADLINE_MS);
      void offline.hear(clip).then(done, () => done(null));
      return;
    }
    let done = false;
    const go = () => {
      if (done || token !== epoch || session !== d.session?.() || !d.enabled() || d.blocked()) return;
      done = true;
      finish = null;
      ++epoch;
      rec = null;
      resolve(clip);
    };
    finish = go;
    if (local) {
      if (!clip || (quiet > t && rms(clip.samples) < 0.01)) {
        finish = null;
        return;
      }
      const controller = (request = new AbortController()),
        recognize = local;
      const expire = setTimeout(() => {
        controller.abort();
        go();
      }, DEADLINE_MS);
      void Promise.resolve()
        .then(() => recognize(clip, controller.signal))
        .then((words) => {
          if (token === epoch && !controller.signal.aborted) text = words.trim();
        })
        .catch(() => {
          /* a local failure never uploads audio to another provider */
        })
        .finally(() => {
          clearTimeout(expire);
          if (request === controller) request = undefined;
          go();
        });
    } else if (!rec) go();
    else {
      try {
        rec.stop();
      } catch {
        go();
      }
      setTimeout(go, DEADLINE_MS);
    }
  }

  function confirm(): void {
    if (!menu) return;
    const m = menu;
    menu = null;
    if (d.blocked() || !d.enabled() || session !== d.session?.()) return;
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

  let externalInput = false;
  const isTarget = (e: KeyboardEvent) => {
    const el = e.target as HTMLElement | null;
    return !!el && /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName);
  };
  window.addEventListener('keydown', (e) => {
    if (isTarget(e)) return;
    if (e.code === d.key() && !e.repeat) {
      if (!externalInput) press();
      else if (menu) confirm();
    } else if (e.code === 'Backspace' && d.enabled()) report();
  });
  window.addEventListener('keyup', (e) => {
    if (!externalInput && e.code === d.key()) release();
  });
  window.addEventListener('blur', () => {
    cancel();
  });

  return {
    /** Per frame. */
    update(dt: number): void {
      t += dt;
      cap.decay(dt);
      if ((menu || down || finish || thinking) && (session !== d.session?.() || d.blocked() || !d.enabled()))
        cancel();
      if (!local && !externalInput && d.enabled() && (d.listener?.() ?? 'offline') === 'offline')
        offline.warm();
      if (menu) {
        menu.left -= dt;
        if (menu.left <= 0) menu = null;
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
      const problem: MicHud['problem'] = externalInput
        ? undefined
        : cap.state === 'denied'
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
    setLocalRecognizer(recognize: LocalRecognizer | undefined) {
      cancel();
      externalInput = false;
      local = recognize;
    },
    setExternalInput(active: boolean) {
      cancel();
      externalInput = active;
      if (active) cap.close();
    },
    /** Entry for a local recognizer that already owns push-to-talk. Final results only. */
    acceptTranscript(heard: string, clip: Clip | null = null) {
      if (!d.enabled() || d.blocked() || !heard.trim()) return;
      const same = session === d.session?.();
      const previous = misses;
      cancel();
      if (same) misses = previous;
      session = d.session?.();
      text = heard.trim();
      alts = [text];
      resolve(clip);
    },
    /** Tests: feeds a finished phrase as if it had been heard. */
    _hear(heard: string, clip: Clip | null = null): void {
      session = d.session?.();
      text = heard;
      alts = [heard];
      resolve(clip);
    },
    close: () => {
      cancel();
      cap.close();
    },
  };
}
export type Mic = ReturnType<typeof createMic>;
