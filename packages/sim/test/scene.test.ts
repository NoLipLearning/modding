import { describe, expect, it } from 'vitest';
import {
  buildCatalog,
  sceneExits,
  sceneFaults,
  IncidentSchema,
  type Incident,
  type SceneScript,
} from '@ci/shared';
import {
  addOfficer,
  asSuspect,
  callEnding,
  commandEnabled,
  computeReview,
  createWorld,
  darkAt,
  emptyInput,
  endMission,
  flagAt,
  isFinished,
  lineLabel,
  pointAt,
  quickLines,
  sceneChoices,
  sceneDark,
  sceneHolds,
  sceneIf,
  scenePlaying,
  stateHash,
  step,
  stepAll,
  toRecording,
  type PlayerInput,
  type World,
} from '../src/index';
import { CATALOG as CONTENT, contentFolder } from './content';
import { landed } from './fpvCall';

const REAL = buildCatalog(contentFolder('levels'), contentFolder('real'));
const make = (inc: Incident, seed = 1): World =>
  createWorld(REAL.levels[inc.level]!, inc, { seed, driverMode: 'asHappened' });
const DOOR = { x: -2.2, y: 0, z: 7.15 };
const atWindow = (w: World) => {
  const d = w.driver;
  w.officer.pos =
    d.state === 'in_car'
      ? { ...(w.incident.stopCar ? pointAt(w, 'driverDoor')! : DOOR) }
      : { x: d.pos.x + 2, y: 0, z: d.pos.z };
};
const input = (w: World, o: Partial<PlayerInput> = {}): PlayerInput => ({
  ...emptyInput(w),
  yaw: Math.PI / 2,
  pitch: w.officer.pitch,
  ...o,
});
const run = (w: World, seconds: number, until: () => boolean = () => false) => {
  for (let i = 0; i < seconds * 30 && !until(); i++) step(w, input(w));
};
const pick = (w: World, i: number) => step(w, input(w, { ask: sceneChoices(w)[i]!.id }));
const said = (w: World) =>
  w.events.flatMap((e) =>
    e.type === 'speak' || e.type === 'radio' ? [{ who: e.type === 'radio' ? 'dispatch' : e.who, ...e }] : [],
  );
const texts = (w: World) => said(w).map((l) => l.text);
/** What people at the call said (the radio's news comes out when a scene is over). */
const spoken = (w: World) => said(w).filter((l) => l.type === 'speak');
const how = (w: World, i = 0) => w.scene!.done.find((d) => d.i === i)?.how;

/** Plays a call's first scene, picking the given choice at each fork (-1: say nothing). */
function play(inc: Incident, picks: number[], seed = 1): World {
  const w = make(inc, seed);
  if (w.fpv) landed(w);
  atWindow(w);
  let fork = 0;
  for (let i = 0; i < 30 * 600 && !how(w); i++) {
    const open = sceneChoices(w).length > 0;
    const want = picks[fork] ?? 0;
    if (open && want >= 0) {
      fork++;
      pick(w, want);
    } else {
      const { node } = w.scene!;
      step(w, input(w));
      if (open && w.scene!.node !== node) fork++;
    }
  }
  return w;
}

/** Every way through a scene, as the choice picked at each fork in turn. A question about something that has to
 * be found first (`crew.finds`) comes back to where it was asked and isn't there for somebody who only talks. */
function ways(s: SceneScript, finds: readonly string[] = []): number[][] {
  const out: number[][] = [];
  const walk = (id: string, picks: number[]): void => {
    if (picks.length > 12) throw new Error(`${s.id} goes round in circles`);
    const n = s.nodes.find((x) => x.id === id)!;
    if (n.fork) {
      n.fork.choices.forEach((c, i) => {
        if (![c.if ?? []].flat().some((f) => finds.includes(f))) walk(c.next, [...picks, i]);
      });
      if (n.fork.silence) walk(n.fork.silence.next, [...picks, -1]);
    } else {
      const next = sceneExits(n);
      if (next.length) for (const x of next) walk(x, picks);
      else out.push(picks);
    }
  };
  walk(s.start, []);
  return out;
}

