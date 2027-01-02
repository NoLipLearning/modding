// Written in C#, not in the old game. On unless the game is started with `--old-cuffs` (Eric said yes to the clip, Jan 1).
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public sealed partial class World
    {
        /// <summary>With `Scuffle.On`: the fight over the handcuffs going on right now, and which suspects have had theirs.</summary>
        public ScuffleState scuffle;
        public List<double> scuffled;
    }

    public sealed partial class Rest2
    {
        public ScuffleState scuffle;
        public List<double> scuffled;
    }

    /// <summary>A fight over the handcuffs: which officer, which suspect, since when, and who is winning (0 he is loose, 1 he goes down).</summary>
    public sealed class ScuffleState : ICopy
    {
        public object Copy() => MemberwiseClone();
        public double oi;
        public double si;
        public double at;
        public double bar;
        public double nextYank;
        public double lastYank;
        /// <summary>The use key and the shove key as they were a tick ago: only a press counts.</summary>
        public bool held;
        public bool shoveHeld;
        /// <summary>Where his last yank drags the two of them, m/s, and how fast they turn round each other, radians a second.</summary>
        public double vx;
        public double vz;
        public double turn;
    }

    /// <summary>
    /// He does not want those handcuffs on. Half way through, a man on his feet or his knees may twist out of it: he drags the officer
    /// about in yanks, and the officer taps the use key to hold on. Winning takes him to the ground, where the cuffs go on; a shove throws
    /// him down at once, if the officer has the upper hand. Losing leaves him loose, with a head start. A partner who stands with them helps.
    /// The bodies are drawn by People/Poses/Cuffing.cs, as with any handcuffing.
    /// </summary>
    public static class Scuffle
    {
        /// <summary>Everybody in a co-op call needs the same answer.</summary>
        public static bool On;

        /// <summary>The chance that he fights it, by what he is up to, and how much of the cuffing is done by then.</summary>
        internal static readonly Table<double?> CHANCE = new Table<double?> { ["fight"] = 0.75, ["flee"] = 0.5, ["comply"] = 0.06 };
        internal const double FROM = 0.45;
        public const double START = 0.45, TAP = 0.085, COUNTER = 0.17, DRAIN = 0.2, YANK = 0.15, WINDOW = 0.45;
        internal const double FIRST = 0.35, EVERY_MIN = 0.75, EVERY_MAX = 1.3;
        /// <summary>With a partner this near (m) he only gets this much of it back.</summary>
        internal const double PARTNER_M = 2, PARTNER = 0.5;
        /// <summary>A shove wins it from here on, and costs this much before that.</summary>
        public const double SLAM = 0.6;
        internal const double SLAM_COST = 0.15;
        /// <summary>From the officer to him (m), and how hard a yank drags them both (m/s).</summary>
        internal const double ARM = 0.75, DRAG = 2.4;
        /// <summary>It is over by now, whoever is ahead (s).</summary>
        internal const double LONGEST = 9;
        /// <summary>How near him somebody is flattened when he goes down their way (m).</summary>
        internal const double FLATTEN = 1.5;

        /// <summary>The officer at work is in one.</summary>
        public static bool Mine(World w) => w.scuffle != null && w.scuffle.oi == w.officers.IndexOf(w.officer);

        /// <summary>Called while the cuffs go on. True when he starts to fight it.</summary>
        public static bool Starts(World world)
        {
            var (o, d) = (world.officer, world.driver);
            if (!On || world.scuffle != null || o.ai != null || o.cuffProg < FROM || d.ragdoll != null) return false;
            if (d.state != "hands_up" && d.state != "kneeling" || d.hp <= 40 || d.wounded || StageRules.Tied(d)) return false;
            var had = world.scuffled ??= new List<double>();
            if (had.Contains(world.si)) return false;
            had.Add(world.si);
            var sure = DriverTwists.HasTwist(world, "pullAway");
            var roll = world.rng.Next();
            if (!sure && roll >= (CHANCE[d.intent] ?? 0) + (d.mood.anger >= 60 ? 0.15 : 0)) return false;
            world.scuffle = new ScuffleState
            {
                oi = world.officers.IndexOf(o), si = world.si, at = world.t, bar = START, nextYank = world.t + FIRST, lastYank = -9, held = true,
            };
            o.autoCuff = false;
            d.stayKneel = true;
            // His mind is on the officer's hands: he neither runs nor squares up before it is settled.
            d.compliance = Math.Max(d.compliance, 60);
            Event(world, "start");
            Shout(world);
            return true;
        }

        /// <summary>Before the officer acts, like `Grab.UpdateGrab`: what is left of his keys.</summary>
        public static PlayerInput Update(World world, double oi, PlayerInput input)
        {
            var g = world.scuffle;
            if (g == null || g.oi != oi) return input;
            return Suspects.AsSuspect(world, g.si, () => Tick(world, g, input));
        }

        static PlayerInput Tick(World world, ScuffleState g, PlayerInput input)
        {
            var (o, d) = (world.officer, world.driver);
            var tapped = input.interact && !g.held;
            var shoved = input.shove == true && !g.shoveHeld;
            (g.held, g.shoveHeld) = (input.interact, input.shove == true);
            // Somebody else settled it: a taser, a dog, a car, or the officer is down.
            if (!o.alive || o.down != null || o.seated == true || d.ragdoll != null || d.state != "hands_up" && d.state != "kneeling")
            {
                world.scuffle = null;
                o.cuffProg = 0;
                Event(world, "freed");
                return input;
            }
            if (world.t >= g.nextYank - 1e-6) Yank(world, g);
            var partner = world.officers.Exists(x => x != o && x.alive && x.down == null && SharedMath.Dist2d(x.pos, d.pos) < PARTNER_M);
            if (tapped) g.bar += world.t - g.lastYank <= WINDOW ? COUNTER : TAP;
            g.bar -= DRAIN * (partner ? PARTNER : 1) * Types.DT;
            if (shoved && g.bar < SLAM) g.bar -= SLAM_COST;
            var over = world.t - g.at > LONGEST;
            if (g.bar >= 1 || shoved && g.bar >= SLAM || over && g.bar >= 0.5) Down(world, g);
            else if (g.bar <= 0 || over) Loose(world, g);
            else
            {
                Drag(world, g);
                // The hands stay on him, and it shows how far it is.
                o.cuffProg = 0.35 + 0.4 * g.bar;
            }
            return new PlayerInput(input) { move = new XZ { x = 0, z = 0 }, fire = false, aim = false, interact = false, sprint = false, shove = false };
        }

        static void Yank(World world, ScuffleState g)
        {
            var (o, d) = (world.officer, world.driver);
            g.lastYank = world.t;
            g.nextYank = world.t + world.rng.Range(EVERY_MIN, EVERY_MAX);
            g.bar -= YANK;
            // Away from the officer and to one side.
            var a = V8.Atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + world.rng.Range(-1.1, 1.1);
            (g.vx, g.vz) = (V8.Sin(a) * DRAG, V8.Cos(a) * DRAG);
            g.turn = world.rng.Range(1.2, 2.6) * (world.rng.Next() < 0.5 ? -1 : 1);
            Event(world, "yank");
            if (world.rngFx.Next() < 0.45) Shout(world);
            // Whoever stands in the way is bumped aside.
            foreach (var p in CarHit.OnFoot(world))
                if (p.kind != "suspect" && p.kind != "officer" && SharedMath.Dist2d(p.pos, d.pos) < 0.9 && !CarHit.Reeling(world, p.id))
                {
                    var l = Js.Or(V8.Hypot(p.pos.x - d.pos.x, p.pos.z - d.pos.z), 1);
                    CarHit.Reel(world, p.id, new XZ { x = (p.pos.x - d.pos.x) / l, z = (p.pos.z - d.pos.z) / l }, 1.6);
                    CarHit.Startle(world, p);
                }
        }

        /// <summary>The two of them go where he pulls, and round each other. Neither goes through anything.</summary>
        static void Drag(World world, ScuffleState g)
        {
            var (o, d) = (world.officer, world.driver);
            var ease = Math.Exp(-4 * Types.DT);
            (g.vx, g.vz, g.turn) = (g.vx * ease, g.vz * ease, g.turn * ease);
            // The officer walks by his own rules, walls and all.
            (o.vel.x, o.vel.z) = (g.vx, g.vz);
            var a = V8.Atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + g.turn * Types.DT;
            var far = SharedMath.Dist2d(o.pos, d.pos);
            far += (ARM - far) * Math.Min(1, 8 * Types.DT);
            var to = new Vec3 { x = o.pos.x + V8.Sin(a) * far, y = d.pos.y, z = o.pos.z + V8.Cos(a) * far };
            // Room for his shoulders as well.
            var ahead = new Vec3 { x = to.x + V8.Sin(a) * 0.3, y = to.y, z = to.z + V8.Cos(a) * 0.3 };
            if (!Raycast.LineOfSight(world, Raycast.Above(world, o.pos, 0.5), Raycast.Above(world, ahead, 0.5))) return;
            (d.pos.x, d.pos.z) = (to.x, to.z);
            d.pos.y = SharedTerrain.HeightAt(world.level, to.x, to.z);
        }

        /// <summary>The officer has him: the second cuff clicks shut and he goes off his feet and onto the ground.</summary>
        static void Down(World world, ScuffleState g)
        {
            var (o, d) = (world.officer, world.driver);
            world.scuffle = null;
            o.lastInteract = true;
            d.stayKneel = false;
            RagdollControl.StartRagdoll(world, "takedown");
            // They were on the move: he goes down the way they were going.
            var v = V8.Hypot(g.vx, g.vz);
            if (v > 0.1) RagdollForces.PushBody(d.ragdoll, new Vec3 { x = g.vx / v, y = 0, z = g.vz / v }, Math.Min(2, v));
            d.handsBehind = true;
            d.compliance = 100;
            Event(world, "win");
            Interactions.InCustody(world, false);
            d.handsBehind = true;
            // Whoever stands where he lands goes over with him.
            double fx = d.pos.x - o.pos.x, fz = d.pos.z - o.pos.z;
            foreach (var p in CarHit.OnFoot(world))
            {
                if (p.kind == "suspect" || p.kind == "officer") continue;
                double x = p.pos.x - d.pos.x, z = p.pos.z - d.pos.z;
                var l = V8.Hypot(x, z);
                if (l < 0.05 || l > FLATTEN || (x * fx + z * fz) / l < 0) continue;
                CarHit.BowlOver(world, p, new XZ { x = x / l, z = z / l }, 3, "blast");
            }
        }

        /// <summary>He is loose: the officer staggers back, and he runs or squares up.</summary>
        static void Loose(World world, ScuffleState g)
        {
            var (o, d) = (world.officer, world.driver);
            world.scuffle = null;
            o.lastInteract = true;
            d.stayKneel = false;
            var l = Js.Or(V8.Hypot(o.pos.x - d.pos.x, o.pos.z - d.pos.z), 1);
            o.vel.x = (o.pos.x - d.pos.x) / l * 4.5;
            o.vel.z = (o.pos.z - d.pos.z) / l * 4.5;
            Event(world, "lose");
            world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = g.oi > 0 ? g.oi : (double?)null });
            Interactions.PullAway(world);
        }

        static void Shout(World world) =>
            DriverActions.DriverSay(world, world.rng.Pick(DriverYelps.Fitting(DriverYelps.PainOf(world, "held", DriverYelps.STRUGGLE_LINES), false, true)), true);

        static void Event(World world, string phase)
        {
            var oi = world.scuffle?.oi ?? world.officers.IndexOf(world.officer);
            world.events.Add(new SimEvent { t = world.t, type = "scuffle", phase = phase, oi = oi > 0 ? oi : (double?)null });
        }

        /// <summary>What the hint bar says.</summary>
        public static string Hint(World w)
        {
            var g = w.scuffle;
            var n = Js.Round(Math.Max(0, Math.Min(1, g.bar)) * 10);
            var bar = $"{"■".Repeat(n)}{"□".Repeat(10 - n)}";
            if (g.bar >= SLAM) return $"You've got him! U  Put him on the ground {bar}";
            return w.t - g.lastYank <= WINDOW ? $"He YANKS! Tap F now! {bar}" : $"He won't have it! Tap F, hold on {bar}";
        }
    }
}
