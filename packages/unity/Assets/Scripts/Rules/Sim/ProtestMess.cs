// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>Something slippery on the road. Never changed once it lies there: a bigger one takes its place.</summary>
    public sealed partial class Slick : ICopy
    {
        public object Copy() => MemberwiseClone();
        public double x;
        public double z;
        public double r;
        public double at;
    }

    public sealed partial class Suit
    {
        /// <summary>How long it still itches in there (s), since when they are in a coughing fit (-1: they are not), and when the next one comes.</summary>
        public double itch;
        public double fit = -1;
        public double nextFit;
        /// <summary>When what came up goes out through the fan (-1: it stays in).</summary>
        public double hurlAt = -1;
        /// <summary>When somebody falls against them (-1: nobody does), which way, and the how-manieth of the row they are.</summary>
        public double tipAt = -1;
        public XZ tip;
        public double tips;
        /// <summary>When they last slipped.</summary>
        public double slid = -9;
        /// <summary>It is running down the outside as well: lunch, and not theirs.</summary>
        public double splashed = -9;
    }

    public sealed partial class ProtestState { public List<Slick> slicks; }

    /// <summary>
    /// What a can of pepper does to a march in balloons: coughing fits, lunch out of the back of the suit, puddles to slip on, rows that
    /// go over like dominoes, and two more ways for a suit to end.
    /// </summary>
    public static partial class Protest
    {
        /// <summary>A coughing fit: how long, and when each bark comes (the same times as in the recordings, tools/make-sick-sounds.py). The last two come from the shoes.</summary>
        public const double FIT = 2.5;
        static readonly double[] BARKS = { 0, 0.25, 0.48, 0.68, 0.87, 1.03, 1.27, 1.63 };
        const int FITS = 6, SLICKS = 24;
        /// <summary>As long as the puddles are drawn (Flecks.Lies), less the end of it.</summary>
        const double DRY = 14, TIGHT = 4.2, ROLLS = 3.6;

        static readonly string[] COUGH_LINES = { "I can't... breathe my own...", "It's recycling! It's recycling my air!", "Get it off my fan! It's blowing it back!", "Water! Somebody! Water!" };
        static readonly string[] HIT_LINES = { "Was that warm? Why's it warm?", "Oh, that's not pepper.", "He got me! He got me with his lunch!", "I can feel it on the vinyl." };
        static readonly string[] TIGHT_LINES = { "It's shrinking! It's shrinking!", "My arms! Where are my arms?", "I'm vacuum packed!" };
        static readonly string[] BALL_LINES = { "I can't stop! I have no feet!", "Move! Move! MOVE!", "Which way is up?" };

        /// <summary>0..1: how hard a cough shakes them, `since` the fit began.</summary>
        public static double Bark(double since)
        {
            double k = 0;
            for (var i = 0; i < BARKS.Length; i++)
                if (since >= BARKS[i]) k = Math.Max(k, (i < 6 ? 0.55 + i * 0.05 : 1) * V8.Exp(-(since - BARKS[i]) * 8));
            return k;
        }

        static void Itches(Suit s, double secs) => s.itch = Math.Max(s.itch, secs);

        /// <summary>The coughing. True: that is all they do this tick.</summary>
        static bool Coughs(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            if (s.itch > 0) s.itch -= Types.DT;
            if (s.fit < 0)
            {
                if (s.itch <= 0 || world.t < s.nextFit || s.sick > 0 && s.sick < 0.35 || s.way == "roll" && s.act == "leave") return false;
                var n = 0;
                foreach (var o in world.civilians) if (o.suit != null && o.suit.fit >= 0) n++;
                if (n >= FITS) { s.nextFit = world.t + rng.Range(0.3, 1); return false; }
                s.fit = world.t;
                // The thicker it is in there, the sooner the next one.
                s.nextFit = world.t + FIT + rng.Range(0.6, 2.6) * (1.2 - Math.Min(1, s.haze));
                Happens(world, c, "coughfit");
                // Hearing it is enough to start.
                foreach (var o in world.civilians)
                    if (o != c && o.suit != null && Up(o) && !o.suit.bare && SharedMath.Dist2d(o.pos, c.pos) < 2.4 && o.suit.itch <= 0 && rng.Next() < 0.3)
                        (o.suit.itch, o.suit.nextFit) = (3, world.t + rng.Range(0.5, 1.5));
                if (rng.Next() < 0.5) Says(world, c, COUGH_LINES, rng, 9);
            }
            var since = world.t - s.fit;
            if (since >= FIT)
            {
                s.fit = -1;
                // Some cough so hard that it is not only air. Others cough themselves off their feet.
                if (s.haze > 0.1 && rng.Next() < 0.14) Queasy(world, c, 0.1);
                else if (rng.Next() < 0.22) Topple(world, c, Ahead(c), 1.8, 0);
                return c.state == "down";
            }
            if (s.act == "charge") (s.act, s.at) = ("spent", world.t);
            s.behind = null;
            var bark = Bark(since);
            var f = Ahead(c);
            // Each bark is a step they did not mean to take, and not straight ahead.
            var v = bark * (since > 1.2 ? 1.5 : 0.7);
            var side = V8.Sin(s.fit * 5 + s.beat) * 0.6;
            Steps(world, c, (f.x + f.z * side) * v, (f.z - f.x * side) * v);
            // Doubled over. One fist at the mouth it cannot reach, the other on a knee; between the barks they nearly get up.
            var p = Arms(SkeletonRules.POSES["idle"], -1.35 - bark * 0.35, 0.8, -0.5 - bark * 0.5, 0.9, -1.15);
            p[0] -= 0.05 + bark * 0.07;
            p[2] = 0.42 + bark * 0.62;
            p[3] = side * 0.25;
            (p[12], p[13], p[14], p[15]) = (-0.35, 0.6, -0.1, 0.35);
            Mobs.Show(c, HandsIn(world, c, p), c.yaw + side * bark * 0.1, 0, 20);
            return true;
        }

        /// <summary>A step nobody meant to take, and never into the bodycam.</summary>
        static void Steps(World world, Civilian c, double vx, double vz)
        {
            var o = Horde.NearestOfficer(world, c.pos);
            double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = V8.Hypot(x, z);
            // (Too close already: back, or whoever stands behind them has vinyl for a picture.)
            if (d < Room(c) * 0.95) (vx, vz) = (-x / Math.Max(d, 0.05) * 1.8, -z / Math.Max(d, 0.05) * 1.8);
            else if (d < Room(c) + 0.35 && vx * x + vz * z > 0) return;
            Go(world, c, vx, vz);
        }

        // ---- Falling over, and into each other ----

        static OnFoot Foot(World world, Civilian c)
        {
            if (c.state == "gone" || c.state == "down" || !(c.pos.y - SharedTerrain.HeightAt(world.level, c.pos.x, c.pos.z) < 0.9)) return null;
            return new OnFoot { kind = "civ", i = world.civilians.IndexOf(c), id = c.id, pos = c.pos };
        }

        /// <summary>Over they go; whoever stands right there in that direction goes with them, a moment later. `nth`: of a row already falling.</summary>
        static void Topple(World world, Civilian c, XZ dir, double speed, double nth)
        {
            var p = Foot(world, c);
            if (p == null || !Up(c)) return;
            (c.suit.fit, c.suit.tipAt) = (-1, -1);
            HandsOn.KnockOver(world, p, dir, speed);
            if (nth > 0) Happens(world, c, "boing");
            if (nth >= 7) return;
            var most = 2;
            foreach (var o in world.civilians)
            {
                if (most == 0) break;
                if (o == c || !Topples(o)) continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = V8.Hypot(x, z);
                if (d > 1.45 * (c.suit.size + o.suit.size) / 2 || x * dir.x + z * dir.z < d * 0.55) continue;
                most--;
                (o.suit.tipAt, o.suit.tip, o.suit.tips) = (world.t + 0.2, new XZ { x = (dir.x + x / Math.Max(d, 0.05)) / 2, z = (dir.z + z / Math.Max(d, 0.05)) / 2 }, nth + 1);
            }
        }
        static bool Topples(Civilian c) => c.suit != null && Up(c) && c.suit.size <= 1 && c.suit.tipAt < 0 && c.suit.act is "walk" or "charge" or "spent" or "leave" or "thief";

        /// <summary>Somebody fell against them. True: down they go.</summary>
        static bool Tipped(World world, Civilian c)
        {
            var s = c.suit;
            if (s.tipAt < 0 || world.t < s.tipAt) return false;
            var ok = s.act is "walk" or "charge" or "spent" or "leave" or "thief";
            var tip = s.tip;
            s.tipAt = -1;
            if (!ok) return false;
            Topple(world, c, tip, 1.7, s.tips);
            return true;
        }

        // ---- Puddles ----

        /// <summary>What ran off somebody, or came out of them: it lies on the road now.</summary>
        public static void Spill(World world, double x, double z, double r)
        {
            var h = world.horde.protest;
            var list = new List<Slick>();
            var grown = false;
            foreach (var q in h.slicks ?? list)
            {
                if (world.t > q.at + DRY) continue;
                if (!grown && V8.Hypot(q.x - x, q.z - z) < q.r + 0.15)
                {
                    grown = true;
                    list.Add(new Slick { x = q.x + (x - q.x) * 0.15, z = q.z + (z - q.z) * 0.15, r = Math.Min(0.85, Math.Sqrt(q.r * q.r + r * r * 0.5)), at = world.t });
                }
                else list.Add(q);
            }
            if (!grown) list.Add(new Slick { x = x, z = z, r = r, at = world.t });
            if (list.Count > SLICKS) list.RemoveAt(0);
            h.slicks = list;
        }

        /// <summary>A foam shoe on a wet road. Walking they get across; running they don't. True: they are on their back.</summary>
        static bool Slips(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            var slicks = world.horde.protest.slicks;
            if (slicks == null || world.t < s.slid + 5 || s.size > 1) return false;
            var runs = s.act == "thief" || s.act == "charge" && world.t > s.at + 0.75 || s.act == "leave" && (s.bare || s.way == "waddle");
            if (!runs && !(s.act == "walk" && s.blind > world.t)) return false;
            foreach (var q in slicks)
            {
                if (world.t > q.at + DRY || V8.Hypot(c.pos.x - q.x, c.pos.z - q.z) > q.r) continue;
                s.slid = world.t;
                // One in three has better shoes.
                if (rng.Next() < 0.33) return false;
                var f = s.act == "charge" && s.to != null ? s.to : Ahead(c);
                Happens(world, c, "slip");
                // The feet go first, and the rest of them comes after.
                var v = s.act == "charge" ? 4.2 : s.bare ? 3.6 : 2.4;
                Topple(world, c, f, 1, 0);
                Bodies.DropPerson(world, c.id, "takedown", new Drop { thrown = new BlowThrown { vel = new Vec3 { x = f.x * v, y = 2.4, z = f.z * v }, at = RagdollBody.P.pelvis }, up = HandsOn.HANDS.@out });
                return true;
            }
            return false;
        }

        // ---- Lunch, where it goes ----

        /// <summary>What came up in front goes round with the air and leaves through the fan. Whoever stands behind has it.</summary>
        static void Hurls(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            if (s.hurlAt < 0 || world.t < s.hurlAt) return;
            s.hurlAt = -1;
            if (s.bare || c.state == "down") return;
            Happens(world, c, "hurl");
            var f = Ahead(c);
            Spill(world, c.pos.x - f.x * 1.5 * s.size, c.pos.z - f.z * 1.5 * s.size, 0.5);
            bool Gets(Vec3 p)
            {
                double x = p.x - c.pos.x, z = p.z - c.pos.z, d = V8.Hypot(x, z);
                return d < 2.3 * s.size && -(x * f.x + z * f.z) > d * 0.75;
            }
            foreach (var o in world.civilians)
                if (o != c && o.suit != null && !o.suit.bare && Up(o) && Gets(o.pos)) Splash(world, o, rng, 0.45);
            foreach (var o in world.officers)
            {
                if (!o.alive || o.away == true || !Gets(o.pos)) continue;
                // The mask keeps it out. It does not keep it off.
                Fists.OfficerFistsOf(o).reel = 0.35;
                double oi = world.officers.IndexOf(o);
                world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = oi > 0 ? oi : (double?)null });
            }
        }
        static void Splash(World world, Civilian o, Rng rng, double again)
        {
            var s = o.suit;
            if (world.t < s.splashed + 2) return;
            s.splashed = world.t;
            s.blind = Math.Max(s.blind, world.t + 3.5);
            s.wet = Math.Max(s.wet, 0.15);
            if (rng.Next() < again) Queasy(world, o, rng.Range(0.5, 1.2));
            Says(world, o, HIT_LINES, rng, 4);
        }
        /// <summary>From up there, on everybody below.</summary>
        static void Rains(World world, Civilian c, Rng rng)
        {
            Happens(world, c, "rain");
            foreach (var o in world.civilians)
                if (o != c && o.suit != null && !o.suit.bare && Up(o) && SharedMath.Dist2d(o.pos, c.pos) < 1.1) Splash(world, o, rng, 0.2);
            if (world.tick % 18 == 0) Spill(world, c.pos.x, c.pos.z, 0.25);
        }

        // ---- Two more ways to end ----

        /// <summary>The fan goes the wrong way round: the suit sucks itself onto them until only the feet still move, and then they go over like a plank.</summary>
        static void Tight(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            s.air = Math.Max(0.1, s.air - Types.DT * 2.6);
            s.haze = Math.Max(0.1, s.haze - Types.DT * 0.15);
            if (c.state != "idle") c.state = "idle";
            var hops = since > 0.7;
            // Two hops a second, feet together, to nowhere.
            var beat = (since - 0.7) * 2 % 1;
            var up = hops ? Math.Max(0, V8.Sin(beat * Math.PI * 1.4)) : 0;
            var p = SkeletonRules.POSES["idle"].Slice();
            (p[6], p[7], p[8], p[9], p[10], p[11]) = (0.12, 0.1, -0.15, 0.12, -0.1, -0.15);
            (p[12], p[13], p[14], p[15]) = (-0.2 * (1 - up), 0.35 * (1 - up), -0.2 * (1 - up), 0.35 * (1 - up));
            p[0] += up * 0.16;
            p[3] = V8.Sin(since * 5) * 0.12;
            // (A small shake: with a larger one the nose comes out through the cloth.)
            p[5] = V8.Sin(since * 11) * 0.12;
            var v = up > 0 ? 1.5 : 0;
            Steps(world, c, V8.Sin(c.yaw) * v, V8.Cos(c.yaw) * v);
            Mobs.Show(c, p, c.yaw + s.veer * 0.05, 0, 22);
            if (hops && beat < Types.DT * 2) Happens(world, c, "hop");
            if (since > 0.9) Says(world, c, TIGHT_LINES, rng, 2);
            if (since < TIGHT) return;
            (s.act, s.at) = ("out", world.t);
            Happens(world, c, "plank");
            Drop(world, c, 1.1);
        }

        /// <summary>Round as a ball and off their feet: through the others like a bowling ball, off the walls, until the air is out.</summary>
        static void Ball(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            var left = SharedMath.Clamp(1.15 - since / ROLLS, 0, 1);
            s.air = 1.1 + left * 0.55;
            var v = 6.2 * left + 0.3;
            var l = Math.Max(0.01, V8.Hypot(s.v.x, s.v.z));
            (s.v.x, s.v.z) = (s.v.x / l * v, s.v.z / l * v);
            var was = new Vec3(c.pos);
            Go(world, c, s.v.x, s.v.z);
            double hx = c.pos.x - was.x - s.v.x * Types.DT, hz = c.pos.z - was.z - s.v.z * Types.DT, hit = V8.Hypot(hx, hz);
            if (hit > 0.02)
            {
                var into = (s.v.x * hx + s.v.z * hz) / hit;
                if (into < -1.5) Happens(world, c, "boing");
                if (into < 0) (s.v.x, s.v.z) = (s.v.x - hx / hit * into * 1.9, s.v.z - hz / hit * into * 1.9);
            }
            c.yaw = V8.Atan2(s.v.x, s.v.z);
            Rolled(c, v, 9);
            if (since < 2.5) Says(world, c, BALL_LINES, rng, 2);
            Bowl(world, c);
            if (since < ROLLS) return;
            (s.act, s.at, s.end) = ("out", world.t, "sag");
            Happens(world, c, "sag");
            Drop(world, c, 0.6);
        }
        /// <summary>At the most of them there are.</summary>
        static XZ Lane(World world, Civilian c)
        {
            XZ best = null;
            var most = -1.0;
            for (var i = 0; i < 16; i++)
            {
                double a = i * Math.PI / 8, x = V8.Sin(a), z = V8.Cos(a), n = 0;
                foreach (var o in world.civilians)
                {
                    if (o == c || o.suit == null || !Up(o)) continue;
                    double ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, along = ox * x + oz * z;
                    if (along > 0.5 && along < 12 && Math.Abs(ox * z - oz * x) < 1) n++;
                }
                // (Not with their nose against a wall.)
                if (!Nav.Walkable(world.level, c.pos, new XZ { x = c.pos.x + x * 4, z = c.pos.z + z * 4 })) n -= 5;
                if (n > most) (most, best) = (n, new XZ { x = x, z = z });
            }
            return best ?? Ahead(c);
        }

        /// <summary>Chin on the knees and let the suit do the rest. Round and round: the angle only ever grows, so no picture goes backwards.</summary>
        static void Rolled(Civilian c, double speed, double quick)
        {
            var s = c.suit;
            s.spin += speed * Types.DT / 0.55;
            var ball = Arms(SkeletonRules.POSES["idle"], -1.1, 1.1, -1.1, 1.1, -0.9);
            (ball[0], ball[1], ball[2], ball[12], ball[13], ball[14], ball[15]) = (0.92 + 0.36 * V8.Cos(s.spin - 2.03), s.spin, 0.5, -1.2, 1.4, -1.2, 1.4);
            // (Up and over their own head and down again, or the animal's face would go through the road. The long suits need more; the hips come
            // half a radian late through the easing.)
            if (s.kind == "lobster" || s.kind == "pickle" || s.kind == "cactus") ball[0] += 0.1 + 0.1 * V8.Cos(s.spin - 2.03);
            var ease = 1 - V8.Exp(-quick * Types.DT);
            for (var i = 0; i < ball.Count; i++) c.blend[i] = i == 1 ? ball[i] : c.blend[i] + (ball[i] - c.blend[i]) * ease;
            c.pose = c.blend.Slice();
            c.stride = null;
        }
    }
}
