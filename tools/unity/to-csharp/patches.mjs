// A few lines of the TypeScript are said in another way before they are converted, because C# has no short
// form for them. Every one gives the same result, and the TypeScript compiler checks them like the rest.
// Nothing here is written to the TypeScript files. A patch that no longer fits stops the converter.
export const PATCHES = {
  'sim/src/snapshot.ts': [
    ['(made?.id === snap.siteId ? made : undefined)', '(made?.id === snap.siteId ? made : null)'],
    ['if (plain === undefined) throw', 'if (snap.siteId && !plain) throw'],
  ],
  // C# has one kind of nothing, and here nothing is the officer: straight ahead is a spot that is no place.
  'sim/src/stage.ts': [
    ['else s.gaze = null;', 'else s.gaze = STRAIGHT_AHEAD;'],
    [null, '\n/** For `gaze`: at nobody, straight ahead. In a file it is `null` (see Json.cs). */\nexport const STRAIGHT_AHEAD = { x: NaN, z: NaN };\n'],
  ],
  'sim/src/sight.ts': [
    ["f.doors.map((angle) => ({ angle })) as World['doors']", "f.doors.map((angle) => ({ angle }) as World['doors'][number])"],
    // A recorded car's `pit` is a number, a live one's is not, and sight doesn't ask.
    ['.map((c, i) => ({ ...c, id: c.stopped ? STOP_CAR : `car${i}` })) as Vehicle[]', '.map(({ pit: _, ...c }, i) => ({ ...c, id: c.stopped ? STOP_CAR : `car${i}` }) as Vehicle)'],
  ],
  'director/src/partnerCams.ts': [['scoresFor(rec as Recording, f!, m, level)', 'scoresFor(rec, f!, m, level)']],
  'shared/src/beatSheet.ts': [
    [
      "for (const i of parsed.error.issues) errors.push(`${i.path.join('.') || 'incident'}: ${i.message}`);",
      "for (const i of (parsed.error as unknown as Unfit).issues) errors.push(`${i.path || 'incident'}: ${i.message}`);",
    ],
    ["rest.filter((r) => r.includes('=')).map((r) => r.split('=') as [string, string])", "rest.filter((r) => r.includes('=')).map((r) => [r.split('=')[0]!, r.split('=')[1]!] as [string, string])"],
    [null, '\n/** Why some JSON does not fit its schema. */\ntype Unfit = { issues: { path: string; message: string }[] };\n'],
  ],
  'shared/src/community.ts': [
    ['const i = parsed.error.issues[0]!;', 'const i = (parsed.error as unknown as Unfit).issues[0]!;'],
    ["i.path.join('.') || 'the file'", "i.path || 'the file'"],
    [null, '\n/** Why some JSON does not fit its schema. */\ntype Unfit = { issues: { path: string; message: string }[] };\n'],
  ],
  'shared/src/catalog.ts': [
    ["import type { Act } from './stage';", "import type { Act } from './stage';\nimport type { SceneStep } from './scene';"],
    ['steps: readonly object[]', "steps: readonly (NonNullable<Incident['triggers']>[number]['do'][number] | SceneStep)[]"],
    ['= a as { place: Record<string, string>; look?: string }', "= a as Extract<SceneStep, { place: unknown }>"],
    ["if (!('act' in a)) continue;", "if (!('act' in a) || !a.act) continue;"],
    ["if ('place' in a) {", "if ('place' in a && a.place) {"],
    ["parsed.error.issues.map((i) => `${i.path.join('.')}: ${i.message}`)", '(parsed.error as unknown as Unfit).issues.map((i) => `${i.path}: ${i.message}`)'],
    [null, '\n/** Why some JSON does not fit its schema. */\ntype Unfit = { issues: { path: string; message: string }[] };\n'],
  ],
  // The long checks as functions, so the C# schemas can call them.
  'shared/src/schemas.ts': [
    ["import { isPhoneVoice, sceneSchema }", "import { isPhoneVoice, sceneFaults, sceneSchema }"],
    [null, '\n/** Everything wrong with a scene, as the reader of `content/` says it. */\nexport function scriptFaults(s: SceneScript): string[] {\n  return sceneFaults(s).map((m) => `scene ${s.id}: ${m}`);\n}\n'],
    [null, (text) => {
      const a = text.indexOf('  .superRefine((inc, ctx) => {');
      const b = text.indexOf('\n  });', a);
      const body = text.slice(text.indexOf('\n', a), b).replace(/ctx\.addIssue\(\{ code: 'custom', message: (.*) \}\)/g, 'out.push($1)');
      if (a < 0 || body.includes('ctx')) throw Error('the check of an incident changed');
      return `\n/** Everything wrong with a call that its parts can't show on their own. */\nexport function incidentFaults(inc: Incident): string[] {\n  const out: string[] = [];${body}\n  return out;\n}\n`;
    }],
  ],
  // Plain JSON all the way: the parts of a call are laid over each other by name.
  'shared/src/generator.ts': [
    ['function merge(', 'const plain = (v: unknown): unknown => JSON.parse(JSON.stringify(v));\n\nfunction merge('],
    ['clone(base) as unknown as Obj', 'plain(base) as Obj'],
    ['.map(clone)', '.map((c) => plain(c))'],
  ],
  'sim/src/animalToss.ts': [
    ['Object.assign(b, ball, { y: Math.max(0, ball.y - BALL) });', 'b.x = ball.x;\n      b.y = Math.max(0, ball.y - BALL);\n      b.z = ball.z;\n      b.vx = ball.vx;\n      b.vy = ball.vy;\n      b.vz = ball.vz;'],
  ],
  'sim/src/colliderGrid.ts': [
    ["import type { Aabb2, Vec3 } from '@ci/shared';", "import type { Aabb2, Level, Vec3 } from '@ci/shared';"],
    ['type Box = { center: Vec3; half: Vec3 };', "type Box = Level['colliders'][number];"],
  ],
  'sim/src/chaos.ts': [
    ['runChaos<T extends World | Shift>(', 'runChaos('],
    ['make: () => T,', 'make: () => World | Shift,'],
    ['advance: (x: T, bot', 'advance: (x: World | Shift, bot'],
    ['worldOf: (x: T) => World,', 'worldOf: (x: World | Shift) => World,'],
    ['done: (x: T) => boolean,', 'done: (x: World | Shift) => boolean,'],
    ['(): { x: T | null;', '(): { x: World | Shift | null;'],
    ['let x: T;', 'let x: World | Shift;'],
    ['(w, bot) => step(w, bot(w, 0)),\n    (w) => w,\n    isFinished,', '(w, bot) => step(w as World, bot(w as World, 0)),\n    (w) => w as World,\n    (w) => isFinished(w as World),'],
    ['(sh, bot) => stepShift(sh, [bot(shiftWorld(sh), 0)]),\n    shiftWorld,\n    (sh) => sh.ended,', '(sh, bot) => stepShift(sh as Shift, [bot(shiftWorld(sh as Shift), 0)]),\n    (sh) => shiftWorld(sh as Shift),\n    (sh) => (sh as Shift).ended,'],
  ],
  'sim/src/rookie.ts': [
    ['readonly clock: number;', 'readonly clock: () => number;'],
    ['get stuck() {\n      return stuck;\n    },\n    get clock() {\n      return clock;\n    },', 'stuck,\n    clock: () => clock,'],
  ],
  'sim/src/fpvPoses.ts': [['const { sin, abs } = Math;', 'const sin = (a: number) => Math.sin(a);\nconst abs = (a: number) => Math.abs(a);']],
  'sim/src/moreMoves.ts': [['const { sin, abs } = Math;', 'const sin = (a: number) => Math.sin(a);\nconst abs = (a: number) => Math.abs(a);']],
  'sim/src/officerActing.ts': [['const busy = o.weapon || o.seated || o.carry || o.strip || o.cuffProg > 0;', 'const busy = !!(o.weapon || o.seated || o.carry || o.strip || o.cuffProg > 0);']],
  'sim/src/menu.ts': [['const replying = w.floor.exchange || (w.floor.remark && w.t <= w.floor.remark.end + 18);', 'const replying = !!(w.floor.exchange || (w.floor.remark && w.t <= w.floor.remark.end + 18));']],
  'sim/src/trip.ts': [["const out = next.say.who === 'driver' && (d.ragdoll || d.escaped);", "const out = !!(next.say.who === 'driver' && (d.ragdoll || d.escaped));"]],
  'sim/src/personalSpace.ts': [['const [[u, off], [u1, off1]] = [at(p.pos), at(to)];', 'const [u, off] = at(p.pos);\n  const [u1, off1] = at(to);']],
  'sim/src/jolts.ts': [['dist2d(p.pos, n.at as Vec3)', 'dist2d(p.pos, { x: n.at.x, y: 0, z: n.at.z })']],
  'sim/src/looks.ts': [
    ['inPictureOrder<D extends { id: string }, L>(', 'inPictureOrder('],
    ['defs: readonly D[] | undefined,', "defs: Incident['civilians'],"],
    ['looks: readonly L[],', 'looks: readonly Look[],'],
    ['{ defs: D[]; looks: L[] }', "{ defs: NonNullable<Incident['civilians']>; looks: Look[] }"],
  ],
  'sim/src/bleed.ts': [['tag: object): void', 'tag: { si?: number }): void']],
  'sim/src/brain/life.ts': [["(p.params as { model?: unknown }).model", "(p.params as Record<string, unknown>).model"]],
  'sim/src/carGlass.ts': [
    ['type Boxes = { has(i: number): boolean };', 'type Boxes = ReadonlySet<number>;'],
    ['mine: under.length ? { has: (i) => mine.has(i) || under.includes(i) } : mine', 'mine: under.length ? new Set([...mine, ...under]) : mine'],
  ],
  // Given back bare, where 'clear' may come back too, these became a table that nobody can read as a place to stop.
  'sim/src/pursuitTraffic.ts': [
    [
      'return { stopAt: { x: car.pos.x + fx * ahead, z: car.pos.z + fz * ahead } };',
      'const short: { stopAt: XZ } = { stopAt: { x: car.pos.x + fx * ahead, z: car.pos.z + fz * ahead } };\n    return short;',
    ],
    [
      `return {
    stopAt: { x: rail.x[at]! + ax * (t + go) + sx * off, z: rail.z[at]! + az * (t + go) + sz * off },
  };`,
      `const kerb: { stopAt: XZ } = {
    stopAt: { x: rail.x[at]! + ax * (t + go) + sx * off, z: rail.z[at]! + az * (t + go) + sz * off },
  };
  return kerb;`,
    ],
  ],
  'sim/src/scene.ts': [
    // Said to be a gesture of the scene, or it gets a class of its own that has no room for `hold` (joinBeats).
    [
      `who: b.hands ? 'officer' : (b.who ?? who),
      ...(b.do ? { do: b.do } : {}),
      ...(b.hands ? { hands: b.hands } : {}),
      ...(b.face !== undefined ? { face: b.face } : {}),
      ...(b.hand ? { hand: b.hand } : {}),
    })),`,
      `who: b.hands ? 'officer' : (b.who ?? who),
      ...(b.do ? { do: b.do } : {}),
      ...(b.hands ? { hands: b.hands } : {}),
      ...(b.face !== undefined ? { face: b.face } : {}),
      ...(b.hand ? { hand: b.hand } : {}),
    }) as NonNullable<SceneState['acts']>[number]),`,
    ],
    ['const { command, ask, ...rest } = keys;', 'const { command, ask } = keys;\n  const rest: T = { ...keys };\n  delete rest.command;\n  delete rest.ask;'],
    [
      'Object.assign({}, ...(incident.scenes ?? []).map((s) => s.props ?? {})) as NonNullable<\n    SceneScript[\'props\']\n  >;',
      "Object.fromEntries((incident.scenes ?? []).flatMap((s) => Object.entries(s.props ?? {}))) as NonNullable<SceneScript['props']>;",
    ],
  ],
  // The two fields a recorded car really has, but its type doesn't say.
  // "Nobody has looked yet" and "looked, and there is none" are both nothing in C#, so looking leaves a mark.
  'sim/src/k9.ts': [['if (world.k9 !== undefined) return;', 'if (world.k9 || world.k9Known) return;\n  world.k9Known = true;']],
  'sim/src/k9Find.ts': [['world.k9 === null &&', '!world.k9 && world.k9Known === true &&']],
  'sim/src/ems.ts': [
    ['  lane?: Lane | null;', '  lane?: Lane | null;\n  laneKnown?: true;'],
    ['if (e.lane === undefined) e.lane = planIn(world, target);', 'if (!e.laneKnown) {\n    e.lane = planIn(world, target);\n    e.laneKnown = true;\n  }'],
  ],
  'sim/src/backup.ts': [
    ['  lane?: Lane | null;', '  lane?: Lane | null;\n  laneKnown?: true;'],
    ['if (b.lane === undefined) b.lane = planLane(world);', 'if (!b.laneKnown) {\n    b.lane = planLane(world);\n    b.laneKnown = true;\n  }'],
  ],
  'sim/src/fireCrew.ts': [
    // Who the water got and when, by officer: some of them never.
    ['  wet: number[];', '  wet: (number | null)[];'],
    ['  lane?: Lane | null;', '  lane?: Lane | null;\n  laneKnown?: true;'],
    ['if (c.lane === undefined) c.lane = planLane(world, c.at, ENGINE_HALF);', 'if (!c.laneKnown) {\n    c.lane = planLane(world, c.at, ENGINE_HALF);\n    c.laneKnown = true;\n  }'],
  ],
  'sim/src/driver/headedOff.ts': [
    ['if (d.wayOut === undefined) {', 'if (!d.wayOutKnown) {\n    d.wayOutKnown = true;'],
    ['  return d.wayOut;', '  return d.wayOut ?? null;'],
  ],
  'sim/src/types.ts': [
    ['  wayOut?: Vec3 | null;', '  wayOut?: Vec3 | null;\n  wayOutKnown?: true;'],
    ['  k9?: K9Unit | null;', '  k9?: K9Unit | null;\n  k9Known?: boolean;'],
    ['    blink?: 1 | -1;\n    mud?: true;\n    /** Nose', '    /** Sliding sideways, and the handbrake on. */\n    drift?: number;\n    hand?: true;\n    blink?: 1 | -1;\n    mud?: true;\n    /** Nose']],
  'sim/src/traffic.ts': [['cross.get(car)?.values() ?? []', '(cross.get(car) ?? new Map<Vehicle, number>()).values()']],
  'sim/src/ragdoll/skeleton.ts': [["const a = 'pos' in src ? src.pos : src;", 'const a = numbersOf(src);'], [null, '\ndeclare function numbersOf(src: unknown): Float64Array;\n']],
  'director/src/adaptive.ts': [
    [
      'buildAdaptivePlan(...args: Parameters<typeof buildPlan>): VideoPlan {\n  return keepPursuits(adaptReplay(buildPlan(...args)), args[0].events);',
      'buildAdaptivePlan(\n  rec: Parameters<typeof buildPlan>[0],\n  review: Parameters<typeof buildPlan>[1],\n  introText: string,\n  opts: Parameters<typeof buildPlan>[3] = {},\n): VideoPlan {\n  return keepPursuits(adaptReplay(buildPlan(rec, review, introText, opts)), rec.events);',
    ],
  ],
  'director/src/timeline.ts': [['(seen.has(e) ? (seen.get(e) ?? []) : e)', '(seen.has(e) ? (seen.get(e) ? [seen.get(e)!] : []) : [e])']],
};
