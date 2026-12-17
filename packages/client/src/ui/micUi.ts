import { createCapture } from '../mic/capture';
import { deleteAll, replayVoice, setReplayVoice } from '../mic/store';
import { speechCtor } from '../voiceCommands';

/**
 * The mic test in settings. It asks for the microphone only after the player clicks (and says why),
 * shows a level meter, and explains what went wrong in plain words if it can't hear anything.
 */
const listenerSel = () => document.getElementById('micListenerSel') as HTMLSelectElement | null;

export function bindMicTest(): void {
  const btn = document.getElementById('micTestBtn');
  const bar = document.getElementById('micTestBar');
  const msg = document.getElementById('micTestMsg');
  const del = document.getElementById('micDeleteBtn');
  const sel = document.getElementById('replayVoiceSel') as HTMLSelectElement | null;
  if (sel) {
    sel.value = replayVoice();
    sel.addEventListener('change', () => setReplayVoice(sel.value as 'real' | 'game' | 'muted'));
  }
  del?.addEventListener('click', () => {
    deleteAll();
    if (msg) msg.textContent = 'Your voice is deleted from this tab.';
  });
  if (!btn || !bar || !msg) return;
  const cap = createCapture();
  let raf = 0;
  let loudest = 0;
  let until = 0;
  const loop = (now: number) => {
    cap.decay(0.016);
    loudest = Math.max(loudest, cap.level);
    bar.style.width = `${Math.round(cap.level * 100)}%`;
    if (now < until) raf = requestAnimationFrame(loop);
    else {
      cap.close();
      bar.style.width = '0';
      msg.textContent =
        loudest < 0.04
          ? "Too quiet: I couldn't hear you. Move closer, check the right mic is chosen, or turn it up."
          : listenerSel()?.value !== 'browser' || speechCtor()
            ? 'Heard you. Mic mode is ready.'
            : "Heard you, but this browser has no speech service. Pick 'this computer' as the listener, or keep using T.";
    }
  };
  btn.addEventListener('click', async () => {
    cancelAnimationFrame(raf);
    msg.textContent = 'Asking for your microphone... say something for 4 seconds.';
    // The meter taps the same capture the game uses: begin() so chunks flow.
    const ok = await cap.open();
    if (!ok) {
      msg.textContent =
        cap.state === 'none'
          ? 'No microphone found. You can keep playing with T and the wheel.'
          : 'The browser blocked the microphone. Click the lock icon by the address, allow the microphone, then try again. You can keep playing with T and the wheel.';
      return;
    }
    cap.begin();
    loudest = 0;
    until = performance.now() + 4000;
    raf = requestAnimationFrame(loop);
  });
}
