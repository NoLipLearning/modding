/**
 * The cards that come up around a call: scoring the calls, acting out a scene (on worlds really acted in), the clip card, and
 * the ones that stand over the picture for a moment.
 */
import { dice, old } from '../old.mjs';
import { RULES, catalog } from '../uiCalls.mjs';
import { play } from '../pressPlay.mjs';

const WORDS = ['Good.', '  The dog <b>won</b>  ', '', 'Too long “really”', '\n'];

export async function ask() {
  // The stand-in keeps `rows` and `maxLength` to itself, where a browser writes them on the box; here it does as well.
  const box = [['text.rows = 4', "text.setAttribute('rows', '4')"], ['text.maxLength = 3000', "text.setAttribute('maxlength', '3000')"]]; // prettier-ignore
  const all = await old({
    page: true,
    files: { ...RULES, rate: 'client/src/ui/rateCalls.ts', act: 'client/src/ui/actScene.ts', code4: 'client/src/ui/code4Toast.ts', search: 'client/src/ui/searchToast.ts', clip: 'client/src/ui/clipUi.ts', way: 'client/src/ui/makeWay.ts', facts: 'unity/bridge/front/actScene.ts' }, // prettier-ignore
    swap: { 'client/src/ui/rateCalls.ts': box, 'client/src/ui/actScene.ts': box },
  });
  const { sim } = all;
  const g = globalThis;
  const d = dice(5);
  const yes = (p) => d.next() < p;
  const say = (...a) => p.log.push(a.join(' '));
  const cat = catalog(all);
  const calls = cat.incidents.slice(0, 9);
  const ids = calls.map((c) => c.id);

  // Whatever was asked for and has not come yet, the oldest first. `null` breaks it.
  const asked = [];
  const promise = () =>
    new Promise((yes_, no) => asked.push((v) => (v === null ? no(new Error('no')) : yes_(v))));
  let rate, card, hud, clip, film;
  const p = play(all, {
    watch: ['#rateGrid', '#rateAsk', '#actAsk', '#actPick', '.actHud', '#clipUi', '#code4Toast', '#searchToast', '#secretToast'], // prettier-ignore
    own: {
      rate: () => (rate = all.rate.bindRateCalls(g.document.getElementById('rateGrid'), g.document.getElementById('rateAsk'), { calls, play: (id) => say('play', id), send: (q) => (say('send', q.id, q.score, q.fav, q.copy, q.text), promise()), list: () => say('list') })), // prettier-ignore
      ask: (id) => rate.ask(id),
      refresh: () => rate.refresh(),
      hideRate: () => rate.hide(),
      open: () => say(rate.open),
      next: (scores, after) => say(all.rate.nextCall(ids, scores, after ?? undefined)),
      load: () => say(JSON.stringify(all.rate.loadScores())),
      tick: (sel, on) => g.document.querySelector(sel) && (g.document.querySelector(sel).checked = on),
      answer: (v) => asked.shift()?.(v),

      acting() {
        all.act.bindActPicks((q) => say('start', q.spot, q.role));
        hud = all.act.createActHud();
        card = all.act.bindActCard(g.document.getElementById('actAsk'), { send: (t) => (say('film', t), promise()), save: () => (say('save'), new Promise((r) => asked.push((v) => r(v?.message ?? '')))), leave: () => say('leave') }); // prettier-ignore
      },
      hud: (_facts, me, key, off) => hud.update(world, me, key, off),
      scene: (seconds) => card.ask({ seconds, spot: '', role: '' }),
      wrap: () => card.done(),
      hideAct: () => card.hide(),
      sleeve: () => say(...sim.ACT_ROLES.map((r) => all.act.actSleeve(r.look))),
      film(secs) {
        const clips = secs?.map((seconds) => ({ seconds }));
        film = secs && { film: Promise.resolve(clips), spot: '', role: '', sent: new Map() };
      },
      // Each piece is answered by its place in `ids_`, and the words by `why`.
      async ship(ids_, why) {
        const left = [...ids_];
        const r = await all.act.sendScene(film, 'x', { film: async (c) => (say('piece', c.seconds), left.shift() ?? null), words: async (f) => (say('words', f), why === null ? { ok: true } : { ok: false, reason: why }) }); // prettier-ignore
        say(r.ok, r.message);
      },

      clip: () => (clip = all.clip.createClipPanel()),
      progress: (n) => clip.progress(n, () => say('cancel')),
      done: (text, ok, more, title) => clip.done(text, ok, () => say('close'), { ...Object.fromEntries(more.map((m) => [m, () => say(m)])), ...(title === null ? {} : { title }) }), // prettier-ignore
      hideClip: () => (clip.hide(), say(clip.visible)),
      copy: async (t) => say(await all.clip.copyText(t)),

      code4: (c) => all.code4.showCode4Toast(c),
      clear: () => all.code4.clearCallToasts(),
      search: (f) => all.search.showSearchToast(f),
      found: (t, by) => all.search.showFoundToast(t, by ?? undefined),
      duel: (shown, still, loser, me, names) => all.search.showDuelToast(shown, still, loser ?? undefined, me, names.map((n) => n ?? undefined)), // prettier-ignore
      way: (watching) => all.way.makeWay({ watching, exitVideo: () => say('video'), hideReview: () => say('review'), hideCard: () => say('card') }), // prettier-ignore
    },
  });
  const key = async () => {
    const [code, k] = d.pick([['Tab', 'Tab'], ['Tab', 'Tab'], ['Tab', 'Tab'], ['KeyR', 'r'], ['F8', 'F8'], ['Enter', 'Enter'], ['Escape', 'Escape']]); // prettier-ignore
    await p.act('key', code, k, yes(0.4));
  };
  const time = () => p.act('ring', d.pick([16, 400, 3000, 5000]));

  // Scoring the calls: what is kept from before may be nothing, broken, or odd.
  for (const kept of [
    null,
    '{',
    '[]',
    'null',
    '3',
    '{"a":1}',
    JSON.stringify({
      [ids[1]]: { n: 7, fav: true, text: 'Nice', at: 1, sent: true },
      [ids[2]]: { n: 3 },
      [ids[4]]: 0,
    }),
  ]) {
    // prettier-ignore
    await p.act('store', 'ci-call-scores', kept);
    await p.act('load');
  }
  await p.act(
    'rate',
    calls.map(({ id, title }) => ({ id, title })),
  );
  for (let i = 0; i < 850; i++) {
    const how = d.next();
    if (how < 0.1) await p.act('ask', d.pick([...ids, 'nobody']));
    else if (how < 0.3) await p.any(d, 'press', '#rateAsk .rateNum');
    else if (how < 0.5) await p.any(d, 'press', '#rateAsk .rateGo button, #rateAsk .btn2');
    else if (how < 0.56) await p.any(d, 'press', '#rateGrid button');
    else if (how < 0.62) await p.any(d, 'set', '#rateAsk textarea', d.pick(WORDS));
    else if (how < 0.65) await p.act('tick', '#rateAsk input', yes(0.7));
    else if (how < 0.8)
      await p.act('answer', d.pick([null, { ok: true, message: 'Sent.' }, { ok: true, message: 'Thank you.' }, { ok: false, message: 'Offline.' }])); // prettier-ignore
    else if (how < 0.93) await key();
    else if (how < 0.95) await p.act(d.pick(['hideRate', 'refresh', 'open']));
    else if (how < 0.96) await p.act('blur');
    else await time();
  }
  await p.act('hideRate');
  for (let i = 0; i < 60; i++) await p.act('next', Object.fromEntries(ids.filter(() => yes(0.8)).map((id) => [id, { n: 1 }])), d.pick([null, '', 'nobody', ...ids])); // prettier-ignore

  // Acting: worlds as the rules make them, with people who say yes one after the other, leave and come back.
  let world = null;
  const facts = () => JSON.parse(JSON.stringify(all.facts.actFacts(world)));
  await p.act('acting');
  await p.act('sleeve');
  for (let i = 0; i < 14; i++) {
    const n = 1 + d.int(4);
    const incident = cat.incidents.find((c) => c.id === 'traffic-stop');
    const act = { spot: d.pick([...sim.ACT_SPOTS.map((s) => s.id), 'nowhere']), role: d.pick([...sim.ACT_ROLES.map((r) => r.id), 'nobody']) }; // prettier-ignore
    world = sim.createWorld(cat.levels[incident.level], incident, { seed: i + 1, driverMode: 'comply', patrol: true, ...(yes(0.9) ? { act } : {}) }); // prettier-ignore
    if (yes(0.5)) world.officer.name = 'Sam';
    for (let k = 1; k < n; k++) sim.addOfficer(world, ['Kim', '<i>Bo</i>', 'Late'][k - 1]);
    for (let k = 0; k < 14; k++) {
      const pressed = world.officers.map(() => yes(0.3));
      for (let t = 0; t < d.pick([1, 5, 40]); t++) sim.stepAll(world, world.officers.map((_, o) => ({ ...sim.emptyInput(world, o), interact: pressed[o] }))); // prettier-ignore
      if (world.act && yes(0.2)) world.act.left = d.next() * 180;
      if (yes(0.1)) world.officers[d.int(world.officers.length)].away = yes(0.6);
      if (yes(0.05)) world.mission.ended = true;
      await p.act('hud', facts(), d.int(world.officers.length), d.pick(['E', 'Mouse 4']), yes(0.3));
    }
  }
  world = null;
  await p.act('hud', null, 0, 'E', false);
  for (let i = 0; i < 40; i++) {
    await p.any(d, 'set', '#actSpot', d.pick(sim.ACT_SPOTS).id);
    await p.any(d, 'set', '#actRole', d.pick(sim.ACT_ROLES).id);
    if (yes(0.5)) await p.any(d, 'press', '#coopAct');
  }
  for (let i = 0; i < 350; i++) {
    const how = d.next();
    if (how < 0.1) await p.act('scene', d.next() * 200);
    else if (how < 0.13) await p.act('wrap');
    else if (how < 0.45) await p.any(d, 'press', '#actAsk button');
    else if (how < 0.55) await p.any(d, 'set', '#actAsk textarea', d.pick(WORDS));
    else if (how < 0.75)
      await p.act('answer', d.pick([null, { ok: true, message: 'Sent.' }, { ok: false, message: 'Offline.' }])); // prettier-ignore
    else if (how < 0.95) await key();
    else if (how < 0.97) await p.act('hideAct');
    else await time();
  }
  await p.act('hideAct');
  for (let i = 0; i < 60; i++) {
    if (i % 3 === 0)
      await p.act('film', d.pick([null, [], [d.next() * 90], [60, 60, d.next() * 60], [30.5, 12.25]]));
    await p.act(
      'ship',
      Array.from({ length: d.int(4) }, () => d.pick(['a1', 'b2', 'c3', ''])),
      d.pick([null, null, 'Too big', 'Offline.', '']),
    );
  }

  // The clip card.
  await p.act('clip');
  for (let i = 0; i < 300; i++) {
    const how = d.next();
    if (how < 0.3) await p.act('progress', d.pick([d.next(), d.next(), -1, 2]));
    else if (how < 0.45)
      await p.act('done', d.pick(['Saved in Videos.', 'It <b>broke</b>', '']), yes(0.6), ['copy', 'share', 'still'].filter(() => yes(0.5)), d.pick([null, null, 'Reel saved', ''])); // prettier-ignore
    else if (how < 0.65) await p.any(d, 'press', '#clipUi button');
    else if (how < 0.85) await key();
    else if (how < 0.93) await p.act('hideClip');
    else if (how < 0.96) await p.act('deaf', yes(0.3));
    else await p.act('copy', d.pick(WORDS));
  }

  // Over the picture.
  const finds = () => Array.from({ length: d.int(4) }, () => ({ kind: d.pick(['gun', 'knife', 'drugs', 'cash', 'junk', 'junk']), text: d.pick(['a pistol', '<b>lint</b>', '$40']) })); // prettier-ignore
  for (let i = 0; i < 260; i++) {
    const how = d.next();
    if (how < 0.2)
      await p.act('code4', { outcome: d.pick(['Arrest', 'He “fled”']), consequence: d.pick(['Paid leave', 'No  action taken', 'Promoted']), memo: 'Memo.', ...(yes(0.5) ? { cover: d.pick(['We saw nothing.', '']) } : {}) }); // prettier-ignore
    else if (how < 0.35) await p.act('search', finds());
    else if (how < 0.45) await p.act('found', d.pick(['A tooth', '<i>x</i>']), d.pick([null, '', 'Sam']));
    else if (how < 0.6) {
      const shown = Array.from({ length: 2 + d.int(4) }, () => d.int(4) - 1);
      const still = shown.flatMap((h, k) => (h >= 0 && yes(0.6) ? [k] : []));
      await p.act('duel', shown, still, yes(0.4) ? d.int(shown.length) : null, d.int(4), ['Sam', null, 'Bo', ''].slice(0, d.int(5))); // prettier-ignore
    } else if (how < 0.65) await p.act('clear');
    else if (how < 0.68) await p.act('way', yes(0.5));
    else await time();
  }
  return p.done();
}
