// Talking to a suspect in Unity: the two mic tests, and orders said out loud with today's officer lines, through the listener
// and into the call. There is no browser beside it: the listener is compared with the browser's own model in docs/unity-menus.md.
import { execFileSync } from 'node:child_process';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { ffmpeg } from '../../../packages/unity/build/films.mjs';
import { sleep, until } from '../net/players.mjs';

const LINES = resolve(import.meta.dirname, '../../../packages/client/public/voice/vox/officer');
const SAID = [
  ['alright-step-out-of-the-car-8e9b32', 'out', /out/i],
  ['let-me-see-your-hands-7ab5ae', 'hands', /hands/i],
];

export async function mic({ unity, out }, say, everybody) {
  const u = await unity('officer');
  everybody.push(u);
  const speak = (name) => {
    const to = `${out}/said.f32`;
    execFileSync(ffmpeg(), ['-v', 'error', '-y', '-i', `${LINES}/${name}.m4a`, '-ac', '1', '-ar', '48000', '-f', 'f32le', to]); // prettier-ignore
    return u.ask(`mic.say(${JSON.stringify(to)})`);
  };
  const words = (sel) => u.ask(`document.querySelector('${sel}').textContent.replace(/\\s+/g, ' ').trim()`);
  const reads = async () => JSON.parse(await u.ask('JSON.stringify(game.reads())')).split('\n');
  const on = () => u.ask('String(mic.on)');
  await sleep(500);
  await u.ask("document.querySelector('[data-go=settings]').click()");

  // The one in the settings listens for four seconds.
  const message = '#micTestMsg';
  const settings = "document.querySelector('#micTestSet')";
  await u.ask(`${settings}.click()`);
  await until('the mic test', async () => /say something/.test(await words(message)));
  await sleep(300);
  await speak(SAID[0][0]);
  await sleep(500);
  say(parseFloat(await u.ask("document.querySelector('#micTestBar').style.width")) > 5, 'mic: the bar in the settings goes along with a voice'); // prettier-ignore
  await until('the end of it', async () => !/say something/.test(await words(message)), 8000);
  say((await words(message)) === 'Heard you. Mic mode is ready.', `mic: the test in the settings says "${await words(message)}"`); // prettier-ignore
  say(/false/i.test(await on()), 'mic: and then nobody listens any more');
  await u.ask(`${settings}.click()`);
  await sleep(300);
  await until('silence', async () => !/say something/.test(await words(message)), 8000);
  say(/Too quiet/.test(await words(message)), `mic: without a voice it says "${await words(message)}"`);

  // The one in the co-op room goes on until you stop it.
  const lobby = "document.querySelector('#micTestBtn')";
  await u.ask(`${lobby}.click()`);
  await until('the test in the room', async () => /Say something/.test(await words('#micNote')));
  await speak(SAID[0][0]);
  await until('it hears you', async () => /Loud and clear/.test(await words('#micNote')), 5000).catch(
    () => {},
  );
  say(
    /Loud and clear/.test(await words('#micNote')),
    `mic: the test in the room says "${await words('#micNote')}"`,
  );
  await u.ask(`${lobby}.click()`);
  await until('the mic is let go', async () => /false/i.test(await on()), 2000).catch(() => {});
  say(/false/i.test(await on()), 'mic: and lets go of the mic when you stop it');

  // The Mac asks the player first. After a no it says what to do about it.
  await u.ask("mic.answer = 'denied'");
  await u.ask(`${settings}.click()`);
  await until('a no', async () => !/say something/.test(await words(message)), 8000).catch(() => {});
  say(
    /System Settings|Settings/.test(await words(message)),
    `mic: after a no it says "${await words(message)}"`,
  );
  await u.ask(`${lobby}.click()`);
  await sleep(500);
  say(/block/.test(await words('#micNote')), `mic: and in the room "${await words('#micNote')}"`);
  await u.ask("mic.answer = 'on'");

  // In a call: hold the key, say it, let go.
  await u.ask("document.querySelector('#micModeOn').click()");
  await u.ask("__ci.start({ seed: 3, driverMode: 'comply' })");
  await until('the call', async () => /^true$/i.test(await u.ask('String(!!__ci.world())')));
  await u.ask('__ci.advance(2)');
  await u.ask("game.key('Tab', true); game.key('Tab', false)");
  await until('the listener', async () => (await reads()).some((l) => /hold to talk/.test(l)));
  const pictures = [];
  for (const [name, order, shows] of SAID) {
    await u.ask("game.key('KeyN', true)");
    await sleep(200);
    await speak(name);
    await sleep(2200);
    await u.ask("game.key('KeyN', false)");
    const from = Date.now();
    let read = [];
    const got = await until(`what "${name}" does`, async () => {
      read = await reads();
      return read.find((l) => l.startsWith('→') && shows.test(l));
    }, 6000).catch(() => false); // prettier-ignore
    say(
      got,
      `mic: "${name}" is understood as "${got || read.join(' / ')}", ${Date.now() - from} ms after letting go`,
    );
    await sleep(500);
    await u.shot(`${out}/mic-${order}.png`);
    pictures.push(readFileSync(`${out}/mic-${order}.png`));
    await sleep(1500);
  }
  say(
    !pictures[0].equals(pictures[1]),
    'mic: the display in a call goes on while the page has a button on the screen',
  );
  await u.ask("mic.answer = 'denied'; mic.Close()");
}
