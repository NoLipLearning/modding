import { viewPass } from './viewPass';
export const viewmodelPass = viewPass('viewmodel', 20);
const native = viewmodelPass;
/**
 * The motion of what the officer holds: drawing a tool from the belt, putting it away, and switching
 * from one to another. Look and feel only. The sim switches tools at once; this decides which one is
 * drawn on screen and how far up it is, so a tool never just appears or vanishes.
 *
 * Tools: 0 = nothing, 1 = pistol, 2 = taser, 3 = pepper spray.
 */

/** Seconds to bring a tool up from the belt. */
export const DRAW_TIME = 0.3;
/** Seconds to put a tool away. */
export const HOLSTER_TIME = 0.26;
/** Switching plays both, shortened. */
export const SWITCH_HOLSTER_TIME = 0.15;
export const SWITCH_DRAW_TIME = 0.2;
/** Below this the tool is under the bottom edge of the view. */
export const IN_VIEW_ABOVE = 0.3;

export type HandPose = {
  /** The tool drawn on screen right now (0 = none). At most one, always. */
  shown: number;
  /** 0 = at the belt, out of view; 1 = fully up in the hand. */
  up: number;
  /** What it is doing. */
  phase: 'idle' | 'draw' | 'holster';
};

export type HandMotion = {
  /** Moves `dt` seconds toward holding `want`, and returns what to show. */
  update(want: number, dt: number): HandPose;
  /** Jumps straight to holding `want` (start of a call, a shot fired mid-draw, the video). */
  snap(want: number): HandPose;
  pose(): HandPose;
};

export function createHandMotion(): HandMotion {
  let shown = 0;
  /** Progress through the current phase, 0..1. */
  let p = 1;
  let phase: HandPose['phase'] = 'idle';
  /** How long the current phase takes. */
  let span = DRAW_TIME;
  /** Where `up` was when the phase began, so a draw cut short lowers from where it got to. */
  let from = 0;

  // A draw starts fast and settles; a holster starts slow and drops away.
  const up = (): number => {
    if (phase === 'draw') return from + (1 - from) * (1 - (1 - p) * (1 - p));
    if (phase === 'holster') return from * (1 - p * p);
    return shown === 0 ? 0 : 1;
  };
  const pose = (): HandPose => ({ shown, up: up(), phase });
  const begin = (next: HandPose['phase'], time: number): void => {
    from = up();
    phase = next;
    span = time;
    p = 0;
  };

  return {
    update(want, dt) {
      if (native) {
        const b = native.data;
        b[0] = shown;
        b[1] = p;
        b[2] = phase === 'idle' ? 0 : phase === 'draw' ? 1 : 2;
        b[3] = span;
        b[4] = from;
        b[5] = want;
        b[6] = dt;
        b[7] = DRAW_TIME;
        b[8] = HOLSTER_TIME;
        b[9] = SWITCH_HOLSTER_TIME;
        b[10] = SWITCH_DRAW_TIME;
        native.run(0, 11, 6);
        shown = b[0];
        p = b[1];
        phase = b[2] === 0 ? 'idle' : b[2] === 1 ? 'draw' : 'holster';
        span = b[3];
        from = b[4];
        return { shown, phase, up: b[5] };
      }
      let left = Math.max(0, dt);
      // A long frame can finish one phase and start the next.
      for (let guard = 0; guard < 4; guard++) {
        if (phase === 'idle') {
          if (want === shown) break;
          if (shown === 0) {
            begin('draw', DRAW_TIME);
            shown = want;
          } else begin('holster', want === 0 ? HOLSTER_TIME : SWITCH_HOLSTER_TIME);
        } else if (phase === 'draw' && want !== shown) {
          // Changed their mind on the way up: back down from where it got to.
          begin('holster', want === 0 ? HOLSTER_TIME : SWITCH_HOLSTER_TIME);
        } else if (phase === 'holster' && want === shown) {
          begin('draw', SWITCH_DRAW_TIME);
        }
        const need = (1 - p) * span;
        if (left < need) {
          p += left / span;
          break;
        }
        left -= need;
        p = 1;
        if (phase === 'holster') {
          // Away: the next tool comes up in the same frame, so the hand is never empty for long.
          shown = want;
          from = 0;
          if (want === 0) phase = 'idle';
          else {
            phase = 'draw';
            span = SWITCH_DRAW_TIME;
            p = 0;
          }
        } else phase = 'idle';
      }
      return pose();
    },
    snap(want) {
      shown = want;
      phase = 'idle';
      p = 1;
      from = 0;
      return pose();
    },
    pose,
  };
}
