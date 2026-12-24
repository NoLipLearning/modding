import { emptyInput, issueCommand, removeOfficer, restore, snapshot, step, type World } from '../src/index';
import { notANumber, sanity } from '../src/chaos';
import { PEOPLE, TOOLS, use, type Case, type Tool } from './people';

/**
 * The same as `pairs.ts` for everybody who is not a suspect: tools used on them on top of each other, a
 * moment apart, then half a minute left alone. Whoever is alive gets up and carries on (or an ambulance
 * comes); whoever is dead stays down and quiet.
 */
export type Thing = Tool | 'wait' | 'medics' | 'leave' | 'saved and loaded' | 'code 4';
export const THINGS: readonly Thing[] = [...TOOLS, 'wait', 'medics', 'leave', 'saved and loaded', 'code 4'];
export const OTHERS = Object.keys(PEOPLE).filter((p) => !p.includes('suspect') && p !== 'K9 dog');

type Body = { hp?: number; down?: unknown; gone?: unknown; state?: string; act?: string; alive?: boolean };

function troubles(w: World, id: string, b: Body): string[] {
  const out: string[] = [];
  const nan = notANumber(w);
  if (nan) out.push(`not a number: ${nan}`);
  for (const [k, text] of sanity(w)) out.push(`${k}: ${text.replace(/[-\d.]+/g, '#')}`);
  const lying =
    b.down ||
    b.state === 'down' ||
    b.act === 'down' ||
    ['fallen', 'tased'].includes(b.act ?? '') ||
    b.alive === false;
  if (w.bodies?.[id] && !lying && b.state !== 'gone') out.push('a limp body, but up');
  if ((b.hp ?? 1) <= 0 && !lying && b.state !== 'gone' && !b.gone) out.push('dead but up');
  if (lying && (w.reels?.[id]?.until ?? 0) > w.t + 0.1) out.push('stumbling about while on the ground');
  for (const o of w.officers) if (o.down && o.cuffProg > 0) out.push('an officer on the ground is cuffing');
  return out;
}

export function onPerson(
  who: string,
  things: readonly Thing[],
  seconds = 30,
): { bad: string[]; path: string } {
  const c: Case = PEOPLE[who]!();
  const id = c.aimed!;
  c.w.officers[0]!.hp = 1e4;
  const bad = new Set<string>();
  const path: string[] = [c.state()];
  const b = c.who as Body;
  const check = () => {
    if (c.state() !== path.at(-1)!.split(' ').at(-1)) path.push(`${c.w.t.toFixed(1)} ${c.state()}`);
    for (const x of troubles(c.w, id, b)) bad.add(x);
  };
  const go = (n: number) => {
    for (let k = 0; k < n; k++) {
      step(c.w, emptyInput(c.w));
      check();
    }
  };
  let killedAt = -1;
  for (const t of things) {
    if (t === 'wait') go(90);
    else if (t === 'medics') issueCommand(c.w, 'ems');
    else if (t === 'leave') {
      if (c.w.officers.length > 1 && who !== 'partner' && who !== 'Unit 14')
        removeOfficer(c.w, c.w.officers.length - 1);
    } else if (t === 'saved and loaded') {
      // The same call goes on for the players who were in it: the state must survive being written down.
      restore(c.w.level, c.w.incident, JSON.parse(JSON.stringify(snapshot(c.w))));
    } else if (t === 'code 4') step(c.w, { ...emptyInput(c.w), clear: true });
    else {
      try {
        use(t, c);
      } catch (e) {
        if (!String(e).includes('no clear line') && !String(e).includes('no open road')) throw e;
      }
      const o = c.w.officers[0]!;
      if (o.seated) {
        // Out of the car, which is taken away: it stood where the officer now does.
        o.seated = false;
        c.w.cars = [];
      }
      o.weapon = 0;
      o.taser = 1;
      o.nextShot = 0;
    }
    check();
    go(15);
    if ((b.hp ?? 1) <= 0 && killedAt < 0) killedAt = c.w.t;
  }
  go(seconds * 30);
  const end = c.state();
  const alive = (b.hp ?? 1) > 0;
  const shot = things.some((t) => t === 'pistol' || t === 'shotgun');
  if (alive && !shot && end === 'down' && !['rioter', 'medic'].includes(who))
    bad.add(`never got up (${end})`);
  if (killedAt >= 0 && id.length) {
    const said = c.w.events.find((e) => e.type === 'speak' && 'civ' in e && e.civ === id && e.t > killedAt);
    if (said && 'text' in said) bad.add(`the dead say "${said.text}"`);
  }
  // The player has their hands back.
  const o = c.w.officers[0]!;
  if (!c.w.mission.ended && o.alive && !o.down) {
    const was = { ...o.pos };
    let far = 0;
    for (const yaw of [0, 1.57, 3.14, 4.71]) {
      for (let k = 0; k < 12; k++) step(c.w, { ...emptyInput(c.w), yaw, move: { x: 0, z: 1 } });
      far = Math.max(far, Math.hypot(o.pos.x - was.x, o.pos.z - was.z));
    }
    if (far < 0.4) bad.add('the officer cannot walk');
  }
  return { bad: [...bad], path: path.join(' > ') };
}
