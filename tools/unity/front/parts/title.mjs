/** What the title screen (Front/App/MenusTitle.cs) writes over a career: that and nothing else. */
import { old, pageData } from '../old.mjs';

export async function ask() {
  const { saves, content, cosmetics, sim } = await old({
    files: {
      saves: 'client/src/saves.ts',
      content: 'client/src/content.ts',
      cosmetics: 'client/src/cosmetics.ts',
      sim: 'sim/src/index.ts',
    },
  });
  const S = JSON.stringify;
  let s = saves.withTutorial(saves.emptySave(), 'rideAlong', true);
  for (let i = 0; i < 27; i++)
    s = saves.recordRun(s, { incidentId: `call-${i % 5}`, score: 60 + i, grade: 'B', outcome: 'cuffed', at: 1.79e12 + i * 1e6 }).save; // prettier-ignore
  s = { ...s, career: { ...s.career, xp: 2700 } };
  const rank = sim.xpProgress(2700).rank;
  /** The last thing this rank may wear: not what a new officer has on. */
  const last = (of) => of.filter((x) => x.rank <= rank).at(-1).id;
  const [uniform, livery] = [last(cosmetics.UNIFORMS), last(cosmetics.LIVERIES)];
  const worn = (kind, id) => ({ ...s, cosmetics: { ...s.cosmetics, [kind]: id } });
  const want = {
    uniform: worn('uniform', uniform),
    livery: worn('livery', livery),
    xp: { ...s, career: { ...s.career, xp: 5000 } },
    'all cases': saves.withDevCases(s, true),
    'ride-along again': saves.withTutorial(s, 'rideAlong', false),
    'notice off': s,
  };
  return {
    text: S({ page: pageData(), mine: S(s), uniform, livery, calls: content.PLAY_INCIDENTS }),
    check(got) {
      for (const [name, save] of Object.entries(want)) {
        const g = got[name];
        if (!g) return `${name}: not played`;
        if (S(g.save) !== S(JSON.parse(S(save)))) return `${name}: the save is ${S(g.save).slice(0, 600)}`;
        const off = name === 'notice off';
        if (off !== (g.notice === '1')) return `${name}: the notice is kept as "${g.notice}"`;
        if (off && JSON.parse(g.settings).shareNumbers !== false) return `${name}: settings ${g.settings}`;
      }
      return null;
    },
  };
}
