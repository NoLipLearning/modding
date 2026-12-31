// The voices of the call in the incident video, over whole recordings: played, paused, sped up, sought both ways, under the
// narrator, with clips that arrive late. Every call to the sound is compared.
import { createReplayVoices, replayLines } from '../../../../packages/client/src/video/replayVoices.ts';
import { skipAt, speedAt } from '@ci/director';
import { pinned, put, tape } from '../kit.mjs';
import process from 'node:process';
pinned(
  'client/src/video/replayVoices.ts',
  'client/src/audio/speech.ts',
  'client/src/audio/speechQueue.ts',
  'sim/src/dialogue/floor.ts',
  'shared/src/voiceCast.ts',
);

/** What a call seldom has. */
function spice(rec) {
  const say = (t, who, text, more = {}) => ({ t, type: 'speak', who, text, dur: 3, ...more });
  const more = [
    say(2, 'driver', 'One, and somebody cuts in.', { dur: 6 }), say(3, 'officer', 'Me.', { over: true }), say(4, 'officer', 'Unit 14 here.', { oi: 1 }), say(5, 'officer', 'A friend.', { oi: 2 }),
    say(5.5, 'officer', 'Nobody by that number.', { oi: 9 }), say(6, 'civilian', 'No name.'), say(6.5, 'civilian', 'Named.', { civ: 'burl', rate: 1.2 }), say(7, 'medic', 'Medic.'),
    say(7.5, 'dispatch', 'Dispatch, spoken.'), say(8, 'driver', '  No length given,\u00a0at all \u0085 here. ', { dur: undefined }), say(8.4, 'driver', 'Extra.', { si: 1 }), say(8.5, 'driver', '', {}),
    { t: 9, type: 'radio', text: 'From somebody.', from: ' Unit  Twelve', dur: 2 }, { t: 9.1, type: 'radio', text: 'Heard before.', heard: true, dur: 2 }, { t: 9.2, type: 'radio', text: 'Dispatch waits.', dur: 2 },
    { t: 9.3, type: 'radio', text: 'And waits.', dur: 2 }, { t: 9.4, type: 'radio', text: 'Nothing long.', dur: 0 }, { t: 9.5, type: 'cutOff', who: 'dispatch', radio: true },
    say(11, 'driver', 'Tased in the middle.', { si: 1 }), { t: 12, type: 'tased', si: 1 }, say(13, 'driver', 'Shot in the middle.', { si: 1 }), { t: 13.5, type: 'shot', by: 'officer', hit: { kind: 'driver', si: 1 } },
    { t: 13.6, type: 'shot', by: 'officer', si: 1, hit: { kind: 'driver' } }, { t: 13.7, type: 'shot', by: 'officer', hit: null }, { t: 13.8, type: 'shot', by: 'officer', hit: { kind: 'world' } },
    say(15, 'civilian', 'Killed in the middle.', { civ: 'burl' }), { t: 15.5, type: 'civilianHit', id: 'other', dead: true }, { t: 16, type: 'civilianHit', id: 'burl', dead: false }, { t: 16.5, type: 'civilianHit', id: 'burl', dead: true },
    say(17, 'civilian', 'Said by a dead man.', { civ: 'burl' }), say(18, 'driver', 'Knocked out.'), { t: 18.5, type: 'down', dead: false }, say(19, 'driver', 'Awake again.'), { t: 20, type: 'down', dead: true }, say(21, 'driver', 'Dead and talking.'),
    ...[...Array(8).keys()].map((i) => ({ t: 22 + i * 0.1, type: 'radio', text: `A full channel ${i}.`, dur: 2.5 })), ...[...Array(8).keys()].map((i) => say(24 + i * 1.5, 'driver', `Never quiet ${i}.`, { si: 2, dur: 1.6 })),
  ]; // prettier-ignore
  return {
    ...rec,
    officers: ['Me', 'Unit 14', 'Friend'],
    events: [...rec.events, ...more].sort((a, b) => a.t - b.t),
  };
}

