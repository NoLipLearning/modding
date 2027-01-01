using PaidLeave.Sim;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Core
{
    /// A big crowd for a film or a speed test: `--csharp --film=<folder> --call=crowd:60 --seconds=14`, or with `--speed`.
    /// The officer walks up to it, one shot goes into the air at 7 s, and they look on as everybody runs.
    /// `--call=crowd:60:side` films the same from beside it.
    public static class CrowdFilm
    {
        /// In the street before the bar, where the officers arrive.
        public static Json Plans(int n) => Json.Parse("[{\"id\":\"film\",\"n\":" + n + ",\"at\":{\"x\":-10.5,\"z\":-42},\"r\":9,\"mood\":\"protest\"}]");

        public static void Begin(Play play, bool side = false)
        {
            if (side) play.Outside = f => (new Vec3 { x = 1.5, y = 3.4, z = -33 }, new Vec3 { x = -10.5, y = 0.8, z = -41 }, 48);
            play.TestInput = i =>
            {
                var t = play.World.t;
                (i.yaw, i.pitch) = (0, t > 6.4 && t < 7.4 ? 0.5 : -0.08);
                i.move = new XZ { x = 0, z = t > 1 && t < 4 ? 1 : 0 };
                if (t > 5 && t < 5.1) i.weapon = 1;
                i.aim = t > 6 && t < 8;
                i.fire = t > 7 && t < 7.06;
            };
        }
    }
}
