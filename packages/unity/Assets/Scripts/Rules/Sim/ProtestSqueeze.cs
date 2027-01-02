// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class Suit
    {
        /// <summary>The other half of a belly sandwich, by id.</summary>
        public string mate;
    }
    public sealed partial class ProtestState
    {
        /// <summary>When the next two fancy a belly sandwich, and which way the two of them stand (radians).</summary>
        public double squashAt;
        public double squashWay;
    }

    /// <summary>
    /// The belly sandwich (#710): two of them line up on either side of an officer, wind up and run in, and the officer pops out of the middle like soap.
    /// Whoever steps away in time sees them bounce off each other and lie there on their backs, fan and all. One pair at a time.
    /// </summary>
    public static partial class Protest
    {
        const double FLANK = 2.3, WIND = 0.75, SQUASH = 1.25;
        static readonly string[] SQUASH_LINES = { "Belly sandwich!", "On three! Three!", "You're the ham!", "Get him in the middle!" };
        static readonly string[] MISSED_LINES = { "That was me! That was me!", "Where'd he go?", "My bad. My bad.", "You had one job, Dave!" };

        /// <summary>Two of them are about to run at this officer.</summary>
        public static bool Flanked(World world, Officer o)
        {
            double n = world.officers.IndexOf(o);
            return On(world) && world.civilians.Exists(c => c.suit != null && c.suit.act == "press" && c.suit.prey == n);
        }

        /// <summary>Somebody in the march with nothing better to do.</summary>
        static bool Idle(World world, Civilian c)
        {
            var s = c.suit;
            return s.act == "walk" && s.size <= 1 && !s.coming && !s.bare && !s.hurt && s.behind == null && s.role is not ("pair" or "conga") && s.blind <= world.t && s.dose <= 0.2 && Up(c)
                && !CarHit.Reeling(world, c.id) && world.rising?[c.id] == null;
        }

        static void Squeezes(World world, List<Civilian> all, Rng rng)
        {
            var (h, p) = (world.horde, world.horde.protest);
            if (p.phase != "march" || h.wave < 2 || world.mission.ended) return;
            if (p.squashAt == 0) p.squashAt = world.t + 8;
            if (world.t < p.squashAt || all.Exists(c => c.suit.act is "squeeze" or "press")) return;
            p.squashAt = world.t + 1;
            // (Another officer's turn, when there are two.)
            var first = (int)Math.Floor(rng.Next() * world.officers.Count);
            for (var i = 0; i < world.officers.Count; i++)
            {
                var n = (first + i) % world.officers.Count;
                var o = world.officers[n];
                if (o.ai != null || !o.alive || o.away == true || o.seated == true || o.gear?.Count != GEAR.Length || ThiefOf(world, o) != null) continue;
                var near = all.FindAll(c => Idle(world, c) && SharedMath.Dist2d(c.pos, o.pos) < 14 && Nav.Walkable(world.level, c.pos, o.pos));
                if (near.Count < 2) continue;
                near.Sort((x, y) => SharedMath.Dist2d(x.pos, o.pos).CompareTo(SharedMath.Dist2d(y.pos, o.pos)));
                var a = near[0];
                // The one who is the most on the other side.
                Civilian b = null;
                var most = double.PositiveInfinity;
                foreach (var c in near)
                {
                    if (c == a) continue;
                    double dot = (c.pos.x - o.pos.x) * (a.pos.x - o.pos.x) + (c.pos.z - o.pos.z) * (a.pos.z - o.pos.z);
                    dot /= Math.Max(0.1, SharedMath.Dist2d(c.pos, o.pos) * SharedMath.Dist2d(a.pos, o.pos));
                    if (dot < most) (most, b) = (dot, c);
                }
                // Room on both sides, or it is not a sandwich.
                var turn = V8.Atan2(a.pos.x - o.pos.x, a.pos.z - o.pos.z);
                foreach (var off in new[] { 0, 0.6, -0.6, 1.2, -1.2, Math.PI / 2 })
                {
                    double x = V8.Sin(turn + off) * (FLANK + 0.5), z = V8.Cos(turn + off) * (FLANK + 0.5);
                    if (!Nav.Walkable(world.level, o.pos, new XZ { x = o.pos.x + x, z = o.pos.z + z }) || !Nav.Walkable(world.level, o.pos, new XZ { x = o.pos.x - x, z = o.pos.z - z })) continue;
                    p.squashWay = turn + off;
                    Sign(world, a);
                    Sign(world, b);
                    foreach (var (c, mate) in new[] { (a, b), (b, a) }) (c.suit.act, c.suit.at, c.suit.prey, c.suit.mate) = ("squeeze", world.t, n, mate.id);
                    a.suit.spin = 1;
                    b.suit.spin = -1;
                    return;
                }
            }
        }

        static Civilian MateOf(World world, Civilian c)
        {
            var m = world.civilians.Find(q => q.id == c.suit.mate);
            return m?.suit != null && m.suit.mate == c.id && Up(m) && m.suit.act == c.suit.act ? m : null;
        }
        static void Unpair(World world, Civilian c, string act = "walk") => (c.suit.act, c.suit.at, c.suit.prey, c.suit.mate, c.suit.to) = (act, world.t, -1, null, null);

        static void Squeeze(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            var p = world.horde.protest;
            var o = world.officers[(int)s.prey];
            var m = MateOf(world, c);
            if (m == null || since > 12 || s.blind > world.t + 1.5 || !o.alive || o.away == true || o.seated == true)
            {
                // (Nobody sandwiches alone.)
                if (m != null) Unpair(world, m);
                Unpair(world, c);
                p.squashAt = world.t + 3;
                return;
            }
            double wx = V8.Sin(p.squashWay) * s.spin, wz = V8.Cos(p.squashWay) * s.spin;
            double tx = o.pos.x + wx * FLANK - c.pos.x, tz = o.pos.z + wz * FLANK - c.pos.z, l = V8.Hypot(tx, tz);
            double ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, d = Math.Max(0.1, V8.Hypot(ox, oz));
            bool There(Civilian q)
            {
                double x = o.pos.x + V8.Sin(p.squashWay) * q.suit.spin * FLANK - q.pos.x, z = o.pos.z + V8.Cos(p.squashWay) * q.suit.spin * FLANK - q.pos.z;
                return V8.Hypot(x, z) < 1.3;
            }
            if (There(c) && There(m))
            {
                foreach (var q in new[] { c, m })
                {
                    (q.suit.act, q.suit.at) = ("press", world.t);
                    Tells.CivilianTell(world, q.id, "swing", WIND);
                }
                Says(world, c, SQUASH_LINES, rng, 0);
                return;
            }
            var (vx, vz) = (0.0, 0.0);
            if (l > 0.25)
            {
                (vx, vz) = (tx / l, tz / l);
                // Round the officer to the far side, not through them.
                if (d < 2 && vx * ox + vz * oz > 0) (vx, vz) = (vx - oz / d * 1.3, vz + ox / d * 1.3);
                var v = Math.Min(4.4, l * 4) / Math.Max(1, V8.Hypot(vx, vz));
                (vx, vz) = (vx * v, vz * v);
            }
            Go(world, c, vx, vz);
            Mobs.Show(c, HandsIn(world, c, Arms(SkeletonRules.POSES["idle"], -0.9, 1.2, -0.9, 1.2)), V8.Atan2(ox, oz), V8.Hypot(vx, vz), 9);
        }

        static void Press(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            var o = world.officers[(int)s.prey];
            var m = MateOf(world, c);
            if (m == null)
            {
                Unpair(world, c);
                return;
            }
            double x = V8.Sin(world.horde.protest.squashWay) * -s.spin, z = V8.Cos(world.horde.protest.squashWay) * -s.spin;
            if (since < WIND)
            {
                // Arms wide and a step back: now is the time to go.
                var ready = Arms(SkeletonRules.POSES["shoved"], 0.3, 1.5, 0.3, 1.5);
                ready[2] = -0.18;
                Go(world, c, -x * 0.5, -z * 0.5);
                Mobs.Show(c, ready, V8.Atan2(x, z), 0.5, 10);
                return;
            }
            Go(world, c, x * 4.8, z * 4.8);
            Mobs.Show(c, Arms(SkeletonRules.POSES["run"], -0.5, 1.5, -0.5, 1.5), V8.Atan2(x, z), 4.8, 12);
            var apart = SharedMath.Dist2d(c.pos, m.pos);
            var caught = o.alive && o.away != true && SharedMath.Dist2d(o.pos, c.pos) < SQUASH && SharedMath.Dist2d(o.pos, m.pos) < SQUASH;
            if (!caught && apart > 1 && since < WIND + 1.1) return;
            world.horde.protest.squashAt = world.t + 20;
            Happens(world, c, "squash");
            if (caught)
            {
                // Out of the middle, to whichever side they were going.
                var side = o.vel.x * z - o.vel.z * x >= 0 ? 1 : -1;
                var hurt = Wears(o, "riotArmor") ? 9 : 14;
                (o.vel.x, o.vel.z) = (z * side * 6.5, -x * side * 6.5);
                o.hp = Math.Max(20, o.hp - hurt);
                double oi = world.officers.IndexOf(o);
                world.events.Add(new SimEvent { t = world.t, type = "officerHit", hp = o.hp, by = "fist", at = new XZ { x = c.pos.x, z = c.pos.z }, oi = oi > 0 ? oi : (double?)null });
                // (Up and out, not just down.)
                Bodies.DropPerson(world, "officer:" + Js.Str(oi), "fall", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = z * side * 4.2, y = 2.6, z = -x * side * 4.2 }, at = RagdollBody.P.pelvis } });
                OfficerDown.OfficerFalls(world, o, new Vec3 { x = o.pos.x - z * side, y = o.pos.y, z = o.pos.z + x * side }, 1.8);
                Says(world, m, CHEER_LINES, rng, 0);
                foreach (var (q, way) in new[] { (c, -1), (m, 1) })
                {
                    Unpair(world, q, "spent");
                    q.suit.bumped = world.t;
                    CarHit.Reel(world, q.id, new XZ { x = x * way, z = z * way }, 2);
                }
                return;
            }
            // Belly to belly with nothing in between. Both of them go over, and both their fans are anybody's.
            Says(world, c, MISSED_LINES, rng, 0);
            foreach (var (q, way) in new[] { (c, -1), (m, 1) })
            {
                Unpair(world, q);
                q.suit.bumped = world.t;
                if (apart < 1.6) Topple(world, q, new XZ { x = x * way, z = z * way }, 2.2, 0);
            }
        }
    }
}