const jobs = [
  ...['traffic-stop', 'bank-heist', 'bar-fight', 'alley-prowler'].flatMap((c) => [1, 7, 11].map((s) => [c, s])), ['cartel-shootout', 1], ['welfare-check', 1], ['grill-incident', 1],
  ['bar-fight', 7, 2], ['traffic-stop', 1, 1, true], ['bank-heist', 7, 1, true], ['bar-fight', 11, 1, true],
]; // prettier-ignore
const met = {};
for (const [job, [call, seed0, officers = 1, spiced]] of jobs.entries()) {
  const { rec: whole, plan } = tape(call, seed0, { officers });
  const rec0 = {
    incidentId: whole.incidentId,
    duration: whole.duration,
    officers: whole.officers,
    events: whole.events,
    frames: [{ t: 0, driver: whole.frames[0].driver, officer: whole.frames[0].officer }],
  };
  const rec = JSON.parse(JSON.stringify(spiced ? spice(rec0) : rec0));
  let seed = 500 + job;
  const rnd = () => ((seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0), (seed >>> 5) / 2 ** 27);
  const of = (l) => l[Math.floor(rnd() * l.length)];
  const number = new Map(rec.events.map((e, i) => [e, i]));
  let log = [];
  const say = (...a) =>
    log.push(
      a.map((x) =>
        x === undefined
          ? null
          : x === Infinity
            ? 'Infinity'
            : x && typeof x === 'object'
              ? [x.x, x.y, x.z]
              : x,
      ),
    );
  // A clip is there after it was asked for a few times, some lines never.
  const asked = new Map();
  const late = (text) => (text.length % 7) * 2;
  let clips = 0;
  const voices = createReplayVoices({
    place: (l) => ({
      ...(l.voice === 'officer' && !l.e.oi ? {} : { at: { x: l.from, y: 1.5, z: l.to } }),
      volume: 1 / (1 + l.from / 50),
    }),
    skip: (e) => e.type === 'cmd' && e.text.length % 5 === 0,
    fetch(text, voice, slot, how) {
      asked.set(text, (asked.get(text) ?? 0) + 1);
      say('fetch', text, voice, slot, number.get(how));
      return null;
    },
    play(text, voice, volume, muffle, rate, at, skip, slot, reaction, how, within) {
      asked.set(text, (asked.get(text) ?? 0) + 1);
      const there = text.length % 23 !== 0 && asked.get(text) > late(text);
      say('play', text, voice, volume, muffle, rate, at, skip, slot, number.get(how), within, there);
      if (reaction !== undefined) throw Error('a reaction?');
      if (!there) return null;
      const id = clips++;
      return { seconds: 1, stop: () => say('stop', id), level: (k) => say('level', id, k) };
    },
  });
  const [todo, out] = [[], []];
  function act(x) {
    todo.push(x);
    log = [];
    if (x[0] === 'load') voices.load(rec);
    else if (x[0] === 'stop') voices.stop();
    else voices.update(...x.slice(1));
    out.push(log);
    for (const [w] of log) met[w] = (met[w] ?? 0) + 1;
  }
  act(['load']);
  // As the player does it, its cuts and speeds included; then without them; then by dice.
  for (let t = 0; t < rec.duration;) {
    t = skipAt(plan, t)?.[1] ?? t;
    const speed = speedAt(plan, t);
    act(['update', t, true, speed >= 1 && speed <= 1.5, false]);
    t += speed / 30;
  }
  act(['stop']);
  for (let t = 0; t < rec.duration + 1; t += 1 / 30) act(['update', t, true, true, false]);
  let t = 0;
  for (let i = 0; i < 90; i++) {
    const what = rnd();
    if (what < 0.3) t = rnd() * rec.duration;
    else if (what < 0.45) t = Math.max(0, t - rnd() * 6);
    else if (what < 0.55) t += rnd() * 2;
    else if (what < 0.6) act(['stop']);
    else if (what < 0.62) act(['load']);
    const [speed, running, under] = [of([1, 1, 1, 1.5, 4, 0.35, 0]), rnd() < 0.85, rnd() < 0.3];
    for (let k = 5 + rnd() * 50; k > 0; k--)
      act(['update', (t += speed * of([1 / 60, 1 / 30, 0.05])), running, speed >= 1 && speed <= 1.5, under]);
  }
  const lines = replayLines(rec).map((l) => ({
    from: l.from,
    to: l.to,
    cut: !!l.cut,
    e: number.get(l.e),
    voice: l.voice,
    slot: l.slot ?? null,
    radio: l.radio,
  }));
  put(
    `${call} ${seed0} ${officers} ${spiced ? 'spiced' : 'as it was'}`,
    { rec, todo },
    { lines, heardAt: rec.events.map((e) => voices.heardAt(e) ?? null), out },
  );
  if (spiced || !job)
    console.log(
      `${call} ${seed0}: ${rec.events.length} events, ${lines.length} lines, ${lines.filter((l) => l.cut).length} cut short, voices ${[...new Set(lines.map((l) => l.slot ?? l.voice))].join(' ')}`,
    );
}
console.log(
  'told: ' +
    Object.entries(met)
      .map(([k, v]) => `${k} ${v}`)
      .join(', '),
);
process.exit(0);
