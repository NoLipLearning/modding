using System;
using System.Collections.Generic;

namespace PaidLeave.Replay
{
    /// How the picture is while the officer switches the bodycam off.
    public struct CamOffLook
    {
        /// 0 = gun as normal, 1 = lowered out of view.
        public double lower;
        /// 0 = hand out of frame, 1 = at the lens.
        public double reach;
        /// Thumb push on the button, 0 to 1.
        public double press;
        /// Small jolt of the camera, in radians.
        public double pitch, roll;
        /// One or two frames of static as the picture cuts.
        public bool glitch;
        /// Picture is gone (black) and the REC light is off.
        public bool black, rec;
    }

    /// client/src/render/camOff.ts
    public static class CamOff
    {
        const double Press = FromRulesCameras.CamOffPress, Seconds = FromRulesCameras.CamOffSeconds;
        const double Cut = Press + 0.12, Glitch = 0.07;
        static double Clamp01(double x) => Math.Min(1, Math.Max(0, x));
        static double Ease(double x) => x * x * (3 - 2 * x);

        /// Seconds into switching it off, or -1 when that isn't going on. The first three are the call's `mission`
        /// (`ended`, `endReason`, `endAt`); `t` is the time to show.
        public static double Clock(bool ended, string endReason, double endAt, double t)
        {
            if (!ended || !FromRulesCameras.HasCamOff(endReason)) return -1;
            var u = t - (endAt - Seconds);
            return u >= 0 ? u : -1;
        }

        /// Same clock for a recording: the `camOff` event marks the button press. -1 when there is none, or it hasn't started.
        public static double ClockAt(List<Ev> events, double t)
        {
            var e = events.Find(x => x.type == "camOff");
            var u = e != null ? t - (e.t - Press) : -1;
            return u >= 0 ? u : -1;
        }

        /// How it looks `u` seconds in; play and the video use the same.
        public static CamOffLook Look(double u)
        {
            var k = u - Press;
            var jolt = k >= 0 ? Math.Exp(-k * 14) * Math.Sin(k * 55) : 0;
            return new CamOffLook
            {
                lower = Ease(Clamp01(u / 0.55)),
                reach = Ease(Clamp01((u - 0.45) / 0.95)) * (1 - Ease(Clamp01((u - Press - 0.05) / 0.12))),
                press = Ease(Clamp01((u - (Press - 0.12)) / 0.12)) * (1 - Ease(Clamp01((u - Press) / 0.1))),
                pitch = -0.035 * jolt,
                roll = 0.02 * jolt,
                glitch = u >= Cut && u < Cut + Glitch,
                black = u >= Cut + Glitch,
                rec = u < Cut,
            };
        }
    }
}
