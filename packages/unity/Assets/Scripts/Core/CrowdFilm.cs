using System.Linq;
using PaidLeave.Sim;
using Vec3 = PaidLeave.Sim.Vec3;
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

        /// Who would come to look at this call, with or without `--small-crowds`: so that a film before and one after have their camera in the same spot.
        static System.Collections.Generic.List<MobPlan> Who(World w) =>
            Gather.Plans(w.level, w.incident, w.opts, new XZ { x = w.officer.pos.x, z = w.officer.pos.z }, new XZ { x = w.driver.pos.x, z = w.driver.pos.z }) ?? new System.Collections.Generic.List<MobPlan>();

        /// From behind and above the officer, who stands still: the suspect and everybody round him.
        public static void Above(Play play)
        {
            var (o, d) = (play.World.officer, play.World.driver);
            Vec3 a = new Vec3(o.pos), b = new Vec3(d.pos);
            double x = b.x - a.x, z = b.z - a.z, far = System.Math.Max(0.1, System.Math.Sqrt(x * x + z * z));
            (x, z) = (x / far, z / far);
            // Further back if some of them stand across the street behind the officer.
            var back = Who(play.World).Exists(p => (p.at.x - a.x) * x + (p.at.z - a.z) * z < -6) ? 21 : 15;
            play.Outside = f => (new Vec3 { x = a.x - x * back, y = a.y + back * 0.73, z = a.z - z * back }, new Vec3 { x = (a.x + b.x) / 2, y = a.y + 0.5, z = (a.z + b.z) / 2 }, 62);
            play.TestInput = i => (i.yaw, i.pitch) = (o.yaw, 0);
        }

        /// `look:bank-heist:close`: the biggest group of onlookers from the front, and at 6 s the officer fires into the air.
        public static void Close(Play play)
        {
            var w = play.World;
            MobPlan most = null;
            foreach (var p in Who(w)) if (most == null || p.n > most.n) most = p;
            if (most == null) { Above(play); return; }
            double x = most.look.x - most.at.x, z = most.look.z - most.at.z, far = System.Math.Max(0.1, System.Math.Sqrt(x * x + z * z));
            (x, z) = (x / far, z / far);
            var y = SharedTerrain.HeightAt(w.level, most.at.x, most.at.z);
            // In the open and with nothing in between: from the other side, nearer, or from wherever there is a clear view.
            var at = new Vec3 { x = most.at.x, y = y + 0.9, z = most.at.z };
            Vec3 from = null;
            for (var k = 0; k < 48 && from == null; k++)
            {
                double back = 8 - k % 3 * 1.5, side = (k / 3 % 2 == 0 ? 3.5 : -3.5), turn = k / 6 * System.Math.PI / 4, s = System.Math.Sin(turn), c = System.Math.Cos(turn);
                double ax = x * back + z * side, az = z * back - x * side;
                var p = new Vec3 { x = at.x + ax * c + az * s, y = y + 2.7, z = at.z + az * c - ax * s };
                if (SharedInterior.RoomAt(w.level, p.x, p.z) == null && !Gather.Tight(w.level, p) && !Raycast.WallBetween(w, at, p)) from = p;
            }
            from ??= new Vec3 { x = at.x + x * 8 + z * 3.5, y = y + 2.7, z = at.z + z * 8 - x * 3.5 };
            play.Outside = f => (from, at, 52);
            var yaw = w.officer.yaw;
            play.TestInput = i =>
            {
                var t = play.World.t;
                (i.yaw, i.pitch) = (yaw, t > 5.4 && t < 6.6 ? 0.9 : 0);
                if (t > 4 && t < 4.1) i.weapon = 1;
                i.aim = t > 5 && t < 7;
                i.fire = t > 6 && t < 6.06;
            };
        }

        /// `horde:above`: the third wave, from behind and above an officer whom nothing hurts, so that all of them are in the picture.
        public static void Horde(Play play)
        {
            play.World.horde.wave = 2;
            Vec3 at = null;
            play.Outside = f =>
            {
                var o = play.World.officer.pos;
                // After them, but slowly.
                at = at == null ? new Vec3(o) : new Vec3 { x = at.x + (o.x - at.x) * 0.04, y = o.y, z = at.z + (o.z - at.z) * 0.04 };
                return (new Vec3 { x = at.x + 10, y = at.y + 6, z = at.z - 4 }, new Vec3 { x = at.x, y = at.y + 0.6, z = at.z }, 58);
            };
        }

        /// `shift:bank-heist`: a shift with that call in it. The officer is brought there as soon as it comes in, looks at the people who came to look,
        /// walks up to them, and fires into the air ten seconds later. The film begins with the call.
        public static void InShift(Play play)
        {
            play.Input.Resume();
            play.Autopilot = (shift, w) =>
            {
                var i = WorldRules.EmptyInput(w);
                if (shift.calls.Find(c => c.state == "enRoute") is { } to) (w.officer.seated, w.officer.pos) = (null, new Vec3(to.at));
                // A call only comes once somebody answers the radio.
                else i.answer = true;
                return i;
            };
            for (var k = 0; k < 30 * 240 && play.Shift.call == null; k++) play.Advance(1 / 30.0);
            // With an autopilot nothing happens by itself.
            play.Autopilot = null;
            var call = play.Shift.call;
            // A call that never comes in a shift (a traffic stop doesn't, by itself).
            if (call == null) return;
            if (Protest.On(call))
            {
                play.TestInput = i =>
                {
                    if (play.World != call) return;
                    var b = MarchBot.Input(call);
                    (i.yaw, i.pitch, i.move, i.sprint, i.aim, i.fire, i.weapon, i.interact) = (b.yaw, b.pitch, b.move, b.sprint, b.aim, b.fire, b.weapon, b.interact);
                };
                return;
            }
            MobPlan most = null;
            foreach (var p in Who(call)) if (most == null || p.n > most.n) most = p;
            if (most == null) return;
            play.TestInput = i =>
            {
                var w = play.World;
                if (w != call) return;
                var (t, o) = (w.t, w.officer);
                double dx = most.at.x - o.pos.x, dz = most.at.z - o.pos.z, far = System.Math.Sqrt(dx * dx + dz * dz);
                i.yaw = o.yaw + SharedMath.WrapAngle(System.Math.Atan2(-dx, -dz) - o.yaw) * 0.12;
                i.pitch = t > 9.4 && t < 10.6 ? 0.9 : 0;
                i.move = new XZ { x = 0, z = t < 9 && far > 7 ? 1 : 0 };
                if (t > 8 && t < 8.1) i.weapon = 1;
                i.aim = t > 9 && t < 11;
                i.fire = t > 10 && t < 10.06;
            };
        }

        /// Along Main Street.
        public static void Street(Play play)
        {
            // Main Street, the sidewalk before the shops.
            play.Outside = f => (new Vec3 { x = 0, y = 5, z = -72 }, new Vec3 { x = 0, y = 0, z = -40 }, 62);
        }

        /// `look:street:walk`: an ordinary shift on foot, round the sidewalk where most people are out. The radio isn't answered.
        public static void Walk(Play play)
        {
            var w = play.World;
            var most = w.walkers.GroupBy(x => x.walk).OrderByDescending(g => g.Count()).ThenBy(g => g.Key, System.StringComparer.Ordinal).First().Key;
            var way = BrainLife.WalksOf(w.level).Find(x => x.id == most).points;
            (w.officer.seated, w.officer.pos) = (null, new Vec3 { x = way[0].x, y = SharedTerrain.HeightAt(w.level, way[0].x, way[0].z), z = way[0].z });
            var (next, step, was, still) = (1, 1, new Vec3(w.officer.pos), 0.0);
            play.TestInput = i =>
            {
                var o = play.World.officer;
                double dx = way[next].x - o.pos.x, dz = way[next].z - o.pos.z;
                // Something stands in the way: back the way it came.
                if (play.World.t - still > 2)
                {
                    if (System.Math.Abs(o.pos.x - was.x) + System.Math.Abs(o.pos.z - was.z) < 0.5) (step, next) = (-step, (next - step + way.Count) % way.Count);
                    (still, was) = (play.World.t, new Vec3(o.pos));
                }
                else if (dx * dx + dz * dz < 2) next = (next + step + way.Count) % way.Count;
                i.yaw = o.yaw + SharedMath.WrapAngle(System.Math.Atan2(-dx, -dz) - o.yaw) * 0.12;
                i.move = new XZ { x = 0, z = 1 };
            };
        }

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
