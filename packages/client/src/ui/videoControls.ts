export type VideoActions = {
  togglePlay(): void;
  back(): void;
  next(): void;
  seekFraction(f: number): void;
  toggleRecord(): void;
  exit(): void;
  again(): void;
};
export type VideoUiState = {
  phase: 'intro' | 'play' | 'outro';
  t: number;
  duration: number;
  paused: boolean;
  recording: boolean;
  canRecord: boolean;
};

const btn = (label: string, onClick: () => void, cls = '') => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (cls) b.className = cls;
  b.addEventListener('click', onClick);
  return b;
};
const mmss = (t: number) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;

/** Clickable controls under the incident video (keys are shortcuts, never the only way). */
export function createVideoControls(a: VideoActions) {
  const root = document.getElementById('videoUi')!;
  const play = btn('Pause', a.togglePlay);
  const back = btn('Back 5s', a.back);
  const next = btn('Next highlight', a.next);
  const scrub = document.createElement('input');
  scrub.type = 'range';
  scrub.id = 'videoScrub';
  scrub.min = '0';
  scrub.max = '1000';
  scrub.value = '0';
  scrub.setAttribute('aria-label', 'Video position');
  let dragging = false;
  scrub.addEventListener('pointerdown', () => (dragging = true));
  scrub.addEventListener('pointerup', () => (dragging = false));
  scrub.addEventListener('input', () => a.seekFraction(Number(scrub.value) / 1000));
  const time = document.createElement('span');
  time.className = 'time';
  const record = btn('Record video', a.toggleRecord);
  const exit = btn('Exit', a.exit);
  const again = btn('Watch again', a.again);
  const toReview = btn('Back to review', a.exit, 'primary');
  let lastPhase = '';

  return {
    show() {
      root.hidden = false;
    },
    hide() {
      root.hidden = true;
      lastPhase = '';
    },
    update(s: VideoUiState) {
      if (s.phase !== lastPhase) {
        lastPhase = s.phase;
        if (s.phase === 'outro') root.replaceChildren(again, toReview);
        else root.replaceChildren(play, back, next, scrub, time, ...(s.canRecord ? [record] : []), exit);
      }
      play.textContent = s.paused ? 'Play' : 'Pause';
      record.textContent = s.recording ? 'Stop recording' : 'Record video';
      if (!dragging && document.activeElement !== scrub)
        scrub.value = String(Math.round((s.t / Math.max(s.duration, 0.001)) * 1000));
      time.textContent = `${mmss(s.t)} / ${mmss(s.duration)}`;
    },
  };
}
