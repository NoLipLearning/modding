/** A career with something in it is never lost, whatever the menus (Front/App/Menus.cs) write over the save or the settings. */
import { old, pageData } from '../old.mjs';

export async function ask() {
  const { saves, content } = await old({
    files: { saves: 'client/src/saves.ts', content: 'client/src/content.ts' },
  });
  const played = (name, calls) => {
    let s = saves.emptySave();
    s = { ...s, profile: { ...s.profile, name } };
    for (let i = 0; i < calls; i++)
      s = saves.recordRun(s, { incidentId: `call-${i % 5}`, score: 60 + i, grade: 'B', outcome: 'cuffed', at: 1.79e12 + i * 1e6 }).save; // prettier-ignore
    return { ...s, career: { ...s.career, xp: 100 * calls } };
  };
  const S = JSON.stringify;
  const [mine, other] = [S(played('Mine', 27)), S(played('Other', 3))];
  const hinted = (t) => S(saves.withTutorial(saves.importSave(t), 'hint.use', 1));
  /** What the next start finds: the save, what was put aside, what could not be read, and the volume when it was changed. */
  const want = {
    nothing: [mine],
    'pictures and the end': [mine],
    settings: [mine, '', '', 0.3],
    hint: [hinted(mine)],
    'no save': [mine],
    'import once': [mine],
    import: [hinted(other), mine, '', 0.3],
    'reset once': [mine],
    reset: [hinted(S(saves.emptySave())), mine],
    unreadable: [hinted(S(saves.emptySave())), '', mine.slice(0, Math.floor(mine.length / 2))],
  };
  return {
    text: S({ page: pageData(), mine, other, calls: content.PLAY_INCIDENTS }),
    check(got) {
      for (const g of got) {
        // An old save's XP is worked out anew; its calls are all there, and the old file is still where it was.
        if (g.name === 'from version 2') {
          if (
            g.save.career.calls !== 27 ||
            g.save.history.length !== 20 ||
            g.save.tutorials['hint.use'] !== 1
          )
            return `${g.name}: ${S(g.save.career)}`;
          continue;
        }
        const [save, before = '', unread = '', volume] = want[g.name];
        const same = (a, b) => S(JSON.parse(a)) === S(b);
        if (!same(save, g.save)) return `${g.name}: the save is ${S(g.save).slice(0, 400)}`;
        if (g.before !== before) return `${g.name}: put aside ${g.before.slice(0, 200) || 'nothing'}`;
        if (g.unread !== unread) return `${g.name}: unreadable ${g.unread.slice(0, 200) || 'nothing'}`;
        if (volume && JSON.parse(g.settings).volume !== volume) return `${g.name}: settings ${g.settings}`;
      }
      return got.length === 11 ? null : `${got.length} games in place of 11`;
    },
  };
}
