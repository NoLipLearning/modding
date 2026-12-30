// The same story in the browser game, to hold beside Unity's pictures:
//   node tools/unity/stories/browser.mjs <story> <folder for the pictures>
// With ROOM and SERVER it is the guest in a co-op room (coop.sh). Its microphone is a hum, never the real one.
/* global window, navigator, AudioContext, MediaStream, KeyboardEvent, performance */
import { mkdirSync, readFileSync } from 'node:fs';
import { fileURLToPath, URL } from 'node:url';
import { chromium } from '@playwright/test';
import { createServer } from 'vite';

const [name, out] = process.argv.slice(2);
mkdirSync(out, { recursive: true });
const root = fileURLToPath(new URL('../../../packages/client', import.meta.url));
const vite = await createServer({ root, logLevel: 'error', server: { port: 0 } });
await vite.listen();
const args = process.platform === 'darwin' ? ['--use-angle=metal'] : ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader']; // prettier-ignore
const browser = await chromium.launch({ headless: true, args: [...args, '--autoplay-policy=no-user-gesture-required'], channel: process.env.CHANNEL });
const page = await browser.newPage({ viewport: { width: 1280, height: 720 } });
page.on('pageerror', (e) => console.log('ERROR', e.message));
const { ROOM, SERVER } = process.env;
await page.addInitScript(() => {
  navigator.mediaDevices.getUserMedia = async () => {
    const ctx = new AudioContext();
    const [hum, on, half, to] = [ctx.createOscillator(), ctx.createGain(), ctx.createOscillator(), ctx.createMediaStreamDestination()]; // prettier-ignore
    [on.gain.value, half.type, half.frequency.value] = [0.125, 'square', 1];
    const deep = ctx.createGain();
    deep.gain.value = 0.125;
    half.connect(deep).connect(on.gain);
    hum.connect(on).connect(to);
    hum.start();
    half.start();
    return to.stream;
  };
  // How loud each friend was so far, and Chrome's own numbers.
  const links = [];
  window.heard = '';
  window.RTCPeerConnection = class extends window.RTCPeerConnection {
    constructor(...a) {
      super(...a);
      links.push(this);
      this.addEventListener('track', (e) => {
        const ctx = new AudioContext();
        const ear = ctx.createAnalyser();
        ear.fftSize = 8192;
        ctx.createMediaStreamSource(e.streams[0] ?? new MediaStream([e.track])).connect(ear);
        const some = new Float32Array(ear.fftSize);
        window.setInterval(() => {
          ear.getFloatTimeDomainData(some);
          this.loud = Math.max(this.loud ?? 0, ...some);
        }, 100);
      });
    }
  };
  window.setInterval(async () => {
    const all = [];
    for (const l of links)
      if (l.connectionState === 'connected')
        for (const s of (await l.getStats()).values())
          if (s.type === 'inbound-rtp') all.push(`${(l.loud ?? 0).toFixed(2)}, ${s.packetsReceived} packets, ${s.packetsLost} lost, ${s.concealedSamples - s.silentConcealedSamples} of ${s.totalSamplesReceived} samples made up`);
    window.heard = all.join(', ');
  }, 100);
});
await page.goto(`${vite.resolvedUrls.local[0]}?test=1${SERVER ? `&server=${SERVER}` : ''}`);
if (ROOM) await page.addScriptTag({ content: `var room = '${ROOM}', server = '${SERVER}';` });
await page.waitForFunction(() => window.__ci, null, { timeout: 60000 });
await page.evaluate(() => {
  const ci = window.__ci;
  const host = { start: ci.start, world: ci.world, mode: ci.mode, extra: ci };
  const key = (code, down) => {
    window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  };
  window.game = { test: { app: () => ({ host }), press: ci.input, burn: ci.burn, hands: { key } } };
});
await page.addScriptTag({ content: readFileSync(new URL(`./${name}.js`, import.meta.url), 'utf8') });
for (;;) {
  const say = await page.evaluate(async () => {
    for (;;) {
      const s = window.story(performance.now() / 1000);
      if (s) return s;
      await new Promise((r) => window.requestAnimationFrame(r));
    }
  });
  if (say === 'done') break;
  if (say.startsWith('take ')) await page.screenshot({ path: `${out}/${say.slice(5)}.jpg`, type: 'jpeg', quality: 92 });
  else console.log('STORY', say);
}
await browser.close();
await vite.close();
process.exit(0);