/** Enough of those ways to pick every choice at every fork at least once. */
function waysWorthPlaying(s: SceneScript, finds: readonly string[]): number[][] {
  const seen = new Set<string>();
  return ways(s, finds).filter((picks) => {
    let id = s.start;
    let fresh = false;
    let k = 0;
    for (;;) {
      const n = s.nodes.find((x) => x.id === id)!;
      if (n.fork) {
        const p = picks[k++]!;
        if (!seen.has(`${id}/${p}`)) fresh = true;
        seen.add(`${id}/${p}`);
        id = p < 0 ? n.fork.silence!.next : n.fork.choices[p]!.next;
      } else if (n.next !== undefined) id = n.next;
      else return fresh;
    }
  });
}

const written = (inc: Incident) =>
  new Set([
    ...inc.scenes!.flatMap((sc) =>
      sc.nodes.flatMap((n) => [
        ...n.steps.flatMap((s) => ('say' in s ? [s.say].flat() : [])),
        ...(n.fork?.choices.flatMap((c) => (c.say ? [c.say] : [])) ?? []),
      ]),
    ),
    // The radio's word on the flight comes as the talk starts.
    ...(inc.fpv
      ? (inc.triggers ?? []).flatMap((t) => t.do.flatMap((d) => ('radio' in d ? [d.radio as string] : [])))
      : []),
  ]);

describe('real calls', () => {
  it('has at least one, and each has its card and its scenes', () => {
    expect(REAL.incidents.length).toBeGreaterThan(0);
    for (const i of REAL.incidents) {
      expect(i.scenes, i.id).toBeTruthy();
      expect(i.real, i.id).toBeTruthy();
      expect(i.endings!.length, i.id).toBeGreaterThan(2);
    }
  });

  for (const inc of REAL.incidents) {
    const finds = inc.crew?.finds?.map((f) => f.id) ?? [];
    const all = ways(inc.scenes![0]!, finds);
    it(`${inc.id} has more than three ways through`, () => expect(all.length).toBeGreaterThan(3));
    // One test each: together they are minutes of play, too much for one test on a busy machine.
    it.each(waysWorthPlaying(inc.scenes![0]!, finds).map((picks) => [picks.join(','), picks] as const))(
      `${inc.id} plays to its end on the choices %s, in order, nobody talking over anybody`,
      (label, picks) => {
        const ours = written(inc);
        const w = play(inc, [...picks]);
        expect(how(w), label).toBe('over');
        const lines = said(w).filter((l) => l.text !== inc.dispatch[0]?.text);
        for (const l of lines) expect(ours, l.text).toContain(l.text);
        for (let i = 1; i < lines.length; i++)
          // Only where the script says so (`over`).
          if (!(lines[i] as { over?: boolean }).over)
            expect(lines[i]!.t, `"${lines[i]!.text}"`).toBeGreaterThanOrEqual(
              lines[i - 1]!.t + (lines[i - 1]!.dur ?? 0) - 0.05,
            );
      },
    );
  }

  it('gives the same call for the same choices', () => {
    const inc = REAL.incidents[0]!;
    expect(stateHash(play(inc, [0, 1, 1, 1], 5))).toBe(stateHash(play(inc, [0, 1, 1, 1], 5)));
  });
});

