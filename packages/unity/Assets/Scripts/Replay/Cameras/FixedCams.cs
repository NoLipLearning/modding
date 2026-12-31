using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Replay
{
    public sealed class FixedShot { public V3 pos, look; }
    /// Its angles go in the order 'YXZ'.
    public sealed class FallShot { public V3 pos; public double pitch, yaw, roll; public Quat Turn => Quat.YXZ(pitch, yaw, roll); }

    /// The town's fixed cameras for the incident video (client/src/video/fixedCams.ts): the security cameras of the shops
    /// and the fall cam, a bodycam lying on its side.
    public static class FixedCams
    {
        /// The shop a call happened at, as its security camera's tag ("QUIK FUEL"); null where there is no camera.
        public static string SecurityTag(string siteId, string address, string levelId)
        {
            var s = $"{levelId} {siteId ?? ""} {address ?? ""}".ToLowerInvariant();
            if (s.Contains("quik") || s.Contains("gas-station")) return "QUIK FUEL";
            if (s.Contains("donut")) return "PROBABLE CAUSE DONUTS";
            if (s.Contains("alibi") || s.Contains("motel")) return "ALIBI INN OFFICE";
            return null;
        }

        /// Directions tried around the action (radians), the mounting height and distances (metres).
        static readonly double[] Around = { 0.6, 2.2, 3.9, 5.4, 1.4, 3.0, 4.7, 0 };
        const double Height = 3.1;
        static readonly double[] Dist = { 7, 5, 3.6 };

        /// Where a camera bolted under the eaves would see all of `targets` (people's chests and heads) with nothing in the
        /// way. Null when no spot sees everyone, so the video stays on the bodycam instead of showing a wall.
        public static FixedShot PlaceSecurityCam(SceneThing level, IReadOnlyList<V3> targets)
        {
            if (targets.Count == 0) return null;
            var mid = new V3();
            foreach (var t in targets) mid += t;
            mid *= 1.0 / targets.Count;
            level.UpdateWorld();
            var all = new[] { level };
            bool Clear(V3 from) => targets.All(t =>
            {
                var way = t - from;
                var len = way.Length();
                // As in the old file: only the thing itself has to be shown, not what it hangs on.
                return !new SightLine(from, way * (1 / len)) { far = len - 0.3 }.Through(all).Any(h => h.thing.visible);
            });
            foreach (var d in Dist)
                foreach (var a in Around)
                {
                    var pos = new V3(mid.x + Math.Sin(a) * d, Height, mid.z + Math.Cos(a) * d);
                    if (Clear(pos)) return new FixedShot { pos = pos, look = new V3(mid.x, 1, mid.z) };
                }
            return null;
        }

        /// The fall cam: where the bodycam came to rest when its officer went down (on its side, facing the way they fell).
        public static FallShot Fall(double x, double z, double yaw) =>
            new FallShot { pos = new V3(x - Math.Sin(yaw) * 0.3, 0.22, z - Math.Cos(yaw) * 0.3), pitch = 0.05, yaw = yaw, roll = Math.PI / 2 - 0.12 };
    }
}
