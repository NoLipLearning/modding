import { performance } from 'node:perf_hooks';
import console from 'node:console';
import process from 'node:process';
import { writeFileSync } from "node:fs";
import { CATALOG } from "../sim/test/content.ts";
import { createWorld, step, emptyInput } from "../sim/src/world.ts";
import { createRng } from "../sim/src/rng.ts";
import { makeBrain } from "../sim/src/brain/traits.ts";
import { driverHint, civilianHint } from "../sim/src/brain/hints.ts";
import { noticed } from "../sim/src/brain/memory.ts";
import { feedBrains } from "../sim/src/brain/attach.ts";
import {
  makeLife,
  lifeStep,
  lifePose,
  placesOf,
} from "../sim/src/brain/life.ts";
import {
  PERSONALITIES,
  HOOKS,
  rollPersonality,
} from "../sim/src/driver/personality.ts";
import { rollTemper, updateTemper } from "../sim/src/driver/temper.ts";
import { targetSuspect, nearestSuspect } from "../sim/src/suspects.ts";
import { civilianOrder } from "../sim/src/civilians/ai.ts";
import { chooseHelper } from "../sim/src/civilians/assist.ts";
import { freeSpot } from "../sim/src/personalSpace.ts";
import { pointAt } from "../sim/src/points.ts";
import { levelGeometry } from "@ci/shared";
const level = CATALOG.levels.neighborhood;
const { bounds } = level;
const { solids } = levelGeometry(level);
const places = placesOf(level);
const route = "main-east";
const xyz = (p) => ({ x: p.x, y: 0, z: p.z });
const dest = places.byWalk.get(route).map((c) => {
  const p = places.all[c.place];
  return {
    id: c.place,
    ...p,
    anchor: xyz(c.anchor),
    spot: xyz(p.spot),
    look: xyz(p.look),
    wall: p.wall ? xyz(p.wall.at) : null,
    wallLook: p.wall ? xyz(p.wall.look) : null,
  };
});
const origin = { x: 0, y: 0, z: 0 };
const buildings = level.buildings;
const props = level.props.map((p) => ({
  kind: p.kind,
  pos: xyz(p.pos),
  model: String(p.params?.model ?? ""),
  width: p.params?.w ?? 8,
  turn: p.rotY ?? 0,
}));
const routes = level.walks.map((w) => ({
  id: w.id,
  points: w.points.map(xyz),
}));
const options = [...places.byWalk].map(([id, list]) => ({
  id,
  list: list.map((c) => ({ id: c.place, anchor: xyz(c.anchor) })),
}));
function run(bench) {
  let check = 0;
  const runs = [];
  for (const seed of bench
    ? Array.from({ length: 20 }, (_, i) => i + 1)
    : [1, 7, 11, 23]) {
    const walkers = Array.from({ length: 5 }, (_, i) => ({
      pos: { x: 2 + i * 1.5, y: 0, z: 1 },
      yaw: 0,
      phase: 0,
      walk: route,
      speed: 1.25,
      life: makeLife(seed, i),
      brain: makeBrain(seed, "walker:" + i),
    }));
    if (seed === 23)
      for (const [i, p] of walkers.entries()) {
        p.pos = xyz(dest[i].anchor);
        p.life.goal = { dest: dest[i].id, need: dest[i].needs[0], left: 420 };
      }
    const w = {
      level,
      seed,
      walkers,
      events: [],
      cars: [],
      t: 0,
      tick: 0,
      officers: [{ pos: origin, alive: true }],
      opts: { patrol: true },
      extras: [],
      civilians: [],
      driver: { pos: origin },
    };
    const frames = [];
    for (let i = 0; i < 600; i++) {
      w.tick++;
      w.t += 1 / 30;
      if (bench) {
        if (i === 30)
          for (const p of walkers) noticed(p.brain, "shot", w.t, "officer");
        for (let j = 0; j < 5; j++) {
          const p = walkers[j];
          if (lifeStep(w, p, j)) check++;
          check += p.yaw + p.pos.x + p.pos.z + p.life.t;
        }
        continue;
      }
      if (i === 30)
        w.events.push({ type: "shot", by: "officer", t: w.t, from: origin });
      if (i === 400) w.events.push({ type: "aid", t: w.t });
      feedBrains(w);
      frames.push(
        walkers.map((p, j) => {
          const active = lifeStep(w, p, j),
            l = p.life;
          return {
            active,
            pos: { ...p.pos },
            yaw: p.yaw,
            phase: p.phase,
            rng: l.rng,
            needs: { ...l.needs },
            state: l.phase,
            t: l.t,
            think: l.think,
            pose: lifePose(p) ?? null,
            act: l.act ?? null,
            goal: l.goal?.dest ?? null,
            events: p.brain.memory.events.length,
          };
        }),
      );
    }
    runs.push({ seed, frames });
  }
  return bench ? check : runs;
}
if (process.argv[3] === "bench") {
  writeFileSync(process.argv[2], JSON.stringify({ bounds, solids, dest }));
  run(true);
  let check;
  const times = [];
  for (let i = 0; i < 7; i++) {
    const t = performance.now();
    check = run(true);
    times.push(performance.now() - t);
  }
  console.log({
    check,
    medianMs: times.sort((a, b) => a - b)[3],
    maxRSSKiB: process.resourceUsage().maxRSS,
  });
  process.exit(0);
}
const rng = createRng(73);
const hooks = HOOKS.map((x) => x.id);
const incident = CATALOG.incidents.find((x) => x.id === "traffic-stop");
const cases = Array.from({ length: 1000 }, (_, seed) => {
  const id = "citizen:" + seed + "👮",
    temper = ["calm", "nervous", "drunk", "hostile"][seed % 4],
    intent = ["comply", "flee", "fight"][seed % 3];
  const persona = rollPersonality(
    { seed, incident: { personalities: true } },
    intent,
    "clean",
  );
  const brain = makeBrain(seed, id, driverHint(persona.id, temper));
  const behavior = ["calm", "panic", "freeze", "film", "refuse"][seed % 5];
  const civilian = makeBrain(seed, id, civilianHint(behavior));
  const person = () => ({
    pos: { x: rng.range(-25, 25), y: 0, z: rng.range(-25, 25) },
    state: rng.pick(["down", "standing", "kneeling"]),
    escaped: rng.next() < 0.1,
  });
  const world = {
    officer: { pos: origin, yaw: rng.range(-4, 4) },
    driver: person(),
    extras: [person(), person()],
    si: 0,
  };
  const driver = {
    intent,
    mood: { fear: 40, anger: 15, panic: 12 },
    pos: origin,
    state: "standing",
    lastCmd: 0,
  };
  const w = {
    seed,
    driver,
    opts: {},
    incident,
    officer: { pos: origin },
    t: 10,
  };
  rollTemper(w, driver, 0);
  const { start, rng: state } = driver.temper;
  const mood = { ...driver.mood };
  driver.mood.anger = seed % 91;
  driver.mood.panic = seed % 73;
  const flip = updateTemper(w, seed % 2 === 0);
  return {
    seed,
    id,
    temper,
    intent,
    behavior,
    personality: {
      id: persona.id,
      rng: persona.rng,
      hook: persona.hook ?? null,
    },
    traits: brain.traits,
    rng: brain.rng,
    civilian: civilian.traits,
    yaw: world.officer.yaw,
    people: [world.driver, ...world.extras],
    target: targetSuspect(world),
    nearest: nearestSuspect(world),
    start,
    state,
    mood,
    kind: driver.temper.kind,
    why: flip?.flip.why ?? null,
  };
});
const helpers = [];
for (let i = 0; i < 100; i++) {
  const civilians = Array.from({ length: 8 }, (_, j) => ({
    id: String(j),
    state: j < 2 ? "down" : j % 2 ? "idle" : "cower",
    hp: 100,
    t: 3,
    stagger: 0,
    told: {},
    pos: { x: rng.range(-2, 2), y: 0, z: rng.range(-2, 2) },
  }));
  const pair = chooseHelper(
    { level, civilians, events: [], t: 3 },
    () => true,
    () => true,
  );
  helpers.push({
    civilians,
    helper: pair?.helper.id ?? null,
    patient: pair?.patient.id ?? null,
  });
}
const orders = [];
for (const behavior of ["calm", "panic", "freeze", "film", "refuse"])
  for (const order of [
    "hands",
    "stop",
    "knees",
    "ground",
    "comeHere",
    "getBack",
    "leave",
  ]) {
    const inc = CATALOG.incidents.find((x) => x.id === "bake-sale");
    const world = createWorld(CATALOG.levels[inc.level], inc, {
      seed: 7,
      driverMode: "random",
    });
    const c = world.civilians[0];
    c.behavior = behavior;
    const def = world.incident.civilians.find((d) => d.id === c.id);
    const exit = freeSpot(
      world,
      pointAt(world, def.exit),
      world.civilians
        .filter((o) => o !== c && o.state !== "gone" && o.state !== "walk")
        .map((o) => o.pos),
    );
    const rows = [];
    for (let i = 0; i < 3; i++) {
      civilianOrder(world, c, order);
      rows.push({
        state: c.state,
        phoneOut: c.phoneOut,
        goal: c.goal,
        path: globalThis.structuredClone(c.path),
      });
    }
    orders.push({
      behavior,
      order,
      exit,
      pos: c.pos,
      officer: world.officer.pos,
      rows,
    });
    if (orders.length === 1) {
      orders[0].bounds = world.level.bounds;
      orders[0].solids = levelGeometry(world.level).solids;
    }
  }
