import { describe, expect, test } from 'vitest';
import { addOfficer, createWorld, emptyInput, sceneChoices, stepAll, type World } from '../src/index';
import { CATALOG } from './content';
import { deedOf, HEARD_ANSWERS, HEARD_LINES, type HeardOf } from '../src/dialogue/heardOf';
import { callOf, talkAt } from '../qa/talkAt';
import { makeWorld } from './helpers';

const DONUT: HeardOf = { deed: 'tased', call: 'donut-heist' };
const ASK = 'Are you the one that tased the guy at the donut place?';
const lines = (w: World) =>
  w.events.flatMap((e) => (e.type === 'speak' ? [{ t: e.t, who: e.who, text: e.text }] : []));
/** Plays a call's talk, taking the first choice, or the given answer about the earlier call. */
function play(id: string, heardOf?: HeardOf, answer: number | null = 0, seed = 2) {
  const picks: string[] = [];
  const w = talkAt(
    id,
    (open) => {
      const about = open[0]!.id.startsWith('scene:heard');
      if (about && answer === null) return '';
      const o = about ? open[answer!]! : open[0]!;
      picks.push(o.id);
      return o.id;
    },
    'comply',
    'clean',
    '',
    { seed, ...(heardOf ? { heardOf } : {}) },
    true,
  );
  return { w, picks, said: lines(w) };
}

