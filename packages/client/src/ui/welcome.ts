/**
 * Getting in (friends-beta plan, B4): the small notes on the title screen that help a new tester
 * start without help. The beta stamp with the build, a "What's new" card for returning players after
 * an update, and a plain warning when the browser lacks something the game needs.
 */

/** Newest first. Add an entry when an update brings something a returning player should know. */
export const WHATS_NEW: { id: string; lines: string[] }[] = [
  {
    id: '2026-12-05',
    lines: [
      'A ride-along at three times of day, so your first shift is easier to learn.',
      'Two quick questions after some calls (did it make you laugh, would you play again).',
      'Settings: "Share anonymous numbers" can turn the beta counts off.',
    ],
  },
];
export const WHATS_NEW_KEY = 'ci-whats-new';

/** "Beta · build abc1234 · Fictional agency" (the date is left out to keep it short). */
export function stampText(build: string): string {
  const sha = build.split(' ')[0];
  return sha && sha !== 'dev' && sha !== 'local'
    ? `Beta · build ${sha} · Fictional agency`
    : 'Beta · Fictional agency';
}

/**
 * The entry to show, or null. New players never see one (everything is new to them): their first
 * visit just remembers the newest entry.
 */
export function whatsNewFor(
  seen: string | null,
  returning: boolean,
  list = WHATS_NEW,
): (typeof WHATS_NEW)[number] | null {
  const top = list[0];
  if (!top || seen === top.id || !returning) return null;
  return top;
}

export type BrowserCaps = { webgl2: boolean; recorder: boolean; mic: boolean };

/** What this browser can do, checked once on the title screen. */
export function browserCaps(): BrowserCaps {
  let webgl2 = false;
  try {
    webgl2 = !!document.createElement('canvas').getContext('webgl2');
  } catch {
    /* no canvas: treated as no WebGL 2 */
  }
  return {
    webgl2,
    recorder: typeof MediaRecorder !== 'undefined',
    mic: !!navigator.mediaDevices?.getUserMedia,
  };
}

/** Plain warnings for what is missing, most important first. Empty when all is well. */
export function browserWarnings(c: BrowserCaps): string[] {
  const out: string[] = [];
  if (!c.webgl2)
    out.push(
      'This browser cannot draw the game (no WebGL 2). Try a current Chrome, Edge or Firefox, and turn on hardware acceleration.',
    );
  if (!c.recorder) out.push('This browser cannot save clips of your calls. Everything else works.');
  if (!c.mic) out.push('This browser cannot use a microphone, so co-op voice is off. Everything else works.');
  return out;
}

function get(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}
function set(key: string, v: string): void {
  try {
    localStorage.setItem(key, v);
  } catch {
    /* private window: shown again next time */
  }
}

/** Fills the three notes. `returning` = this player has played before (a call or a shift). */
export function bindWelcome(o: { build: string; returning: boolean; caps?: BrowserCaps }): void {
  const stamp = document.getElementById('betaStamp');
  if (stamp) stamp.textContent = stampText(o.build);

  const card = document.getElementById('whatsNew');
  const entry = whatsNewFor(get(WHATS_NEW_KEY), o.returning);
  if (!entry) {
    if (WHATS_NEW[0]) set(WHATS_NEW_KEY, WHATS_NEW[0].id);
  } else if (card) {
    card.replaceChildren();
    const b = document.createElement('b');
    b.textContent = "What's new";
    const ul = document.createElement('ul');
    for (const line of entry.lines) {
      const li = document.createElement('li');
      li.textContent = line;
      ul.append(li);
    }
    const ok = document.createElement('button');
    ok.type = 'button';
    ok.id = 'whatsNewOk';
    ok.textContent = 'Got it';
    ok.addEventListener('click', () => {
      set(WHATS_NEW_KEY, entry.id);
      card.hidden = true;
    });
    card.append(b, ul, ok);
    card.hidden = false;
  }

  const warn = document.getElementById('browserWarn');
  const lines = browserWarnings(o.caps ?? browserCaps());
  if (warn && lines.length) {
    warn.textContent = lines.join(' ');
    warn.hidden = false;
  }
}
