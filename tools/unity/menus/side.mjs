// The bodies of people who may turn up on a call are made in a second engine beside the game, as the browser does in a
// worker: do they all come, and is nothing left for the moment the fire crew drives up?
import { sleep, until } from '../net/players.mjs';

export async function side({ unity }, say, everybody) {
  const u = await unity('Unity makes bodies');
  everybody.push(u);
  await u.ask("__ci.start({ incidentId: 'traffic-stop', seed: 3 })");
  await sleep(300);
  const at = async () => JSON.parse(await u.ask('game.ahead()'));
  await until('somebody is hired', async () => (await at()).working > 0, 20000);
  await u.ask('times()');
  await until('everybody is made', async () => (await at()).working === 0, 60000);
  const { made } = await at();
  const fault = await u.ask('fault()');
  say(made > 40 && !fault, `${made} body parts made beside the game ${fault}`);
  const slow = await u.ask('times()');
  console.log(`     meanwhile: ${slow}`);
}
