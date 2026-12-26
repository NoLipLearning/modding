import type { Incident } from '@ci/shared';
import { endingsFound } from '@ci/sim';
import { caseStamp, type SaveData } from '../saves';
import { el } from './dom';

export type RealCallsDeps = {
  calls: readonly Incident[];
  save(): SaveData;
  play(id: string): void;
  /** Picks the call for the co-op room and opens the co-op screen. */
  hostCoop(id: string): void;
};

/**
 * The strip of footage on a card: a still, and over it a short silent loop of the call
 * (`tools/film/cards.mjs` films both). A call with no film yet, or one that won't play, keeps the still.
 */
function footage(id: string): HTMLElement {
  const root = el('div', 'realShot');
  const still = el('img');
  still.src = `./menu/calls/${id}.webp`;
  still.alt = '';
  still.loading = 'lazy';
  still.addEventListener('error', () => root.remove());
  const film = el('video');
  film.muted = film.loop = film.playsInline = true;
  film.preload = 'none';
  film.src = `./menu/calls/${id}.webm`;
  film.setAttribute('aria-hidden', 'true');
  film.addEventListener('playing', () => film.classList.add('on'));
  film.addEventListener('error', () => film.remove());
  root.append(still, film);
  return root;
}

function card(inc: Incident, d: RealCallsDeps): HTMLElement {
  const stamp = caseStamp(d.save(), inc.id);
  const root = el('article', 'realCard');
  root.dataset.real = inc.id;
  const tape = el('div', 'realTape');
  tape.append(
    el('i', 'realRec'),
    el('span', '', inc.real!.practice ? 'Practice scene' : inc.briefing.caption),
  );
  const body = el('div', 'realBody');
  body.append(
    el('h3', 'realTitle', inc.title.split(':')[0]!),
    el('p', 'realBlurb', inc.real!.blurb),
    el('p', 'realBasis', inc.real!.basis),
  );
  if (inc.endings) {
    const ends = el('ul', 'realEnds');
    for (const e of inc.endings) {
      const found = !!stamp?.endings.includes(e.id);
      const li = el('li', found ? 'found' : '', found ? e.name : '???');
      if (found) li.title = e.text;
      ends.append(li);
    }
    body.append(ends, el('div', 'realCount', endingsFound(inc.endings, stamp)));
  }
  const play = el('button', 'btn', stamp ? 'Play it again' : 'Play');
  play.type = 'button';
  play.dataset.act = 'play';
  play.addEventListener('click', () => d.play(inc.id));
  const coop = el('button', 'btn2', 'Host in co-op');
  coop.type = 'button';
  coop.dataset.act = 'coop';
  coop.addEventListener('click', () => d.hostCoop(inc.id));
  const row = el('div', 'caseActions');
  row.append(play, coop);
  body.append(row);
  root.append(tape, footage(inc.id), body);
  return root;
}

/** The Real Calls screen: one card per call in content/real. */
export function bindRealCalls(root: HTMLElement, d: RealCallsDeps): { refresh(): void } {
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  // Films load and run only while their card is on show, so they cost nothing during a call.
  const seen = new IntersectionObserver((all) => {
    for (const { target, isIntersecting } of all) {
      const film = target as HTMLVideoElement;
      if (isIntersecting && !calm.matches) film.play().catch(() => {});
      else film.pause();
    }
  });
  return {
    refresh() {
      seen.disconnect();
      root.replaceChildren(...d.calls.map((c) => card(c, d)));
      for (const film of root.querySelectorAll('video')) seen.observe(film);
    },
  };
}
