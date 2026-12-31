using System;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The way in and the slow zoom of the data center call (client/src/swarmCam.ts).
    public static class SwarmCam
    {
        /// Where the camera is and what it looks at on the way in: the lot, the front, the tanks, then the officer's own eyes.
        static readonly V3[] From = { new V3(44, -10.6, 72), new V3(27, -8.5, 55), new V3(4, -1, 45), new V3(-12, 9, 30), new V3(-8, 12, 21) };
        static readonly V3[] At = { new V3(2, -6.5, 22), new V3(-1, -6, 22), new V3(-7, 0, 14), new V3(-23, 7, -14), new V3(-23, 8.4, -15) };
        static double Ease(double k) => k * k * (3 - 2 * k);

        /// Flies in from the parking lot. `k` 0 to 1; at 1 the camera is where the officer has it.
        public static void Open(Lens cam, double k)
        {
            var own = cam.pos;
            var look = own + cam.turn * new V3(0, 0, -6);
            var u = Math.Min(1, 0.35 * k + 0.65 * Ease(k));
            cam.pos = Along(From, own, u);
            cam.LookAt(Along(At, look, u));
        }

        /// A smooth line through `p` and on to `last` (THREE.CatmullRomCurve3, 'centripetal'): the spot `t` of the way.
        static V3 Along(V3[] p, V3 last, double t)
        {
            var l = p.Length + 1;
            V3 P(int i) => i < p.Length ? p[i] : last;
            var at = (l - 1) * t;
            var i0 = (int)Math.Floor(at);
            var w = at - i0;
            if (w == 0 && i0 == l - 1) (i0, w) = (l - 2, 1);
            V3 p1 = P(i0 % l), p2 = P((i0 + 1) % l);
            var p0 = i0 > 0 ? P((i0 - 1) % l) : P(0) - P(1) + P(0);
            var p3 = i0 + 2 < l ? P((i0 + 2) % l) : P(l - 1) - P(l - 2) + P(l - 1);
            static double Gap(V3 a, V3 b) { var d = a - b; return Math.Pow(V3.Dot(d, d), 0.25); }
            double d0 = Gap(p0, p1), d1 = Gap(p1, p2), d2 = Gap(p2, p3);
            if (d1 < 1e-4) d1 = 1;
            if (d0 < 1e-4) d0 = d1;
            if (d2 < 1e-4) d2 = d1;
            double One(double x0, double x1, double x2, double x3)
            {
                var t1 = ((x1 - x0) / d0 - (x2 - x0) / (d0 + d1) + (x2 - x1) / d1) * d1;
                var t2 = ((x2 - x1) / d1 - (x3 - x1) / (d1 + d2) + (x3 - x2) / d2) * d1;
                return x1 + t1 * w + (-3 * x1 + 3 * x2 - 2 * t1 - t2) * (w * w) + (2 * x1 - 2 * x2 + t1 + t2) * (w * w * w);
            }
            return new V3(One(p0.x, p1.x, p2.x, p3.x), One(p0.y, p1.y, p2.y, p3.y), One(p0.z, p1.z, p2.z, p3.z));
        }

        /// How long the picture is pulled in on the first ones, and by how much.
        const double ZoomIn = 0.5;
        public const double ZoomS = 5.6, ZoomFov = 27;

        public struct Look { public double k, yaw, pitch; }
        /// The slow zoom on the first wave: `k` is how far in (0 to 1), and `yaw`, `pitch` where to look, while there is
        /// something out there to look at. Null when there is not.
        public static Look? Zoom(Frame f, V3 eye)
        {
            var s = f.swarm;
            if (s == null || s.Type == JTokenType.Null || (double)s["n"] != 1 || (string)s["phase"] != "wave") return null;
            var t = f.t - (double)s["at"] - ZoomIn;
            if (t < 0 || t > ZoomS) return null;
            var list = (JArray)s["list"];
            double x = 0, y = 0, z = 0;
            var n = 0;
            for (var i = 0; i + 8 < list.Count; i += FromRules.SwarmStride)
            {
                if ((double)list[i + 8] != 0) continue;
                x += (double)list[i + 2];
                y += (double)list[i + 3];
                z += (double)list[i + 4];
                n++;
            }
            if (n == 0) return null;
            double dx = x / n - eye.x, dy = y / n - eye.y, dz = z / n - eye.z;
            return new Look
            {
                k = Ease(Math.Min(1, t / 3.4)) * Ease(Math.Min(1, (ZoomS - t) / 0.7)),
                yaw = Math.Atan2(-dx, -dz),
                pitch = Math.Atan2(dy, Num.Hypot(dx, dz)),
            };
        }
    }
}
