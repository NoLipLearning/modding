// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The big finish (#710): a full parade balloon does not just fly off. It swells to three times a man, breaks loose, and bounces up and down the road through
    /// everybody, officers too, with somebody in it who is not steering. Then the air goes, and it pops over their heads.
    /// </summary>
    public static partial class Protest
    {
        static readonly string[] LOOSE_LINES = { "I'm not steering this!", "MOVE! I can't see my feet!", "Somebody grab a rope!", "Sorry! Sorry! SORRY!", "Which way is up?!" };
        static readonly string[] RUN_LINES = { "IT'S LOOSE!", "RUN! It's the parade!", "Who let go?!" };
        /// <summary>How long it bounces (s), one bounce, how big it gets and how high it goes.</summary>
        const double LOOSE = 9.9, HOP = 1.1, HUGE = 3, UPS = 2.3;

        /// <summary>Nobody got to its fan in time: then the rope goes by itself, while there are still enough of them to bowl over.</summary>
        static void Snaps(World world, List<Civilian> all)
        {
            var (h, p) = (world.horde, world.horde.protest);
            if (p.phase != "march" || world.mission.ended || p.broke < 0 && p.done < Size(h.wave) * 0.3 && world.t < p.partAt + 45) return;
            foreach (var c in all)
            {
                var s = c.suit;
                if (s.size <= 1 || s.end == "loose" || s.act is not ("walk" or "charge" or "spent") || s.coming || c.state == "down" || V8.Hypot(c.pos.x - CENTER.x, c.pos.z - CENTER.z) > 14) continue;
                Counts(world, s);
                Happens(world, c, "loose");
                (s.act, s.at, s.end, s.v, s.spin, s.behind, s.fit, s.tipAt) = ("loose", world.t, "loose", new Vec3(), 0, null, -1, -1);
                (c.state, c.t, c.stride) = ("down", 0, null);
            }
        }

        static void Loose(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            if (since < Types.DT * 1.5)
            {
                Radio(world, "Dispatch: the parade balloon is loose. I say again, loose. Heads down.");
                var near = Nearest(world, c, 12, o => o.suit.act == "walk");
                if (near != null) Says(world, near, RUN_LINES, rng, 0);
            }
            s.size = 2 + (HUGE - 2) * SharedMath.Clamp(since / 1.1, 0, 1);
            s.haze = Math.Max(0.25, s.haze - Types.DT * 0.15);
            double u = since % HOP / HOP, now = Math.Floor(since / HOP), was = Math.Floor((since - Types.DT) / HOP);
            if (now != was || s.v == null || s.v.x == 0 && s.v.z == 0)
            {
                // Down, and off again: at the most of them, and every third time at somebody in a uniform.
                var way = Lane(world, c);
                if (now % 3 == 1)
                {
                    var o = Horde.NearestOfficer(world, c.pos);
                    double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = V8.Hypot(x, z);
                    if (o.alive && o.away != true && d > 1 && d < 16) way = new XZ { x = x / d, z = z / d };
                }
                s.v = new Vec3 { x = way.x * 6, y = 0, z = way.z * 6 };
                if (now > 0) Happens(world, c, "thud");
                Says(world, c, LOOSE_LINES, rng, 2.4);
            }
            var to = new Vec3 { x = c.pos.x + s.v.x * Types.DT, y = 0, z = c.pos.z + s.v.z * Types.DT };
            Go(world, c, s.v.x, s.v.z);
            double hx = c.pos.x - to.x, hz = c.pos.z - to.z, hit = V8.Hypot(hx, hz);
            if (hit > 0.02)
            {
                var into = (s.v.x * hx + s.v.z * hz) / hit;
                if (into < 0) (s.v.x, s.v.z) = (s.v.x - hx / hit * into * 1.9, s.v.z - hz / hit * into * 1.9);
            }
            // Flat where it comes down, long where it goes up.
            s.air = 1.45 + (u < 0.12 || u > 0.9 ? 0.25 : 0) + V8.Sin(world.t * 11) * 0.04;
            c.yaw = V8.Atan2(s.v.x, s.v.z);
            Rolled(c, 6 / HUGE, 9);
            // (Head down it needs more room: the animal would go through the road.)
            var up = UPS * 4 * u * (1 - u);
            c.pos.y += up + s.size * 0.42 * (1 - V8.Cos(s.spin)) / 2;
            if (up < 1.5) Flattens(world, c, rng);
            if (since < LOOSE) return;
            // Out of the fan with it: up once more, and then it pops.
            (s.act, s.at, s.end) = ("fly", world.t, "fly");
            s.v = new Vec3 { x = s.v.x * 0.3, y = 6, z = s.v.z * 0.3 };
            Happens(world, c, "fly");
        }

        static void Flattens(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            var r = 0.62 * s.size;
            foreach (var o in world.civilians)
            {
                if (o == c || o.suit == null || !Up(o) || o.suit.act is "fill" or "shed" or "out" || world.t < o.suit.flung + 2.5) continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = Math.Max(0.05, V8.Hypot(x, z));
                if (d > r + 0.3) continue;
                o.suit.flung = world.t;
                // Half the way it goes, half out from under it. Up, above all.
                var way = new XZ { x = x / d * 0.5 + s.v.x / 12, z = z / d * 0.5 + s.v.z / 12 };
                Topple(world, o, way, 1, 0);
                Bodies.DropPerson(world, o.id, "takedown", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = way.x * 5, y = rng.Range(4, 6), z = way.z * 5 }, at = RagdollBody.P.pelvis }, up = HandsOn.HANDS.@out });
                Happens(world, o, "flung");
            }
            if (world.t < s.bumped + 2.4) return;
            for (var i = 0; i < world.officers.Count; i++)
            {
                var o = world.officers[i];
                if (!o.alive || o.away == true || o.seated == true) continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = Math.Max(0.05, V8.Hypot(x, z));
                if (d > r) continue;
                s.bumped = world.t;
                var way = new XZ { x = x / d * 0.6 + s.v.x / 14, z = z / d * 0.6 + s.v.z / 14 };
                Bodies.DropPerson(world, "officer:" + Js.Str(i), "fall", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = way.x * 4.6, y = 3, z = way.z * 4.6 }, at = RagdollBody.P.pelvis } });
                OfficerDown.OfficerFalls(world, o, c.pos, 1.6);
                Happens(world, c, "boing");
            }
        }
    }
    public sealed partial class Suit
    {
        /// <summary>When the big one last ran them over.</summary>
        public double flung = -9;
    }
}
