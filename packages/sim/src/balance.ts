import { CHEST_Y } from './skeleton';
import type { Incident, Level } from '@ci/shared';
import { freshGun } from './longGuns';
import { toRecording } from './recorder';
import { computeReview } from './review';
import { rookieBot } from './rookie';
import { mainSuspect } from './suspects';
import { eyeOf } from './player';
import { DT, type LongGunId, type World } from './types';
import { createWorld, emptyInput, isFinished, step } from './world';

/**
 * The long-gun balance bot (plan L7). The rookie bot plays a call the plain way; the long-gun bot
 * is the same rookie, except it walks up with a long gun already out of the trunk, slings it only
 * when it needs its hands (close to the suspect), and fires it instead of the pistol. Comparing the
 * two over many seeded calls shows whether a long gun pays: it should cost on ordinary calls and
 * not on the ones that warrant it.
 */

export type BalanceResult = {
  call: string;
  seed: number;
  gun: LongGunId | null;
  warranted: boolean;
  ended: boolean;
  score: number;
  /** The score before it is held to 0..100, so a penalty on an already perfect call still shows. */
  raw: number;
  grade: string;
  /** Where the bot had no next step for over a minute. */
  stuck: number;
  /** Plan 13 step 12: the officer went down at least once. */
  downed: boolean;
  /** Seconds the call took (or the cap). */
  secs: number;
  style: BotStyle;
};

/**
 * Plan 13 step 12: `careful` is the rookie as it is; `rampage` is the same rookie that, once on
 * scene, draws and fires at the suspect until he is down, ignoring every order and prompt.
 */
export type BotStyle = 'careful' | 'rampage';

/** How long a call may run before the bot is counted as not finishing it (s). */
export const BALANCE_MAX_S = 6 * 60;
/** Within this of the suspect the long-gun bot slings the gun to free its hands (m). */
export const SLING_AT = 3;

export function balanceCall(
  level: Level,
  incident: Incident,
  opts: { seed: number; gun?: LongGunId | null; style?: BotStyle },
): BalanceResult {
  const gun = opts.gun ?? null;
  const w: World = createWorld(level, incident, { seed: opts.seed, driverMode: 'random', twists: 'random' });
  const bot = rookieBot(opts.seed);
  if (gun) {
    // As if fetched from the trunk before walking up: the gun is out and the people see it.
    w.officer.longGun = freshGun(gun, w.equipment);
    w.officer.weapon = 4;
    w.events.push({ t: 0, type: 'longGun', gun, how: 'taken' });
  }
  const style = opts.style ?? 'careful';
  let t = 0;
  for (; t < BALANCE_MAX_S && !isFinished(w); t += DT) {
    let input = bot.input(null, w);
    const o = w.officer;
    if (style === 'rampage') input = rampage(w, input);
    if (gun && o.longGun) {
      const d = mainSuspect(w);
      const near = Math.hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z) < SLING_AT;
      const calm = d.state === 'cuffed' || d.state === 'down' || near;
      // The rookie draws the pistol when it wants to shoot: the long gun goes up instead.
      if (input.weapon === 1 || input.fire) input.weapon = 4;
      else if (calm && o.weapon === 4) input.weapon = 0;
      else if (!calm && o.weapon !== 4 && input.weapon === undefined) input.weapon = 4;
    }
    step(w, input);
  }
  const downed = w.events.some((e) => e.type === 'officerFell' || e.type === 'officerDown');
  const r = computeReview(toRecording(w));
  return {
    call: incident.id,
    seed: opts.seed,
    gun,
    warranted: incident.longGun === 'warranted',
    ended: isFinished(w),
    score: r.score,
    raw: 100 + r.items.reduce((a, [, pts]) => a + pts, 0),
    grade: r.grade,
    stuck: bot.stuck.length,
    downed,
    secs: Math.round(t),
    style,
  };
}

/** Shoots the suspect on sight once on scene; otherwise plays like the rookie. */
function rampage(w: World, input: ReturnType<typeof emptyInput>): ReturnType<typeof emptyInput> {
  const o = w.officer;
  const d = mainSuspect(w);
  if (o.seated || d.state === 'down' || d.state === 'cuffed' || d.state === 'in_car') return input;
  const eye = eyeOf(o);
  const dx = d.pos.x - eye.x;
  const dz = d.pos.z - eye.z;
  const dist = Math.hypot(dx, dz);
  if (dist > 20) return input;
  return {
    ...input,
    yaw: Math.atan2(-dx, -dz),
    pitch: Math.atan2(CHEST_Y - eye.y, dist),
    weapon: 1,
    aim: true,
    command: undefined,
    interact: false,
    fire: o.weapon === 1 && Math.floor(w.t * 30) % 8 === 0,
    reload: o.ammo === 0,
  };
}
