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
  const app = createApp(screen);
  let last = performance.now();
  const tick = (now: number) => {
    requestAnimationFrame(tick);
    const dt = Math.min(0.05, (now - last) / 1000);
    last = now;
    app.frame(dt, now);
  };
  requestAnimationFrame(tick);
} catch (e) {
  console.error(e);
  fail(
    'The 3D view could not start. WebGL may be off in this browser. Try Chrome or Edge with hardware acceleration turned on.',
  );
}
