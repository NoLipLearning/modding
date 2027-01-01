using System;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave
{
    /// Plays the stop by itself, for the film: walks up, talks at the window, gets him out, tases him, cuffs him.
    /// The same player as the Godot version's, so both films show the same stop.
    public sealed class Player
    {
        int t, said, tasedAt = -1, outAt = -1;
        bool drawn;
        public bool Done;
        /// With the gun instead of the taser, to see what that does.
        public bool gun;

        public void Press(JObject p, JObject view, ref float yaw, ref float pitch)
        {
            t++;
            var j = view["joints"];
            var e = view["eye"];
            var on = (bool)view["limp"] ? 1 : 2;
            double X(int k) => (double)j[on * 12 + k] - (double)e[k];
            var far = Math.Sqrt(X(0) * X(0) + X(2) * X(2));
            var state = (string)view["state"];
            var standing = state is not "in_car" and not "exiting";
            if (standing && outAt < 0) outAt = t;
            var wantYaw = (float)Math.Atan2(-X(0), -X(2));
            yaw += (float)Math.Atan2(Math.Sin(wantYaw - yaw), Math.Cos(wantYaw - yaw)) * 0.12f;
            pitch += ((float)Math.Atan2(X(1) + (on == 2 ? 0.05 : 0), Math.Max(far, 0.6)) * 0.85f - pitch) * 0.12f;

            // Along the car to the window, where the pillar is out of the way; then out into the road, so he falls in view.
            void Walk(double x, double z, float yaw)
            {
                var (dx, dz) = (x - (double)e[0], z - (double)e[2]);
                var off = Math.Sqrt(dx * dx + dz * dz);
                if (off < 0.15) return;
                var k = Math.Min(1, off * 2) / off;
                p["move"] = new JObject { ["x"] = (dx * Math.Cos(yaw) - dz * Math.Sin(yaw)) * k, ["z"] = -(dx * Math.Sin(yaw) + dz * Math.Cos(yaw)) * k };
            }
            if (!standing && t > 60) Walk(-2.55, (double)e[2] < 5 && (double)e[0] < -2.8 ? 4 : 7.75, yaw);
            else if (standing && (tasedAt < 0 || t < tasedAt + 75)) Walk(-0.9, 6.6, yaw);
            else if (standing && far > 1.1) p["move"] = new JObject { ["x"] = 0, ["z"] = 1 };

            var lines = view["lines"].Select(l => (string)l["id"]).ToArray();
            if (!standing && far < 2 && t % 150 == 0 && lines.Length > 0)
            {
                var ask = lines.FirstOrDefault(l => l.StartsWith("ask:")) ?? lines[0];
                p["line"] = ++said < 4 ? ask : "out";
            }
            if (outAt > 0 && t == outAt + 60) p["line"] = "hands";
            if (outAt > 0 && t > outAt + 75 && !drawn) { p["weapon"] = gun ? 1 : 2; drawn = true; }
            if (outAt > 0 && tasedAt < 0 && t == outAt + 130) { p["fire"] = true; tasedAt = t; }
            if (gun && tasedAt > 0 && t < tasedAt + 80 && t % 15 == 0) p["fire"] = true;
            if (tasedAt > 0 && t > tasedAt + 100 && (bool)view["cuff"]) p["interact"] = true;
            if (tasedAt > 0 && t > tasedAt + 330 || t > 30 * 75) Done = true;
        }
    }
}