const memory = makeBrain(7, "tester");
for (let i = 0; i < 20; i++) noticed(memory, "test", i, "officer");
const live = [];
for (const call of [
  "traffic-stop",
  "alley-prowler",
  "bake-sale",
  "free-refill",
  "bank-heist",
]) {
  const inc = CATALOG.incidents.find((x) => x.id === call);
  for (const seed of [1, 7, 11]) {
    const w = createWorld(CATALOG.levels[inc.level], inc, {
      seed,
      driverMode: "random",
    });
    for (let i = 0; i < 30; i++) {
      step(w, emptyInput(w));
      const people = [w.driver, ...w.extras].map((d) => ({
        pos: { ...d.pos },
        state: d.state,
        escaped: !!d.escaped,
        aided: !!d.aided,
        bledOut: !!d.bledOut,
        hidden: d.hide?.phase === "down",
      }));
      live.push({
        call,
        seed,
        tick: i + 1,
        people,
        officer: { ...w.officer.pos },
        yaw: w.officer.yaw,
        target: targetSuspect(w),
        nearest: nearestSuspect(w),
      });
    }
  }
}
writeFileSync(
  process.argv[2],
  JSON.stringify({
    buildings,
    props,
    routes,
    options,
    orders,
    definitions: PERSONALITIES,
    hooks,
    cases,
    bounds,
    solids,
    dest,
    helpers,
    runs: run(false),
    events: memory.memory.events,
    live,
  }),
);
