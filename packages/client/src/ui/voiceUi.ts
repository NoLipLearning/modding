import { HEARD_LEVEL, micLevel } from '../net/voiceMix';

/** What the teammate rows need from the voice link. */
export type VoiceControls = {
  mute(id: string, on: boolean): void;
  muted(id: string): boolean;
  setVolume(id: string, v: number): void;
  volume(id: string): number;
};

/**
 * One row per teammate: a Mute button and a volume slider (0 to 200%), for the lobby and the
 * pause screen (plan O7). `players` are everyone in the room; your own row has no controls.
 */
export function teammateRows(
  players: readonly { id: string; name: string }[],
  me: string,
  hostId: string | undefined,
  ctl: VoiceControls,
): HTMLLIElement[] {
  return players.map((p) => {
    const li = document.createElement('li');
    li.className = 'mate';
    const name = document.createElement('span');
    name.className = 'mateName';
    name.textContent = `${p.name}${p.id === hostId ? ' (host)' : ''}${p.id === me ? ' (you)' : ''}`;
    const ping = document.createElement('span');
    ping.className = 'matePing';
    ping.dataset.ping = p.id;
    li.append(name, ping);
    if (p.id === me) return li;
    const vol = document.createElement('input');
    vol.type = 'range';
    vol.min = '0';
    vol.max = '200';
    vol.step = '10';
    vol.value = String(Math.round(ctl.volume(p.id) * 100));
    vol.className = 'mateVol';
    vol.setAttribute('aria-label', `${p.name}'s voice volume`);
    vol.title = `${vol.value}%`;
    vol.addEventListener('input', () => {
      ctl.setVolume(p.id, Number(vol.value) / 100);
      vol.title = `${vol.value}%`;
    });
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'mute';
    const label = () => {
      const m = ctl.muted(p.id);
      b.textContent = m ? 'Unmute' : 'Mute';
      vol.disabled = m;
    };
    label();
    b.addEventListener('click', () => {
      ctl.mute(p.id, !ctl.muted(p.id));
      label();
    });
    li.append(vol, b);
    return li;
  });
}

/** A ping in words for the lobby: the number and how it will feel. */
export function pingWord(ms: number | undefined): { text: string; grade: 'good' | 'ok' | 'bad' | '' } {
  if (ms === undefined) return { text: '', grade: '' };
  const grade = ms < 110 ? 'good' : ms < 200 ? 'ok' : 'bad';
  return { text: `${Math.round(ms)} ms${grade === 'bad' ? ' (laggy)' : ''}`, grade };
}

/** Fills each row's ping (rows from `teammateRows`) without rebuilding them, so sliders keep working. */
export function updatePings(root: ParentNode, pingOf: (id: string) => number | undefined): void {
  for (const el of root.querySelectorAll<HTMLElement>('.matePing')) {
    const w = pingWord(pingOf(el.dataset.ping ?? ''));
    el.textContent = w.text;
    el.dataset.grade = w.grade;
    el.title = w.text ? 'Round trip to the co-op server' : '';
  }
}

/**
 * The lobby's mic test: asks for the microphone, shows a live level bar and says when it hears
 * you. Stops on its own after 15 seconds, or when pressed again. Uses its own audio, so it never
 * goes to your teammates.
 */
export function bindMicTest(
  button: HTMLButtonElement,
  bar: HTMLElement,
  note: HTMLElement,
): { stop(): void } {
  let stream: MediaStream | null = null;
  let ctx: AudioContext | null = null;
  let raf = 0;
  let timer = 0;
  let heard = false;
  const fill = bar.querySelector<HTMLElement>('i') ?? bar;
  function stop(): void {
    cancelAnimationFrame(raf);
    clearTimeout(timer);
    stream?.getTracks().forEach((t) => t.stop());
    void ctx?.close().catch(() => {});
    stream = null;
    ctx = null;
    fill.style.width = '0%';
    bar.hidden = true;
    button.textContent = 'Test your mic';
  }
  button.addEventListener('click', async () => {
    if (stream) {
      stop();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      note.textContent = 'This browser can’t use a microphone.';
      return;
    }
    note.textContent = 'Allow the microphone…';
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
      });
    } catch {
      note.textContent = 'The microphone is blocked. Allow it in the address bar and try again.';
      return;
    }
    ctx = new AudioContext();
    const an = ctx.createAnalyser();
    an.fftSize = 1024;
    ctx.createMediaStreamSource(stream).connect(an);
    const buf = new Uint8Array(an.fftSize);
    heard = false;
    bar.hidden = false;
    button.textContent = 'Stop the test';
    note.textContent = 'Say something.';
    const tick = () => {
      an.getByteTimeDomainData(buf);
      const lvl = micLevel(buf);
      fill.style.width = `${Math.round(lvl * 100)}%`;
      if (!heard && lvl > HEARD_LEVEL) {
        heard = true;
        note.textContent = 'Loud and clear. Your team will hear you.';
      }
      raf = requestAnimationFrame(tick);
    };
    tick();
    timer = window.setTimeout(() => {
      if (!heard) note.textContent = 'Nothing heard. Check the mic your browser picked, or unmute it.';
      stop();
    }, 15_000);
  });
  return { stop };
}
