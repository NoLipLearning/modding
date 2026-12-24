import { RADIO_ADS, RADIO_SONGS, radioAt, type RadioSong, type Shift } from '@ci/sim';
import { clipsPlaying } from './clips';
import { whenSample } from './samples';
import { audioGraph, audioLog, getVolumes } from './sfx';

/** How loud the car radio sits under everything else (it's background, and it's a bad speaker). */
const RADIO_LEVEL = 0.32;
/** How far it dips while anyone is talking. */
const RADIO_UNDER = 0.25;

/**
 * The patrol car's radio (plan S6). The sim says whether the car's radio is on; what plays comes from
 * the shift clock (see `radioAt`), so everyone in the car hears the same song or ad at the same moment.
 * Songs go through a small, boxy speaker; ads are read by the narrator, captioned as the station.
 */
export function createCarRadio(readAd: (text: string) => void): {
  /** `held`: the game is paused, and the radio with it. */
  update(shift: Shift | null, on: boolean, held?: boolean): void;
  stop(): void;
  /** What is playing, for tests: the song and block, "ad:<n>", or "" when off. */
  now(): string;
} {
  const bufs: Partial<Record<RadioSong, AudioBuffer>> = {};
  let loaded = false;
  let song: { key: string; src: AudioBufferSourceNode; gain: GainNode } | null = null;
  let adBlock = -1;
  let showing = '';

  const stopSong = () => {
    if (!song) return;
    try {
      song.src.stop();
    } catch {
      /* already stopped */
    }
    song.gain.disconnect();
    song = null;
  };

  return {
    update(shift, on, held = false) {
      if (!loaded) {
        loaded = true;
        for (const s of RADIO_SONGS) whenSample(`radio_${s}`, (b) => (bufs[s] = b));
      }
      const g = audioGraph();
      if (!shift || !on || !g) {
        stopSong();
        showing = '';
        return;
      }
      const now = radioAt(shift.seed, shift.t);
      if (now.kind === 'ad') {
        stopSong();
        showing = `ad:${now.ad}`;
        if (adBlock !== now.block && now.at < 2) {
          adBlock = now.block;
          audioLog.push(`radio:ad:${now.ad}`);
          for (const line of RADIO_ADS[now.ad]!) readAd(line);
        }
        return;
      }
      const key = `${now.song}:${now.block}`;
      showing = key;
      if (song?.key !== key) {
        stopSong();
        const buf = bufs[now.song];
        if (!buf || now.at >= buf.duration) return;
        const src = g.ctx.createBufferSource();
        src.buffer = buf;
        // A car speaker: no deep bass, no sparkle.
        const hp = g.ctx.createBiquadFilter();
        hp.type = 'highpass';
        hp.frequency.value = 180;
        const lp = g.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        lp.frequency.value = 4500;
        const gain = g.ctx.createGain();
        gain.gain.value = 0;
        src.connect(hp).connect(lp).connect(gain).connect(g.sfx);
        src.start(0, now.at);
        song = { key, src, gain };
        audioLog.push(`radio:${key}`);
      }
      const level = (held ? 0 : RADIO_LEVEL) * getVolumes().music * (clipsPlaying() > 0 ? RADIO_UNDER : 1);
      song.gain.gain.setTargetAtTime(level, g.ctx.currentTime, 0.15);
    },
    stop() {
      stopSong();
      showing = '';
    },
    now: () => showing,
  };
}
