/* global document */
/** The boards of calls and what plays behind the menu: ui/cases, realCalls, realSources and backdrop, in one page. */
import { play, someSave } from '../ui.mjs';

export async function ask() {
  const p = await play({
    seed: 31,
    files: {
      cases: 'client/src/ui/cases.ts', real: 'client/src/ui/realCalls.ts', sources: 'client/src/ui/realSources.ts', backdrop: 'client/src/ui/backdrop.ts',
      saves: 'client/src/saves.ts', content: 'client/src/content.ts',
    }, // prettier-ignore
  });
  const { d, hear, own, act, saves, dom } = p;
  const { CASE_INCIDENTS, REAL_CALLS } = p.content;
  let save, board, reals, back;
  const deps = () => ({
    save: () => save,
    play: (id) => hear('play', id),
    hostCoop: (id) => hear('coop', id),
  });
  // One without its video, and one the player made: the lists of the game itself have neither.
  const listed = [...REAL_CALLS, { id: 'real-nobody', title: 'Nobody: a story' }, { id: 'real-in-use', title: 'In use' }, { id: 'x', title: 'Drill', real: { practice: true } }]; // prettier-ignore
  const bind = (text, films) => {
    save = saves.parseSave(JSON.parse(text));
    const $ = (id) => document.getElementById(id);
    board = p.cases.bindCases($('caseBoard'), { cases: CASE_INCIDENTS, ...deps() });
    reals = p.real.bindRealCalls($('realGrid'), { calls: REAL_CALLS, ...deps() });
    p.sources.showRealSources($('devRealSources'), listed);
    back = p.backdrop.bindBackdrop(films);
  };
  p.state = () => [back.covering, p.cases.boardNote(CASE_INCIDENTS, save), CASE_INCIDENTS.map((c) => p.cases.caseOpen(c.case, save))]; // prettier-ignore
  Object.assign(own, {
    save: (text) => (save = saves.parseSave(JSON.parse(text))) && undefined,
    board: () => board.refresh(),
    reals: () => reals.refresh(),
    back: (on) => back.show(on),
    on: (sel, hidden) => {
      const at = document.querySelector(sel).closest('section') ?? document.querySelector(sel);
      at.hidden = hidden;
    },
    ui: (z) => document.documentElement.style.setProperty('--ui', z),
  });
  const calls = [...CASE_INCIDENTS.map((c) => ({ id: c.id, ends: c.case.endings.map((e) => e.id) })), ...REAL_CALLS.map((c) => ({ id: c.id, ends: (c.endings ?? []).map((e) => e.id) }))]; // prettier-ignore
  const worlds = [['', someSave(d, { calls }), true], ['', saves.exportSave(saves.emptySave()), true], ['', someSave(d, { calls }), false]]; // prettier-ignore
  for (const world of worlds) {
    await p.fresh(...world.slice(0, 1), bind, ...world.slice(1));
    await act('on', '#caseBoard', false);
    await act('on', '#realGrid', false);
    await act('board');
    await act('reals');
    for (let i = 0; i < 130; i++) {
      const r = d.next();
      const films = [...dom.Film.all];
      if (r < 0.05) {
        // From one film to the next, and the static in between.
        await act('back', d.next() < 0.9);
        for (const what of ['playing', 'ended', 'playing']) {
          const f = d.pick([...dom.Film.all].filter((f) => f.playing && !f.src.includes('/calls/')));
          if (f) await act('film', f.roll, what);
        }
        for (let k = 0; k < 6; k++) await act('ring', d.pick([16, 40, 41, 90, 200]));
      } else if (r < 0.1) await p.touch('#caseBoard button, #realGrid button');
      else if (r < 0.16) await act('save', someSave(d, { calls }));
      else if (r < 0.22) await act('board');
      else if (r < 0.26) await act('reals');
      else if (r < 0.32) await act('back', d.next() < 0.75);
      else if (r < 0.35) await act('on', d.pick(['#caseBoard', '#realGrid']), d.next() < 0.4);
      else if (r < 0.45) await act('laid');
      else if (r < 0.5) await act('films');
      else if (r < 0.74 && films.length) {
        // Mostly the ones that are to run, and then the ones behind the menu.
        const now = films.filter((f) => f.playing);
        const menu = now.filter((f) => f.src.startsWith('./menu/') && !f.src.includes('/calls/'));
        const f = d.pick(d.next() < 0.7 && menu.length ? menu : now.length ? now : films);
        await act('film', f.roll, d.pick(['playing', 'playing', 'playing', 'ended', 'ended', 'error']));
      } else if (r < 0.75) {
        await act('rolls', false);
        await act('back', d.next() < 0.5);
        await act('rolls', true);
      } else if (r < 0.76) await act('ui', d.pick(['1', '1.25', '1.5']));
      else if (r < 0.77)
        await act('size', ...d.pick([[1280, 720], [900, 500]])); // prettier-ignore
      else await act('ring', d.pick([16, 33, 40, 41, 100, 300, 1000]));
    }
  }
  // Nothing loads: it gives up and shows the 3D.
  await p.fresh('', bind, saves.exportSave(saves.emptySave()), true);
  await act('back', true);
  for (let i = 0; i < 6; i++) for (const f of [...dom.Film.all]) await act('film', f.roll, 'error');
  await act('back', false);
  await act('back', true);
  return p.answer({ cases: CASE_INCIDENTS.map((c) => ({ id: c.id, case: c.case })), reals: REAL_CALLS.map((c) => ({ id: c.id, title: c.title, briefing: c.briefing, real: c.real, endings: c.endings })), listed }); // prettier-ignore
}
