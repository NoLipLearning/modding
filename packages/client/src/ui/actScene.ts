/**
 * Act out a scene with a friend (Eric, Dec 25): the lobby's picks, the clock over the picture while you
 * act, and the card that sends the film to the developers afterwards. The rules are in sim/actScene.ts.
 */
import {
  ACT_ROLES,
  ACT_SPOTS,
  actRole,
  actRolling,
  actSpot,
  actWaiting,
  officerName,
  type ActRole,
  type World,
} from '@ci/sim';
import type { ActPick } from '@ci/sim';
import type { BugClip } from '../bugClip';
import { GOWN_BLACK } from '../render/sculpt/palette';
import { el } from './dom';

/** Fills the two lists in the lobby and hands over what is picked. */
export function bindActPicks(start: (pick: ActPick) => void): void {
  const spot = document.getElementById('actSpot') as HTMLSelectElement;
  const role = document.getElementById('actRole') as HTMLSelectElement;
  spot.append(...ACT_SPOTS.map((s) => new Option(s.name, s.id)));
  role.append(...ACT_ROLES.map((r) => new Option(r.name, r.id)));
  document
    .getElementById('coopAct')!
    .addEventListener('click', () => start({ spot: spot.value, role: role.value }));
}

const clock = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

/** Who is who, for the player in seat `me`. */
export function castLine(w: World, me: number): string {
  const mine = actRole(w, me);
  const others = w.officers.flatMap((_o, i) => {
    if (i === me) return [];
    const r = actRole(w, i);
    return [`${officerName(w.officers[i]!, i)} is ${r ? r.is : 'the officer'}`];
  });
  return `You are ${mine ? mine.is : 'the officer'}. ${others.join('. ')}${others.length ? '.' : ''}`;
}

/** The lines over the picture: the ask before it starts, then the clock. Null: not acting. */
export function actLines(
  w: World | null,
  me: number,
  key: string,
  micOff: boolean,
): { head: string; text: string; rolling: boolean } | null {
  if (!w?.act) return null;
  const text = `${actSpot(w.opts.act?.spot).name}. ${castLine(w, me)}`;
  if (actRolling(w)) return { head: `FILMING ${clock(Math.ceil(w.act.left))}`, text, rolling: true };
  const n = actWaiting(w);
  if (w.act.yes.includes(me))
    return { head: 'Waiting for the others', text: `${n.yes} of ${n.of} said yes. ${text}`, rolling: false };
  return {
    head: `Press ${key} to start the scene`,
    text: `${text} The picture and everybody's voice are recorded for three minutes. The host can send the film to the people who make the game. Not OK with that? Press Esc and leave.${micOff ? ' Your microphone is off, so nobody will hear you.' : ''}`,
    rolling: false,
  };
}

export function createActHud() {
  const box = el('div', 'actHud');
  box.setAttribute('role', 'status');
  box.hidden = true;
  const head = el('b');
  const text = el('span');
  box.append(head, text);
  document.body.append(box);
  return {
    update(w: World | null, me: number, key: string, micOff: boolean): void {
      const l = actLines(w, me, key, micOff);
      if (box.hidden !== !l) box.hidden = !l;
      if (!l) return;
      if (head.textContent !== l.head) head.textContent = l.head;
      if (text.textContent !== l.text) text.textContent = l.text;
      box.classList.toggle('on', l.rolling);
    },
  };
}

export type ActCard = { seconds: number; spot: string; role: string };
type Sent = { ok: boolean; message: string };
/** A scene's film, and what has already arrived of it: trying again sends only the rest. */
export type ActedFilm = { film: Promise<BugClip[]>; spot: string; role: string; sent: Map<BugClip, string> };

