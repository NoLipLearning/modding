import { RADIO_SONGS, type Frame } from '@ci/sim';
import type { Vec3 } from '@ci/shared';
import { occlusionAt } from './acoustics';
import { clipsPlaying } from './clips';
import { whenSample } from './samples';
import { audioGraph, audioLog, getVolumes } from './sfx';

/** How loud a party is a couple of metres from its speaker, and how far it dips under speech. */
const LEVEL = 0.5;
const UNDER = 0.45;
/** Nobody is a whole song from the speaker: at this distance (metres) it is half as loud. */
const REF = 3;

/** A speaker standing in the call's scene (a piece of kind `speaker`): its id and where it is. */
export type MusicPiece = { id: string; pos: Vec3 };
export const musicPiece = (
  props: readonly { id?: string | undefined; pos: Vec3; params?: Record<string, unknown> | undefined }[] = [],
): MusicPiece | undefined => {
  const p = props.find((x) => x.params?.model === 'speaker');
  return p?.id ? { id: p.id, pos: p.pos } : undefined;
};

/**
 * Loud music at a call (the noise complaint): one song, over and over, from a speaker in the scene.
 * An act turns the piece `off` and `on`, so it can stop on somebody's line. Walls and shut doors
 * take the top off it, the same way they do for voices.
 */
export function createPieceMusic(): {
  /** `held`: the game is paused, and the song with it. */
  update(piece: MusicPiece | undefined, state: Frame['pieces'], ear: Vec3, held?: boolean): void;
  stop(): void;
} {
  let buf: AudioBuffer | null = null;
  let asked = false;
  let on: { src: AudioBufferSourceNode; lp: BiquadFilterNode; gain: GainNode } | null = null;
  const stop = () => {
    if (!on) return;
    try {
      on.src.stop();
    } catch {
      /* already stopped */
    }
    on.gain.disconnect();
    on = null;
    audioLog.push('music:off');
  };
  return {
    update(piece, state, ear, held = false) {
      const set = piece && state?.[piece.id]?.set;
      const g = audioGraph();
      if (!piece || set === 'off' || set === 'gone' || !g) return stop();
      if (!asked) {
        asked = true;
        whenSample(`radio_${RADIO_SONGS[0]!}`, (b) => (buf = b));
      }
      if (!on) {
        if (!buf) return;
        const src = g.ctx.createBufferSource();
        src.buffer = buf;
        src.loop = true;
        const lp = g.ctx.createBiquadFilter();
        lp.type = 'lowpass';
        const gain = g.ctx.createGain();
        gain.gain.value = 0;
        src.connect(lp).connect(gain).connect(g.sfx);
        src.start();
        on = { src, lp, gain };
        audioLog.push('music:on');
      }
      const occ = occlusionAt('music', piece.pos.x, 1, piece.pos.z);
      const dist = Math.hypot(piece.pos.x - ear.x, piece.pos.z - ear.z);
      const level =
        (held ? 0 : LEVEL) *
        getVolumes().music *
        occ.gain *
        (REF / (REF + dist)) *
        (clipsPlaying() > 0 ? UNDER : 1);
      const t = g.ctx.currentTime;
      on.gain.gain.setTargetAtTime(level, t, 0.08);
      on.lp.frequency.setTargetAtTime(occ.cutoff || 16000, t, 0.08);
    },
    stop,
  };
}
