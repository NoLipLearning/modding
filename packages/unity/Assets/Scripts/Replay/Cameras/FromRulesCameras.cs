using System;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The little the cameras need of the rules. Goes when the rules are in C#.
    public static class FromRulesCameras
    {
        // ---- sim/src/mission.ts ----

        /// Seconds the officer takes to switch the bodycam off, and how far into that the button is pressed.
        public const double CamOffSeconds = 2.4, CamOffPress = 1.6;
        public static bool HasCamOff(string reason) => reason == "cleared" || reason == "escaped" || reason == "warned" || reason == "ticketed";

        // ---- sim/src/fpv.ts ----

        static bool There(JToken t) => t != null && t.Type != JTokenType.Null;
        /// Is officer `i` one of the pilots?
        public static bool FpvPilot(JToken f, int i) => There(f) && (i == 0 || i > 0 && f["wing"] is JArray wing && i - 1 < wing.Count && There(wing[i - 1]));

        // ---- sim/src/skeleton.ts and ragdoll/skeleton.ts: only the chest ----

        const double BodyScale = 1.78 / 1.96, SpineY = 0.08;
        const int Neck = 1, Pelvis = 2, ShoulderL = 3, ShoulderR = 6, HipL = 9, HipR = 12;
        static double Len(V3 a) => a.Length();
        static V3 Norm(V3 a, V3 or) { var l = Len(a); return l > 1e-9 ? a * (1 / l) : or; }
        static V3 Orth(V3 v, V3 axis, V3 or) => Norm(v - axis * V3.Dot(v, axis), or);
        static V3 AnyPerp(V3 y) => Math.Abs(y.x) < 0.9 ? Orth(new V3(1, 0, 0), y, new V3(0, 0, 1)) : Orth(new V3(0, 0, 1), y, new V3(1, 0, 0));

        /// Where the chest of a limp body is, and its three axes.
        public struct Chest { public V3 p, x, y, z; }
        public static Chest Spine(double[] body)
        {
            double N(int i) => i < body.Length ? body[i] : 0;
            V3 Q(int i) => new V3(N(i * 3), N(i * 3 + 1), N(i * 3 + 2));
            V3 pelvis = Q(Pelvis), neck = Q(Neck), hipL = Q(HipL), hipR = Q(HipR);
            var hx = Norm(hipL - hipR, new V3(1, 0, 0));
            var lift = pelvis - (hipL + hipR) * 0.5;
            var hy = Len(lift - hx * V3.Dot(lift, hx)) >= 0.02 ? Orth(lift, hx, new V3(0, 1, 0)) : Orth(neck - pelvis, hx, AnyPerp(hx));
            var p = pelvis + hy * (SpineY * BodyScale);
            var x = Norm(Q(ShoulderL) - Q(ShoulderR), hx);
            var y = Orth(neck - p, x, hy);
            return new Chest { p = p, x = x, y = y, z = V3.Cross(x, y) };
        }
    }
}