/** Sends the film, then the words that belong to it. */
export async function sendScene(
  a: ActedFilm | null,
  words: string,
  d: {
    film(c: BugClip): Promise<string | null>;
    words(film: string): Promise<{ ok: true } | { ok: false; reason: string }>;
  },
): Promise<Sent> {
  const clips = (await a?.film) ?? [];
  if (!a || !clips.length)
    return { ok: false, message: 'There is no film: this browser could not record it.' };
  for (const c of clips) {
    if (a.sent.has(c)) continue;
    const id = await d.film(c);
    // Without the film there is nothing to make a call from.
    if (!id)
      return {
        ok: false,
        message: 'The film could not be sent. Try again, or save it to your Downloads instead.',
      };
    a.sent.set(c, id);
  }
  const secs = clips.reduce((n, c) => n + c.seconds, 0);
  const r = await d.words(
    `${Math.round(secs)} s, Sentry feedback ${clips.map((c) => a.sent.get(c)).join(', ')}`,
  );
  return r.ok
    ? { ok: true, message: 'Sent. Thank you both.' }
    : {
        ok: false,
        message: `The film arrived, your words did not. ${r.reason.replace(/\.?$/, '.')} Press Send it again.`,
      };
}
export type ActCardUi = { ask(a: ActCard): void; done(): void; hide(): void };

/** After the scene. The host decides what happens with the film; everybody else reads that. */
export function bindActCard(
  card: HTMLElement,
  d: { send(text: string): Promise<Sent>; save(): Promise<string>; leave(): void },
): ActCardUi {
  const button = (cls: string, text: string, press: () => void) => {
    const b = el('button', cls, text);
    b.type = 'button';
    b.addEventListener('click', press);
    return b;
  };
  const hide = () => {
    card.hidden = true;
    card.replaceChildren();
  };
  const leave = () => {
    hide();
    d.leave();
  };
  const show = (title: string, ...more: HTMLElement[]) => {
    const box = el('div', 'rateCard');
    box.setAttribute('role', 'dialog');
    box.setAttribute('aria-modal', 'true');
    box.setAttribute('aria-label', title);
    box.append(el('div', 'eyebrow', 'Act out a scene'), el('h2', 'screenTitle', title), ...more);
    card.replaceChildren(box);
    card.hidden = false;
  };
  window.addEventListener(
    'keydown',
    (e) => {
      if (card.hidden || e.code === 'F8') return;
      if (e.key === 'Tab') {
        const all = [...card.querySelectorAll<HTMLElement>('button:not(:disabled), textarea')];
        const at = all.indexOf(document.activeElement as HTMLElement);
        e.preventDefault();
        all[(at + (e.shiftKey ? -1 : 1) + all.length) % all.length]?.focus();
      }
      e.stopImmediatePropagation();
    },
    true,
  );
  return {
    hide,
    done() {
      const back = button('btn', 'Back to the lobby', leave);
      show(
        "That's a wrap",
        el('p', 'note', 'The host has the film and can send it to the people who make the game.'),
        back,
      );
      back.focus({ preventScroll: true });
    },
    ask(a) {
      const text = el('textarea');
      text.rows = 4;
      text.maxLength = 3000;
      text.placeholder = 'What was it about? Which part was the best?';
      text.setAttribute('aria-label', 'What was it about?');
      const status = el(
        'p',
        'note',
        `${clock(a.seconds)} filmed, with your voices. It goes only to the people who make the game.`,
      );
      status.setAttribute('role', 'status');
      const row = el('div', 'rateGo');
      const busy = (on: boolean) => row.querySelectorAll('button').forEach((b) => (b.disabled = on));
      const act = async (say: string, what: () => Promise<Sent>) => {
        busy(true);
        status.textContent = say;
        const r = await what().catch(() => ({ ok: false, message: 'That did not work. Try again.' }));
        if (card.hidden || !card.contains(row)) return;
        status.textContent = r.message;
        if (r.ok) row.replaceChildren(button('btn', 'Back to the lobby', leave));
        else busy(false);
      };
      row.append(
        button('btn', 'Send it', () => void act('Sending the film…', () => d.send(text.value.trim()))),
        button('btn2', 'Save it to my Downloads', () => {
          void d.save().then((m) => (status.textContent = m));
        }),
        button('btn2', 'Throw it away', leave),
      );
      show("That's a wrap", text, row, status);
      text.focus({ preventScroll: true });
    },
  };
}

/** The first-person sleeve of whoever plays somebody else: a long sleeve in its colour, else a bare arm. */
export const actSleeve = (l: ActRole['look']): number =>
  l.outfit === 'judge' ? GOWN_BLACK : l.outfit === 'robe' || l.outfit === 'hoodie' ? l.top : l.skin;
