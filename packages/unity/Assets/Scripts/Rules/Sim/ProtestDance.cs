// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class ProtestState
    {
        /// <summary>When the next one puts the music on, when the number that is on began (-1: none), where the box stands and which way they face first.</summary>
        public double danceAt;
        public double dance = -1;
        public XZ box;
        public XZ danceMid;
        public double danceYaw;
        public double dances;
    }

    /// <summary>
    /// The line dance (#710): somebody puts a boombox down in the road, the others fall in, and everybody does the same steps. Every eighth beat they turn a
    /// quarter, all at once. So whoever waits for the turn has a whole row of fans in front of them, and whoever walks into the box has the lot of them angry.
    /// </summary>
    public static partial class Protest
    {
        static readonly string[] DANCE_LINES = { "Everybody! From the top!", "This is my song!", "Five, six, seven, eight!", "Turn it up!" };
        static readonly string[] BOX_LINES = { "Hey! That was the good part!", "You stepped on my music!", "We had a whole second verse!" };
        /// <summary>One beat (s), the time to fall in, and how many beats it goes on.</summary>
        public const double BEAT = 0.5;
        const double FALL_IN = 3.5, BEATS = 40;
        const int DANCERS = 8;

        /// <summary>How many beats into it they are; below 0 when nobody dances.</summary>
        public static double Beat(World world) => world.horde?.protest is { dance: >= 0 } p ? (world.t - p.dance - FALL_IN) / BEAT : -99;

        static void Dancers(World world, List<Civilian> all, Rng rng)
        {
            var (h, p) = (world.horde, world.horde.protest);
            if (p.dance < 0)
            {
                if (p.phase != "march" || world.mission.ended) return;
                if (p.danceAt == 0) p.danceAt = world.t + 17;
                if (world.t < p.danceAt || p.broke >= 0 || Flood(world, out _) != null) return;
                p.danceAt = world.t + 2;
                var free = all.FindAll(c => Idle(world, c) && V8.Hypot(c.pos.x - CENTER.x, c.pos.z - CENTER.z) < 12);
                if (free.Count < 5) return;
                free.Sort((a, b) => V8.Hypot(a.pos.x - CENTER.x, a.pos.z - CENTER.z).CompareTo(V8.Hypot(b.pos.x - CENTER.x, b.pos.z - CENTER.z)));
                // (Not under an officer's boots.)
                var dj = free.Find(c => SharedMath.Dist2d(Horde.NearestOfficer(world, c.pos).pos, c.pos) > 4.5);
                if (dj == null) return;
                var o = Horde.NearestOfficer(world, dj.pos);
                // In the open road: a bit towards the middle of the crossing from where the box stands.
                double x = CENTER.x - dj.pos.x, z = CENTER.z - dj.pos.z, l = Math.Max(0.5, V8.Hypot(x, z));
                var mid = new XZ { x = dj.pos.x + x / l * 3.2, z = dj.pos.z + z / l * 3.2 };
                free.Remove(dj);
                free.Sort((a, b) => V8.Hypot(a.pos.x - mid.x, a.pos.z - mid.z).CompareTo(V8.Hypot(b.pos.x - mid.x, b.pos.z - mid.z)));
                // They face the officer, to begin with.
                p.danceYaw = V8.Atan2(o.pos.x - mid.x, o.pos.z - mid.z);
                var n = 0;
                for (var i = 0; i < DANCERS && n < free.Count; i++)
                {
                    double side = (i % 4 - 1.5 + (i >= 4 ? 0.5 : 0)) * 1.55, back = i / 4 * 1.75;
                    var at = new XZ { x = mid.x + V8.Cos(p.danceYaw) * side - V8.Sin(p.danceYaw) * back, z = mid.z - V8.Sin(p.danceYaw) * side - V8.Cos(p.danceYaw) * back };
                    if (V8.Hypot(at.x - dj.pos.x, at.z - dj.pos.z) < 1.3 || !Nav.Walkable(world.level, new Vec3 { x = CENTER.x, y = 0, z = CENTER.z }, at)) continue;
                    var c = free[n++];
                    Sign(world, c);
                    (c.suit.act, c.suit.at, c.suit.to) = ("dance", world.t, at);
                }
                if (n < 4)
                {
                    foreach (var c in free) if (c.suit.act == "dance") Unpair(world, c);
                    return;
                }
                Sign(world, dj);
                (dj.suit.act, dj.suit.at, dj.suit.to) = ("dance", world.t, new XZ { x = dj.pos.x, z = dj.pos.z });
                dj.suit.sign = "boombox";
                Sign(world, dj);
                var box = world.litter[world.litter.Count - 1];
                (p.box, p.danceMid, p.dance) = (new XZ { x = box.pos.x, z = box.pos.z }, mid, world.t);
                Happens(world, dj, "boxdown");
                Says(world, dj, DANCE_LINES, rng, 0);
                if (p.dances++ == 0) Radio(world, "Dispatch: is that a line dance? Wait for the turn, you'll get the whole row.");
                return;
            }
            var on = all.FindAll(c => c.suit.act == "dance");
            var beat = Beat(world);
            Officer foot = null;
            foreach (var q in world.officers) if (q.alive && q.away != true && V8.Hypot(q.pos.x - p.box.x, q.pos.z - p.box.z) < 0.7) foot = q;
            if (foot == null && beat < BEATS && on.Count >= 3 && p.broke < 0)
            {
                // The rest make room, and watch.
                foreach (var c in all)
                {
                    double x = c.pos.x - p.danceMid.x, z = c.pos.z - p.danceMid.z, d = Math.Max(0.1, V8.Hypot(x, z));
                    if (d < 4.6 && Idle(world, c)) Go(world, c, x / d * 1.6, z / d * 1.6);
                }
                // Two beats at a time, each eight of them one bar.
                var was = beat - Types.DT / BEAT;
                if (beat >= 0 && Math.Floor(beat / 2) != Math.Floor(was / 2)) Happens(world, on[0], "beat" + Js.Str(Math.Floor(beat / 2) % 4));
                return;
            }
            p.dance = -1;
            p.danceAt = world.t + 45;
            foreach (var c in on) Unpair(world, c);
            if (foot == null || on.Count == 0) return;
            Happens(world, on[0], "boxoff");
            Says(world, on[0], BOX_LINES, rng, 0);
            var angry = 2;
            foreach (var c in on)
            {
                if (angry == 0) break;
                double x = foot.pos.x - c.pos.x, z = foot.pos.z - c.pos.z, d = V8.Hypot(x, z);
                if (d < 2) continue;
                angry--;
                (c.suit.act, c.suit.at, c.suit.to) = ("charge", world.t, new XZ { x = x / d, z = z / d });
                Tells.CivilianTell(world, c.id, "swing", 0.7);
            }
        }

        static void Dance(World world, Civilian c)
        {
            var (s, p) = (c.suit, world.horde.protest);
            if (p.dance < 0 || s.to == null)
            {
                Unpair(world, c);
                return;
            }
            var beat = Beat(world);
            var bar = Math.Floor(Math.Max(0, beat) / 8);
            var yaw = p.danceYaw + bar * Math.PI / 2;
            // Two steps to the side, clap, two steps back, clap, and round with a hop.
            double k = Math.Max(0, beat) - bar * 8, i = Math.Floor(k), f = k - i;
            var side = beat < 0 ? 0 : k < 2 ? k / 2 : k < 4 ? 1 : k < 6 ? 1 - (k - 4) / 2 : 0;
            double tx = s.to.x + V8.Cos(yaw) * side * 0.6, tz = s.to.z - V8.Sin(yaw) * side * 0.6;
            double x = tx - c.pos.x, z = tz - c.pos.z, d = V8.Hypot(x, z);
            if (d > 0.9)
            {
                // Still on the way to their place.
                var v = Math.Min(3.2, d / Types.DT);
                Go(world, c, x / d * v, z / d * v);
                Mobs.Show(c, Arms(SkeletonRules.POSES["run"], -0.9, 1.1, -0.9, 1.1), V8.Atan2(x, z), v, 9);
                return;
            }
            if (d > 0.01) Go(world, c, x / d * Math.Min(1.9, d / Types.DT), z / d * Math.Min(1.9, d / Types.DT));
            var idle = SkeletonRules.POSES["idle"];
            var dip = Math.Abs(V8.Sin(k * Math.PI));
            List<double> q;
            if (beat < 0) q = Arms(idle, -0.3, 1, -0.3, 1, -0.9);
            else if (i is 2 or 3 or 6) q = Arms(idle, -0.5, 2.3 - dip * 0.3, -0.5, 2.3 - dip * 0.3, -0.5);
            else if (i is 7) q = Arms(idle, -1.5, 1.25, -1.5, 1.25, -0.1);
            else if (i < 2) q = Arms(idle, -1.7, 1.1, -0.2, 1.1, -0.6);
            else q = Arms(idle, -0.2, 1.1, -1.7, 1.1, -0.6);
            q[0] -= dip * 0.07;
            q[3] += (i < 4 ? 1 : -1) * 0.16 * dip;
            // (The turn itself is in the last half beat.)
            Mobs.Show(c, q, yaw + (i == 7 && f > 0.4 && beat > 0 ? Math.PI / 2 : 0), d > 0.02 ? 1 : 0, 14);
        }
    }
}