describe('professional courtesy', () => {
  const inc = REAL.incidents.find((i) => i.id === 'real-professional-courtesy')!;
  const finish = (w: World) => {
    run(w, 40, () => isFinished(w));
    return callEnding(inc, computeReview(toRecording(w)))?.id;
  };

  it('turns the picture off and back on, and he is gone', () => {
    const w = play(inc, [0, 0, 0]);
    expect(finish(w)).toBe('technical');
    const off = w.events.find((e) => e.type === 'scene' && e.cue === 'camOff')!;
    expect(darkAt(w.events, off.t + 1)).toBe(true);
    expect(darkAt(w.events, w.t)).toBe(false);
    expect(w.driver.escaped).toBe(true);
    expect(flagAt(w.events, 'cameraOff')).toBeLessThan(off.t);
  });

  it('drives him home', () => {
    expect(finish(play(inc, [0, 0, 1, 1]))).toBe('rideHome');
  });

  it('arrests him: he kneels, the player cuffs him, and he asks about the cake', () => {
    const w = play(inc, [0, 0, 1, 0]);
    expect(w.driver.state).toBe('kneeling');
    w.officer.pos = { x: w.driver.pos.x + 1, y: 0, z: w.driver.pos.z };
    for (let i = 0; i < 30 * 8 && w.driver.state !== 'cuffed'; i++) step(w, input(w, { interact: true }));
    expect(w.driver.state).toBe('cuffed');
    expect(finish(w)).toBe('paidLeave');
    expect(texts(w)).toContain('Is the cake coming?');
  });

  it('shows the choices as the quick lines, and nothing else while people talk', () => {
    const w = make(inc);
    atWindow(w);
    run(w, 5);
    expect(scenePlaying(w)).toBe(true);
    expect(quickLines(w)).toEqual([]);
    run(w, 60, () => sceneChoices(w).length > 0);
    expect(quickLines(w).map((id) => lineLabel(w, id))).toEqual([
      "Yeah, it's on",
      'Say nothing',
      'Been drinking tonight?',
    ]);
  });

  it('takes an order that means the same as a choice as that choice', () => {
    const w = make(inc);
    atWindow(w);
    run(w, 60, () => sceneChoices(w).length > 0);
    pick(w, 0);
    run(w, 60, () => sceneChoices(w).length > 0);
    step(w, input(w, { command: 'out' }));
    expect(w.scene!.node).toBe('stepOut');
    expect(texts(w).at(-1)).toBe('Go ahead and step out for me.');
  });

  it('waits when the officer walks off, and picks up where it was', () => {
    const w = make(inc);
    atWindow(w);
    run(w, 9);
    const { node } = w.scene!;
    w.officer.pos = { x: -2.2, y: 0, z: -6 };
    run(w, 20);
    expect(texts(w)).toContain('Hey. Where you going?');
    expect(w.scene!.node).toBe(node);
    atWindow(w);
    run(w, 60, () => sceneChoices(w).length > 0);
    expect(sceneChoices(w).length).toBe(3);
  });
});

/** An ordinary call with its scenes swapped for ours. */
const ordinary = (id: string, scenes: unknown[], more: object = {}): Incident =>
  IncidentSchema.parse({ ...CONTENT.incidents.find((i) => i.id === id)!, scenes, ...more });
const at = (inc: Incident, seed = 3, more: object = {}): World =>
  createWorld(CONTENT.levels[inc.level]!, inc, { seed, driverMode: 'asHappened', ...more });
const beside = (w: World, d = 1.6) => {
  w.officer.pos = { x: w.driver.pos.x + d, y: 0, z: w.driver.pos.z };
};
const line = (who: string, say: string | string[], more: object = {}) => ({ who, say, ...more });
/** Six slow lines: long enough to interrupt. */
const LONG = [1, 2, 3, 4, 5, 6].map((n) =>
  line(n % 2 ? 'driver' : 'officer', `Line number ${n}.`, { gap: 1 }),
);
const talk = (more: object = {}, node: object = { done: true }) => ({
  id: 'talk',
  within: 5,
  start: 'a',
  nodes: [{ id: 'a', steps: LONG, ...node }],
  ...more,
});

