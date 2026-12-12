// The game's fonts ship with it (SIL Open Font License), so the desktop app has them offline and
// the web game asks no outside server for them.
import '@fontsource/barlow-condensed/500.css';
import '@fontsource/barlow-condensed/600.css';
import '@fontsource/barlow-condensed/700.css';
import '@fontsource/barlow/400.css';
import '@fontsource/barlow/500.css';
import '@fontsource/barlow/600.css';
import '@fontsource/ibm-plex-mono/400.css';
import '@fontsource/ibm-plex-mono/500.css';
import '@fontsource/ibm-plex-mono/600.css';
import './ui/styles.css';
import { createApp } from './app';
import { bindQuit } from './desktop';
import { startSentry } from './sentry';

void startSentry().catch(() => {});

function fail(msg: string): void {
  const box = document.getElementById('err');
  if (!box) return;
  box.hidden = false;
  box.textContent = msg;
}

const screen = document.getElementById('screen') as HTMLCanvasElement;
/** The loading screen in index.html (a bar and a department notice), gone once the title has drawn. */
const boot = (window as unknown as { ciBoot?: { at: number; set(p: number): void; done(): void } }).ciBoot;
const bootAt = (p: number) => boot?.set(Math.max(boot.at, p));
try {
  performance.mark('ci-boot');
  bootAt(70);
  const app = createApp(screen);
  bindQuit(document.getElementById('quitBtn'));
  performance.mark('ci-app-built');
  bootAt(85);
  let last = performance.now();
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    app.frame(dt, now);
    // First drawn frame of the title screen: the time-to-menu mark (see `performance.getEntriesByType('mark')`).
    if (!firstFrame) {
      firstFrame = true;
      performance.mark('ci-first-frame');
      boot?.done();
    }
  };
  let firstFrame = false;
  // The title screen's HTML is already up; the first 3D frame waits for the shaders to build off the
  // main thread (at most 4 s: a browser that never answers must not hold the game back).
  void Promise.race([app.ready, new Promise((r) => setTimeout(r, 4000))]).then(() => {
    performance.mark('ci-shaders-ready');
    requestAnimationFrame(tick);
  });
} catch (e) {
  boot?.done();
  console.error(e);
  fail(
    'The 3D view could not start. WebGL may be off in this browser. Try Chrome or Edge with hardware acceleration turned on.',
  );
}
