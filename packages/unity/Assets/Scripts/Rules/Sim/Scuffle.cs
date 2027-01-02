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
        /// <summary>Who has been grabbed for a takedown, once for every time: they tire.</summary>
        public List<double> grabbed;
    }

    public sealed partial class Rest2
    {
        public ScuffleState scuffle;
        public List<double> scuffled;
        public List<double> grabbed;
    }

    /// <summary>
    /// A fight over the handcuffs (`kind` null), a takedown with hold of him on his feet ("tackle"), one on the ground ("pin"), or the moment
    /// he twists out of a takedown ("slip"): which officer, which suspect, since when, and who is winning (0 he is loose, 1 he goes down).
    /// </summary>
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
        public string kind;
        /// <summary>How hard he fights it (0 to 1), and was he grabbed from behind, or on the run.</summary>
        public double grit = 1;
        public bool behind;
        public bool ran;
    }

    /// <summary>
    /// He does not want those handcuffs on. Half way through, a man on his feet or his knees may twist out of it: he drags the officer
    /// about in yanks, and the officer taps the use key to hold on. Winning takes him to the ground, where the cuffs go on; a shove throws
    /// him down at once, if the officer has the upper hand. Losing leaves him loose, with a head start. A partner who stands with them helps.
    /// The bodies are drawn by People/Poses/Cuffing.cs, as with any handcuffing; a takedown by People/Poses/Clinch.cs.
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

        /// <summary>A takedown: a throw needs a better hold than that, and this is the chance each way of standing there starts him off with.</summary>
        public const double THROW = 0.75;
        internal const double GRABBED = 0.11, BEHIND = 0.12, AGAIN = 0.1;
        /// <summary>Twisting out of it: how long (s), and how far round the officer he goes (radians).</summary>
        public const double SLIP_S = 0.5;
        internal const double SLIP_TURN = 2.3;
        /// <summary>The chance that he wriggles on the ground while the cuffs go on.</summary>
        internal static readonly Table<double?> WRIGGLES = new Table<double?> { ["fight"] = 0.85, ["flee"] = 0.65, ["comply"] = 0.1 };

        /// <summary>He is being taken down right now, or twisting out of it.</summary>
        public static bool Clinched(World w) => w.scuffle != null && w.scuffle.si == w.si && (w.scuffle.kind == "tackle" || w.scuffle.kind == "slip");

        static double Grit(World world)
        {
            var d = world.driver;
            var k = d.intent == "fight" ? 1 : d.intent == "flee" ? 0.9 : 0.45;
            if (d.mood.anger >= 60) k += 0.2;
            if (d.wounded || d.hp <= 40) k *= 0.5;
            if (d.temper.kind == "drunk") k *= 0.8;
            return Math.Min(1.1, k);
        }

        /// <summary>
        /// The officer goes for him. He who gives up, is dizzy or only half way to his feet goes straight down; anybody else has to be
        /// wrestled there. `chance`: how good the moment was by the old rules. False: that is for the old rules to settle.
        /// </summary>
        public static bool Tackle(World world, double chance)
        {
            var (o, d) = (world.officer, world.driver);
            if (!On || o.ai != null || world.scuffle != null || world.incident.real != null || d.state == "armed" || StageRules.Tied(d)) return false;
            var dizzy = d.fist != null && d.fist.stagger > 0;
            if (d.state == "rising" || dizzy || d.state == "hands_up" && d.compliance >= 60)
            {
                Floor(world, null, d.state == "rising");
                return true;
            }
            var times = (world.grabbed ??= new List<double>()).FindAll(x => x == world.si).Count;
            world.grabbed.Add(world.si);
            // Nothing he can do with his elbows against somebody at his back.
            var behind = Math.Abs(SharedMath.WrapAngle(d.yaw - V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z))) > 1.9;
            var ran = d.state == "flee";
            world.scuffle = new ScuffleState
            {
                kind = "tackle", oi = world.officers.IndexOf(o), si = world.si, at = world.t, nextYank = world.t + FIRST, lastYank = -9, held = true, shoveHeld = true,
                bar = Math.Min(0.72, 0.2 + 0.4 * chance + world.rng.Range(-0.06, 0.06) + (behind ? BEHIND : 0) + AGAIN * times), grit = Grit(world), behind = behind, ran = ran,
                // Somebody grabbed on the run drags the officer along with him.
                vx = ran ? V8.Sin(d.yaw) * 4 : 0, vz = ran ? V8.Cos(d.yaw) * 4 : 0,
            };
            o.autoCuff = false;
            o.cuffProg = 0;
            d.phoneOut = false;
            d.facingAway = d.walkBack = false;
            d.path = new List<Vec3>();
            DriverActions.SetState(world, "standing");
            StageRules.EndDoing(world, d, true);
            Event(world, "start");
            Shout(world);
            return true;
        }

        /// <summary>The way he stands and faces while the officer has hold of him, or twists out of it.</summary>
        internal static (List<double> pose, double yaw, double rate)? Held(World world)
        {
            if (!Clinched(world)) return null;
            var (g, d) = (world.scuffle, world.driver);
            var o = world.officers[(int)g.oi];
            var at = V8.Atan2(o.pos.x - d.pos.x, o.pos.z - d.pos.z);
            if (g.kind == "slip") return (SkeletonRules.POSES["duckOut"], at + Math.PI * 0.5 * (g.turn < 0 ? 1 : -1), 16);
            return (SkeletonRules.POSES[g.behind ? "grabbedBehind" : "grappled"], at + (g.behind ? Math.PI : 0), 12);
        }

        /// <summary>The officer at work is in one.</summary>
        public static bool Mine(World w) => w.scuffle != null && w.scuffle.oi == w.officers.IndexOf(w.officer);

        /// <summary>Called while the cuffs go on. True when he starts to fight it.</summary>
        public static bool Starts(World world)
        {
            var (o, d) = (world.officer, world.driver);
            if (!On || world.scuffle != null || o.ai != null || o.cuffProg < FROM) return false;
            var pin = d.state == "struggling" && world.opts.handsOn == true;
            if (d.ragdoll != null && !pin) return false;
            if (!pin && d.state != "hands_up" && d.state != "kneeling" || d.hp <= 40 || d.wounded || StageRules.Tied(d)) return false;
            var had = world.scuffled ??= new List<double>();
            if (had.Contains(world.si)) return false;
            had.Add(world.si);
            var sure = DriverTwists.HasTwist(world, "pullAway");
            var roll = world.rng.Next();
            if (!sure && roll >= ((pin ? WRIGGLES : CHANCE)[d.intent] ?? 0) + (d.mood.anger >= 60 ? 0.15 : 0)) return false;
            world.scuffle = new ScuffleState
            {
                oi = world.officers.IndexOf(o), si = world.si, at = world.t, bar = START, nextYank = world.t + FIRST, lastYank = -9, held = true, kind = pin ? "pin" : null,
            };
            o.autoCuff = false;
            if (!pin) d.stayKneel = true;
            // His mind is on the officer's hands: he neither runs nor squares up before it is settled.
            if (!pin) d.compliance = Math.Max(d.compliance, 60);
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
            var still = g.kind == "pin" ? d.state == "struggling" : d.ragdoll == null && (g.kind != null ? d.state == "standing" : d.state == "hands_up" || d.state == "kneeling");
            if (!o.alive || o.down != null || o.seated == true || !still)
            {
                world.scuffle = null;
                o.cuffProg = 0;
                Event(world, "freed");
                return input;
            }
            if (g.kind == "slip")
            {
                Slip(world, g);
                return new PlayerInput(input) { move = new XZ { x = 0, z = 0 }, fire = false, interact = false, sprint = false, shove = false };
            }
            var slam = g.kind == "tackle" ? THROW : g.kind == "pin" ? 9 : SLAM;
            if (world.t >= g.nextYank - 1e-6) Yank(world, g);
            var partner = world.officers.Exists(x => x != o && x.alive && x.down == null && SharedMath.Dist2d(x.pos, d.pos) < PARTNER_M);
            if (tapped) g.bar += world.t - g.lastYank <= WINDOW ? COUNTER : g.kind == "tackle" ? GRABBED : TAP;
            g.bar -= DRAIN * g.grit * (partner ? PARTNER : 1) * (d.fist != null && d.fist.stagger > 0 ? 0 : 1) * Types.DT;
            if (shoved && g.bar < slam && g.kind != "pin") g.bar -= SLAM_COST;
            var over = world.t - g.at > LONGEST;
            if (g.bar >= 1 || shoved && g.bar >= slam || over && g.bar >= 0.5) Down(world, g, shoved);
            else if (g.bar <= 0 || over) Loose(world, g);
            else
            {
                if (g.kind != "pin") Drag(world, g);
                // The hands stay on him, and it shows how far it is.
                o.cuffProg = g.kind == "tackle" ? 0 : 0.35 + 0.4 * g.bar;
            }
            return new PlayerInput(input) { move = new XZ { x = 0, z = 0 }, fire = false, aim = false, interact = false, sprint = false, shove = false };
        }

        static void Yank(World world, ScuffleState g)
        {
            var (o, d) = (world.officer, world.driver);
            g.lastYank = world.t;
            g.nextYank = world.t + world.rng.Range(EVERY_MIN, EVERY_MAX);
            // No two of them alike: now and then one that nearly does it.
            g.bar -= YANK * g.grit * (g.kind == "tackle" ? world.rng.Range(0.5, 1.5) : 1);
            // Away from the officer and to one side.
            var a = V8.Atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + world.rng.Range(-1.1, 1.1);
            (g.vx, g.vz) = (V8.Sin(a) * DRAG, V8.Cos(a) * DRAG);
            g.turn = world.rng.Range(1.2, 2.6) * (world.rng.Next() < 0.5 ? -1 : 1);
            if (g.kind == "pin" && d.ragdoll != null) RagdollForces.PushBody(d.ragdoll, new Vec3 { x = V8.Sin(a), y = 0.25, z = V8.Cos(a) }, 0.9);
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
        static void Down(World world, ScuffleState g, bool thrown)
        {
            var (o, d) = (world.officer, world.driver);
            if (g.kind == "tackle")
            {
                // Thrown, the air is out of him. Wrestled down, he who wants to fight goes on fighting there.
                Floor(world, g, !thrown && g.grit >= 0.8);
                return;
            }
            world.scuffle = null;
            o.lastInteract = true;
            if (g.kind == "pin")
            {
                Event(world, "win");
                d.handsBehind = true;
                Interactions.InCustody(world, false);
                return;
            }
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
            Flatten(world);
        }

        /// <summary>Off his feet with the officer's hands on him, and on the ground: still fighting or done with it.</summary>
        static void Floor(World world, ScuffleState g, bool fights)
        {
            var (o, d) = (world.officer, world.driver);
            world.scuffle = null;
            o.lastInteract = true;
            DriverActions.DropGun(world);
            d.phoneOut = false;
            RagdollControl.StartRagdoll(world, "takedown");
            var v = g != null ? V8.Hypot(g.vx, g.vz) : 0;
            if (v > 0.1) RagdollForces.PushBody(d.ragdoll, new Vec3 { x = g.vx / v, y = 0, z = g.vz / v }, Math.Min(2.5, v));
            DriverActions.SetState(world, fights ? "struggling" : "prone");
            if (fights) d.rise = 0;
            // He has had his fight: no second one over the handcuffs.
            else if (!(world.scuffled ??= new List<double>()).Contains(world.si)) world.scuffled.Add(world.si);
            if (g != null) Event(world, "win", g);
            world.events.Add(new SimEvent { t = world.t, type = "takedown", ok = true });
            DriverActions.DriverSay(world, "Get off me!", true);
            Flatten(world);
        }

        /// <summary>Whoever stands where he lands goes over with him.</summary>
        static void Flatten(World world)
        {
            var (o, d) = (world.officer, world.driver);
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
            if (g.kind == "tackle")
            {
                // Under the officer's arm and round behind him, and the officer is left holding air.
                (g.kind, g.at) = ("slip", world.t);
                if (g.turn == 0) g.turn = world.rng.Next() < 0.5 ? -1 : 1;
                var h = Js.Or(V8.Hypot(d.pos.x - o.pos.x, d.pos.z - o.pos.z), 1);
                (o.vel.x, o.vel.z) = ((d.pos.x - o.pos.x) / h * 3.2, (d.pos.z - o.pos.z) / h * 3.2);
                Event(world, "lose", g);
                world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = g.oi > 0 ? g.oi : (double?)null });
                return;
            }
            if (g.kind == "pin")
            {
                // Bucked off: he is nearly on his feet already.
                world.scuffle = null;
                o.cuffProg = 0;
                o.lastInteract = true;
                d.rise = 0.85;
                var n = Js.Or(V8.Hypot(o.pos.x - d.pos.x, o.pos.z - d.pos.z), 1);
                (o.vel.x, o.vel.z) = ((o.pos.x - d.pos.x) / n * 4.5, (o.pos.z - d.pos.z) / n * 4.5);
                Event(world, "lose", g);
                world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = g.oi > 0 ? g.oi : (double?)null });
                DriverActions.DriverSay(world, "Get off me, man!", true);
                return;
            }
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

        /// <summary>One tick of twisting out of it, and what he does once he is out.</summary>
        static void Slip(World world, ScuffleState g)
        {
            var (o, d) = (world.officer, world.driver);
            var a = V8.Atan2(d.pos.x - o.pos.x, d.pos.z - o.pos.z) + (g.turn < 0 ? -1 : 1) * SLIP_TURN / SLIP_S * Types.DT;
            var to = new Vec3 { x = o.pos.x + V8.Sin(a) * 0.85, y = d.pos.y, z = o.pos.z + V8.Cos(a) * 0.85 };
            var ahead = new Vec3 { x = o.pos.x + V8.Sin(a) * 1.15, y = to.y, z = o.pos.z + V8.Cos(a) * 1.15 };
            if (Raycast.LineOfSight(world, Raycast.Above(world, o.pos, 0.5), Raycast.Above(world, ahead, 0.5)))
            {
                (d.pos.x, d.pos.z) = (to.x, to.z);
                d.pos.y = SharedTerrain.HeightAt(world.level, to.x, to.z);
            }
            if (world.t - g.at < SLIP_S) return;
            world.scuffle = null;
            world.events.Add(new SimEvent { t = world.t, type = "takedown", ok = false });
            DriverMood.Bump(world, "anger", 20);
            if (g.ran || d.intent == "flee" && !d.escaped)
            {
                d.fledOnce = true;
                DriverActions.SetState(world, "flee");
                world.events.Add(new SimEvent { t = world.t, type = "flee" });
            }
            else d.compliance = Math.Max(0, d.compliance - 35);
            DriverActions.DriverSay(world, "Don't touch me!", true);
        }

        static void Shout(World world) =>
            DriverActions.DriverSay(world, world.rng.Pick(DriverYelps.Fitting(DriverYelps.PainOf(world, "held", DriverYelps.STRUGGLE_LINES), false, true)), true);

        static void Event(World world, string phase, ScuffleState g = null)
        {
            var oi = (g ?? world.scuffle)?.oi ?? world.officers.IndexOf(world.officer);
            world.events.Add(new SimEvent { t = world.t, type = "scuffle", phase = phase, oi = oi > 0 ? oi : (double?)null, si = world.si > 0 ? world.si : (double?)null });
        }

        /// <summary>What the hint bar says.</summary>
        public static string Hint(World w)
        {
            var g = w.scuffle;
            var n = Js.Round(Math.Max(0, Math.Min(1, g.bar)) * 10);
            var bar = $"{"■".Repeat(n)}{"□".Repeat(10 - n)}";
            var yanks = w.t - g.lastYank <= WINDOW;
            if (g.kind == "slip") return "He slipped out!";
            if (g.kind == "tackle")
                return g.bar >= THROW ? $"Got him! U  Throw him down {bar}" : yanks ? $"He's twisting out! Tap F now! {bar}" : $"You've got hold of him! Tap F {bar}";
            if (g.kind == "pin") return yanks ? $"He's wriggling loose! Tap F now! {bar}" : $"Keep him down! Tap F {bar}";
            if (g.bar >= SLAM) return $"You've got him! U  Put him on the ground {bar}";
            return w.t - g.lastYank <= WINDOW ? $"He YANKS! Tap F now! {bar}" : $"He won't have it! Tap F, hold on {bar}";
        }
    }
}
