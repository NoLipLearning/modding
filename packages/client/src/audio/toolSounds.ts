import type { Surface, Vec3 } from '@ci/shared';
import { hasSample, playSample } from './samples';
import { synth } from './sfx';

/**
 * The small sounds of the tools in your hands, each with a name. Every name is written to the
 * audio log and plays a recording of the same name when there is one (`sfx/index.json`), else a
 * synthesized stand-in. Stage 4 (sound) replaces them by name, with no code change.
 *
 * Names: tool:draw, tool:holster, tool:slideLock, tool:slide, tool:magOut, tool:magIn,
 * tool:casing:<surface>, tool:taserArc, tool:taserTick, tool:wire, tool:guard.
 */
const play = (name: string, vol: number, at: Vec3 | undefined, fallback: (d: AudioNode | null) => void) => {
  synth.log(name);
  const d = synth.out(at);
  if (!playSample(name.replace(/:/g, '_'), d, vol)) fallback(d);
};
/** The recorded reload already has the magazine and slide in it: the stand-in clicks would double it. */
const coveredByReload = () => hasSample('reload');

/** How a case rings on each ground: [length, start pitch, end pitch, loudness]. */
const CASING: Record<Surface, [number, number, number, number]> = {
  grass: [0.03, 2400, 900, 0.03],
  road: [0.05, 6800, 4200, 0.09],
  concrete: [0.06, 7400, 4600, 0.1],
  gravel: [0.04, 5200, 2600, 0.07],
  wood: [0.05, 3800, 1800, 0.08],
  carpet: [0.03, 1800, 700, 0.025],
  tile: [0.07, 8200, 5200, 0.11],
};

export const toolSounds = {
  /** A tool leaves the belt: cloth and a snap. `at` places a partner's. */
  draw(at?: Vec3) {
    play('tool:draw', 0.6, at, (d) => {
      synth.noiseHit(d, 0.09, 1800, 600, 0.08, 'bandpass', 1.2);
      synth.noiseHit(d, 0.02, 3600, 2400, 0.1, 'highpass', 1, 0.07);
    });
  },
  holster(at?: Vec3) {
    play('tool:holster', 0.6, at, (d) => {
      synth.noiseHit(d, 0.11, 900, 400, 0.08, 'bandpass', 1.2);
      synth.tone(d, 240, 0.04, 0.06, 'triangle', 150, 0.08);
    });
  },
  /** The slide stays back on the last round. */
  slideLock() {
    play('tool:slideLock', 0.6, undefined, (d) => synth.noiseHit(d, 0.025, 4200, 2600, 0.14, 'bandpass', 3));
  },
  /** The slide runs forward. */
  slide() {
    play('tool:slide', 0.7, undefined, (d) => {
      if (coveredByReload()) return;
      synth.noiseHit(d, 0.03, 3200, 1800, 0.16, 'bandpass', 2.5);
      synth.tone(d, 520, 0.03, 0.08, 'square', 300, 0.02);
    });
  },
  /** The magazine (or the taser's spent cartridge) comes out. */
  magOut() {
    play('tool:magOut', 0.7, undefined, (d) => {
      if (!coveredByReload()) synth.tone(d, 900, 0.04, 0.12, 'square');
    });
  },
  /** A fresh magazine or cartridge clicks home. */
  magIn() {
    play('tool:magIn', 0.7, undefined, (d) => {
      if (!coveredByReload()) synth.tone(d, 600, 0.05, 0.16, 'square');
    });
  },
  /** A spent case lands; how it rings depends on the ground. */
  casing(surface: Surface, at?: Vec3) {
    const [dur, f0, f1, vol] = CASING[surface];
    play(`tool:casing:${surface}`, 0.5, at, (d) => {
      synth.noiseHit(d, dur, f0, f1, vol, 'bandpass', 6);
      synth.noiseHit(d, dur * 0.7, f0 * 0.9, f1, vol * 0.5, 'bandpass', 6, 0.09);
    });
  },
  /** The arc snaps across the front of the taser. */
  taserArc() {
    play('tool:taserArc', 0.5, undefined, (d) => {
      for (let i = 0; i < 3; i++) synth.noiseHit(d, 0.03, 4200, 3000, 0.12, 'bandpass', 5, i * 0.04);
    });
  },
  /** One tick of the taser's cycle clock. */
  taserTick() {
    play('tool:taserTick', 0.4, undefined, (d) => synth.noiseHit(d, 0.02, 3800, 3000, 0.07, 'bandpass', 6));
  },
  /** Spent wires drop to the ground. */
  wire(at?: Vec3) {
    play('tool:wire', 0.5, at, (d) => synth.noiseHit(d, 0.12, 5200, 1600, 0.04, 'bandpass', 2));
  },
  /** The spray's thumb guard flips up or down. */
  guard() {
    play('tool:guard', 0.6, undefined, (d) => synth.tone(d, 1400, 0.02, 0.08, 'square', 900));
  },
};

