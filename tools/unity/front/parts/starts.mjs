/** A Daily that is begun and a secret that is found go into the save, and nothing else of it is lost. */
import { old, pageData } from '../old.mjs';

export async function ask() {
  const { saves, content, shared, mods } = await old({
    files: {
      saves: 'client/src/saves.ts',
      content: 'client/src/content.ts',
      shared: 'shared/src/index.ts',
      mods: 'sim/src/modifiers.ts',
    },
  });
  let mine = saves.emptySave();
  for (let i = 0; i < 9; i++)
    mine = saves.recordRun(mine, { incidentId: `call-${i % 4}`, score: 60 + i, grade: 'B', outcome: 'cuffed', at: 1.79e12 + i * 1e6 }).save; // prettier-ignore
  const date = '2026-12-30';
  const [own, partners] = shared.TOWN_SECRETS.filter((s) => s.built).map((s) => s.id);
  const daily = saves.beginDaily(mine, date, mods.dailyMods(date), 0).save;
  const want = {
    daily,
    'daily twice': daily,
    secret: saves.withSecret(mine, own),
    'daily and secret': saves.withSecret(daily, own),
  };
  return {
    text: JSON.stringify({
      page: pageData(),
      mine: JSON.stringify(mine),
      calls: content.PLAY_INCIDENTS,
      secrets: shared.TOWN_SECRETS,
      date,
      own,
      partners,
    }),
    check(got) {
      for (const [name, save] of Object.entries(want)) {
        // When a Daily was begun is the clock's.
        for (const d of got[name]?.daily ?? []) d.at = 0;
        const [a, b] = [JSON.stringify(save), JSON.stringify(got[name])];
        if (a !== b) return `${name}: the save is ${b?.slice(0, 600)}`;
      }
      return null;
    },
  };
}
