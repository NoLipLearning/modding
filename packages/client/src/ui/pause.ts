import type { Settings } from '../settings';
import { bindLiveSettings } from './menu';

const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

type View = 'main' | 'settings' | 'controls' | 'confirm' | 'bug';

export type PauseHooks = {
  resume(): void;
  /** Starts the call or shift over: with a new seed, or (`sameSeed`) the exact same one. */
  restart(sameSeed: boolean): void;
  quit(): void;
  /** Leave the ride-along tutorial for good (it counts as done). */
  skip(): void;
  /** Sends a bug report; resolves to what to tell the player. */
  report(text: string): Promise<{ ok: boolean; message: string }>;
  /** The bug screen just opened: keep the clip of the last seconds. */
  openBug?(): void;
};

/** What the pause screen is pausing: decides the wording and whether Restart is offered. */
export type PauseKind = {
  coop: boolean;
  /** You host the co-op room: leaving ends the call for everyone. */
  host?: boolean;
  shift: boolean;
  tutorial?: boolean;
  /** A Daily Shift: its seed is the day's, so there is only one restart, and it is a practice run. */
  daily?: 'official' | 'practice';
};

export type PauseUi = {
  show(kind: PauseKind): void;
  hide(): void;
  /** Straight to the bug report (F8). `now`: what changed in the game while it was being written. */
  openBug(now?: string): void;
  /** The bug report on its own, outside a call (menus, lobby, results): Back and Esc close it. */
  openBugAlone(now?: string): void;
  /** Open as the bug report on its own, not as a pause screen. */
  readonly alone: boolean;
  readonly visible: boolean;
};

const FOCUSABLE = 'button, select, textarea, input:not([type=hidden])';

/**
 * Wires the pause overlay in index.html: Resume, Restart, a small settings view, the controls list
 * and a confirmed Quit. Settings change live through `onChange`. Esc in a sub-view or on the confirm
 * step goes back; on the main view the game's own Esc handling resumes the call.
 */
