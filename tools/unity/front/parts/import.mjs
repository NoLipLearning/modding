/** A career that the browser game itself saved as a file comes over, once, and takes nothing away. */
import { old, pageData } from '../old.mjs';

export async function ask() {
  const { saves } = await old({ files: { saves: 'client/src/saves.ts' } });
  const played = (name, calls) => {
    let s = saves.emptySave();
    s = { ...s, profile: { ...s.profile, name } };
    for (let i = 0; i < calls; i++)
      s = saves.recordRun(s, { incidentId: `call-${i % 5}`, score: 60 + i, grade: 'B', outcome: 'cuffed', at: 1.79e12 + i * 1e6 }).save; // prettier-ignore
    return s;
  };
  const S = JSON.stringify;
  const [mine, other] = [played('Officer Browser ü', 27), played('Already here', 2)];
  const file = saves.exportSave(mine);
  const over = S(saves.importSave(file));
  const says = (t) => `Played in the browser?${t}Bring it over Start fresh`;
  const [asks, no, bare] = [
    ' Save it there first: Settings, Export save. Then pick that file here.',
    ' That file is not a save from this game. Nothing was changed.',
    ' That save has nothing in it yet. Nothing was changed.',
  ].map(says);
  return {
    text: S({ page: pageData(), file, other: S(other), empty: saves.exportSave(saves.emptySave()) }),
    want: [
      false,
      asks,
      ...[asks, no, no, no, no, bare].map((t) => [t, 'none', 'none']),
      'Played in the browser? Welcome back. Calls run: 27.Got it'.replace('.Got', '. Got'),
      over,
      true,
      over,
      true,
      true,
      true,
      says(' You have played here already. Settings, Import save can still replace it.'),
      S(other),
      true,
      S(other),
    ],
  };
}
