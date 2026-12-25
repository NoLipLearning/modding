import { civActive, civSay } from './civilians/ai';
import { driverSay } from './driver/actions';
import { bump } from './driver/mood';
import { radio } from './mission';
import { eyeOf } from './player';
import { above, lineOfSight } from './raycast';
import { LONG_GUN_NAME } from './longGuns';
import type { World } from './types';

/**
 * People react to a long gun (plan 08, step L6). The first time one is up within sight of the
 * suspect, the call changes: on a call that didn't warrant one, calm people get nervous, nervous
 * people panic (and may run or freeze), angry people get angrier, and a bystander says so. On a
 * call that did (a reported gun, a barricade), people react less and lean towards giving up.
 * Dispatch has a line either way. All of it once per call, and the review writes it down.
 */

/** How close the suspect must be to notice a long gun (metres). */
export const SEES_LONG_GUN_M = 15;

const SUSPECT_UNWARRANTED: Record<string, readonly string[]> = {
  calm: ['Whoa. Is that a rifle? For this?', 'Okay, that is a lot of gun for a Tuesday.'],
  nervous: ['Oh no. Oh no no no. Why is it so big?', 'Please! I did not do anything rifle-sized!'],
  hostile: ['Oh, you brought the big one? Come on then!', "That's how it is? Fine!"],
  drunk: [
    'Is that... a leaf blower? Officer, is that a leaf blower?',
    'Big gun! Big gun! Everybody look at his big gun!',
  ],
};
const SUSPECT_WARRANTED = ['Okay! Okay! I see it! I see it!', 'Alright, you win. You win.'];
const BYSTANDER = [
  'Is that a rifle? At this?',
  'I am filming this. That is so much gun.',
  'Somebody call the news. Actually, I am the news now.',
];

/** Dispatch's lines when a long gun comes out of the trunk on a call. */
export const LONG_GUN_RADIO = {
  warranted: 'Copy, long gun deployed. Units are advised.',
  unwarranted: 'Unit 12, be advised this call is not flagged for long guns. The paperwork is.',
} as const;

export function updateLongGunPeople(world: World): void {
  if (world.opts.patrol || world.longGunSeen) return;
  const o = world.officers.find((x) => x.alive && x.weapon === 4 && x.longGun);
  if (!o) return;
  const d = world.driver;
  if (d.state === 'in_car' || d.state === 'down' || d.state === 'cuffed' || d.escaped) return;
  if (Math.hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z) > SEES_LONG_GUN_M) return;
  if (!lineOfSight(world, eyeOf(o), above(world, d.pos, 1.4))) return;
  world.longGunSeen = true;
  // Whoever called about the drones is glad to see it.
  if (world.swarm) return;
  const warranted = world.incident.longGun === 'warranted';
  const gun = o.longGun!.id;
  const k = d.temper.kind;
  if (warranted) {
    // A real threat: the big gun settles it sooner.
    bump(world, 'fear', 20);
    bump(world, 'anger', -10);
    driverSay(world, world.rng.pick(SUSPECT_WARRANTED), true);
  } else {
    if (k === 'hostile') bump(world, 'anger', 30);
    else if (k === 'drunk') bump(world, 'anger', 15);
    else bump(world, 'panic', k === 'nervous' ? 40 : 35);
    const lines = SUSPECT_UNWARRANTED[k] ?? SUSPECT_UNWARRANTED.calm!;
    driverSay(world, world.rng.pick(lines).replace('rifle', LONG_GUN_NAME[gun]), true);
    const c = world.civilians
      .filter((x) => civActive(x) && Math.hypot(x.pos.x - o.pos.x, x.pos.z - o.pos.z) < 25)
      .sort(
        (a, b) =>
          Math.hypot(a.pos.x - o.pos.x, a.pos.z - o.pos.z) - Math.hypot(b.pos.x - o.pos.x, b.pos.z - o.pos.z),
      )[0];
    if (c) civSay(world, c, world.rng.pick(BYSTANDER).replace('rifle', LONG_GUN_NAME[gun]), true);
  }
  world.events.push({ t: world.t, type: 'longGunSeen', gun, warranted });
}

/** Dispatch's word when a long gun comes out of the trunk during a call. */
export function longGunRadio(world: World): void {
  if (world.opts.patrol || world.longGunRadioed) return;
  world.longGunRadioed = true;
  radio(
    world,
    world.incident.longGun === 'warranted' ? LONG_GUN_RADIO.warranted : LONG_GUN_RADIO.unwarranted,
  );
}
