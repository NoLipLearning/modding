import { describe, expect, test } from 'vitest';
import { calledInText, isNamed } from '@ci/shared';
import { computeReview, stepAll, emptyInput, toRecording, type World } from '@ci/sim';
import { CATALOG } from '../../sim/test/content';
import { busyBot, NEW_CALLS, twoOnCall, type Bot } from '../../sim/qa/coopNew';
import { buildPlan } from '../src/index';

/** The incident video of the calls that came in on Dec 23: it says who and what was really there. */
const play = (w: World, bot: Bot, seconds: number) => {
  for (let i = 1; i <= seconds * 30 && !w.mission.ended; i++)
    stepAll(
      w,
      w.officers.map((_o, oi) => ({ ...emptyInput(w, oi), ...bot(w, oi, i) })),
    );
  return w;
};
/** Everything the video says and writes, and the cards after it. */
const told = (w: World) => {
  const rec = toRecording(w);
  const review = computeReview(rec);
  const plan = buildPlan(rec, review, w.incident.intro ?? '');
  for (const x of [...plan.freezes, ...plan.voiceovers]) expect(Number.isFinite(x.t)).toBe(true);
  return [
    ...plan.freezes.flatMap((f) => [f.label, f.text]),
    ...plan.voiceovers.map((v) => v.text),
    plan.outro.text,
    review.truth.label,
    review.ia?.memo ?? '',
    ...(review.ia?.fates.map((f) => f.who) ?? []),
  ].join('\n');
};
const still: Bot = () => ({});
/** Officer 0 tases him from where he can reach, once, then stands there. */
const taser: Bot = (w, oi, tick) => {
  const o = w.officers[oi]!.pos;
  const d = w.driver;
  const m = Math.hypot(d.pos.x - o.x, d.pos.z - o.z);
  if (oi || d.tasedCount) return { weapon: 0 };
  return {
    yaw: Math.atan2(o.x - d.pos.x, o.z - d.pos.z),
    pitch: Math.atan2(-0.5, m),
    move: { x: 0, z: m > 4 ? 1 : 0 },
    weapon: 2,
    aim: true,
    fire: w.t > 12 && tick % 30 === 0,
  };
};
/** Shoots whichever raccoon is nearest. */
const vermin: Bot = (w, oi, tick) => {
  const o = w.officers[oi]!.pos;
  const far = (c: { x: number; z: number }) => Math.hypot(c.x - o.x, c.z - o.z);
  const c = (w.critters?.list ?? []).filter((x) => x.st !== 'dead').sort((a, b) => far(a) - far(b))[0];
  if (!c) return {};
  return {
    yaw: Math.atan2(o.x - c.x, o.z - c.z),
    pitch: Math.atan2(c.y + 0.18 * c.size - 1.35, Math.max(0.4, far(c))),
    weapon: 1,
    fire: tick % 9 < 2,
  };
};

describe('the video of the newer calls', { timeout: 120_000 }, () => {
  test.each(NEW_CALLS)('%s: named properly however it goes', (id) => {
    for (const [bot, seconds] of [
      [busyBot(1), 90],
      [busyBot(2, false), 90],
      [taser, 60],
      [still, 40],
    ] as const) {
      const text = told(play(twoOnCall(id, 5), bot, seconds));
      expect(text).not.toMatch(/\b(the|a) (mr|mrs|ms)\./i);
      expect(text).not.toMatch(/\b(mr|mrs|ms)\. [a-z]/);
      expect(text).not.toMatch(/undefined|NaN|\{\w+\}/);
      if (id !== 'real-eighty-dollar-ticket') expect(text).not.toMatch(/the driver/i);
    }
  });

  test('the fire is a fire, and nobody says it ended without injury', () => {
    const w = play(twoOnCall('real-ten-dollars-of-regular', 5), taser, 260);
    expect(w.mission.flags).toContain('seated');
    const text = told(w);
    expect(text).toContain('Mr. Rudd catches fire');
    expect(text).toContain('Mr. Rudd was burned');
    expect(text).not.toMatch(/without injury|Nobody was hurt|falls to the ground/);
  });

  test('rounds at raccoons are not rounds at Mrs. Pruitt, and teeth are not gunfire', () => {
    // She stands among them, and on about half the seeds a round does go through to her: then the video
    // is right to say so. This is a seed where every round went at the raccoons.
    const fired = play(twoOnCall('real-raccoon-flood', 4, undefined, ['flood']), vermin, 40);
    const rounds = fired.events.filter((e) => e.type === 'shot' && e.by === 'officer');
    expect(rounds.length).toBeGreaterThan(10);
    expect(rounds.filter((e) => e.type === 'shot' && e.hit?.kind === 'driver')).toEqual([]);
    const shot = told(fired);
    expect(shot).toContain('opens fire on the raccoons');
    expect(shot).not.toMatch(/Reconstruction|FIRST ROUND/);
    const eaten = play(twoOnCall('real-raccoon-flood', 5, undefined, ['flood']), still, 260);
    expect(eaten.mission.endReason).toBe('officerDown');
    expect(told(eaten)).toContain('overrun by raccoons');
    expect(told(eaten)).not.toMatch(/gunfire|OFFICER STRUCK/);
  });

  test('a suspect with a name goes by it, on every call', () => {
    const labels = [...new Set(CATALOG.incidents.map((i) => i.roles.driver.label ?? 'Driver'))];
    expect(
      labels
        .filter(isNamed)
        .map((l) => calledInText(l))
        .sort(),
    ).toMatchInlineSnapshot(`
      [
        "Chad",
        "Dale",
        "Danny",
        "Delphine",
        "Dennis",
        "Gary",
        "Glenn",
        "Gordon",
        "Kevin",
        "Len Pike",
        "Miles Bell",
        "Mr. Abernathy",
        "Ricky",
        "Ron",
        "Walter",
      ]
    `);
    expect(calledInText('The Regular')).toBe('the regular');
    expect(calledInText('Gordon (the barricaded man)')).toBe('Gordon');
    expect(calledInText()).toBe('the driver');
  });
});
