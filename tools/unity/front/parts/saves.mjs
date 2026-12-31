/* global structuredClone, localStorage */
/** Settings, keys, saves of every version (whole and broken ones), and what a call, a shift and a Daily Shift add to a career. */
import { dice, old } from '../old.mjs';

process.env.TZ = 'America/New_York';
const d = dice(5);
const JUNK = [null, true, false, 0, -1, 1.5, 3.7e9, 'x', '', 'S', [], {}, [1, 'a', null], { a: 1 }, 1e300, 'a name that is far too long for any field to keep it all, really']; // prettier-ignore
/** The same thing with something wrong in it. */
function harm(v) {
  const c = structuredClone(v);
  for (let n = 1 + d.int(4); n--;) {
    let at = c;
    for (let i = 0; i < 5; i++) {
      const ks = Object.keys(at);
      if (!ks.length) break;
      const k = d.pick(ks);
      if (at[k] && typeof at[k] === 'object' && d.next() < 0.75) at = at[k];
      else {
        const how = d.next();
        if (how < 0.3) delete at[k];
        else if (how < 0.9) at[k] = d.pick(JUNK);
        else at.extra = d.pick(JUNK);
        break;
      }
    }
  }
  return JSON.parse(JSON.stringify(c));
}
const GRADES = ['S', 'A', 'B', 'C', 'D', 'F'];
const MODS = ['fullMoon', 'rookie', 'taser5', 'heatwave', 'rain', 'budget', 'fog', 'viral', 'donut', 'manual', 'surplus', 'audit']; // prettier-ignore
const CALLS = ['traffic-stop', 'shoplifter', 'noise-complaint', 'welfare-check', '7'];
const T0 = Date.UTC(2026, 10, 28, 3);
const some = (l, n) => Array.from({ length: n }, () => d.pick(l));
const result = () => ({ score: d.pick([d.int(101), d.next() * 100]), grade: d.pick(GRADES), outcome: d.pick(['cuffed', 'fled', 'dead']) }); // prettier-ignore
const run = (at) => ({ incidentId: d.pick(CALLS), ...result(), at });
const yes = (p) => d.next() < p;
const review = () => ({
  score: d.int(101), grade: d.pick(GRADES), duration: d.next() * 400, shots: yes(0.5) ? 0 : d.int(9), hits: d.int(4), unjustified: yes(0.7) ? 0 : d.int(3), cuffed: yes(0.6), dead: yes(0.2), officerDown: yes(0.15), fled: yes(0.2), sprayed: yes(0.7) ? undefined : d.int(3), civiliansHitByOfficer: yes(0.8) ? 0 : 1,
  civilians: Array.from({ length: d.int(3) }, () => ({ outcome: d.pick(['safe', 'left', 'hurt']) })),
  extras: yes(0.6) ? undefined : some([{ outcome: 'custody' }, { outcome: 'dead' }, { outcome: 'left' }], d.int(3)),
  items: some([['Tased a bystander', -20], ['Shot a bystander twice', -30], ['Pepper-sprayed a bystander', -5], ['Over-aggressive', -5], ['No verbal commands', -5], ['Fine', 5]], d.int(4)),
  officers: yes(0.6) ? undefined : [{ friendly: yes(0.5) }, { friendly: yes(0.5) }], you: yes(0.5) ? undefined : d.int(2),
}); // prettier-ignore
const shift = () => ({
  t: d.next() * 900,
  opts: yes(0.2) ? undefined : { mods: yes(0.2) ? undefined : some(MODS, d.int(4)), freeRoam: yes(0.2) ? true : undefined }, // prettier-ignore
  calls: Array.from({ length: d.int(5) }, () => {
    const offeredAt = d.int(300);
    const r = yes(0.6) ? review() : undefined;
    return { incidentId: d.pick(CALLS), offeredAt, acceptedAt: yes(0.8) ? offeredAt + 5 : undefined, endedAt: yes(0.8) ? offeredAt + d.int(400) : undefined, result: yes(0.85) ? result() : undefined, recording: r, review: r }; // prettier-ignore
  }),
});
const V1 = { version: 1, runs: 42, best: { 'traffic-stop': run(T0), shoplifter: run(0) }, history: Array.from({ length: 25 }, (_, i) => run(T0 - i * 1e7)) }; // prettier-ignore

