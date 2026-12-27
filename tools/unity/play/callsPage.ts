/** Plays a call the way Unity does and writes down every press, for calls.mjs. */
import '../../../packages/unity/bridge/video';
import { playing } from '../../../packages/unity/bridge/play';
import { callTime } from '@ci/shared';
import {
  emptyInput,
  eyeOf,
  lineOfSight,
  PERSONAS,
  rookieBot,
  stateHash,
  step,
  type PlayerInput,
  type World,
} from '@ci/sim';

type Door = { start(id: string, seed: number): void; horde(seed: number): void; }; // prettier-ignore
const door = () => (globalThis as unknown as { play: Door }).play;

/** The suspect who is nearest and still up, and where to aim: how far, and which way. */
function target(w: World) {
  const e = eyeOf(w.officer);
  const all = [w.driver, ...w.extras].filter((d) => d.hp > 0);
  const seen = all.map((d) => {
    const chest = { x: d.pos.x, y: d.pos.y + 0.85, z: d.pos.z };
    const [x, y, z] = [chest.x - e.x, chest.y - e.y, chest.z - e.z];
    const far = Math.hypot(x, z);
    return {
      d,
      far,
      clear: lineOfSight(w, e, chest, true),
      yaw: Math.atan2(-x, -z),
      pitch: Math.atan2(y, far),
    };
  });
  return seen.sort((a, b) => a.far - b.far)[0];
}

/** The calls with a display of their own, by somebody who plays them as they are meant: 1 for as long as they last. */
const LONG: Record<string, number> = { 'real-drone-shoplifters': 2400, 'data-center': 4500, horde: 1800 };

/** What such a call is busy with. */
function stage(w: World): string {
  if (w.fpv) return `drone: ${w.fpv.phase}`;
  if (w.swarm) return `swarm: ${w.swarm.phase} ${w.swarm.n}`;
  return w.horde ? `horde: wave ${w.horde.wave}` : '';
}

/** The drone after one runner and then the other; at the swarm and in the horde, whoever is nearest gets shot at. */
function hunter(w: World): PlayerInput {
  const none = emptyInput(w);
  const e = eyeOf(w.officer);
  const f = w.fpv;
  const towards = (at: { x: number; y: number; z: number }, from: { x: number; y: number; z: number }) => {
    const [x, y, z] = [at.x - from.x, at.y - from.y, at.z - from.z];
    return { yaw: Math.atan2(-x, -z), pitch: Math.atan2(y, Math.max(Math.hypot(x, z), 0.5)) };
  };
  if (f) {
    if (f.phase !== 'fly') return none;
    const d = f.runners[0].net || (!f.runners[1].net && Math.floor(w.t / 6) % 2) ? w.extras[0]! : w.driver;
    const far = Math.hypot(d.pos.x - f.pos.x, d.pos.z - f.pos.z);
    const to = towards({ ...d.pos, y: d.pos.y + 1.5 }, f.pos);
    const yaw = far < 1.6 ? f.yaw : to.yaw + 0.2 * Math.sin(w.t * 1.7);
    return { ...none, yaw, pitch: to.pitch, move: { x: 0, z: 1 }, fire: far < 9 && w.tick % 45 === 0 };
  }
  const all = w.swarm
    ? w.swarm.list.filter((c) => c.st !== 'fall')
    : w.civilians
        .filter((c) => c.fighter && c.state !== 'down' && c.state !== 'gone')
        .map((c) => ({ x: c.pos.x, y: c.pos.y + 0.9, z: c.pos.z }));
  const near = all.sort((a, b) => Math.hypot(a.x - e.x, a.z - e.z) - Math.hypot(b.x - e.x, b.z - e.z))[0];
  if (w.tick === 20) return { ...none, weapon: 1 };
  if (!near) return { ...none, reload: w.tick % 60 === 0 };
  return { ...none, ...towards(near, e), fire: w.tick % 10 === 0, reload: w.tick % 400 === 399 };
}

(globalThis as unknown as Record<string, unknown>).calls = {
  /**
   * The hasty new player of the checks plays the call. Once somebody is close and in sight, it goes wrong on
   * purpose: the officer draws (the taser or the pistol) and fires, because that is what looks different in a picture.
   */
  play(id: string, seed: number, weapon: 1 | 2): string {
    if (id === 'horde') door().horde(seed);
    else door().start(id, seed);
    const w = playing().world as World;
    const bot = rookieBot(seed, PERSONAS.impatient);
    const press: string[] = [];
    const state: { tick: number; hash: string; eye: number[]; yaw: number; pitch: number; stage: string }[] =
      [];
    let drawn = 0;
    let fired = 0;
    let [yaw, pitch] = [w.officer.yaw, w.officer.pitch];
    const long = LONG[id];
    while (w.tick < (long ? long : drawn ? drawn + 260 : 1500) && !w.mission.ended) {
      const none = emptyInput(w);
      const him = target(w);
      if (!long && !drawn && w.tick >= 330 && him?.clear && him.far < 6) {
        drawn = w.tick;
        ({ yaw, pitch } = w.officer);
      }
      let all: PlayerInput = { ...none };
      if (long) all = hunter(w);
      else if (!drawn) {
        all = bot.input(null, w);
        // The call must not be over before anything has happened.
        if (all.command === 'code4') delete all.command;
        all.clear = false;
      } else if (him && w.tick < drawn + 75) {
        yaw += Math.atan2(Math.sin(him.yaw - yaw), Math.cos(him.yaw - yaw)) * 0.2;
        pitch += (him.pitch - pitch) * 0.2;
        if (him.far > 3) all.move = { x: 0, z: 1 };
        if (w.tick === drawn + 5) all.weapon = weapon;
        if (
          w.tick >= drawn + 45 &&
          (w.tick - drawn) % (weapon === 1 ? 10 : 100) === (weapon === 1 ? 5 : 45)
        ) {
          all.fire = true;
          fired ||= w.tick;
        }
        Object.assign(all, { yaw, pitch });
      } else Object.assign(all, { yaw, pitch });
      // Where it looks is always written down: the two games fill in what is missing in their own way.
      const few: Record<string, unknown> = { yaw: all.yaw, pitch: all.pitch };
      for (const [k, v] of Object.entries(all))
        if (JSON.stringify(v) !== JSON.stringify((none as unknown as Record<string, unknown>)[k])) few[k] = v;
      const json = JSON.stringify(few);
      step(w, { ...none, ...few });
      press.push(json);
      const o = w.officer;
      state.push({ tick: w.tick, hash: w.tick % 5 ? '' : stateHash(w), eye: [...Object.values(eyeOf(o))], yaw: o.yaw, pitch: o.pitch, stage: stage(w) }); // prettier-ignore
    }
    return JSON.stringify({ id, seed, time: callTime(w.incident, w.level), ended: w.mission.ended, drawn, fired, press, state, events: w.events.map(({ type, t }) => ({ type, t })) }); // prettier-ignore
  },
};
