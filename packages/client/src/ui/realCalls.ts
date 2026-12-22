import type { Incident } from '@ci/shared';
import { endingsFound } from '@ci/sim';
import { caseStamp, type SaveData } from '../saves';
import { el } from './dom';

export type RealCallsDeps = {
  calls: readonly Incident[];
  save(): SaveData;
  play(id: string): void;
};

/** One line for the title screen's button. */
export function realNote(calls: readonly Incident[]): string {
  const n = calls.filter((c) => !c.real?.practice).length;
  return n ? `Rebuilt from bodycam video · ${n} ${n === 1 ? 'call' : 'calls'}` : 'One practice scene so far';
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
  body.append(play);
  root.append(tape, body);
  return root;
}

/** The Real Calls screen: one card per call in content/real. */
export function bindRealCalls(root: HTMLElement, d: RealCallsDeps): { refresh(): void } {
  return { refresh: () => root.replaceChildren(...d.calls.map((c) => card(c, d))) };
}
