/** The review of a call and the report of a shift, with all that stands in them: calls and shifts really played, and odd ones made up from them. */
import { dice, old } from '../old.mjs';
import { catalog, patrolled, played, RULES } from '../uiCalls.mjs';
import { play } from '../pressPlay.mjs';

const GRADES = ['S', 'A', 'B', 'C', 'D', 'F'];
const MODS = ['fullMoon', 'rookie', 'taser5', 'rain', 'budget', 'fog', 'donut', 'audit'];

export async function ask() {
  const all = await old({
    page: true,
    files: {
      ...RULES, review: 'client/src/ui/review.ts', report: 'client/src/ui/shiftReport.ts', questions: 'client/src/ui/questions.ts', demo: 'client/src/demo.ts',
      tomorrow: 'client/src/ui/tomorrow.ts', format: 'client/src/video/clipFormat.ts', daily: 'client/src/daily.ts', record: 'unity/bridge/record.ts', facts: 'unity/bridge/front/review.ts',
    },
    // The stand-in page does not know `:scope`, so in Unity the demo's card never came: here it does what it does in a browser.
    swap: { 'client/src/demo.ts': [["inner.querySelector(':scope > .actions')", "[...inner.children].find((e) => e.matches('.actions'))"]], 'client/src/ui/news.ts': [["import { sfx } from '../audio/sfx';", "const sfx = { cardSlam: () => (globalThis as any).noise('slam'), cardStamp: () => (globalThis as any).noise('stamp') };"]] },
  }); // prettier-ignore
  const { sim, director, review, report, facts } = all;
  const d = dice(8);
  const yes = (p) => d.next() < p;
  const some = (l, n) => Array.from({ length: n }, () => d.pick(l));

  // ---- Calls and shifts really played ----
  const content = catalog(all);
  const calls = content.incidents.filter((_, k) => k % 7 === 3).slice(0, 6).map((i, n) => {
    const w = played(all, content, i, { seed: 11 + n, secs: 12 + 3 * n, names: n % 3 === 1 ? ['Sam', 'Lee', 'Kim'] : undefined, mods: n % 4 === 2 ? some(MODS, 2) : undefined }); // prettier-ignore
    const rec = sim.toRecording(w);
    return { r: sim.computeReview(rec), moments: director.pickMoments(rec) };
  }); // prettier-ignore
  const shifts = [
    patrolled(all, content, { seed: 5, names: ['Sam', 'Lee'], length: 150 }, 200, 6),
    patrolled(all, content, { seed: 9, length: 10, mods: ['rain', 'manual'] }, 20, 8),
  ];
  // ---- And what might have been ----
  const odd = (r) => {
    const o = { ...r };
    if (yes(0.5)) [o.grade, o.score] = [d.pick(GRADES), d.pick([d.int(101), 84.5, 0, 100])];
    if (yes(0.3)) o.duration = d.pick([0, 59.99, 3599.5, 90000 * d.next()]);
    if (yes(0.4)) o.clock = d.pick([undefined, '9:05', '23:59:58', '14:00:00', 'noon', '7:5']);
    if (yes(0.3)) o.verdict = { text: 'Use of force: outside policy', tone: d.pick(['ok', 'bad', 'none']) };
    if (yes(0.3)) o.ia = d.pick([undefined, { violations: [], consequence: 'Paid  Leave', memo: 'See you <soon> & rested.', fates: [] }, { violations: [{ code: '4.1', text: 'Shot a “phone”.' }], consequence: 'Fired', memo: 'So long.', cover: 'It was foggy.', fates: [{ who: 'Dale', fate: 'sued' }, { who: 'Ann', fate: 'moved' }] }]); // prettier-ignore
    if (yes(0.3)) o.extras = some(['custody', 'fled', 'dead', 'down', 'loose'], d.int(4)).map((outcome, i) => ({ label: `Man ${i}`, outcome })); // prettier-ignore
    if (yes(0.3)) o.civilians = some(['safe', 'left', 'hurt', 'killed'], d.int(4)).map((outcome, i) => ({ id: `${i}`, name: `Pat ${i}`, outcome })); // prettier-ignore
    if (yes(0.3)) o.officers = ['Sam', 'Lee', 'Unit 3'].slice(d.int(3)).map((name) => ({ name, cmds: d.int(3), shots: d.int(5), hits: d.int(3), unjustified: d.int(2), tasers: d.int(3), civilianHits: d.int(3), down: yes(0.3), friendly: d.int(2) })); // prettier-ignore
    if (yes(0.3))
      o.items = d.pick([
        [],
        [
          ['Tased a bystander', -20],
          ['Fine', 0],
          ['Calm', 7.5],
        ],
        [['No verbal commands', -5]],
      ]);
    if (yes(0.3)) o.objectives = some(['done', 'failed', 'open'], d.int(4)).map((status, i) => ({ id: `${i}`, text: `Goal ${i}`, status })); // prettier-ignore
    if (yes(0.2)) o.news = ['Man Bites “Dog”', 'The dog declined to comment.'];
    if (yes(0.3)) o.you = d.int(3);
    if (yes(0.3)) [o.shots, o.unjustified, o.sprayed, o.cuffed, o.dead, o.officerDown] = [d.int(3), d.int(2), d.int(2), yes(0.5), yes(0.2), yes(0.2)]; // prettier-ignore
    return o;
  };
  const oddShift = (s) => {
    const calls = s.calls.filter(() => yes(0.8));
    for (const state of some(['offered', 'enRoute', 'onScene', 'handedOff', 'done'], d.int(4)))
      calls.push({ n: calls.length + 1, kind: 'Noise complaint', place: d.pick(['on view', 'Alder Court']), state, ...(state === 'done' ? { result: { ...d.pick([odd(shifts[0].calls[0].result), { outcome: 'Fled', grade: 'C', score: 61 }]) }, ...(yes(0.5) ? { recording: shifts[0].calls[0].recording } : {}) } : {}) }); // prettier-ignore
    return {
      ...s, t: d.pick([s.t, 0, 3725.4]), calls,
      endReason: d.pick([s.endReason, 'End of shift.', 'The chase is over.', 'Everybody left', '..']),
      opts: { ...s.opts, daily: yes(0.3) ? '2026-12-30' : undefined, pursuitRun: yes(0.2) ? true : undefined, freeRoam: yes(0.2) ? true : undefined, mods: yes(0.3) ? some(MODS, d.int(3)) : s.opts.mods },
      chaseEnding: yes(0.3) ? { id: 'x', name: 'Out of Gas', text: 'It just stopped.' } : undefined,
      patrol: { ...s.patrol, tries: yes(0.4) ? ['roadblock', 'inRoad'].filter((k) => sim.tryNotes({ tries: [k] })[0]) : undefined },
    }; // prettier-ignore
  };

  // ---- The page ----
  const say = (n) => (x) => p.log.push(x && typeof x === 'object' && x.start !== undefined ? `${n} ${x.start}` : typeof x === 'number' ? `${n} ${x}` : n); // prettier-ignore
  const answered = (e) => p.log.push(JSON.stringify(e));
  let raw;
  const p = play(all, {
    watch: ['#review'],
    own: {
      review: (_, how) => review.showReview(raw, {
        watch: say('watch'), again: say('again'), menu: say('menu'), share: say('share'), copyHeadline: say('copyHeadline'),
        ...(how.same ? { sameSeed: say('sameSeed') } : {}), ...(how.moments ? { moments: () => how.moments } : {}), ...(how.clip ? { clipMoment: say('clipMoment') } : {}),
      }, how.best, how.gain, how.note),
      report: (_, how) => report.showShiftReport(raw, {
        watch: say('watch'), again: say('again'), menu: say('menu'), sameSeed: how.same ? say('sameSeed') : null, ...(how.reel ? { reel: say('reel') } : {}), ...(how.showBest ? { best: say('best') } : {}),
      }, how.gain, how.daily, how.tomorrow, how.endings && new Map(how.endings)),
      ask: (kind, n, today) => all.questions.addQuestions(kind, n, answered, ...(today ? [today] : [])),
      demo: (a, b) => all.demo.showDemoEnd(a, b),
      replay: (path, label) => review.showAutoReplay(new all.record.FilmBlob(path, 1, () => {}), ...(label ? [label] : [])),
      film: () => { const v = globalThis.document.querySelector('#autoReplay video'); p.log.push(v ? `${v.muted} ${v.loop} ${v.playsInline}` : 'none'); },
      gone: () => review.hideReview(),
      back: () => review.revealReview(),
      format: (f) => all.format.setClipFormat(f),
      tomorrow: (xp, cases) => p.log.push(...all.tomorrow.tomorrowLines(xp, cases)),
    },
  }); // prettier-ignore
  globalThis.noise = (n) => p.log.push(n);
  const gain = () => {
    const [xp, total] = [d.pick([0, d.int(150), 12.5]), d.pick([0, 79, 80, 199, 380, 6500, d.int(8000)])];
    const parts = d.pick([
      undefined,
      [],
      [
        ['Showing up', 15],
        ['Score 84.5', 42],
      ],
    ]);
    return {
      xp,
      total: total + xp,
      from: sim.rankIndex(total),
      to: sim.rankIndex(total + xp),
      ...(parts ? { parts } : {}),
    };
  };
  const cases = content.incidents
    .filter((i) => i.case)
    .map((i) => ({ case: { rank: i.case.rank, title: i.case.title } }));
  await p.act('demo', 60, 12); // nothing to put it in
  await p.act('ask', 'call', 1, null);
  for (let i = 0; i < 140; i++) {
    if (i % 3 !== 2) {
      const c = calls[i % calls.length];
      raw = i < calls.length ? c.r : odd(d.pick(calls).r);
      await p.act('review', facts.reviewFacts(raw), {
        same: yes(0.6), clip: yes(0.8), moments: yes(0.8) ? c.moments : undefined,
        best: d.pick([undefined, { prev: null, newBest: true }, { prev: null, newBest: false }, { prev: { grade: 'B', score: 71.5 }, newBest: true }, { prev: { grade: 'A', score: 90 }, newBest: false }]),
        gain: yes(0.7) ? gain() : undefined,
        note: yes(0.4) ? { title: 'The Pie', ...(yes(0.5) ? { eyebrow: 'Call closed' } : {}), ending: { name: 'Crumbs', text: 'He ate it.' }, isNew: yes(0.5), found: '2 of 5 endings found' } : undefined,
      }); // prettier-ignore
    } else {
      raw = i < 6 ? shifts[(i / 3) | 0] : oddShift(d.pick(shifts));
      const rec = { date: '2026-12-31', mods: some(MODS, 2), grades: some(GRADES, d.int(11)), score: d.pick([84.5, 77, 0]) }; // prettier-ignore
      const best = d.pick([undefined, { prev: null, newBest: true }, { prev: null, newBest: false }, { prev: { date: '2026-12-01', score: 66 }, newBest: true }, { prev: { date: '2026-12-01', score: 99.5 }, newBest: false }]); // prettier-ignore
      await p.act('report', facts.shiftReportFacts(raw), {
        same: yes(0.6), reel: yes(0.7), showBest: yes(0.8), gain: yes(0.7) ? gain() : undefined, daily: yes(0.5) ? { rec, practice: yes(0.3), ...(best ? { best } : {}) } : undefined,
        tomorrow: d.pick([undefined, [], ['Next rank: nothing.', 'Tomorrow: “rain”.']]),
        endings: yes(0.5) ? raw.calls.filter(() => yes(0.6)).map((c) => [c.n, { name: 'Quiet', isNew: yes(0.5), found: '1 of 3' }]) : undefined,
      }); // prettier-ignore
    }
    for (let k = d.int(14); k--;) {
      const how = d.next();
      if (how < 0.5) await p.any(d, 'press', '#review button, #review summary, #review kbd');
      else if (how < 0.75) await p.act('ring', d.pick([10, 16, 300, 500, 1000, 2000]));
      else if (how < 0.8)
        await p.act('ask', d.pick(['call', 'shift', 'shift']), d.int(6), d.pick([null, null, '2026-12-30']));
      else if (how < 0.83) await p.act('demo', 60 + d.int(3), 12);
      else if (how < 0.88) await p.act('replay', `/films/${d.int(5)}.mp4`, d.pick([null, 'The fall']));
      else if (how < 0.92) {
        await p.any(d, 'press', '#autoReplay video');
        await p.act('film');
      } else if (how < 0.94) await p.act('gone');
      else if (how < 0.96) await p.act('back');
      else if (how < 0.97) await p.act('format', d.pick(['vertical', 'landscape']));
      else if (how < 0.98) await p.act('store', 'ci.clipFormat', d.pick([null, 'round', 'landscape']));
      else await p.act('deaf', yes(0.5));
    }
  }
  for (const xp of [0, 79, 80.5, 150, 200, 379, 620, 949, 1400, 2000, 2800, 3800, 6499, 6500]) {
    await p.act('tomorrow', xp, cases);
    await p.act('ring', 86400000 / 2);
  }
  return p.done();
}
