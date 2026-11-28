import { chapterAt, type Chapter, type Marker, type MarkerKind } from '@ci/director';

export type VideoActions = {
  togglePlay(): void;
  back(): void;
  next(): void;
  seekFraction(f: number): void;
  /** Jump to a time in the footage (timeline markers and chapters). */
  seekTo(t: number): void;
  toggleRecord(): void;
  exit(): void;
  again(): void;
  /** Switch the camera: a co-op officer's bodycam ("0", "1"...) or, in single player, "auto" / "body" / "dash". */
  camera(id: string): void;
};
export type VideoUiState = {
  phase: 'intro' | 'dispatch' | 'play' | 'outro';
  t: number;
  duration: number;
  paused: boolean;
  recording: boolean;
  canRecord: boolean;
  /** The camera picker's choices (fewer than two: no picker). */
  views: readonly { id: string; label: string }[];
  view: string;
};

const btn = (label: string, onClick: () => void, cls = '') => {
  const b = document.createElement('button');
  b.type = 'button';
  b.textContent = label;
  if (cls) b.className = cls;
  b.addEventListener('click', onClick);
  return b;
};
const KIND_COLOR: Record<MarkerKind, string> = {
  command: '#6fb7ff',
  reveal: '#ffd34d',
  shot: '#ff3b30',
  force: '#ff8f2e',
  aid: '#5fbf7a',
  camOff: '#b48cff',
};
const KIND_NAME: Record<MarkerKind, string> = {
  command: 'Command',
  reveal: 'Reveal',
  shot: 'Shot',
  force: 'Use of force',
  aid: 'Aid',
  camOff: 'Camera off',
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
  const wrap = document.createElement('div');
  wrap.className = 'scrubWrap';
  const ticks = document.createElement('div');
  ticks.className = 'ticks';
  const tip = document.createElement('div');
  tip.className = 'tickTip';
  tip.hidden = true;
  wrap.append(scrub, ticks, tip);
  const chaptersEl = document.createElement('div');
  chaptersEl.className = 'chapters';
  chaptersEl.setAttribute('aria-label', 'Chapters');
  let chapters: readonly Chapter[] = [];
  let chapterBtns: HTMLButtonElement[] = [];
  let duration = 1;
  const time = document.createElement('span');
  time.className = 'time';
  const record = btn('Record video', a.toggleRecord);
  const exit = btn('Exit', a.exit);
  const again = btn('Watch again', a.again);
  const toReview = btn('Back to review', a.exit, 'primary');
  const camSel = document.createElement('select');
  camSel.id = 'bodycamSel';
  camSel.setAttribute('aria-label', 'Camera angle');
  camSel.addEventListener('change', () => a.camera(camSel.value));
  let lastPhase = '';
  let lastCams = '';
  let lastChapter = -1;

  const place = (t: number) => `calc(8px + (100% - 16px) * ${Math.min(1, Math.max(0, t / duration))})`;

  return {
    /** Draws the colored event ticks on the scrub bar and the chapter buttons. */
    setTimeline(total: number, markers: readonly Marker[], chs: readonly Chapter[]) {
      duration = Math.max(total, 0.001);
      chapters = chs;
      ticks.replaceChildren(
        ...markers.map((m) => {
          const b = document.createElement('button');
          b.type = 'button';
          b.className = `tick ${m.kind}`;
          b.style.left = place(m.t);
          b.style.background = KIND_COLOR[m.kind];
          const text = `${mmss(m.t)} ${KIND_NAME[m.kind]}: ${m.label}`;
          b.setAttribute('aria-label', text);
          const show = () => {
            tip.textContent = text;
            tip.style.left = place(m.t);
            tip.hidden = false;
          };
          b.addEventListener('mouseenter', show);
          b.addEventListener('focus', show);
          b.addEventListener('mouseleave', () => (tip.hidden = true));
          b.addEventListener('blur', () => (tip.hidden = true));
          b.addEventListener('click', () => a.seekTo(Math.max(0, m.t - 0.8)));
          return b;
        }),
      );
      chapterBtns = chs.map((c) => btn(c.name, () => a.seekTo(c.t), 'chapter'));
      chaptersEl.replaceChildren(...chapterBtns);
      lastChapter = -1;
    },
    show() {
      root.hidden = false;
    },
    hide() {
      root.hidden = true;
      lastPhase = '';
    },
    update(s: VideoUiState) {
      const cams = s.views.map((v) => `${v.id}:${v.label}`).join('|');
      if (s.phase !== lastPhase || cams !== lastCams) {
        lastPhase = s.phase;
        lastCams = cams;
        camSel.replaceChildren(
          ...s.views.map((v) => {
            const o = document.createElement('option');
            o.value = v.id;
            o.textContent = v.label;
            return o;
          }),
        );
        const picker = s.views.length > 1 ? [camSel] : [];
        if (s.phase === 'outro') root.replaceChildren(again, toReview);
        else
          root.replaceChildren(
            ...(chapters.length > 1 ? [chaptersEl] : []),
            play,
            back,
            next,
            wrap,
            time,
            ...picker,
            ...(s.canRecord ? [record] : []),
            exit,
          );
      }
      if (document.activeElement !== camSel) camSel.value = s.view;
      const ci = chapterAt(chapters, s.phase === 'play' ? s.t : 0);
      if (ci !== lastChapter) {
        lastChapter = ci;
        chapterBtns.forEach((b, i) => b.classList.toggle('current', i === ci));
      }
      play.textContent = s.paused ? 'Play' : 'Pause';
      record.textContent = s.recording ? 'Stop recording' : 'Record video';
      if (!dragging && document.activeElement !== scrub)
        scrub.value = String(Math.round((s.t / Math.max(s.duration, 0.001)) * 1000));
      time.textContent = `${mmss(s.t)} / ${mmss(s.duration)}`;
    },
  };
}
