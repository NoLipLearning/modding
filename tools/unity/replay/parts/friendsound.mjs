// Friends' voices in the mix: `attach`, the update and `close` of net/voice.ts as they stand there, on the bridge's stand-in for the
// browser's sound, against Audio/FriendSound.cs. Every order for the mixer is compared. And a microphone with fewer or more samples
// a second than the sound card, as it goes on a clip.
import { readFileSync } from 'node:fs';
import { transformSync } from 'esbuild';
import { put } from '../kit.mjs';

let sent = [];
globalThis.hosts = {
  sound: { Rate: () => 48000, Late: () => 0, Now: () => 0, Orders: (o) => sent.push(...o), Made() {}, Text: () => null, Load() {}, Read: () => 0, Pcm() {}, Ended: () => 0 }, // prettier-ignore
};
await import('../../../../packages/unity/bridge/web.ts');
const sound = await import('../../../../packages/unity/bridge/sound.ts');
const { friendGraph } = await import('../../../../packages/client/src/audio/sfx.ts');
const { DEFAULT_SETTINGS } = await import('../../../../packages/client/src/settings.ts');
Object.assign(globalThis.document ?? (globalThis.document = {}), { baseURI: 'http://game/' });
sound.begin(DEFAULT_SETTINGS);
const text = readFileSync(
  new globalThis.URL('../../../../packages/client/src/net/voice.ts', import.meta.url),
  'utf8',
);
const cut = (from) => new RegExp(`^  function ${from}\\(.*?^  }$`, 'ms').exec(text)[0];
const cutoff = Number(
  /OPEN_CUTOFF = ([\d_]+)/
    .exec(
      readFileSync(
        new globalThis.URL('../../../../packages/client/src/net/voiceMix.ts', import.meta.url),
        'utf8',
      ),
    )[1]
    .replaceAll('_', ''),
);
class Audio {
  play = async () => {};
}
const { code } = transformSync(`${cut('attach')}\n${cut('close')}`, { loader: 'ts' });
const { attach, close } = new Function(
  'friendGraph',
  'Audio',
  'OPEN_CUTOFF',
  `${code}; return { attach, close };`,
)(friendGraph, Audio, cutoff);

friendGraph();
sound.send();
sent = [];
const steps = [];
const people = [];
const say = (...x) => steps.push(x);
for (let line = 1; line <= 4; line++) {
  const p = { pc: { close() {} } };
  people.push(p);
  attach(p, { line });
  say('attach', line);
}
for (let n = 0; n < 40; n++)
  people.forEach((p, i) => {
    const [prox, radio, muffle] = [Math.abs(Math.sin(n + i)), n % 7 < 2 ? 0.9 : 0, 300 + 200 * n];
    p.prox.gain.setTargetAtTime(prox, 0, 0.05);
    p.muffle.frequency.setTargetAtTime(muffle, 0, 0.12);
    p.radio.gain.setTargetAtTime(radio, 0, 0.02);
    p.pan.positionX.value = n - i;
    p.pan.positionY.value = 1.6;
    p.pan.positionZ.value = i * n;
    say('mix', i, prox, muffle, radio, n - i, 1.6, i * n);
  });
people.forEach((p, i) => {
  close(p);
  say('close', i);
});
sound.send();
put('graph', { steps, orders: sent }, { good: true });

for (const rate of [48000, 24000, 16000, 44100, 96000]) {
  const pcm = Float32Array.from({ length: rate / 5 }, (_, i) => Math.sin((i / rate) * 2 * Math.PI * 440));
  put(`mic ${rate}`, { rate, pcm: [...pcm] }, { good: true });
}
