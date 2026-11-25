import { dist2d, type CommandId } from '@ci/shared';
import { aimedAtDriver, driverSay, dropGun, dropPhone, setState, startExit } from './driver/actions';
import type { World } from './types';

export const COMMAND_TEXT: Record<CommandId, string> = {
  hands: 'Police! Show me your hands!',
  ground: 'Get on the ground! Get down!',
  drop: 'Drop the gun! Drop it!',
  out: 'Step out of the vehicle! Keep your hands where I can see them!',
};

const INTENT_FACTOR = { fight: 0.5, flee: 0.8, comply: 1.25 } as const;
const DROP_FACTOR = { fight: 0.6, flee: 1, comply: 1.3 } as const;

/** Officer shouts a command; compliance moves by distance, aim, intent and repetition. */
export function issueCommand(world: World, id: CommandId): void {
  const m = world.mission;
  const o = world.officer;
  const d = world.driver;
  if (world.t < m.cmdReadyAt || !o.alive) return;
  m.cmdReadyAt = world.t + 1.1;
  m.cmdTotal += 1;
  world.events.push({ t: world.t, type: 'cmd', id, text: COMMAND_TEXT[id] });
  const dist = dist2d(o.pos, d.pos);
  const rep = (d.cmdCount[id] = (d.cmdCount[id] ?? 0) + 1);
  const aimed = aimedAtDriver(world);
  const factor =
    ((aimed ? 1.45 : 1) * (dist < 12 ? 1 : 0.55) * INTENT_FACTOR[d.intent]) / (1 + 0.2 * (rep - 1));
  d.lastCmd = world.t;
  const st = d.state;
  if (id === 'out') {
    if (st === 'in_car') return startExit(world);
    d.compliance += 4 * factor;
  } else if (id === 'hands') {
    d.compliance += 22 * factor;
    if (d.compliance >= 40 && (st === 'standing' || st === 'holding')) {
      dropPhone(world);
      setState(world, 'hands_up');
      driverSay(world, 'Okay! Okay! My hands are up!', true);
    }
  } else if (id === 'ground') {
    d.compliance += 15 * factor;
    if (d.compliance >= 55 && (st === 'standing' || st === 'hands_up' || st === 'holding')) {
      dropPhone(world);
      setState(world, 'kneeling');
      world.events.push({ t: world.t, type: 'kneel' });
      driverSay(world, "Alright! I'm getting down!", true);
    }
  } else if (st === 'armed') {
    d.compliance += (aimed ? 20 : 8) * DROP_FACTOR[d.intent];
    if (d.compliance >= 75 && world.rng.next() < 0.5) {
      dropGun(world);
      setState(world, 'hands_up');
      d.intent = 'comply';
      driverSay(world, "Okay! Don't shoot! Don't shoot!", true);
    }
  } else {
    d.compliance += 5 * factor;
  }
  d.compliance = Math.max(0, Math.min(100, d.compliance));
}
