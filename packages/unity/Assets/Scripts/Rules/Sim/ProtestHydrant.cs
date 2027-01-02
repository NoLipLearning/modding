// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class ProtestState
    {
        /// <summary>When somebody is going to run into the hydrant on the corner, and when each officer last went over in the water.</summary>
        public double gushAt;
        public List<double> washed;
    }

    public sealed partial class Suit
    {
        /// <summary>Which way the water has them (1 long), while it has them.</summary>
        public XZ glide;
    }

    /// <summary>
    /// The hydrant on the corner (#710): one of them bounces into it, goes up on the water, and the road is a slide for a good minute. Whoever is in a balloon goes
    /// down it on their back. It washes the pepper off their windows as well, and an officer who runs in it is not better off than they are.
    /// </summary>
    public static partial class Protest
    {
        static readonly string[] GUSH_LINES = { "My brakes! I don't have brakes!", "I can't stop!", "Is that a hydrant?" };
        static readonly string[] SLIDE_LINES = { "Wheee!", "I'm in a slide! I'm in a slide!", "It's in my shoes!", "Again! Do it again!", "I can see! I can see again!" };

        static Kerbside Hydrant(World world) =>
            MessRules.Kerbsides(world.level).Find(k => k.kind == "hydrant" && V8.Hypot(k.x - CENTER.x, k.z - CENTER.z) < FENCE);

        /// <summary>The wet road, while the water is on; null when it is not.</summary>
        static Keep Flood(World world, out Knocked from)
        {
            from = world.mess?.knocked.Find(k => k.kind == "hydrant" && V8.Hypot(k.x - CENTER.x, k.z - CENTER.z) < FENCE);
            return from == null || world.t > from.at + MessRules.MESS.spouts ? null : MessRules.Patch(world, from);
        }

        static void Hydrants(World world, List<Civilian> all, Rng rng)
        {
            var (h, p) = (world.horde, world.horde.protest);
            if (p.phase == "march" && h.wave >= 2 && !world.mission.ended && all.Count >= 5)
            {
                if (p.gushAt == 0) p.gushAt = world.t + 14;
                if (world.t >= p.gushAt && !all.Exists(c => c.suit.act == "gush") && Hydrant(world) is { } it && MessRules.Down(world, it) != true)
                {
                    p.gushAt = world.t + 2;
                    Civilian who = null;
                    var best = 16.0;
                    foreach (var c in all)
                    {
                        var d = V8.Hypot(c.pos.x - it.x, c.pos.z - it.z);
                        if (d < 3 || d > best || !Idle(world, c) || !Nav.Walkable(world.level, c.pos, new XZ { x = it.x, z = it.z })) continue;
                        (best, who) = (d, c);
                    }
                    if (who != null)
                    {
                        (who.suit.act, who.suit.at) = ("gush", world.t);
                        Sign(world, who);
                        Says(world, who, GUSH_LINES, rng, 0);
                    }
                }
            }
            foreach (var c in all) if (c.suit.glide != null) Slides(world, c);
            if (Flood(world, out var from) is not { } wet) return;
            // Out from the kerb and down the road, away from where it comes up.
            foreach (var c in all)
            {
                var s = c.suit;
                if (!Up(c) || c.state == "down" || V8.Hypot(c.pos.x - wet.x, c.pos.z - wet.z) > wet.r) continue;
                if (s.wet > 0 || s.blind > world.t && s.sick <= 0)
                {
                    // A free car wash.
                    (s.wet, s.blind) = (0, -1);
                    Happens(world, c, "wash");
                }
                if (world.t < s.slid + 9 || s.act is not ("walk" or "charge" or "spent" or "leave" or "thief" or "sneak" or "squeeze") || rng.Next() > Types.DT * 1.4) continue;
                s.slid = world.t;
                Glide(world, c, from, rng.Range(4.6, 6.4));
                Says(world, c, SLIDE_LINES, rng, 4);
            }
            for (var i = 0; i < world.officers.Count; i++)
            {
                var o = world.officers[i];
                if (o.ai != null || !o.alive || o.seated == true || o.away == true || V8.Hypot(o.pos.x - wet.x, o.pos.z - wet.z) > wet.r) continue;
                // Walking is all right.
                if (V8.Hypot(o.vel.x, o.vel.z) < SPRINTS || p.washed != null && i < p.washed.Count && world.t < p.washed[i] + 7) continue;
                var times = new List<double>(p.washed ?? new List<double>());
                while (times.Count <= i) times.Add(-99);
                times[i] = world.t;
                p.washed = times;
                var v = V8.Hypot(o.vel.x, o.vel.z);
                Bodies.DropPerson(world, "officer:" + Js.Str(i), "fall", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = o.vel.x / v * 4.5, y = 2, z = o.vel.z / v * 4.5 }, at = RagdollBody.P.pelvis } });
                OfficerDown.OfficerFalls(world, o, null, 1.3);
            }
        }
        const double SPRINTS = 3.6;

        /// <summary>Feet up, and down the road on the fan.</summary>
        static void Glide(World world, Civilian c, Knocked from, double speed)
        {
            double x = c.pos.x - from.x + V8.Sin(from.yaw) * 4, z = c.pos.z - from.z + V8.Cos(from.yaw) * 4, l = Math.Max(0.1, V8.Hypot(x, z));
            var dir = new XZ { x = x / l, z = z / l };
            Happens(world, c, "glide");
            c.suit.glide = dir;
            Topple(world, c, dir, 1, 0);
            Bodies.DropPerson(world, c.id, "takedown", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = dir.x * speed, y = 1.5, z = dir.z * speed }, at = RagdollBody.P.pelvis }, up = HandsOn.HANDS.@out });
        }

        const double SLIDES = 2.2;
        /// <summary>Vinyl on a wet road: nothing holds them, and it takes a while to run out.</summary>
        static void Slides(World world, Civilian c)
        {
            var s = c.suit;
            var left = 1 - (world.t - s.slid) / SLIDES;
            var b = world.bodies?[c.id]?.rd;
            if (left <= 0 || b == null && left < 0.9 || !Nav.Walkable(world.level, c.pos, new XZ { x = c.pos.x + s.glide.x * 1.2, z = c.pos.z + s.glide.z * 1.2 }))
            {
                s.glide = null;
                return;
            }
            if (b == null) return;
            var far = 3.6 * left * Types.DT;
            for (var i = 0; i < b.pos.Length; i += 3)
            {
                b.pos[i] += s.glide.x * far;
                b.prev[i] += s.glide.x * far;
                b.pos[i + 2] += s.glide.z * far;
                b.prev[i + 2] += s.glide.z * far;
            }
            (b.sleeping, b.calmTime) = (false, 0);
        }

        /// <summary>Running, arms round and round, straight for it.</summary>
        static void Gush(World world, Civilian c, double since, Rng rng)
        {
            var it = Hydrant(world);
            if (it == null || MessRules.Down(world, it) == true || since > 9 || c.suit.blind > world.t + 2)
            {
                Unpair(world, c);
                return;
            }
            double x = it.x - c.pos.x, z = it.z - c.pos.z, d = Math.Max(0.01, V8.Hypot(x, z));
            if (d < 1)
            {
                MessRules.Knock(world, it, new XZ { x = x / d * 6, z = z / d * 6 }, false);
                Happens(world, c, "gush");
                Unpair(world, c);
                c.suit.slid = world.t;
                // Sat on it for a moment: straight up, and over into the road.
                var way = new XZ { x = V8.Sin(it.yaw), z = V8.Cos(it.yaw) };
                Topple(world, c, way, 1, 0);
                Bodies.DropPerson(world, c.id, "takedown", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = way.x * 3.4, y = 7.5, z = way.z * 3.4 }, at = RagdollBody.P.pelvis }, up = HandsOn.HANDS.@out });
                Radio(world, "Dispatch: water department wants to know who did the hydrant. I said a balloon.");
                return;
            }
            Go(world, c, x / d * 4.6, z / d * 4.6);
            var t = world.t * 14;
            Mobs.Show(c, Arms(SkeletonRules.POSES["run"], -1.6 + V8.Sin(t) * 0.9, 1.2, -1.6 - V8.Sin(t) * 0.9, 1.2), V8.Atan2(x, z), 4.6, 12);
        }
    }
}