describe('people heard what you did', () => {
  let plain: string[] | undefined;
  test.each([0, 1, 2])(
    'he asks about it by place, the player gives answer %i, he has a word about it and the talk goes on',
    (i) => {
      const a = HEARD_ANSWERS[i]!;
      const { w, picks, said } = play('noise-complaint', DONUT, i);
      const at = said.findIndex((l) => l.text === ASK);
      expect(said[at]!.who).toBe('driver');
      expect(said[at + 1]).toMatchObject({ who: 'officer', text: a.say });
      expect(a.replies).toContain(said[at + 2]!.text);
      expect(said.filter((l) => l.text === ASK)).toHaveLength(1);
      expect(picks.indexOf(`scene:heard:${i}`)).toBeGreaterThan(0);
      // The rest is what it would have been.
      expect(w.scene!.done.some((d) => d.how === 'over')).toBe(true);
      expect(picks.filter((p) => !p.startsWith('scene:heard'))).toEqual(
        (plain ??= play('noise-complaint').picks),
      );
    },
  );

  test('left without an answer he lets it go, and the choices come back', () => {
    const { w, said } = play('noise-complaint', DONUT, null);
    expect(said.some((l) => l.text === ASK)).toBe(true);
    expect(said.some((l) => HEARD_ANSWERS.some((a) => a.say === l.text))).toBe(false);
    expect(w.scene!.done.some((d) => d.how === 'over')).toBe(true);
  });

  test('no small talk about it where it is about somebody’s life, and none when nothing happened', () => {
    const none = (r: ReturnType<typeof play>) =>
      expect(r.said.some((l) => HEARD_LINES.driver.includes(l.text))).toBe(false);
    none(play('person-in-crisis', DONUT));
    none(play('noise-complaint'));
  });

  test('what people hear about: the worst of it', () => {
    const w = makeWorld({ seed: 1 });
    expect(deedOf(w)).toBeUndefined();
    const at = { x: 0, y: 0, z: 0 };
    w.events.push({ t: 1, type: 'taser', hit: false, a: at, b: at });
    expect(deedOf(w)).toBeUndefined();
    w.events.push({ t: 2, type: 'spray', hit: true, a: at, b: at });
    expect(deedOf(w)).toBe('sprayed');
    w.events.push({ t: 3, type: 'tased' });
    expect(deedOf(w)).toBe('tased');
  });

  test('what the backup officer did or got is not on the player, and no woman is "that guy"', () => {
    const w = makeWorld({ seed: 1 });
    addOfficer(w, 'Unit 14');
    w.officers[1]!.ai = {} as never;
    w.events.push({ t: 1, type: 'officerFell', oi: 1 }, { t: 1, type: 'officerDown', oi: 1 });
    expect(deedOf(w)).toBeUndefined();
    // Knocked flat and helped up again: that is a story.
    w.events.push({ t: 2, type: 'officerFell' });
    expect(deedOf(w)).toBe('hurt');
    const she = createWorld(CATALOG.levels['neighborhood']!, callOf('case-bake-sale-cartel'), {
      seed: 1,
      driverMode: 'comply',
    });
    expect(she.incident.roles.driver.look?.sex).toBe('f');
    she.events.push({ t: 1, type: 'tased' });
    expect(deedOf(she)).toBeUndefined();
  });

  test('about an officer who got hurt only the answers that fit are offered', () => {
    const r = play('noise-complaint', { deed: 'hurt', call: 'bar-fight' }, 1);
    expect(r.said.some((l) => HEARD_ANSWERS[1]!.replies.includes(l.text))).toBe(true);
    let most = 0;
    for (const seed of [1, 3]) {
      const said = play('noise-complaint', { deed: 'hurt', call: 'bar-fight' }, 0, seed).said.map(
        (l) => l.text,
      );
      expect(said).not.toContain(HEARD_ANSWERS[0]!.replies[0]);
    }
    talkAt(
      'noise-complaint',
      (open) => {
        if (open[0]!.id.startsWith('scene:heard')) most = Math.max(most, open.length);
        return open[0]!.id;
      },
      'comply',
      'clean',
      '',
      { seed: 2, heardOf: { deed: 'hurt', call: 'bar-fight' } },
      true,
    );
    expect(most).toBe(2);
  });

  test('with two officers his question and his word on it are not lost when the other one walks up to somebody', () => {
    const w = createWorld(CATALOG.levels['neighborhood']!, callOf('motel-noise'), {
      seed: 2,
      driverMode: 'comply',
      heardOf: DONUT,
    });
    addOfficer(w, 'Partner');
    const other = callOf('motel-noise').scenes!.find((s) => s.with && s.with !== 'driver')!.with!;
    let answered = -1;
    for (let i = 0; i < 30 * 200 && !(answered > 0 && w.t > answered + 12); i++) {
      const asked = !!w.scene!.heard;
      const spots = [w.driver.pos, asked ? w.civilians.find((c) => c.id === other)!.pos : w.driver.pos];
      spots.forEach((p, k) => (w.officers[k]!.pos = { x: p.x + 1.3, y: p.y, z: p.z }));
      const c = i % 15 ? undefined : sceneChoices(w)[0];
      const about = c?.id.startsWith('scene:heard');
      if (about && answered < 0) answered = w.t;
      stepAll(w, [{ ...emptyInput(w, 0), ...(c ? { ask: c.id } : {}) }, emptyInput(w, 1)]);
    }
    expect(answered).toBeGreaterThan(0);
    expect(lines(w).some((l) => HEARD_ANSWERS[0]!.replies.includes(l.text))).toBe(true);
  });

  test('he does not bring it up between "Huh?" and what the officer said again', () => {
    let far = true;
    const w = talkAt(
      'shoplifter',
      (open, w) => {
        // The first thing is said from across the lot.
        const p = w.driver.pos;
        if (far && w.t > 1) w.officer.pos = { x: p.x + 8, y: p.y, z: p.z };
        const near = !far || Math.hypot(w.officer.pos.x - p.x, w.officer.pos.z - p.z) > 7;
        if (!near) return '';
        far = false;
        return open[0]!.id;
      },
      'comply',
      'clean',
      '',
      { seed: 2, heardOf: DONUT },
      true,
    );
    const said = lines(w);
    const huh = said.findIndex((l) => ['Huh?', 'Sorry. What?', 'Say again?'].includes(l.text));
    expect(huh).toBeGreaterThan(0);
    expect(said[huh + 1]!.who).toBe('officer');
  });

  test('he only brings it up where the choices start something new and nobody is in a hurry', async () => {
    const { default: c } = await import('../../../content/dialogue/heard.json');
    for (const [id, nodes] of Object.entries(c.spots))
      for (const id2 of nodes) {
        const n = callOf(id)
          .scenes!.flatMap((s) => s.nodes)
          .find((x) => x.id === id2);
        expect(n?.fork, `${id} ${id2}`).toBeDefined();
        expect(n!.fork!.silence, id).toBeUndefined();
        expect(
          n!.fork!.choices.some((x) => x.say?.includes('!') || x.use),
          id,
        ).toBe(false);
      }
  });

  test('every place he can name is a call in the game', async () => {
    const { default: c } = await import('../../../content/dialogue/heard.json');
    for (const p of Object.values(c.places).flat()) for (const id of p.calls) expect(callOf(id)?.id).toBe(id);
  });
});
