import { CAM_OFF_PRESS, CAM_OFF_SECONDS, hasCamOff, type World } from '@ci/sim';

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const ease = (x: number) => x * x * (3 - 2 * x);

/** Seconds into the "officer switches the bodycam off" sequence, or -1 when it isn't running. `t` is the sim time to show. */
export function camOffClock(w: World, t: number): number {
  const m = w.mission;
  if (!m.ended || !hasCamOff(m.endReason)) return -1;
  const u = t - (m.endAt - CAM_OFF_SECONDS);
  return u >= 0 ? u : -1;
}

/** Same clock for a recording: the `camOff` event marks the button press. -1 when the clip has none, or it hasn't started. */
export function camOffClockAt(events: readonly { t: number; type: string }[], t: number): number {
  const e = events.find((x) => x.type === 'camOff');
  const u = e ? t - (e.t - CAM_OFF_PRESS) : -1;
  return u >= 0 ? u : -1;
}

export type CamOffLook = {
  /** 0 = gun as normal, 1 = lowered out of view. */
  lower: number;
  /** 0 = hand out of frame, 1 = at the lens. */
  reach: number;
  /** Thumb push on the button, 0..1. */
  press: number;
  /** Small pitch / roll jolt of the camera, in radians. */
  pitch: number;
  roll: number;
  /** One or two frames of static as the picture cuts. */
  glitch: boolean;
  /** Picture is gone (black) and the REC light is off. */
  black: boolean;
  rec: boolean;
};

const CUT = CAM_OFF_PRESS + 0.12;
const GLITCH = 0.07;

/** Pure function of the time since the sequence started (u, seconds); used by play and the video player. */
type CamOffHost = { Look(u: number, pressTime: number, output: Float64Array): void };
const nativeLook = new Float64Array(8);

export function camOffLook(u: number): CamOffLook {
  const host = (globalThis as unknown as { hosts?: { camOffMotion?: CamOffHost } }).hosts?.camOffMotion;
  if (host) {
    host.Look(u, CAM_OFF_PRESS, nativeLook);
    return {
      lower: nativeLook[0]!, reach: nativeLook[1]!, press: nativeLook[2]!,
      pitch: nativeLook[3]!, roll: nativeLook[4]!, glitch: !!nativeLook[5],
      black: !!nativeLook[6], rec: !!nativeLook[7],
    };
  }
  const reach = ease(clamp01((u - 0.45) / 0.95)) * (1 - ease(clamp01((u - CAM_OFF_PRESS - 0.05) / 0.12)));
  const press =
    ease(clamp01((u - (CAM_OFF_PRESS - 0.12)) / 0.12)) * (1 - ease(clamp01((u - CAM_OFF_PRESS) / 0.1)));
  const k = u - CAM_OFF_PRESS;
  const jolt = k >= 0 ? Math.exp(-k * 14) * Math.sin(k * 55) : 0;
  return {
    lower: ease(clamp01(u / 0.55)),
    reach,
    press,
    pitch: -0.035 * jolt,
    roll: 0.02 * jolt,
    glitch: u >= CUT && u < CUT + GLITCH,
    black: u >= CUT + GLITCH,
    rec: u < CUT,
  };
}
