using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// Who a drone could see (bridge/front/fpvMarks.ts).
    public sealed class FpvMarksFacts
    {
        public sealed class Runner { public string Name; public double Bag; public Vec3 Pos; public bool Down, Netted, Seen; }
        public sealed class Mate { public string Name; public Vec3 Pos; }
        /// It is being flown, and not wrecked.
        public bool Flying;
        public Vec3 Pos;
        public double Yaw;
        public List<Runner> Runners;
        public List<Mate> Mates;

        public static FpvMarksFacts Read(Json j) => !HudRead.Has(j) ? null : new FpvMarksFacts
        {
            Flying = j.Flag("flying"), Pos = j.Place("pos"), Yaw = j.Num("yaw"),
            Runners = j["runners"].Items.Select(r => new Runner { Name = r.Str("name") ?? "", Bag = r.Num("bag"), Pos = r.Place("pos"), Down = r.Flag("down"), Netted = r.Flag("netted"), Seen = r.Flag("seen") }).ToList(),
            Mates = j["mates"].Items.Select(m => new Mate { Name = m.Str("name"), Pos = m.Place("pos") }).ToList(),
        };
    }

    /// The names over the heads of whom the drone can see right now (packages/client/src/hud/fpvMarks.ts). Nobody behind a car or a
    /// wall gets one, in the picture or at its edge: hiding has to work.
    public static class FpvMarks
    {
        const double W = Draw.W, H = Draw.H;

        /// The two runners.
        public static List<FpvMark> Of(FpvMarksFacts f, Project project)
        {
            var all = new List<FpvMark>();
            if (!f.Flying) return all;
            for (var si = 0; si < f.Runners.Count; si++)
            {
                var r = f.Runners[si];
                if (!r.Seen) continue;
                double dx = r.Pos.X - f.Pos.X, dz = r.Pos.Z - f.Pos.Z;
                var ahead = -dx * Math.Sin(f.Yaw) - dz * Math.Cos(f.Yaw) > 0;
                var p = ahead ? project(new Vec3(r.Pos.X, r.Pos.Y + (r.Down ? 0.75 : 1.8), r.Pos.Z)) : null;
                var m = new FpvMark { Name = r.Name, Bag = r.Bag, Dist = HudRead.Hypot(dx, dz), Netted = r.Netted };
                if (p is { } at && at.x > 40 && at.x < W - 40 && at.y > 0 && at.y < H - 30)
                {
                    // Right in front of the lens there is no doubt who it is, and the name would sit on something else.
                    if (m.Dist < 1.8) continue;
                    // Under the goal box, never on it.
                    (m.X, m.Y) = (at.x, Math.Max(264, at.y));
                }
                else
                {
                    var right = dx * Math.Cos(f.Yaw) - dz * Math.Sin(f.Yaw);
                    (m.Y, m.Edge) = (H / 2 - 70 + si * 52, right < 0 ? -1 : 1);
                }
                all.Add(m);
            }
            // Shoulder to shoulder, the two names stand side by side instead of one over the other.
            if (all.Count > 1 && all[0].Edge == 0 && all[1].Edge == 0 && Math.Abs(all[0].Y - all[1].Y) < 44)
            {
                var (a, b) = (all[0], all[1]);
                var room = Math.Max(96, 760 / Math.Max(3, Math.Min(a.Dist, b.Dist)));
                var push = (room - Math.Abs(a.X - b.X)) / 2;
                if (push > 0)
                {
                    var s = a.X <= b.X ? 1 : -1;
                    a.X -= push * s;
                    b.X += push * s;
                }
            }
            return all;
        }

        /// The other officers' drones in the picture, by name: they are small, and you want to know who that was.
        public static List<FpvMate> FpvMates(FpvMarksFacts f, Project project)
        {
            var all = new List<FpvMate>();
            if (!f.Flying) return all;
            foreach (var m in f.Mates)
            {
                double dx = m.Pos.X - f.Pos.X, dz = m.Pos.Z - f.Pos.Z;
                if (-dx * Math.Sin(f.Yaw) - dz * Math.Cos(f.Yaw) <= 0.3) continue;
                // Not over the goal box, nor off the picture.
                if (project(new Vec3(m.Pos.X, m.Pos.Y + 0.25, m.Pos.Z)) is { } p && !(p.x < 60 || p.x > W - 60 || p.y < 250 || p.y > H - 40))
                    all.Add(new FpvMate { Name = m.Name.ToUpperInvariant(), X = p.x, Y = p.y });
            }
            return all;
        }
    }
}
