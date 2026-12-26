import { describe, expect, it } from 'vitest';
import { buildCatalog, readActing } from '@ci/shared';
import { createWorld, emptyInput, sceneChoices, step, type World } from '../src/index';
import { faceUntil, personOf } from '../src/stage';
import { calls, lines, play, written } from './actingPlay';
import { contentFolder } from './content';

describe('acting written on the lines', () => {
  it('nearly every line has some', () => {
    expect(written.length / lines.length).toBeGreaterThan(0.95);
  });

  it('every word a face or gesture waits for is in its line', () => {
    const lost = written.flatMap((l) =>
      readActing(l.acting!)!
        .filter((b) => b.on && !l.says.some((s) => s.toLowerCase().includes(b.on!.toLowerCase())))
        .map((b) => `${l.id}: "${b.on}" in "${l.says[0]}"`),
    );
    expect(lost).toEqual([]);
  });

  it('only people of that call act, and nobody has more than three things to do on a line', () => {
    const wrong: string[] = [];
    for (const l of written) {
      const inc = calls.find((c) => c.id === l.id)!;
      const names = new Set([
        'driver',
        'officer', // His own hands on his own line (officerActing.ts).
        ...(inc.roles.extras ?? []).map((_, i) => `extra${i + 1}`),
        ...(inc.civilians ?? []).map((c) => (typeof c === 'string' ? c : c.id)),
      ]);
      const beats = readActing(l.acting!)!;
      const moves = new Map<string, number>();
      for (const b of beats) {
        const by = b.who ?? l.who;
        if (!names.has(by)) wrong.push(`${l.id}: ${by} in "${l.says[0]}"`);
        if (b.do) moves.set(by, (moves.get(by) ?? 0) + 1);
      }
      if (Math.max(0, ...moves.values()) > 3) wrong.push(`${l.id}: busy "${l.says[0]}"`);
    }
    expect(wrong).toEqual([]);
  });
});

describe('how people behave while others talk', () => {
  const FACE = (w: World, who: string) => {
    const f = personOf(w, who)?.stage?.face;
    return f && (f.release ?? 0) > w.t ? f.name : undefined;
  };
  it("a line's face melts back, into the face the scene had set if there was one", () => {
    const inc = structuredClone(calls.find((c) => c.id === 'spin-cycle')!);
    delete inc.scenes;
    const G = buildCatalog(contentFolder('levels'), contentFolder('incidents'));
    const w = createWorld(G.levels[inc.level]!, inc, { seed: 1, driverMode: 'comply' });
    const run = (s: number) => {
      for (let i = 0; i < s * 30; i++) step(w, emptyInput(w));
    };
    const who = w.civilians[0]!.id;
    w.officer.pos = { ...w.officer.pos, x: w.officer.pos.x + 200 };
    run(0.5);
    delete personOf(w, who)!.stage?.face;
    faceUntil(w, who, 'smug', w.t + 1);
    expect(FACE(w, who)).toBe('smug');
    run(2.5);
    expect(FACE(w, who)).not.toBe('smug');
  });

  it('listeners look at whoever talks, and let go within a few seconds of the last word', () => {
    let watching = 0;
    let lines = 0;
    let quiet = 0;
    let lastWord = 0;
    play('spin-cycle', 2, (w) => {
      const now = w.floor.now.talk;
      if (now && now.until > w.t) lastWord = w.t;
      const said = now?.who.startsWith('civilian:pizza') && now.until > w.t && w.t - now.from > 0.8;
      const s = w.driver.stage;
      if (said) {
        lines++;
        if (s?.gaze) watching++;
      } else if (w.t - lastWord > 2.6) {
        // They stay with the speaker for a moment (STAY_S in attention.ts), then look elsewhere.
        quiet++;
        expect(s?.attends).toBeUndefined();
      }
    });
    expect(quiet).toBeGreaterThan(30);
    expect(lines).toBeGreaterThan(30);
    expect(watching / lines).toBeGreaterThan(0.8);
  });

  it.each(['room-four', 'alley-prowler', 'case-karaoke-night', 'park-streaker'])(
    'someone left waiting for an answer does not stand there like a statue (%s)',
    (id) => {
      const faces = new Set<string>();
      let open = 0;
      play(
        id,
        2,
        (w) => {
          if (!sceneChoices(w).length) return;
          open++;
          const f = FACE(w, 'driver');
          if (f) faces.add(f);
        },
        50,
        false,
      );
      expect(open).toBeGreaterThan(200);
      expect(faces.size).toBeGreaterThanOrEqual(open > 400 ? 2 : 1);
    },
  );

  it('leaves the Real Calls as they were filmed', () => {
    const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
    for (const inc of Object.values(REAL.incidents).filter((c) => c.scenes?.length)) {
      const w = createWorld(REAL.levels[inc.level]!, inc, { seed: 1, driverMode: 'asHappened' });
      for (let i = 0; i < 900; i++) {
        step(w, emptyInput(w));
        for (const p of [w.driver, ...w.extras, ...w.civilians])
          expect([p.stage?.attends, p.stage?.passing]).toEqual([undefined, undefined]);
      }
    }
  });
});