/** What the cues watch, read once a frame. */
export interface CueState {
  /** 0 nothing, 1 pistol, 2 taser, 3 spray. */
  weapon: number;
  /** Reload progress 0..1 (0 = not reloading). */
  reload: number;
  /** The pistol's magazine is empty. */
  empty: boolean;
  /** The spray's guard is up (thumb on the button). */
  guard: boolean;
  /** The taser's arc is showing. */
  arc: boolean;
  /** Seconds left of the taser's cycle. */
  left: number;
  /** Cases that have hit the ground so far. */
  landed: number;
  /** Spent wire pairs lying on the ground. */
  lying: number;
  /** The ground under the officer. */
  surface: Surface;
}

export type ToolCues = {
  /** Plays whatever changed since the last frame. `quiet` only remembers (a pause, a seek in the video). */
  update(s: CueState, quiet?: boolean): string[];
  /** Forgets the last frame, so the next one makes no sound. */
  reset(): void;
};

/** Reload progress at which each stage is heard, per tool: [out, in, slide]. */
export const RELOAD_CUES = { 1: [0.14, 0.66, 0.82], 2: [0.1, 0.66, 2] } as const;

/**
 * Turns the state of the tools into their sounds, at the moment each thing is seen to happen:
 * the draw as the hand moves, the magazine as it seats, the case as it lands.
 */
export function createToolCues(sounds: typeof toolSounds = toolSounds): ToolCues {
  let prev: CueState | null = null;
  let lockedAtStart = false;
  return {
    reset() {
      prev = null;
    },
    update(s, quiet = false) {
      const p = prev;
      prev = { ...s };
      const said: string[] = [];
      if (!p || quiet) return said;
      const say = (name: string, fn: () => void) => (said.push(name), fn());
      if (s.weapon !== p.weapon) {
        if (s.weapon === 0) say('holster', () => sounds.holster());
        else say('draw', () => sounds.draw());
      }
      if (s.weapon === 1 && p.weapon === 1 && s.empty && !p.empty && s.reload <= 0)
        say('slideLock', () => sounds.slideLock());
      if (s.reload > 0 && p.reload <= 0) lockedAtStart = p.empty;
      const marks = s.weapon === 1 || s.weapon === 2 ? RELOAD_CUES[s.weapon] : null;
      if (marks && s.weapon === p.weapon && s.reload > p.reload) {
        const crossed = (m: number) => p.reload < m && s.reload >= m;
        if (crossed(marks[0])) say('magOut', () => sounds.magOut());
        if (crossed(marks[1])) say('magIn', () => sounds.magIn());
        if (crossed(marks[2]) && lockedAtStart) say('slide', () => sounds.slide());
      }
      if (s.weapon === 3 && p.weapon === 3 && s.guard !== p.guard) say('guard', () => sounds.guard());
      if (s.weapon === 2 && s.arc && !p.arc) say('taserArc', () => sounds.taserArc());
      // The cycle clock ticks four times a second while it runs.
      if (s.weapon === 2 && s.left > 0 && p.left > 0 && Math.floor(s.left * 4) !== Math.floor(p.left * 4))
        say('taserTick', () => sounds.taserTick());
      for (let i = p.landed; i < s.landed && i < p.landed + 3; i++)
        say('casing', () => sounds.casing(s.surface));
      if (s.lying > p.lying) say('wire', () => sounds.wire());
      return said;
    },
  };
}
