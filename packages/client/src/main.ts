import './ui/styles.css';
import { createApp } from './app';

function fail(msg: string): void {
  const box = document.getElementById('err');
  if (!box) return;
  box.hidden = false;
  box.textContent = msg;
}

const screen = document.getElementById('screen') as HTMLCanvasElement;
try {
  performance.mark('ci-boot');
  const app = createApp(screen);
  performance.mark('ci-app-built');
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
  console.error(e);
  fail(
    'The 3D view could not start. WebGL may be off in this browser. Try Chrome or Edge with hardware acceleration turned on.',
  );
}