describe('scenes in ordinary calls', () => {
  const HOUSE = CONTENT.incidents.find(
    (i) =>
      i.level && !i.tutorial && !i.roles.driver.staysInCar && (i.civilians?.length ?? 0) > 0 && !i.shootout,
  )!.id;

  const started = (scenes: unknown[], more: object = {}) => {
    const w = at(ordinary(HOUSE, scenes, more));
    beside(w);
    run(w, 25, () => scenePlaying(w));
    expect(scenePlaying(w), HOUSE).toBe(true);
    run(w, 3);
    return w;
  };

  it('plays, and then the call goes on by the ordinary rules', () => {
    const w = started([talk()]);
    run(w, 60, () => !!how(w));
    expect(how(w)).toBe('over');
    expect(texts(w).filter((t) => t.startsWith('Line number')).length).toBe(6);
    expect(quickLines(w).length).toBeGreaterThan(0);
    expect(w.mission.ended).toBe(false);
  });

  it('lets people talk over each other: both carry on, and the next one waits for both', () => {
    const w = started([
      talk({
        nodes: [
          {
            id: 'a',
            done: true,
            steps: [
              line('officer', 'Ready?', { gap: 4 }),
              line('driver', 'I did not touch the thing and I have never even seen the thing before.'),
              line('officer', 'Sir.', { over: 2 }),
              line('officer', 'Done.'),
            ],
          },
        ],
      }),
    ]);
    run(w, 60, () => !!how(w));
    const lines = spoken(w).slice(-3);
    expect(lines.map((l) => l.text.slice(0, 5))).toEqual(['I did', 'Sir.', 'Done.']);
    const end = lines[0]!.t + lines[0]!.dur!;
    expect(lines[1]!.t).toBeCloseTo(end - 2, 0);
    expect(lines[2]!.t).toBeGreaterThan(end);
    expect(w.events.some((e) => e.type === 'cutOff' && e.t > lines[0]!.t && e.t < end)).toBe(false);
  });

  // Eric, Dec 24: answer while he is still talking, and no bar that forces an answer.
  const RAMBLE =
    'And then my cousin said to me, and this is a man who owns two boats, he said to me, listen.';
  const chat = () =>
    started([
      talk({
        nodes: [
          {
            id: 'a',
            steps: [line('officer', 'What happened?', { gap: 3 }), line('driver', RAMBLE)],
            fork: { choices: [{ label: 'Boats?', say: 'He owns two boats?', next: 'b' }] },
          },
          { id: 'b', steps: [line('driver', 'Two.')], done: true },
        ],
      }),
    ]);
  const rambling = (w: World) => {
    run(w, 20, () => texts(w).includes(RAMBLE));
    return w;
  };

  it('offers the choices while he is still on his last line, and picking one cuts him off', () => {
    const w = rambling(chat());
    expect(quickLines(w)).toEqual([]);
    run(w, 1);
    const [id] = quickLines(w);
    expect(lineLabel(w, id!)).toBe('Boats?');
    const from = w.t;
    step(w, input(w, { ask: id!.slice(4) }));
    run(w, 0.2);
    expect(w.events.some((e) => e.type === 'cutOff' && e.t >= from - 0.1)).toBe(true);
    expect(texts(w)).toContain('He owns two boats?');
    run(w, 20, () => !!how(w));
    expect(texts(w).at(-1)).toBe('Two.');
  });

  it('never runs out: say nothing and the choices are still there', () => {
    const w = rambling(chat());
    // (A man who came to run or fight still loses patience, below.)
    w.driver.intent = 'comply';
    run(w, 90);
    expect(quickLines(w).map((l) => lineLabel(w, l))).toEqual(['Boats?']);
  });

  const breaks: [string, string, (w: World) => void][] = [
    ['drawing a gun', 'gun', (w) => step(w, input(w, { weapon: 1 }))],
    ['a shot', 'shot', (w) => w.events.push({ t: w.t, type: 'shot', by: 'officer' } as never)],
    ['a taser', 'tased', (w) => w.events.push({ t: w.t, type: 'tased' })],
    ['a shove', 'hit', (w) => step(w, input(w, { shove: true }))],
    ['cuffs', 'cuffed', (w) => w.events.push({ t: w.t, type: 'cuffed' })],
    ['an order nobody wrote', 'order', (w) => step(w, input(w, { command: 'ground' }))],
  ];
  for (const [name, cause, act] of breaks)
    it(`stops for ${name}, and he says so`, () => {
      const w = started([talk({ broken: { [cause]: ['That one.'], any: ['Any.'] } })]);
      act(w);
      run(w, 1.5, () => !!how(w));
      expect(how(w)).toBe('broken');
      run(w, 9);
      expect(texts(w)).toContain('That one.');
      expect(texts(w)).not.toContain('Line number 6.');
    });

  it('leaves the ordinary keys alone until it starts, and a broken one frees them', () => {
    const w = at(ordinary(HOUSE, [talk({ within: 0.1 })]));
    beside(w, 3);
    run(w, 6);
    expect(quickLines(w).length).toBeGreaterThan(0);
  });

  it('gives an order that has its own part, and plays that part', () => {
    const w = started([
      {
        ...talk(),
        orders: { hands: 'cold' },
        nodes: [
          { id: 'a', steps: LONG, done: true },
          { id: 'cold', steps: [line('driver', "They're cold.")], done: true },
        ],
      },
    ]);
    step(w, input(w, { command: 'hands' }));
    run(w, 20, () => !!how(w));
    expect(how(w)).toBe('over');
    expect(w.events.some((e) => e.type === 'cmd' && e.id === 'hands')).toBe(true);
    expect(spoken(w).at(-1)!.text).toBe("They're cold.");
    expect(texts(w)).not.toContain('Okay! Okay! My hands are up!');
  });

  it('plays a second scene once its moment comes, and gives bystanders their turn', () => {
    const civ = CONTENT.incidents
      .find((i) => i.id === HOUSE)!
      .civilians!.find((c) => c.chance === undefined)!.id;
    const w = started(
      [
        talk({}, { fork: { choices: [{ label: 'Go', next: 'b' }] } }),
        {
          id: 'after',
          within: 30,
          when: { flag: 'told' },
          start: 'x',
          nodes: [
            {
              id: 'x',
              steps: [line(civ, 'I saw it.'), line('driver', 'No you did not.', { gap: 0 })],
              done: true,
            },
          ],
        },
      ].map((s, i) =>
        i
          ? s
          : {
              ...s,
              nodes: [
                ...(s as { nodes: object[] }).nodes,
                { id: 'b', steps: [{ flag: 'told' }], done: true },
              ],
            },
      ),
    );
    run(w, 40, () => sceneChoices(w).length > 0);
    pick(w, 0);
    run(w, 20, () => !!how(w, 1));
    expect(how(w, 1)).toBe('over');
    const [a, b] = spoken(w).slice(-2);
    expect(a!.text).toBe('I saw it.');
    // Cut off: the next line starts on the last word.
    expect(b!.t - a!.t - a!.dur!).toBeLessThan(0.08);
  });

  it('branches on what is true, and picks by the seed', () => {
    const nodes = [
      {
        id: 'a',
        steps: [line('driver', ['One.', 'Two.', 'Three.'])],
        branch: [{ next: 'no', if: 'seated' }, { next: 'r' }],
      },
      { id: 'no', steps: [line('driver', 'Seated.')], done: true },
      { id: 'r', steps: [], random: ['r1', 'r2'] },
      { id: 'r1', steps: [line('driver', 'Heads.')], done: true },
      { id: 'r2', steps: [line('driver', 'Tails.')], done: true },
    ];
    const seen = new Set<string>();
    for (let seed = 1; seed <= 16; seed++) {
      const w = at(ordinary(HOUSE, [{ id: 's', within: 8, start: 'a', nodes }]), seed);
      beside(w);
      run(w, 40, () => !!how(w) || isFinished(w));
      for (const t of texts(w)) seen.add(t);
    }
    expect(seen).not.toContain('Seated.');
    for (const t of ['One.', 'Two.', 'Three.', 'Heads.', 'Tails.']) expect(seen).toContain(t);
  });

  it('puts off what he was going to do until the talking is over', () => {
    const inc = ordinary(HOUSE, [talk()]);
    for (const driverMode of ['fight', 'flee'] as const)
      for (let seed = 1; seed <= 6; seed++) {
        const w = at(inc, seed, { driverMode });
        beside(w);
        run(w, 25, () => scenePlaying(w));
        if (!scenePlaying(w)) continue;
        run(w, 60, () => !!how(w));
        expect(how(w), `${driverMode} ${seed}`).toBe('over');
      }
  });

  it('lets a man who came to fight or run lose patience when the officer never answers', () => {
    const inc = ordinary(HOUSE, [
      talk({
        nodes: [
          { id: 'a', steps: LONG, fork: { choices: [{ label: 'Sit down.', next: 'b' }] } },
          { id: 'b', steps: LONG, done: true },
        ],
      }),
    ]);
    for (const [driverMode, acts] of [
      ['fight', 'broken'],
      ['flee', 'over'],
      ['comply', undefined],
    ] as const) {
      const w = at(inc, 3, { driverMode });
      beside(w);
      run(w, 110, () => !!how(w));
      expect(how(w), driverMode).toBe(acts);
      if (driverMode === 'flee') expect(w.driver.state).toBe('flee');
    }
  });

  it('two in three of those who came to fight or run do it when told to turn round', () => {
    const inc = ordinary(HOUSE, [
      talk({ nodes: [{ id: 'a', steps: [...LONG, { do: 'kneel' }], done: true }] }),
    ]);
    const kneels = (driverMode: 'fight' | 'flee' | 'comply') => {
      let n = 0;
      for (let seed = 1; seed <= 30; seed++) {
        const w = at(inc, seed, { driverMode });
        beside(w);
        run(w, 60, () => !!how(w));
        if (w.events.some((e) => e.type === 'kneel')) n++;
      }
      return n;
    };
    expect(kneels('comply')).toBe(30);
    for (const m of ['fight', 'flee'] as const) {
      expect(kneels(m), m).toBeGreaterThan(3);
      expect(kneels(m), m).toBeLessThan(18);
    }
  }, 60_000);

  it('gives the talk keys and the radio back while the officer is away from it', () => {
    const w = started([talk({ away: { dist: 3, lines: ['Hey.'] } })]);
    expect(quickLines(w)).toEqual([]);
    expect(commandEnabled(w, 'backup')).toBe(false);
    beside(w, 4);
    run(w, 1);
    expect(scenePlaying(w)).toBe(true);
    expect(sceneHolds(w)).toBe(false);
    expect(commandEnabled(w, 'backup')).toBe(true);
    beside(w);
    run(w, 1);
    expect(quickLines(w)).toEqual([]);
    run(w, 60, () => !!how(w));
    expect(how(w)).toBe('over');
  });

  it('never leaves the picture off once the scene is over', () => {
    const dark = [{ cam: 'off' }, ...LONG];
    const over = started([talk({ nodes: [{ id: 'a', steps: dark, done: true }] })]);
    // A scene lets whoever is chatting finish before it starts.
    run(over, 5, () => sceneDark(over));
    expect(sceneDark(over)).toBe(true);
    run(over, 60, () => !!how(over));
    expect(sceneDark(over)).toBe(false);
    const hurt = started([talk({ nodes: [{ id: 'a', steps: dark, done: true }] })]);
    hurt.driver.hp = 0;
    run(hurt, 1);
    expect(how(hurt)).toBe('broken');
    expect(darkAt(hurt.events, hurt.t)).toBe(false);
  });

  it('asks about the main suspect, whoever the officer is facing', () => {
    const inc = CONTENT.incidents.find((i) => i.level && i.roles.extras?.length)!;
    const w = at(ordinary(inc.id, [talk()]));
    w.driver.state = 'cuffed';
    w.extras[0]!.state = 'standing';
    expect(asSuspect(w, 1, () => sceneIf(w, 'cuffed'))).toBe(true);
    expect(asSuspect(w, 1, () => sceneIf(w, 'apart:driver,extra1,0.1'))).toBe(
      sceneIf(w, 'apart:driver,extra1,0.1'),
    );
  });

  it('does not start once the officer has switched the camera off', () => {
    const starts = (over: boolean) => {
      const w = at(ordinary(HOUSE, [talk({ if: 'told', first: true })]));
      beside(w);
      run(w, 1);
      endMission(w, 30, 'cleared');
      // As the officer reaches for the camera's button, or well before it.
      if (over) run(w, 40, () => w.events.some((e) => e.type === 'camOff'));
      w.mission.flags.push('told');
      run(w, 15);
      return !!how(w) || scenePlaying(w);
    };
    expect(starts(false)).toBe(true);
    expect(starts(true)).toBe(false);
  });

  it('really makes the radio call when a choice is one, in its own words', () => {
    const go = { label: 'Call medics', say: 'Get me a medic, now.', cmd: 'ems', next: 'b' };
    const nodes = [
      { id: 'a', steps: [line('driver', 'Ow.')], fork: { choices: [go] } },
      { id: 'b', steps: LONG, done: true },
    ];
    for (const key of [{ ask: 'scene:a:0' }, { command: 'ems' }] as const) {
      const w = at(ordinary(HOUSE, [talk({ nodes })]));
      beside(w);
      run(w, 40, () => sceneChoices(w).length > 0);
      step(w, input(w, key));
      expect(w.proc.emsCalled).toBe(true);
      expect(w.events.filter((e) => e.type === 'cmd').map((e) => e.text)).toEqual(['Get me a medic, now.']);
      expect(w.scene!.node).toBe('b');
    }
  });

  it('reads a flag as a flag when its name looks like a condition', () => {
    const w = at(ordinary(HOUSE, [talk()]));
    w.mission.flags.push('records', 'types');
    expect(sceneIf(w, ['records', 'types'])).toBe(true);
  });

  it("stops when he goes for the gun in the officer's hand", () => {
    const w = started([talk({ ignores: ['gun'] })]);
    w.events.push({ t: w.t, type: 'grab', phase: 'tell' });
    run(w, 0.5);
    expect(how(w)).toBe('broken');
  });

  it('leaves a seated driver in his seat when he puts his hands up', () => {
    const inc = REAL.incidents[0]!;
    const steps = [{ do: 'handsUp' }, ...LONG];
    const w = make({
      ...inc,
      scenes: ordinary(HOUSE, [talk({ nodes: [{ id: 'a', steps, done: true }] })]).scenes!,
    });
    atWindow(w);
    run(w, 25, () => scenePlaying(w));
    run(w, 3);
    expect(w.driver.state).toBe('in_car');
  });

  it('is the same for both players in co-op, and either can choose', () => {
    const inc = ordinary(HOUSE, [
      {
        ...talk({}, { fork: { choices: [{ label: 'Go', say: 'Go on then.', next: 'b' }] } }),
        nodes: [
          { id: 'a', steps: LONG, fork: { choices: [{ label: 'Go', say: 'Go on then.', next: 'b' }] } },
          { id: 'b', steps: [line('driver', 'Okay.')], done: true },
        ],
      },
    ]);
    const game = () => {
      const w = at(inc, 4);
      addOfficer(w, 'Sam');
      beside(w);
      w.officers[1]!.pos = { ...w.officer.pos, z: w.officer.pos.z + 1.2 };
      for (let i = 0; i < 30 * 70 && !how(w); i++) {
        const open = sceneChoices(w)[0];
        stepAll(
          w,
          w.officers.map((o, k) => ({
            ...input(w),
            yaw: o.yaw,
            ...(open && k === 1 ? { ask: open.id } : {}),
          })),
        );
      }
      return w;
    };
    const a = game();
    const b = game();
    expect(how(a)).toBe('over');
    expect(stateHash(a)).toBe(stateHash(b));
    expect(said(a).find((l) => l.text === 'Go on then.')).toMatchObject({ who: 'officer', oi: 1 });
  });
});

