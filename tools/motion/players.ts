import {
  addOfficer,
  chaosBot,
  PERSONAS,
  rookieBot,
  sceneChoices,
  step,
  stepAll,
  type PlayerInput,
  type World,
} from '@ci/sim';

/** Who plays: `rookie` (does the job, takes every scene choice), `chaos` (random), `coop` (one of each). */
export function player(bot: string, seed: number, world: World): (w: World) => void {
  if (bot === 'chaos') {
    const b = chaosBot(seed);
    return (w) => step(w, b(w, 0));
  }
  let turns = 0;
  /** Takes a choice whenever a scene offers one, a different one each time it comes round. */
  const talk = (w: World, input: PlayerInput): PlayerInput => {
    const open = sceneChoices(w);
    if (!open.length) return input;
    const rest = { ...input };
    delete rest.ask;
    delete rest.command;
    return w.tick % 20 ? rest : { ...rest, ask: open[(seed + turns++) % open.length]!.id };
  };
  const b = rookieBot(seed, PERSONAS.impatient);
  if (bot === 'coop') {
    addOfficer(world, 'Unit 2');
    const c = chaosBot(seed + 1);
    return (w) => stepAll(w, [talk(w, b.input(null, w)), c(w, 1)]);
  }
  return (w) => step(w, talk(w, b.input(null, w)));
}