export function bindPause(settings: Settings, onChange: () => void, hooks: PauseHooks): PauseUi {
  const root = $('pause');
  const views = [...root.querySelectorAll<HTMLElement>('section[data-view]')];
  const syncLive = bindLiveSettings(
    { quality: 'pQualitySel', volume: 'pVolumeRange', voice: 'pVoiceRange', sens: 'pSensRange' },
    settings,
    onChange,
  );
  // The controls list is the main menu's own; no second copy to keep up to date.
  const keys = document.querySelector('#menu .keys');
  if (keys) $('pauseKeys').replaceChildren(...[...keys.children].map((c) => c.cloneNode(true)));

  let kind: PauseKind = { coop: false, shift: false };
  let pending: (() => void) | null = null;
  /** Opened by the bug button outside a call: there is no pause screen to go back to. */
  let alone = false;
  const noun = () => (kind.shift ? 'shift' : 'call');

  /** The strip over the report: what happened in the game meanwhile. */
  const say = (now: string) => {
    $('bugNow').textContent = now;
    $('bugNow').hidden = !now;
  };

  function setView(v: View): void {
    views.forEach((s) => (s.hidden = s.dataset.view !== v));
    root.scrollTop = 0;
    const sec = views.find((s) => s.dataset.view === v)!;
    const first = sec.querySelector<HTMLElement>(
      v === 'main' ? '#pauseResume' : v === 'bug' ? '#bugText' : '.navBtn.primary, .back',
    );
    if (v === 'bug') {
      $('bugStatus').textContent = '';
      say('');
      hooks.openBug?.();
    }
    first?.focus({ preventScroll: true });
  }
  function ask(title: string, note: string, yes: string, action: () => void): void {
    $('pauseAsk').textContent = title;
    $('pauseAskNote').textContent = note;
    $('pauseYesText').textContent = yes;
    pending = action;
    setView('confirm');
  }

  root.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLElement>('[data-view]');
    if (b && b.tagName === 'BUTTON') {
      if (alone && b.dataset.view === 'main') ui.hide();
      else setView(b.dataset.view as View);
    }
  });
  $('pauseResume').addEventListener('click', hooks.resume);
  $('pauseRestart').addEventListener('click', () => {
    const lost = `Progress on this ${noun()} is lost.`;
    const note =
      kind.daily === 'official'
        ? `${lost} This is today's official run: a restart is a practice run, and the official result is lost.`
        : lost;
    ask(`Restart this ${noun()}?`, note, `Restart ${noun()}`, () => hooks.restart(false));
  });
  $('pauseSame').addEventListener('click', () =>
    ask(
      `Retry this ${noun()} with the same seed?`,
      `Progress is lost. Everything is rolled exactly as before: same people, same twists.`,
      'Retry same seed',
      () => hooks.restart(true),
    ),
  );
  $('pauseQuit').addEventListener('click', () =>
    ask(
      kind.coop ? 'Back to the lobby?' : `Quit this ${noun()}?`,
      kind.coop
        ? kind.host
          ? `This ends the ${noun()} for everyone. You all go back to the lobby, still in the room.`
          : `You go back to the lobby, still in the room. The ${noun()} goes on for your team, and your officer waits where they are. You can get back in from the lobby.`
        : `Progress on this ${noun()} is lost.`,
      kind.coop ? 'Back to lobby' : 'Quit to menu',
      hooks.quit,
    ),
  );
  $('pauseSkip').addEventListener('click', () =>
    ask(
      'Skip the tutorial?',
      'Sgt. Dozer goes back to his coffee. You can replay it from the title screen.',
      'Skip tutorial',
      hooks.skip,
    ),
  );
  $('pauseYes').addEventListener('click', () => pending?.());
  const bugText = $<HTMLTextAreaElement>('bugText');
  const bugSend = $<HTMLButtonElement>('bugSend');
  const bugStatus = $('bugStatus');
  bugSend.addEventListener('click', () => {
    const text = bugText.value.trim();
    if (!text) {
      bugStatus.textContent = 'Write a line or two about what happened first.';
      bugText.focus();
      return;
    }
    bugSend.disabled = true;
    bugStatus.textContent = 'Sending…';
    void hooks
      .report(text)
      .catch(() => ({ ok: false, message: 'It could not be sent. Try again in a moment.' }))
      .then((r) => {
        bugSend.disabled = false;
        bugStatus.textContent = r.message;
        if (r.ok) bugText.value = '';
      });
  });

  // Capture phase, so it runs before the game's own Esc handling.
  window.addEventListener(
    'keydown',
    (e) => {
      if (root.hidden) return;
      if (e.key === 'Escape' && views[0]!.hidden) {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (alone) ui.hide();
        else setView('main');
      } else if (e.key === 'Tab') {
        // Keep focus inside the overlay.
        const items = [...root.querySelectorAll<HTMLElement>(FOCUSABLE)].filter((el) => el.offsetParent);
        const at = items.indexOf(document.activeElement as HTMLElement);
        const next = items[(at + (e.shiftKey ? -1 : 1) + items.length) % items.length];
        e.preventDefault();
        // Not the game's Tab as well, which shows and hides the controls list.
        e.stopImmediatePropagation();
        next?.focus();
      }
      // The bug report over the video, the review or the menu: what is typed is for the report only
      // (C clipped the video, R restarted the call, Space paused it instead of typing a space).
      else if (alone) e.stopImmediatePropagation();
    },
    true,
  );

  const ui: PauseUi = {
    show(k) {
      alone = false;
      kind = k;
      syncLive();
      $('pauseEye').textContent = k.coop ? 'Co-op · bodycam paused' : 'Bodycam paused';
      $('pauseNote').textContent = k.coop
        ? 'The call goes on for your team. You stand still until you resume.'
        : `The ${noun()} is on hold.`;
      const restart = $('pauseRestart');
      restart.hidden = k.coop;
      // The Daily has one seed; its restart is always the same shift (as practice).
      $('pauseSame').hidden = k.coop || !!k.daily;
      $('pauseSkip').hidden = !k.tutorial;
      restart.querySelector('.nt')!.textContent = k.daily ? 'Restart as practice' : `Restart ${noun()}`;
      restart.querySelector('.nd')!.textContent = k.daily
        ? 'The same Daily shift, as a practice run'
        : `Same ${noun()}, new seed`;
      $('pauseQuit').querySelector('.nd')!.textContent = k.coop
        ? 'Back to the lobby'
        : `Leave this ${noun()}`;
      $('pauseQuit').querySelector('.nt')!.textContent = k.coop ? 'Back to lobby' : 'Quit to menu';
      root.hidden = false;
      setView('main');
    },
    openBug(now = '') {
      if (root.hidden) return;
      setView('bug');
      say(now);
    },
    openBugAlone(now = '') {
      alone = true;
      root.hidden = false;
      setView('bug');
      say(now);
    },
    get alone() {
      return alone && !root.hidden;
    },
    hide() {
      alone = false;
      root.hidden = true;
      pending = null;
      if (root.contains(document.activeElement)) (document.activeElement as HTMLElement).blur();
    },
    get visible() {
      return !root.hidden;
    },
  };
  return ui;
}
