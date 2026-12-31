using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// The camera in the racing drone (client/src/fpvCam.ts).
    public static class FpvCam
    {
        /// How wide a racing drone sees (degrees, up and down), and a little wider the faster it goes.
        public const double FpvFov = 88;

        /// Where everybody who flies one stands.
        public static List<V3> CrewSpots(Frame f) =>
            new[] { f.officer }.Concat(f.others ?? new List<Officer>()).Where((_, i) => i == 0 || FromRulesCameras.FpvPilot(f.fpv, i)).Select(o => o.pos).ToList();

        /// The opening is seen from in front of him: the call comes in, goggles on, and the drone goes up behind his back.
        static void Opening(Lens cam, IReadOnlyList<V3> crew, double t)
        {
            // They stand in a row beside the car: from the middle of it, and far enough back for everybody.
            var at = crew[0];
            at.z = crew.Aggregate(0.0, (sum, o) => sum + o.z) / crew.Count;
            var wide = crew.Max(o => Math.Abs(o.z - at.z));
            var k = Math.Min(1, t / 12);
            var up = Math.Max(0, Math.Min(1, (t - 8.8) / 1.6));
            var s = up * up * (3 - 2 * up);
            cam.pos = new V3(at.x + 2.6 + wide * 1.05 - 0.35 * k, at.y + 1.3 - 0.12 * s, at.z - 0.62 + 0.1 * k);
            cam.LookAt(new V3(at.x, at.y + 1.1 + 0.3 * s, at.z - 0.02));
            cam.fov = 52;
        }

        /// Puts the camera in the drone. `f`: the frame's `fpv`. The motors shake it a little, `shake` 0 to 1 is the
        /// player's own setting. `crew`: where the pilots stand.
        public static void Camera(Lens cam, JToken f, double t, double shake, IReadOnlyList<V3> crew)
        {
            double N(string name) => (double)f[name];
            if ((string)f["phase"] == "open") { Opening(cam, crew, t - N("at")); return; }
            var buzz = (0.0012 + N("throttle") * 0.0022 + N("snow") * 0.012) * shake;
            var p = f["pos"];
            cam.pos = new V3((double)p["x"], (double)p["y"] + 0.05, (double)p["z"]);
            cam.turn = Quat.YXZ(N("pitch") + Math.Sin(t * 97) * buzz, N("yaw") + Math.Sin(t * 83 + 1) * buzz, N("roll") + Math.Sin(t * 71 + 2) * buzz * 1.4);
            var fov = FpvFov + Math.Min(12, N("speed") * 0.6);
            if (Math.Abs(cam.fov - fov) > 0.05) cam.fov = fov;
        }
    }
}
