/** A call or a shift is over (Front/App/MenusEnd.cs): the career that was there is still there, with what saves.ts itself adds for the same. */
import { old, pageData } from '../old.mjs';
import { catalog, played, RULES } from '../uiCalls.mjs';

process.env.TZ = 'UTC';
const AT = Date.UTC(2026, 11, 31, 12);
const DATE = '2026-12-31';

export async function ask() {
  const all = await old({
    files: { ...RULES, saves: 'client/src/saves.ts', content: 'client/src/content.ts' },
    // The rules' own judge has its own check; here the footage is the verdict.
    swap: { 'client/src/saves.ts': [['computeReview(c.recording)', 'c.recording']] },
  });
  const { sim, saves, content } = all;
  const made = catalog(all);
  const judged = (id, seed) => {
    const w = played(
      all,
      made,
      made.incidents.find((i) => i.id === id),
      { seed, secs: 15 },
    );
    return { ...sim.computeReview(sim.toRecording(w)), headline: sim.headlineFor(sim.computeReview(sim.toRecording(w))) }; // prettier-ignore
  };
  const [story, everyday] = [content.CASE_INCIDENTS[0], content.PLAY_INCIDENTS.find((i) => i.endings)];
  const plain = content.PLAY_INCIDENTS.find((i) => i !== everyday && !i.tutorial);
  const list = (i) => i.case?.endings ?? i.endings;

  // ---- A career with something of every kind in it ----
  let base = saves.emptySave();
  base = { ...base, profile: { ...base.profile, name: 'Mine' } };
  for (let i = 0; i < 27; i++)
    base = saves.recordRun(base, { incidentId: `call-${i % 5}`, score: 60 + i, grade: 'B', outcome: 'cuffed', at: AT - 1e9 + i * 1e6 }).save; // prettier-ignore
  base = { ...base, career: { ...base.career, xp: 700 } };
  base = saves.withCaseStamp(base, story.id, { grade: 'A', score: 99, endings: [list(story)[0].id], plays: 2 }); // prettier-ignore
  base = saves.beginDaily(base, DATE, ['manual'], AT - 1000).save;
  base = saves.withTutorial(base, 'hint.use', 2);

  // ---- One call ----
  const facts = (inc, r, more = {}) => ({
    id: inc.id, title: inc.title, seed: 7, t: 15.4, tutorial: false, caseTitle: inc.case?.title, endings: list(inc), review: r,
    recording: { film: 1, incidentId: inc.id, seed: 7, duration: r.duration }, moments: [], ...more,
  }); // prettier-ignore
  const ran = (save, id, r) => saves.recordRun(save, { incidentId: id, score: r.score, grade: r.grade, outcome: r.outcome, at: AT }, r).save; // prettier-ignore
  const stamped = (save, id, r, ending) => saves.withCaseStamp(save, id, sim.stampCase(saves.caseStamp(save, id), r, ending)); // prettier-ignore
  const [rs, re, rp] = [judged(story.id, 3), judged(everyday.id, 4), judged(plain.id, 5)];
  const second = list(story)[1];
  const ride = facts(plain, rp, { tutorial: true });
  const community = facts(plain, rp, { id: 'community:1:x' });

  // ---- A shift: a call with a named ending, one without footage, one not answered ----
  const calls = [
    {
      n: 1,
      inc: everyday,
      r: re,
      offeredAt: 10,
      acceptedAt: 15,
      endedAt: 60,
      footage: true,
      ending: list(everyday)[0],
    },
    { n: 2, inc: plain, r: rp, offeredAt: 80, acceptedAt: 90, endedAt: 130, footage: false },
    { n: 3, inc: plain, offeredAt: 150 },
  ];
  const result = (r) => ({ score: r.score, grade: r.grade, outcome: r.outcome });
  const shift = (opts) => ({
    old: {
      t: 300, opts,
      calls: calls.map((c) => ({ incidentId: c.inc.id, offeredAt: c.offeredAt, acceptedAt: c.acceptedAt, endedAt: c.endedAt, result: c.r && result(c.r), recording: c.footage ? c.r : undefined })),
    },
    facts: {
      t: 300, endReason: 'End of shift.', opts, chaseEndings: 4, awards: [], notes: [], best: [], talk: null,
      calls: calls.map((c) => ({
        n: c.n, kind: c.inc.title, place: 'Alder Court', state: c.r ? 'done' : 'offered', result: c.r && result(c.r), headline: c.footage ? c.r.headline : undefined,
        incidentId: c.inc.id, offeredAt: c.offeredAt, acceptedAt: c.acceptedAt, endedAt: c.endedAt, review: c.footage ? c.r : undefined,
        recording: c.footage ? { film: 2, incidentId: c.inc.id, seed: 7, duration: c.r.duration } : undefined, ending: c.ending,
      })),
    },
  }); // prettier-ignore
  const [patrol, daily] = [shift({ mods: ['manual'] }), shift({ mods: ['manual'], daily: DATE })];
  const shifted = (save, s, run) => stamped(saves.recordShift(save, s.old, AT, run), everyday.id, re, list(everyday)[0].id); // prettier-ignore
  const official = { date: DATE, official: true };
  const practice = { date: DATE, official: false };
  const rode = saves.withTutorial(base, 'rideAlong', true);

  const S = JSON.stringify;
  const games = [
    { name: 'call', calls: [facts(plain, rp)], want: ran(base, plain.id, rp) },
    { name: 'case', calls: [facts(story, rs, { ending: second })], want: stamped(ran(base, story.id, rs), story.id, rs, second.id) },
    { name: 'call closed', calls: [facts(everyday, re, { ending: list(everyday)[0] })], want: stamped(ran(base, everyday.id, re), everyday.id, re, list(everyday)[0].id) },
    { name: 'community', calls: [community], want: base },
    { name: 'ride-along', calls: [ride], want: rode },
    { name: 'ride-along shift', shift: { tutorial: true, lastCall: ride }, want: rode },
    { name: 'ride-along shift, no call', shift: { tutorial: true }, want: rode },
    { name: 'shift', shift: patrol.facts, want: shifted(base, patrol) },
    { name: 'daily', shift: daily.facts, run: official, want: shifted(base, daily, official) },
    { name: 'daily again', shift: daily.facts, run: practice, want: shifted(base, daily, practice) },
    { name: 'call, then shift', calls: [facts(story, rs, { ending: second })], shift: patrol.facts, want: shifted(stamped(ran(base, story.id, rs), story.id, rs, second.id), patrol) },
  ]; // prettier-ignore
  return {
    text: S({
      page: pageData(),
      at: AT,
      mine: S(base),
      calls: content.PLAY_INCIDENTS,
      cases: content.CASE_INCIDENTS,
      games: games.map((g) => ({ ...g, want: undefined })),
    }),
    want: games.map((g) => ({ name: g.name, save: saves.importSave(S(g.want)) })),
  };
}
