import { describe, it, expect } from 'vitest';
import { VoiceCache, startupIds } from '../src/audio/workingSet';
import { contextualAction } from '../src/mic/conversation';
import {
  createWorld,
  PERSONALITIES,
  emptyInput,
  step,
  lineText,
  storyLines,
  conversationTurns,
  conversationTopic,
  backAnswers,
} from '@ci/sim';
import { loadLevel, IncidentSchema } from '@ci/shared';
import route from '../../../content/levels/route9.json';
import traffic from '../../../content/incidents/traffic-stop.json';
import { matchVoiceAll } from '../src/voiceCommands';
const level = loadLevel(route),
  incident = { ...IncidentSchema.parse(traffic), scenes: undefined };
function scene() {
  // A case call's person: they still have small talk to check in on (the drivers talk in scenes now).
  const w = createWorld(level, incident, { seed: 1, personality: 'nervous', driverMode: 'comply' });
  w.incident = { ...w.incident, id: 'case-union-party' };
  w.driver.exitAt = 0;
  w.driver.beatAt = 9999;
  const run = (n: number) => {
    for (let i = 0; i < n; i++) step(w, emptyInput(w));
  };
  run(130);
  w.driver.state = 'hands_up';
  w.driver.compliance = 85;
  w.officer.pos = { ...w.driver.pos, x: w.driver.pos.x + 1.6 };
  w.officer.yaw = Math.PI / 2;
  w.floor.unasked.nextAt = 999;
  const drain = () => {
    for (
      let n = 0;
      n < 800 &&
      (w.floor.now.talk || w.floor.waiting.some((q) => q.lane === 'talk') || w.t < w.floor.freeAt.talk);
      n++
    )
      run(1);
  };
  drain();
  const ask = (words: string, mic = true) => {
    const action = contextualAction(w, words);
    if (!action?.startsWith('ask:')) throw Error('No match for ' + words);
    step(w, { ...emptyInput(w), ask: action.slice(4), spokenAsk: mic });
    drain();
  };
  return { w, ask, run };
}
describe('arcade turns', () => {
  it('accepts natural wording only at the right step, preserving the right memory', () => {
    const { w, ask } = scene();
    expect(contextualAction(w, 'tell me more')).toBeNull();
    ask('You okay?');
    expect(contextualAction(w, 'what about the quiet minute?')).toBe('ask:check:detail');
    expect(contextualAction(w, 'what about the recording?')).toBeNull();
    ask('keep going');
    const words = lineText(w, 'ask:check:heard');
    expect(words).toMatch(/without a vote/);
    ask(words);
    expect(conversationTurns(w)).toEqual([]);
    const events = w.events.filter((e) => e.type === 'ask' || (e.type === 'speak' && e.checkin));
    expect(events).toHaveLength(6);
    for (let i = 0; i < 6; i += 2) {
      const a = events[i]!,
        b = events[i + 1]!;
      if (a.type !== 'ask' || b.type !== 'speak') throw Error('wrong order');
      expect(a.spoken).toBe(true);
      expect(b.t - a.t).toBeGreaterThan(0);
      expect(b.t - a.t).toBeLessThan(0.45);
    }
  });
  it('keeps full stories on request and voices keyboard prompts', () => {
    const { w, ask } = scene();
    const short = conversationTopic(w)!.open;
    expect(storyLines(w)).toContain('ask:check:story');
    ask('tell me the whole story', false);
    const evt = w.events.find((e) => e.type === 'ask' && e.id === 'check:story');
    expect(evt?.type === 'ask' && evt.dur! > 1).toBe(true);
    expect(conversationTopic(w)!.open.length).toBeGreaterThan(short.length);
    ask('what about the quiet minute');
    expect(conversationTopic(w)!.detail).toContain('music off');
  });
  it('matches the current question back and rejects a stale answer', () => {
    const { w } = scene();
    // Nobody asks one today (the drivers' are in their scenes), so this one is made up.
    PERSONALITIES.find((p) => p.id === 'nervous')!.questionsBack = [
      {
        ask: 'Do you work nights a lot?',
        answers: [{ label: 'Yes', say: 'Most of them, yeah.', reply: 'Okay.' }],
      },
    ] as never;
    w.floor.unasked.back = { q: 0, until: w.t + 5 };
    const a = backAnswers(w)[0]!;
    expect(contextualAction(w, a.say)).toBe('ask:back:0');
    w.floor.unasked.back = null;
    expect(contextualAction(w, a.say)).not.toBe('ask:back:0');
  });
  it('keeps destination variants and ignores unrecognized chatter', () => {
    for (const text of ['where are you heading', 'where you off to buddy', 'what is your destination'])
      expect(matchVoiceAll(text)).toContain('ask:going');
    const { w } = scene();
    expect(contextualAction(w, 'I said the car was green')).toBeNull();
  });
  it('never feeds back a microphone story question and keeps keyboard questions voiced', () => {
    for (const spokenAsk of [true, false]) {
      const { w } = scene();
      step(w, { ...emptyInput(w), ask: 'name', spokenAsk });
      const e = w.events.find((x) => x.type === 'ask' && x.id === 'name');
      if (e?.type !== 'ask') throw Error('no question');
      expect(!!e.spoken).toBe(spokenAsk);
      expect(e.dur! < 0.1).toBe(spokenAsk);
      expect(w.floor.spokenAsk).toBeUndefined();
    }
  });
});
describe('decoded speech working set', () => {
  it('evicts the coldest clip independently for each bank', () => {
    const c = new VoiceCache([8, 4]),
      a = { length: 1, numberOfChannels: 1 };
    c.set('a', a);
    c.set('b', a);
    c.set('cast/1', a);
    c.get('a');
    c.set('c', a);
    expect(c.has('a')).toBe(true);
    expect(c.has('b')).toBe(false);
    c.set('cast/2', a);
    expect(c.has('cast/1')).toBe(false);
    expect(c.used).toBe(12);
    c.set('huge', { ...a, length: 50 });
    expect(c.used).toBe(12);
  });
  it('caps the initial requests for a 40,000 entry index', () => {
    expect(
      startupIds(Object.fromEntries(Array.from({ length: 40000 }, (_, i) => [String(i), String(i)]))),
    ).toHaveLength(24);
  });
});

it('mic uses optional follow-ups only when the speaker has actually finished', () => {
  const w = createWorld(level, incident, { seed: 1, driverMode: 'comply', personality: 'nervous' });
  w.incident = { ...w.incident, id: 'case-union-party' };
  w.officer.pos = { ...w.driver.pos, x: w.driver.pos.x + 1 };
  w.t = 12;
  w.driver.state = 'hands_up';
  expect(contextualAction(w, 'what did you leave out')).toBeNull();
  w.floor.exchange = { step: 'follow', reply: 'ok', until: 11 };
  expect(contextualAction(w, 'what did you leave out')).toBe('ask:check:truth');
  expect(contextualAction(w, 'what do you need from me')).toBe('ask:check:need');
  expect(contextualAction(w, 'let’s start over')).toBe('ask:check:reset');
  expect(contextualAction(w, 'what worries you')).toBe('ask:check:worry');
  w.floor.exchange = { step: 'follow', reply: 'ok', owner: 0, pausedUntil: 15, until: 11 };
  expect(contextualAction(w, 'you were saying')).toBe('ask:check:resume');
  expect(contextualAction(w, 'keep going')).toBe('ask:check:resume');
});
