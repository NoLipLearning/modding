import { afterEach, expect, test, vi } from 'vitest';
import type { Recording, Review, WatchState } from '@ci/sim';
import { createVideoPlayer, type VideoDeps } from '../src/video/player';

// Exercise the actual playback clock without requiring a GPU or playing sound.
vi.mock('../src/ui/videoControls', () => ({
  createVideoControls: () => ({ setMarks() {}, setTimeline() {} }),
}));
vi.mock('../src/video/chestReplay', () => ({ createChestReplay: () => ({ setLevel() {}, reset() {} }) }));
vi.mock('../src/video/export', () => ({ createExporter: () => ({}) }));
vi.mock('../src/video/cutaway', () => ({ createCutaway: () => ({}) }));
vi.mock('../src/audio/clips', () => ({
  selectDriverVoice() {},
  resetReactions() {},
  playClip: () => null,
  clipSoon: () => null,
}));
vi.mock('../src/audio/speech', () => ({ say() {}, stopSpeech() {}, lineSeconds: () => 1 }));
vi.mock('../src/audio/sfx', () => ({ sfx: { radio() {} }, gameAudioStream: () => null }));
vi.mock('@ci/director', async (importOriginal) => {
  const real = await importOriginal<typeof import('@ci/director')>();
  return {
    ...real,
    buildAdaptivePlan: () => ({
      duration: 300,
      intro: { hold: 2 },
      dispatch: { hold: 1, lines: [] },
      outro: {},
      freezes: [
        { t: 3, hold: 1.65 },
        { t: 3, hold: 3.85, orbit: { dist: 5 } },
        { t: 151, hold: 2 },
      ],
      voiceovers: [],
      slow: [
        [2.33, 3],
        [150.5, 151],
      ],
      skips: [[20, 90]],
      windows: [
        [0, 12],
        [90, 300],
      ],
    }),
  };
});
afterEach(() => vi.unstubAllGlobals());

function openPlayer(me: number) {
  vi.stubGlobal('window', { addEventListener() {} });
  const player = createVideoPlayer({
    views: {
      level: { root: {} },
      setTeammates() {},
      setLevel() {},
      setSpeechScene() {},
      setCivilians() {},
      setExtras() {},
      setDriverLook() {},
    },
    faceBlur: () => false,
    gore: { reset() {} },
  } as unknown as VideoDeps);
  player.start(
    {
      officers: ['Host', 'Guest'],
      seed: 3,
      frames: [],
      events: [],
      incidentId: 'traffic-stop',
      levelId: 'route9',
    } as unknown as Recording,
    {} as Review,
    me,
    true,
  );
  return player;
}

test('a guest can join the middle of an orbit, scrub by 40ms and pause on the end card', () => {
  const guest = openPlayer(1);
  const state: WatchState = {
    on: true,
    phase: 'play',
    paused: true,
    t: 3,
    holdIndex: 1,
    elapsed: 2.2,
    directorCam: 0,
    seekId: 0,
  };
  guest.followWatch(state);
  guest.tick(1);
  // The local seek counter is independent of the host sequence.
  expect(guest.watchState()).toMatchObject({ ...state, seekId: expect.any(Number) });
  guest.followWatch({ ...state, holdIndex: 0, elapsed: 0.8 });
  expect(guest.watchState()).toMatchObject({ holdIndex: 0, elapsed: 0.8 });
  guest.followWatch({ ...state, holdIndex: -1, elapsed: 0, paused: false, t: 7, seekId: 1 });
  guest.followWatch({ ...state, holdIndex: -1, elapsed: 0, paused: false, t: 7.04, seekId: 2 });
  expect(guest.watchState().t).toBe(7.04);
  guest.followWatch({ ...state, phase: 'outro', t: 300, holdIndex: -1, elapsed: 0.45 });
  expect(guest.watchState()).toMatchObject({ phase: 'outro', t: 300, elapsed: 0.45, paused: true });
  guest.followWatch({ ...state, phase: 'intro', dispatch: true, t: 0, holdIndex: -1, elapsed: 0.8 });
  expect(guest.watchState()).toMatchObject({ phase: 'intro', dispatch: true, elapsed: 0.8 });
  guest.followWatch({ on: true, phase: 'play', t: 17.2, paused: true });
  expect(guest.watchState()).toMatchObject({ t: 17.2, paused: true, holdIndex: -1 });
});

test('guest changes angle at the host cut even within the normal clock tolerance', () => {
  const guest = openPlayer(1);
  const state: WatchState = {
    on: true,
    phase: 'play',
    paused: false,
    t: 3,
    holdIndex: 1,
    elapsed: 1.46,
    directorCam: 0,
    seekId: 0,
  };
  guest.followWatch(state);
  guest.followWatch({ ...state, elapsed: 1.52 });
  expect(guest.watchState().elapsed).toBe(1.52);
});
