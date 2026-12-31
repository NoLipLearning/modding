// Which line the words are at this point of the talk: real calls played by the chaos bot, and a talk led turn by turn.
import { readFileSync } from 'node:fs';
import { CATALOG, SEEDS, pinned, put } from '../kit.mjs';
import { ALIASES, ALL, dice, slip } from '../talk/words.mjs';
import { contextualAction } from '../../../../packages/client/src/mic/conversation.ts';
import { PERSONALITIES, backAnswers, chaosBot, conversationTurns, createWorld, emptyInput, lineLabel, lineText, micLineEnabled, step } from '@ci/sim'; // prettier-ignore
pinned('client/src/mic/conversation.ts');

const TURNS = ['promise', 'resume', 'open', 'story', 'detail', 'listen', 'close', 'heard', 'help'];
const found = {};
const r = dice(3);
const seen = new Set();
/** Everything the matcher may ask of the rules now, and what it makes of many words. */
function moment(name, w, asked = 60) {
  const back = backAnswers(w).map(({ label, say }) => ({ label, say }));
  const turns = [...conversationTurns(w)];
  const lines = Object.fromEntries(
    turns.map((t) => [
      `ask:check:${t}`,
      { label: lineLabel(w, `ask:check:${t}`), text: lineText(w, `ask:check:${t}`) },
    ]),
  );
  const ids = [...TURNS.map((t) => `ask:check:${t}`), ...back.map((_, i) => `ask:back:${i}`)];
  const enabled = ids.filter((id) => micLineEnabled(w, id));
  const now = JSON.stringify([back, turns, lines, enabled]);
  if (seen.has(now)) return;
  seen.add(now);
  const own = [
    ...back.flatMap((b) => [b.label, b.say]),
    ...Object.values(lines).flatMap((l) => [l.label, l.text]),
  ];
  const topic = lines['ask:check:detail']?.label;
  if (topic) for (const a of ['what about ', 'Tell me about ', 'what ', 'which ', "what's with ", 'what’s with ', "what's ", 'explain ', 'what about the ', ''])
    own.push(a + topic, a + topic.replace(/^the /i, ''), `hey ${a}${topic} sir`); // prettier-ignore
  const words = [...own, ...ALIASES];
  for (const s of [...own, ...own, ...own]) words.push(slip(s, r));
  for (const s of own)
    words.push(
      `Hey ${s}, buddy`,
      `okay ${s}`,
      `please ${s} please`,
      `${s} ma'am`,
      `${s}\n`,
      `hey okay ${s} sir sir`,
    );
  for (let i = 0; i < asked; i++) words.push(slip(r.of(ALIASES), r), r.of(ALL));
  const out = words.map((s) => contextualAction(w, s));
  for (const a of out) found[a] = (found[a] ?? 0) + 1;
  put(name, { back, turns, lines, enabled, words }, out);
}

// Calls as they go.
for (const call of ['traffic-stop', 'bar-fight', 'welfare-check', 'bank-heist', 'alley-prowler'])
  for (const seed of SEEDS) {
    const incident = CATALOG.incidents.find((x) => x.id === call);
    const w = createWorld(CATALOG.levels[incident.level], incident, { seed, driverMode: 'random' });
    const bot = chaosBot(seed);
    for (let i = 0; i < 900; i++) {
      step(w, bot(w, 0));
      if (i % 45 === 0) moment(`${call} ${seed} at ${i}`, w, 20);
    }
  }

// A talk led by hand: each turn that is offered, taken in many orders.
const incident = { ...CATALOG.incidents.find((x) => x.id === 'traffic-stop'), scenes: undefined };
const topics = Object.keys(
  JSON.parse(
    readFileSync(new globalThis.URL('../../../../content/dialogue/checkins.json', import.meta.url), 'utf8'),
  ),
);
const talks = [...topics.map((id, i) => [id, SEEDS[i % 3]]), ...SEEDS.map((seed) => ['traffic-stop', seed])];
for (const p of PERSONALITIES.map((x) => x.id))
  for (const [topic, seed] of talks) {
    const w = createWorld(CATALOG.levels[incident.level], incident, {
      seed,
      personality: p,
      driverMode: 'comply',
    });
    w.incident = { ...w.incident, id: topic };
    w.driver.exitAt = 0;
    w.driver.beatAt = 9999;
    const run = (n) => {
      for (let i = 0; i < n; i++) step(w, emptyInput(w));
    };
    run(130);
    w.driver.state = 'hands_up';
    w.driver.compliance = 85;
    w.officer.pos = { ...w.driver.pos, x: w.driver.pos.x + 1.6 };
    w.officer.yaw = Math.PI / 2;
    w.floor.unasked.nextAt = 999;
    for (let k = 0; k < 7; k++) {
      moment(`${p} ${topic} ${seed} turn ${k}`, w);
      const turns = conversationTurns(w);
      if (turns.length) step(w, { ...emptyInput(w), ask: 'check:' + r.of(turns), spokenAsk: true });
      for (let n = 0; n < 10; n++) {
        run(15);
        if (n % 3 === 0) moment(`${p} ${topic} ${seed} turn ${k} later ${n}`, w, 10);
      }
    }
    // Cut off in the middle, and an answer of ours to a question of theirs. Nobody asks one today, so this one is made up, as in the old test.
    w.floor.exchange = { step: 'follow', reply: 'ok', owner: 0, pausedUntil: w.t + 5, until: w.t - 1 };
    moment(`${p} ${topic} ${seed} cut off`, w);
    PERSONALITIES.find((x) => x.id === p).questionsBack = [
      { ask: 'Do you work nights a lot?', answers: [{ label: 'Yes', say: 'Most of them, yeah.', reply: 'Okay.' }, { label: 'No comment', say: "I'd rather not say, sir.", reply: 'Fine.' }] },
    ]; // prettier-ignore
    w.floor.unasked.back = { q: 0, until: w.t + 5 };
    moment(`${p} ${topic} ${seed} asked back`, w);
    // The words fit, but the line is off: he can't talk any more.
    w.driver.state = 'dead';
    w.driver.hp = 0;
    moment(`${p} ${topic} ${seed} asked back, dead`, w);
  }
console.log(`${seen.size} moments; ${JSON.stringify(found)}`);
