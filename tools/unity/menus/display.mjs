// A call's on-screen display drawn in C# (`--native-hud`) beside the old one, in the whole game: the same calls played by the same
// bot, with the painter Unity has. The pictures have to be the same to the last dot, also with the pause menu up and after it.
import { readFileSync } from 'node:fs';
import { sleep } from '../net/players.mjs';

const CALLS = ['traffic-stop', 'bar-fight', 'gas-station-armed', 'domestic-3b'];
/** What goes by the real clock, and so is never the same in two games: the glow around what you look at, and the key hints. */
const STILL = { 'ci-settings-v1': { useOutlines: false, hints: false } };
export async function display({ unity }, say, everybody, out) {
  const [was, is] = await Promise.all([
    unity('old display', { stored: STILL }),
    unity('C# display', { stored: STILL }),
  ]);
  everybody.push(was, is);
  await is.ask('nativeHud()');
  const both = (code) => Promise.all([was.ask(code), is.ask(code)]);
  const look = async (name) => {
    const files = ['old', 'new'].map((n) => `${out}/display-${name}-${n}.png`);
    await Promise.all([was.shot(files[0]), is.shot(files[1])]);
    const [a, b] = files.map((f) => readFileSync(f));
    say(a.equals(b), `${name}: ${a.equals(b) ? 'the same picture' : 'NOT the same picture'}`);
  };
  // Nothing goes on by itself: only what both are told to play.
  await both('__ci.freeze(true)');
  for (const [i, id] of CALLS.entries()) {
    await both(`__ci.start({ incidentId: '${id}', seed: ${i + 3} })`);
    for (let n = 0; n < 4; n++) {
      await both(`__ci.advance(${n ? 7 : 2})`);
      await sleep(300);
      const [x, y] = (await both('JSON.stringify(game.reads())')).map((t) => JSON.parse(t).split('\n'));
      say(x.join() === y.join() && x.length > 3, `${id} ${n}: ${x.length} lines on the display`);
      if (x.join() !== y.join()) console.log(`     old ${JSON.stringify(x)}\n     new ${JSON.stringify(y)}`);
      await look(`${id}-${n}`);
    }
  }
}