describe('a script with a mistake in it', () => {
  it("may not name a part with something a co-op message can't carry", () => {
    const nodes = [{ id: 'step out', steps: [{ who: 'driver', say: 'Hi.' }], done: true }];
    expect(() => ordinary(CONTENT.incidents[0]!.id, [{ id: 's', start: 'step out', nodes }])).toThrow();
  });

  it('is refused, with the reason', () => {
    const say = [{ who: 'driver', say: 'Hi.' }];
    expect(sceneFaults({ start: 'a', nodes: [{ id: 'a', steps: say, next: 'b' }] })[0]).toContain(
      'leads to "b"',
    );
    expect(sceneFaults({ start: 'a', nodes: [{ id: 'a', steps: say }] })[0]).toContain('exactly one');
    expect(
      sceneFaults({
        start: 'a',
        nodes: [
          { id: 'a', steps: say, end: 1 },
          { id: 'c', steps: say, end: 1 },
        ],
      })[0],
    ).toContain('nothing leads to "c"');
    const inc = CONTENT.incidents[0]!;
    const bad = {
      id: 's',
      start: 'a',
      nodes: [{ id: 'a', steps: [{ who: 'nobody', say: 'Hi.' }], done: true }],
    };
    expect(() => IncidentSchema.parse({ ...inc, scenes: [bad] })).toThrow(/nobody here is called/);
  });
});
