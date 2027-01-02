// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class Suit
    {
        /// <summary>The officer they creep up on, and the one whose can they have (by number, -1: nobody's).</summary>
        public double prey = -1;
        public double loot = -1;
        public double squirtAt;
    }
    public sealed partial class ProtestState
    {
        /// <summary>When the next one fancies somebody's can.</summary>
        public double stealAt;
    }

    /// <summary>
    /// They come after you (Eric, Jan 2, #710: "make the riots more fun and lively"). One of them creeps up from behind, takes the can out of
    /// your hand and runs off with it, spraying their own friends. Run into them and it goes off in their own suit. One at a time.
    /// </summary>
    public static partial class Protest
    {
        const double SNATCH = 1.5, CAUGHT = 1.55, KEEPS = 14;
        static readonly string[] THIEF_LINES = { "Yoink!", "I got it! What do I do with it?", "I'm the police now!", "He dropped this!", "Look what I've got!" };
        static readonly string[] OOPS_LINES = { "Sorry, Dave!", "Which end is it?", "I thought you were a cop!", "It's got a kick!" };

        /// <summary>Somebody in the crowd has this officer's can.</summary>
        public static Civilian ThiefOf(World world, Officer o)
        {
            if (!On(world)) return null;
            double n = world.officers.IndexOf(o);
            foreach (var c in world.civilians) if (c.suit != null && c.suit.loot == n) return c;
            return null;
        }

        static void Thieves(World world, List<Civilian> all)
        {
            var (h, p) = (world.horde, world.horde.protest);
            if (p.phase != "march" || h.wave < 2 || h.toSpawn > 0 || world.mission.ended) return;
            if (p.stealAt == 0) p.stealAt = world.t + 5;
            if (world.t < p.stealAt || all.Exists(c => c.suit.act is "sneak" or "thief")) return;
            p.stealAt = world.t + 1;
            Civilian who = null;
            var (best, prey) = (11.0, -1);
            for (var i = 0; i < world.officers.Count; i++)
            {
                var o = world.officers[i];
                if (o.ai != null || !o.alive || o.away == true || o.seated == true || o.weapon != 3 || o.gear?.Count != GEAR.Length) continue;
                foreach (var c in all)
                {
                    var s = c.suit;
                    if (s.act != "walk" || s.size > 1 || s.coming || s.bare || s.hurt || s.behind != null || s.role is "pair" or "conga" || s.blind > world.t || s.dose > 0.2 || !Up(c)) continue;
                    double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, d = V8.Hypot(x, z);
                    // (From behind or the side: nobody in front of a can thinks of this.)
                    if (d < 2.5 || d > best || -(x * V8.Sin(o.yaw) + z * V8.Cos(o.yaw)) > d * 0.5 || !Nav.Walkable(world.level, c.pos, o.pos)) continue;
                    (best, who, prey) = (d, c, i);
                }
            }
            if (who != null) (who.suit.act, who.suit.at, who.suit.prey) = ("sneak", world.t, prey);
        }

        /// <summary>On tiptoe, as far as that goes in a balloon.</summary>
        static void Sneak(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            var o = world.officers[(int)s.prey];
            double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = Math.Max(0.01, V8.Hypot(x, z));
            if (since > 9 || s.blind > world.t || !o.alive || o.away == true || o.weapon != 3)
            {
                (s.act, s.at, s.prey, world.horde.protest.stealAt) = ("walk", world.t, -1, world.t + 8);
                return;
            }
            if (d < SNATCH)
            {
                Sign(world, c);
                (s.act, s.at, s.loot, s.to, s.squirtAt) = ("thief", world.t, s.prey, null, world.t + 1.3);
                // Pulled round by it: that is their head start.
                (o.vel.x, o.vel.z) = (o.vel.x * 0.2 - x / d * 1.6, o.vel.z * 0.2 - z / d * 1.6);
                Fists.OfficerFistsOf(o).reel = 0.35;
                o.weapon = 0;
                Happens(world, c, "snatch");
                Says(world, c, THIEF_LINES, rng, 0);
                return;
            }
            Go(world, c, x / d * 2.9, z / d * 2.9);
            var p = Arms(SkeletonRules.POSES["idle"], -1.3, 0.5, -1.3, 0.5, -1.1);
            p[2] = 0.18;
            Mobs.Show(c, p, V8.Atan2(x, z), 2.9, 9);
        }

        static void Thief(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            var owner = world.officers[(int)s.loot];
            Officer by = null;
            var near = double.PositiveInfinity;
            foreach (var q in world.officers)
                if (q.alive && q.away != true && SharedMath.Dist2d(q.pos, c.pos) is var far && far < near) (near, by) = (far, q);
            if (by != null && near < CAUGHT && since > 1.4)
            {
                // Both of them pull on it, and it goes off. In there.
                s.by = world.officers.IndexOf(by);
                GiveBack(world, c, TANK);
                Happens(world, c, "fan");
                Fill(world, c, rng);
                return;
            }
            if (since > KEEPS || !owner.alive)
            {
                // Over their own feet, sooner or later.
                GiveBack(world, c, TANK / 2);
                Radio(world, "Dispatch: there's a spare can in the van. Hang on to that one.");
                (s.act, s.at) = ("walk", world.t);
                Topple(world, c, Ahead(c), 1.7, 0);
                return;
            }
            // Away from whoever is nearest, now and then another way.
            if (s.to == null || world.t >= s.until || V8.Hypot(s.to.x - c.pos.x, s.to.z - c.pos.z) < 0.7)
            {
                var most = double.NegativeInfinity;
                s.to = null;
                for (var i = 0; i < 8; i++)
                {
                    double a = rng.Range(0, Math.PI * 2), r = rng.Range(4, FENCE - 3);
                    var q = new XZ { x = CENTER.x + V8.Sin(a) * r, z = CENTER.z + V8.Cos(a) * r };
                    if (!Nav.Walkable(world.level, c.pos, q)) continue;
                    var free = by == null ? 0 : V8.Hypot(q.x - by.pos.x, q.z - by.pos.z) + rng.Range(0, 4);
                    // (Not past the one they run from.)
                    if (by != null && (q.x - c.pos.x) * (by.pos.x - c.pos.x) + (q.z - c.pos.z) * (by.pos.z - c.pos.z) > 0) free -= 12;
                    if (free > most) (most, s.to) = (free, q);
                }
                s.until = world.t + rng.Range(1.6, 3);
            }
            if (world.t >= s.squirtAt && near > 2.5)
            {
                s.squirtAt = world.t + rng.Range(1.1, 1.9);
                Squirt(world, c, rng);
            }
            var (vx, vz) = (0.0, 0.0);
            if (s.to != null)
            {
                double x = s.to.x - c.pos.x, z = s.to.z - c.pos.z, l = Math.Max(0.05, V8.Hypot(x, z));
                var way = Round(world, c, x / l, z / l);
                // (Off like a shot, and then it is still a balloon.)
                var v = since < 1.6 ? 5.4 : 3.6;
                (vx, vz) = (way.x * v, way.z * v);
            }
            Go(world, c, vx, vz);
            // The can held high, well out to the side (over their head the suit hides it), and down when it goes off.
            var aims = since > 1.35 && s.squirtAt - world.t > 0.8;
            var p = Arms(SkeletonRules.POSES["run"], -0.9 + V8.Sin(world.t * 11) * 0.3, 1.1, aims ? -1.4 : -0.3, aims ? 0.5 : 2.1, -0.1);
            p[2] = 0.1;
            Mobs.Show(c, p, vx == 0 && vz == 0 ? c.yaw : V8.Atan2(vx, vz), vx == 0 && vz == 0 ? 0 : 3.5, 12);
        }

        /// <summary>One burst of it ahead of them. It gets their own people.</summary>
        static void Squirt(World world, Civilian c, Rng rng)
        {
            var f = Ahead(c);
            Happens(world, c, "squirt");
            // (Now and then they slip in it themselves.)
            if (rng.Next() < 0.35) Spill(world, c.pos.x + f.x * 2.4, c.pos.z + f.z * 2.4, 0.18);
            foreach (var o in world.civilians)
            {
                if (o == c || !Sprayable(o) || !Up(o)) continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = V8.Hypot(x, z);
                if (d > FRONT || d < 0.01 || x * f.x + z * f.z < d * 0.82 || !Nav.Walkable(world.level, c.pos, o.pos)) continue;
                var g = Ahead(o);
                var su = o.suit;
                if (x * g.x + z * g.z > d * 0.3 && !Covered(world, o))
                {
                    su.dose += 0.5;
                    Itches(su, 9);
                    Happens(world, o, "fan");
                    if (su.dose >= 1 - 1e-9)
                    {
                        su.by = -1;
                        Fill(world, o, rng);
                    }
                    else Says(world, o, IN_LINES, rng, 5);
                }
                else
                {
                    Happens(world, o, "drip");
                    (su.blind, su.wet) = (world.t + 4.5, Math.Max(su.wet, 0.15));
                }
                Says(world, c, OOPS_LINES, rng, 3);
                return;
            }
        }

        /// <summary>The can is in the officer's hand again.</summary>
        static void GiveBack(World world, Civilian c, double left)
        {
            var o = world.officers[(int)c.suit.loot];
            (c.suit.loot, c.suit.prey) = (-1, -1);
            world.horde.protest.stealAt = world.t + 18;
            o.pepper = Math.Max(o.pepper, left);
            if (o.alive && o.away != true && o.seated != true) o.weapon = 3;
            Happens(world, c, "giveback");
        }
    }
}
