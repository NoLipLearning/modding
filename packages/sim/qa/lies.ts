import type { SimEvent } from '@ci/shared';
import { type Review, type World } from '../src/index';
import type { Headline } from '../src/headline';

/** What the review, the paper and Internal Affairs say that did not happen, or leave out, in words. */
export function lies(w: World, r: Review, head: Headline): string[] {
  const out: string[] = [];
  const ev = w.events;
  const d = w.driver;
  const main = ev.filter((e) => !e.si);
  const on = <T extends SimEvent['type']>(t: T) =>
    ev.filter((e): e is Extract<SimEvent, { type: T }> => e.type === t);
  const items = r.items.map(([t]) => t).join(' | ');
  const truth = r.truth.text;
  const fate = r.ia?.fates[0]?.fate ?? '';
  const foot = !!w.incident.roles.driver.onFoot || !w.incident.roles.driver.seat;
  const inCar = main.some((e) => e.type === 'exit') || w.driver.state === 'in_car';

  const force = [
    on('shot').some((e) => e.by === 'officer' && !e.critter) && 'shot',
    on('spray').some((e) => e.hit) && 'spray',
    on('punch').some((e) => e.by === 'officer' && e.phase === 'land' && e.hit) && 'punch',
    on('taser').some((e) => e.hit && !e.critter) && 'taser',
    on('beanbag').some((e) => e.hit && !e.critter) && 'beanbag',
    on('takedown').length > 0 && 'takedown',
  ].filter(Boolean);
  if (force.length && r.verdict.text === 'No force used')
    out.push(`"No force used", after ${force.join('+')}`);
  if (!force.length && !on('shove').length && !/No force/.test(r.verdict.text) && !on('taser').length)
    out.push(`"${r.verdict.text}", but no force was used`);
  if (!inCar && foot && /driver's seat|the car|the stop\b|warrant|at the wheel/.test(truth))
    out.push(`truth talks of a car or a stop: "${truth}"`);
  const armed = main.some((e) => e.type === 'reveal' && e.item !== 'phone');
  if (armed && /no weapon/i.test(truth)) out.push(`truth: "${truth}", but he showed one`);
  if (main.some((e) => e.type === 'reveal' && e.item === 'gun') && /knife/.test(truth))
    out.push(`truth: "${truth}", but it was a gun`);
  const dead = d.hp <= 0;
  if (dead !== r.dead) out.push(`dead ${dead}, review says ${r.dead}`);
  if (dead && !/deceased|down|Officer/i.test(r.outcome)) out.push(`he is dead, outcome "${r.outcome}"`);
  if (!w.incident.serious) {
    const hurt = r.injured || on('emsTransport').some((e) => e.patient === 'driver');
    if (/Died later/.test(fate) && !hurt) out.push(`fate "${fate}", he was never hurt`);
    if (/Went home|Free to go|Innocent/.test(fate) && (dead || armed || on('stab').length))
      out.push(`fate "${fate}" (dead ${dead}, armed ${armed})`);
  }
  if (/[Pp]artner|Unit 14/.test(items) && w.officers.length === 1)
    out.push(`a partner in a solo call: ${items}`);
  for (const c of w.civilians) {
    const said = r.civilians.find((x) => x.id === c.id)?.outcome;
    if (c.hp <= 0 && said !== 'killed') out.push(`${c.id} is dead, review says ${said}`);
    if (c.hp > 0 && said === 'killed') out.push(`${c.id} is alive, review says killed`);
  }
  if (/armed/i.test(head.headline + head.sub) && !armed && !w.extras.length && head.bucket !== 'call')
    out.push(`paper: "${head.headline}", nobody was armed`);
  if (/No verbal commands/.test(items) && on('ask').length)
    out.push('"No verbal commands given" after a conversation');
  if (/searched before transport/i.test(items) && dead) out.push('grades the search of a dead man');
  if (/EMS en route/.test(r.outcome) && !w.ems && !on('cmd').some((e) => e.id === 'ems') && !d.aided)
    out.push(`outcome "${r.outcome}", nobody called them`);
  if (/taken to hospital|Taken to hospital/.test(r.outcome) && !on('emsTransport').length)
    out.push(`outcome ${r.outcome}`);
  for (const o of r.objectives)
    if (o.status === 'open' && !w.incident.objectives?.find((x) => x.id === o.id)?.optional)
      out.push(`objective left open: ${o.text}`);
  return out;
}
