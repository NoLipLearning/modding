import { describe, expect, test } from 'vitest';
import { buildCatalog, type SimEvent } from '@ci/shared';
import { buildAdaptivePlan, skipAt, speedAt } from '@ci/director';
import { computeReview, createWorld, emptyInput, step, toRecording, type Recording } from '@ci/sim';
import { CATALOG, contentFolder } from '../../sim/test/content';
import { createReplayVoices, replayLines, UNDER_NARRATOR, type ReplayLine } from '../src/video/replayVoices';

/**
 * Eric, Dec 25: "i dont hear the audio in the 80 ticket replay". The video had captions, bangs and the
 * narrator, but nobody's voice, on any call.
 */
type Said = { text: string; voice: string; slot?: string; skip: number; stopped?: number; level: number };
let now = 0;
function listen(rec: Recording, skip: (e: SimEvent) => boolean = () => false) {
  const said: Said[] = [];
  const voices = createReplayVoices({
    place: (l: ReplayLine) => ({ volume: l.radio ? 1 : 0.9 }),
    skip,
    fetch: () => null,
    play: (text, voice, _v, _m, _r, _at, gone = 0, slot) => {
      const s: Said = { text, voice, slot, skip: gone, level: 1 };
      said.push(s);
      return { seconds: 1, stop: () => void (s.stopped ??= now), level: (k) => void (s.level = k) };
    },
  });
  voices.load(rec);
  const run = (from: number, to: number, on = true, under = false) => {
    for (now = from; now < to; now += 1 / 30) voices.update(now, on, true, under);
  };
  return { said, voices, run };
}
const rec = (events: unknown[]): Recording =>
  ({ incidentId: 'traffic-stop', seed: 1, frames: [], events, duration: 60 }) as unknown as Recording;
const line = (t: number, who: string, text: string, dur = 3, more = {}) => ({
  t,
  type: 'speak',
  who,
  text,
  dur,
  ...more,
});

/** Plays the first part of a call, officer standing with the suspect, and then its whole video. */
function video(real: boolean, id: string, seconds: number) {
  const c = real ? buildCatalog(contentFolder('levels'), contentFolder('real')) : CATALOG;
  const inc = c.incidents.find((i) => i.id === id)!;
  const w = createWorld(c.levels[inc.level]!, inc, { seed: 1, driverMode: real ? 'asHappened' : 'comply' });
  const p = w.driver.pos;
  w.officer.pos = { x: p.x + 1.6, y: w.officer.pos.y, z: p.z };
  for (let i = 0; i < seconds * 30; i++) step(w, { ...emptyInput(w), yaw: Math.PI / 2 });
  const r = toRecording(w);
  const plan = buildAdaptivePlan(r, computeReview(r), '', { level: w.level });
  const heard = listen(r);
  for (now = 0; now < r.duration;) {
    const cut = skipAt(plan, now);
    if (cut) now = cut[1];
    const speed = speedAt(plan, now);
    heard.voices.update(now, true, speed >= 1 && speed <= 1.5, false);
    now += speed / 30;
  }
  return { r, plan, said: heard.said };
}

describe('people are heard in the incident video', () => {
  test('the eighty dollar ticket: the driver and the officer, in their own voices', () => {
    const { r, plan, said } = video(true, 'real-eighty-dollar-ticket', 100);
    expect(said.filter((s) => s.voice === 'driver').length).toBeGreaterThan(3);
    expect(said.filter((s) => s.voice === 'officer').length).toBeGreaterThan(3);
    expect(said.find((s) => s.voice === 'driver')!.slot).toMatch(/^real-eighty-dollar-ticket\/driver/);
    // Every line the video shows from its start is heard.
    for (const l of replayLines(r))
      if (!l.cut && l.to - l.from > 0.5 && plan.windows.some(([a, b]) => l.from >= a && l.to <= b))
        expect(said.map((s) => s.text)).toContain(l.e.text);
  });

  test('an ordinary call too', () => {
    const { said } = video(false, 'traffic-stop', 45);
    expect(said.length).toBeGreaterThan(3);
  });

  test('a freeze frame stops the line and it carries on from the same word', () => {
    const h = listen(rec([line(1, 'driver', 'I am not signing that.')]));
    h.run(0.9, 2);
    h.run(2, 2.1, false);
    expect(h.said[0]!.stopped).toBeCloseTo(2, 1);
    h.run(2, 6);
    expect(h.said).toHaveLength(2);
    expect(h.said[1]!.skip).toBeCloseTo(1, 1);
  });

  test('a jump cut or a scrub leaves nobody talking behind it', () => {
    const h = listen(rec([line(1, 'driver', 'Eighty dollars?', 6)]));
    h.run(0.9, 2);
    h.voices.update(20, true, true, false);
    expect(h.said[0]!.stopped).toBeDefined();
  });

  test('one voice at a time, unless they talked over each other', () => {
    const cut = replayLines(rec([line(1, 'driver', 'a', 5), line(3, 'officer', 'b', 2)]));
    expect(cut.map((l) => [l.from, l.to])).toEqual([
      [1, 3],
      [3, 5],
    ]);
    const over = replayLines(rec([line(1, 'driver', 'a', 5), line(3, 'officer', 'b', 2, { over: true })]));
    expect(over.map((l) => l.to)).toEqual([6, 5]);
  });

  test('somebody cut off, tased or dead stops there, and the dead stay silent', () => {
    const shut = (e: object) => replayLines(rec([line(1, 'driver', 'a', 5), { t: 2, ...e }]))[0]!.to;
    expect(shut({ type: 'cutOff', who: 'driver' })).toBe(2);
    expect(shut({ type: 'tased' })).toBe(2);
    expect(shut({ type: 'tased', si: 1 })).toBe(6);
    const dead = replayLines(
      rec([{ t: 2, type: 'down', dead: true }, line(3, 'driver', 'late'), line(8, 'officer', 'Dispatch.')]),
    );
    expect(dead.map((l) => l.e.text)).toEqual(['Dispatch.']);
  });

  test('the radio waits for a quiet moment, and is not said twice when it came on the drive over', () => {
    const lines = replayLines(
      rec([
        line(1, 'driver', 'a', 4),
        { t: 2, type: 'radio', text: 'Copy.', dur: 1 },
        { t: 9, type: 'radio', text: 'Old.', dur: 1, heard: true },
      ]),
    );
    expect(lines.map((l) => l.e.text)).toEqual(['a', 'Copy.']);
    expect(lines[1]!.from).toBeGreaterThan(5);
  });

  test('people are turned down under the narrator and come back up', () => {
    const h = listen(rec([line(1, 'driver', 'a', 5)]));
    h.run(0.9, 2, true, true);
    expect(h.said[0]!.level).toBe(UNDER_NARRATOR);
    h.run(2, 3);
    expect(h.said[0]!.level).toBe(1);
  });

  test("words the player said into his own microphone are not said again in the game's voice", () => {
    const h = listen(rec([{ t: 1, type: 'cmd', id: 'out', text: 'Step out.', dur: 1 }]), () => true);
    h.run(0, 4);
    expect(h.said).toEqual([]);
  });
});