export async function ask() {
  const { saves, settings, keys, daily, mods, career, quality, locker, credits, demo } = await old({
    files: {
      saves: 'client/src/saves.ts', settings: 'client/src/settings.ts', keys: 'client/src/keys.ts', daily: 'client/src/daily.ts',
      mods: 'sim/src/modifiers.ts', career: 'sim/src/career.ts', quality: 'client/src/quality.ts', locker: 'client/src/cosmetics.ts',
      credits: 'client/src/credits.ts', demo: 'client/src/demo.ts',
    }, // prettier-ignore
    // The rules' own judge has its own check; here the footage is the verdict.
    swap: { 'client/src/saves.ts': [['computeReview(c.recording)', 'c.recording']] },
  });
  const S = (o) => JSON.stringify(o);
  // ---- A career, step by step ----
  const steps = [];
  const career_ = [];
  let save = saves.emptySave();
  let at = T0;
  for (let i = 0; i < 400; i++) {
    at += d.next() * 2e7;
    const date = daily.utcDate(at);
    const kind = d.pick([
      'run',
      'run',
      'shift',
      'shift',
      'daily',
      'begin',
      'stamp',
      'secret',
      'tutorial',
      'dev',
      'reset',
    ]);
    const step = { kind, at };
    if (kind === 'run') {
      Object.assign(step, { run: run(at), review: yes(0.8) ? review() : undefined, time: yes(0.5) });
      const r = saves.recordRun(save, step.run, step.review, { countTime: step.time });
      save = r.save;
      career_.push([r.newBest, r.gain]);
    } else if (kind === 'shift' || kind === 'daily') {
      step.shift = shift();
      if (kind === 'daily') step.daily = { date, official: yes(0.5) };
      career_.push(saves.shiftBonuses(step.shift, step.daily));
      save = saves.recordShift(save, step.shift, at, step.daily);
    } else if (kind === 'begin') {
      const b = saves.beginDaily(save, date, mods.dailyMods(date), at);
      Object.assign(step, { date });
      save = b.save;
      career_.push(b.official);
    } else if (kind === 'stamp') {
      Object.assign(step, { id: d.pick(['case-1', 'case-2']), stamp: { grade: d.pick(GRADES), score: d.int(100), endings: some(['a', 'b'], 2), plays: d.int(5) } }); // prettier-ignore
      save = saves.withCaseStamp(save, step.id, step.stamp);
    } else if (kind === 'secret') save = saves.withSecret(save, (step.id = d.pick(['duck', 'gnome', 'pie'])));
    else if (kind === 'tutorial')
      save = saves.withTutorial(save, (step.id = d.pick(['rideAlong', 'hint.talk'])), (step.value = d.pick([true, 1, 2]))); // prettier-ignore
    else if (kind === 'dev') save = saves.withDevCases(save, (step.value = yes(0.5)));
    else if (yes(0.15)) save = saves.emptySave();
    else step.kind = 'none';
    steps.push(step);
    career_.push(S(save), saves.careerText(save, 'traffic-stop'), saves.isFirstShift(save), saves.rideAlongDone(save), saves.hintUses(save, 'talk'), saves.caseStamp(save, 'case-1') ?? null, saves.casesUnlockedByDev(save), saves.dailyVsBest(save, date), saves.foundSecrets(save)); // prettier-ignore
  }
  // ---- Saves as they may lie on a disk ----
  const good = [
    V1,
    { ...save, version: 2 },
    save,
    { ...save, history: Array.from({ length: 30 }, (_, i) => run(T0 - i)) },
  ];
  const texts = ['', 'null', '{', '[]', '3', '{"version":4}', '{"version":"3"}', '{"version":3}', '{"version":2}', '{"version":1}', ...good.map(S)]; // prettier-ignore
  for (let i = 0; i < 1500; i++) texts.push(S(harm(d.pick(good))));
  for (let i = 0; i < 20; i++) texts.push(S(save).slice(0, d.int(S(save).length)));
  // ---- Settings ----
  const mine = { ...settings.DEFAULT_SETTINGS, keys: { talk: 'KeyP', nobody: 'KeyI', 5: 'KeyO' }, mutators: ['rain', 'donut'], textScale: 1.25, name: 'Eric' }; // prettier-ignore
  const set = [
    '',
    'null',
    '0',
    '""',
    '"a"',
    '[]',
    '{}',
    '{',
    S(mine),
    '{"textScale":1.5}',
    '{"textScale":1.5,"textAuto":true}',
  ];
  for (let i = 0; i < 1500; i++) set.push(S(harm(mine)));
  const asSet = (t) => {
    localStorage.setItem('ci-settings-v1', t);
    const s = settings.loadSettings();
    settings.saveSettings(s);
    return localStorage.getItem('ci-settings-v1');
  };
  // ---- Keys ----
  const CODES = [...keys.ACTIONS.map((a) => a[2]), 'KeyP', 'KeyI', 'Digit3', 'Digit9', 'Numpad4', 'Enter', 'ControlLeft', 'ShiftRight', 'F6', 'ArrowLeft', 'BracketRight', 'CapsLock', 'AltLeft', 'Backquote', 'Space', 'Semicolon']; // prettier-ignore
  const binds = Array.from({ length: 600 }, () => [d.pick(keys.ACTIONS)[0], d.pick(CODES), yes(0.05)]);
  let own = {};
  const bound = binds.map(([a, c, again]) => {
    if (again) own = {};
    own = keys.canBind(a, c) ? keys.rebind(own, a, c) : own;
    const map = keys.resolveKeys(own);
    return [own, map, CODES.map((k) => keys.ACTIONS.filter(([x]) => keys.isKey(map, x, k)).map(([x]) => x))];
  });
  const days = Array.from({ length: 500 }, (_, i) => daily.utcDate(T0 + i * 86400000));
  const rows = Array.from({ length: 60 }, () => days.filter(() => yes(0.75)).slice(0, 40));
  // Days there never were: some roll over, and the others are none.
  rows.push(['2026-13-01'], ['2026-02-32'], ['2026-00-10'], ['2026-02-28', '2026-02-30'], ['2026-02-29', '2026-02-30', '2026-02-31'], ['0000-01-01', '0000-01-02'], ['1899-12-31', '1900-01-01'], ['9999-12-30', '9999-12-31']); // prettier-ignore
  const stored = {};
  for (const n of ['ci-save-v1', 'ci-save-v2', 'ci-save-v3']) {
    localStorage.setItem(n, S(good[Number(n.at(-1)) - 1]));
    stored[n] = S(saves.loadSave());
  }
  return {
    text: S({ steps, texts, set, binds, codes: CODES, days, rows, good: good.map(S) }),
    want: {
      career: career_.map((x) => x ?? null),
      texts: texts.map((t) => saves.importSave(t) && saves.exportSave(saves.importSave(t))),
      stored,
      set: set.map(asSet),
      bound,
      labels: CODES.map(keys.keyLabel),
      actions: keys.ACTIONS,
      daily: days.map((x) => [mods.dailySeed(x), mods.dailyMods(x), mods.modNames(mods.dailyMods(x)), daily.daysAgo(x, 1), daily.shareLine(x, mods.dailyMods(x), some(['A'], x.charCodeAt(9) - 48 + 1), 84.5, x.endsWith('1'))]), // prettier-ignore
      streaks: rows.map((r) => [
        daily.currentStreak(r, days[39]),
        daily.bestStreak(r),
        daily.gradeText(r.map(() => 'B')),
      ]),
      mods: mods.MODIFIERS,
      ranks: career.RANKS,
      progress: [0, 79.5, 80, 1399, 6499, 6500, 1e6].map(career.xpProgress),
      uniforms: locker.UNIFORMS,
      liveries: locker.LIVERIES,
      gear: locker.GEAR_UNLOCKS,
      labelled: [0, 3, 11, 12].map(locker.rankLabel),
      wear: [0, 2, 9].map((r) => locker.wearable({ uniform: 'gold', livery: locker.LIVERIES[2].id }, r)),
      credits: [credits.CREDITS, credits.OURS, credits.LEGAL],
      demo: [demo.demoEndText(61, 12), demo.DEMO_CALLS, demo.DEMO_CASES, demo.DEMO_SHIFTS],
      quality: quality.QUALITY,
      scales: [0.6, 1, 1.8, 2.25].flatMap((r) => [1, 1.5, 2].map((o) => quality.drawScales(r, o))),
      kept: [true, true, true, true, true],
    },
  };
}
