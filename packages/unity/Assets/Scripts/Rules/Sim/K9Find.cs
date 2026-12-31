// From packages/sim/src/k9Find.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// The K9 finds what people throw (Eric's K9 plan, step 3), and comes when he is called. Some runners
    /// toss a baggie (or the gun in their waistband) mid-run; once things are quiet the dog noses it out and
    /// stands over it. One time in three he proudly brings the officer the wrong thing first.
    /// Once a shift the officer can radio for him on an ordinary call that did not get him, and sometimes
    /// he is asleep. All dice here are made from the call's seed, never the call's own stream.
    /// </summary>
    /// <summary>Something a runner threw: where it is in the air or on the ground. `li`: its place in `world.litter`.</summary>
    public sealed partial class Tossed
    {
        public string what;
        public double si;
        public Vec3 from;
        public Vec3 to;
        public double at;
        public double li;
    }

    /// <summary>The dog at work on one find. `wrong`: what he brings first; `item`: what is in his mouth now.</summary>
    public sealed partial class K9Find
    {
        public string what;
        public Vec3 at;
        public string leg;
        public double since;
        public string wrong;
        public Vec3 spot;
        public string item;
    }

    public static class K9FindRules
    {
        public const double TOSS_CHANCE = 0.4;

        public static readonly double WRONG_CHANCE = 1d / 3;

        public const double ASLEEP_CHANCE = 0.25;

        /// <summary>From the radio call to the dog getting there (seconds).</summary>
        public const double K9_ETA = 20;

        internal const double FLY_S = 0.5;

        /// <summary>In a hurry across the scene, on the way to whoever called.</summary>
        internal const double RUN = 3.6;

        /// <summary>He gives up on a leg he can't finish after this long, and on standing guard after GUARD_S.</summary>
        internal const double LEG_S = 25;

        internal const double GUARD_S = 25;

        /// <summary>How long his handler takes to bag a baggie.</summary>
        internal const double BAG_S = 8;

        internal const double NOSE_S = 1.4;

        internal const double SHOW_S = 3.4;

        /// <summary>He keeps this far from somebody who is not dealt with yet, whatever is lying there.</summary>
        internal const double CLEAR_M = 4;

        public static readonly List<string> TOSS_LINES = new List<string> {
            "Hey! I saw you throw that!",
            "What was that? What'd you just throw?",
        };

        public static readonly List<string> DENY_LINES = new List<string> {
            "That's not mine.",
            "I've never seen that before in my life.",
            "Somebody must have dropped that.",
        };

        public static readonly List<string> COMING_LINES = new List<string> {
            "Copy, Unit 12. The K9's on his way. He was already in the car.",
            "Unit 12, K9 Unit 9 is coming to you. That's him barking.",
        };

        public const string ASLEEP_LINE = "K9's asleep. I'm not waking him up, you wake him up.";

        public const string NO_DOG_LINE = "Unit 12, negative on the K9.";

        public static readonly List<string> HERE_LINES = new List<string> {
            "K9 Unit 9, we're here. Where do you want him?",
            "K9 Unit 9 on scene. Nobody feed him. I mean it this time.",
        };

        public static readonly Table<string> FOUND_LINES = new Table<string> {
            ["bag"] = "K9 Unit 9: Biscuit's got a baggie over here. He'd like everybody to come and look.",
            ["gun"] = "K9 Unit 9: Biscuit found the gun. Can somebody with thumbs come and get it?",
            ["knife"] = "K9 Unit 9: knife on the ground, by the dog. Can somebody grab that, please?",
        };

        /// <summary>The wrong things (client prop names), and what the officer says when handed one.</summary>
        public static readonly Table<string> WRONG_THINGS = new Table<string> {
            ["flipFlop"] = "That's a flip-flop, Biscuit.",
            ["hotDog"] = "Is that a hot dog? Where did you get a hot dog?",
            ["tongs"] = "Tongs. Okay. Thank you. Go look again.",
            ["can"] = "No, that's a beer can. That's just the street.",
        };

        internal static Rng Dice(World world, double salt) =>
            RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, salt), 0));

        /// <summary>A call for finding things and for radioing him: not a Real Call, the person in crisis (he sits with him, k9Calm.ts), the grill, a barricade, the horde or the ride-along.</summary>
        public static bool OrdinaryCall(World world)
        {
            var incident = world.incident;
            var opts = world.opts;
            return !(incident.real != null || incident.trip != null || K9CalmRules.IsCrisis(world) || incident.tutorial != null || incident.site?.kind == "barricade" || opts.horde == true || opts.patrol == true);
        }

        /// <summary>True while the radio will take a request for him: this call has no dog, and nobody has asked this shift.</summary>
        public static bool CanCallDog(World world)
        {
            return world.k9 == null && world.k9Known == true && !Js.Truthy(world.k9Asked) && world.opts.k9Ask != false && !world.mission.ended && OrdinaryCall(
                world
            );
        }

        /// <summary>The radio call for the K9. Asking counts, whatever the answer.</summary>
        public static void CallDog(World world)
        {
            if (!CanCallDog(world))
            {
                MissionRules.Radio(world, NO_DOG_LINE);
                return;
            }
            var rng = Dice(world, 0xca11d0);
            if (rng.Next() < ASLEEP_CHANCE)
            {
                world.k9Asked = "asleep";
                MissionRules.Radio(world, ASLEEP_LINE);
                return;
            }
            world.k9Asked = "coming";
            world.k9 = new K9Unit(K9.K9Unit(world, world.t + K9_ETA, StartFor(world))) { asked = true };
            MissionRules.Radio(world, rng.Pick(COMING_LINES));
        }

        /// <summary>Where he gets out: by the police car (else where the call starts), on ground he can walk from.</summary>
        internal static Vec3 StartFor(World world)
        {
            var o = Backup.LeadOfficer(world).pos;
            var by = ((world.cars.Find(c => c.police && c.ai == null)?.pos ?? Points.PointAt(
                world,
                "patrolCar"
            )) ?? Points.PointAt(world, world.incident.roles.officer?.start ?? "playerStart")) ?? o;
            var away = V8.Atan2(by.x - o.x, by.z - o.z);
            foreach (var r in new List<double> { 9, 6, 4 })
            {
                foreach (var turn in new List<double> { 0, 0.8, -0.8, 1.6, -1.6, 2.4, -2.4, Math.PI })
                {
                    var p = new Vec3 { x = by.x + V8.Sin(away + turn) * r, y = 0, z = by.z + V8.Cos(away + turn) * r };
                    if (Nav.Walkable(world.level, p, p) && Nav.FindPath(world.level, p, o) != null) return p;
                }
            }
            return new Vec3(o) { y = 0 };
        }

        /// <summary>Somebody has a weapon in their hands.</summary>
        public static bool Armed(World world) =>
            Suspects.AllSuspects(world).Exists(
                d => d.hp > 0
                && !d.escaped
                && (d.gunOut
                || d.knifeOut
                || d.state == "armed")
            );

        /// <summary>Some runners throw what they don't want found on them. Only where a dog is here, or can be called.</summary>
        public static void UpdateToss(World world)
        {
            var z = world.tossed;
            if (z != null)
            {
                var p = Math.Min(1, (world.t - z.at) / FLY_S);
                if (world.t - z.at > FLY_S + Types.DT) return;
                var pos = new Vec3 {
                    x = z.from.x + (z.to.x - z.from.x) * p,
                    y = z.from.y + (z.to.y - z.from.y) * p + 1.6 * p * (1 - p),
                    z = z.from.z + (z.to.z - z.from.z) * p,
                };
                if (z.what == "bag")
                    world.litter = world.litter.Map((l, i) => i == z.li ? new Litter(l) { pos = pos } : l);
                else if (world.groundGun.visible) world.groundGun.pos = pos;
                return;
            }
            var dog = world.k9 != null ? world.k9.phase != "gone" : CanCallDog(world);
            if (!dog || !OrdinaryCall(world)) return;
            Suspects.AllSuspects(world).ForAll(
                (d, si) =>
                {
                    if (world.tossed != null || d.state != "flee" || d.escaped || d.gunOut || d.knifeOut) return;
                    var rng = Dice(world, 0x7055ed + si * 7919);
                    if (rng.Next() >= TOSS_CHANCE || d.t < rng.Range(1, 2.5)) return;
                    var from = new Vec3 { x = d.pos.x, y = 1.2, z = d.pos.z };
                    Vec3 to = null;
                    for (int i = 0; i < 8
                    && to == null; i++)
                    {
                        var a = d.yaw + (rng.Next() < 0.5 ? -1 : 1) * rng.Range(1, 2.4);
                        var r = rng.Range(1.8, 3.5);
                        var p = new Vec3 { x = from.x + V8.Sin(a) * r, y = 0.01, z = from.z + V8.Cos(a) * r };
                        if (Nav.Walkable(world.level, from, p)) to = p;
                    }
                    if (to == null) return;
                    var ry = rng.Range(0, 6);
                    var what = d.waistGun && !world.groundGun.visible ? "gun" : "bag";
                    world.tossed = new Tossed {
                        what = what,
                        si = si,
                        from = from,
                        to = to,
                        at = world.t,
                        li = world.litter?.Count ?? 0,
                    };
                    Suspects.AsSuspect(
                        world,
                        si,
                        () =>
                        {
                            if (what == "gun")
                            {
                                d.waistGun = false;
                                d.drawAt = 0;
                                world.groundGun = new GroundGun {
                                    visible = true,
                                    pos = new Vec3(from),
                                    ry = ry,
                                    item = "gun",
                                };
                                world.events.Add(
                                    new SimEvent {
                                        t = world.t,
                                        type = "drop",
                                        pos = new Vec3(to),
                                        ry = ry,
                                        item = "gun",
                                    }
                                );
                            }
                            else
                            {
                                world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                                    new Litter { item = "baggie", pos = new Vec3(from), ry = ry },
                                };
                                world.events.Add(new SimEvent { t = world.t, type = "dropItem" });
                            }
                            OfficerLine(world, rng.Pick(TOSS_LINES));
                        }
                    );
                }
            );
        }

        /// <summary>Said by the officer who is dealing with it, if there is room.</summary>
        internal static void OfficerLine(World world, string text)
        {
            double oi = world.officers.IndexOf(Backup.LeadOfficer(world));
            DialogueFloor.Say(
                world,
                new Line { type = "speak", who = "officer", text = text, oi = oi > 0 ? oi : (double?)null },
                new SayOpts { how = "remark" }
            );
        }

        /// <summary>What is lying about for him to find, not found yet.</summary>
        internal static LootResult Loot(World world)
        {
            var g = world.groundGun;
            var z = world.tossed;
            if (z != null && world.t - z.at <= FLY_S + Types.DT) return null;
            var seen = world.k9.found ?? new List<string>();
            var gun = g.item == "knife" ? "knife" : "gun";
            if (g.visible && !seen.Contains(gun)) return new LootResult { what = gun, at = new Vec3(g.pos) { y = 0 } };
            if (z?.what == "bag" && !seen.Contains("bag"))
                return new LootResult { what = "bag", at = new Vec3(z.to) { y = 0 } };
            return null;
        }

        /// <summary>Quiet enough to go looking: nobody running or fighting, and nobody loose beside the thing.</summary>
        internal static bool Quiet(World world, Vec3 at) =>
            !Suspects.AllSuspects(world).Exists(
                d => d.state == "flee"
                && !d.escaped
                || d.state == "struggling"
                || Suspects.Unresolved(d)
                && d.hp > 0
                && SharedMath.Dist2d(d.pos, at) < CLEAR_M
            );

        /// <summary>Walks him to within `near` of `to`; true once there (or as near as he can get).</summary>
        public static bool GoTo(World world, Vec3 to, double near, double speed)
        {
            var k = world.k9;
            if (SharedMath.Dist2d(k.dog.pos, to) <= near) return true;
            if (k.path.Count == 0 || world.t >= (k.pathAt ?? 0))
            {
                var path = Nav.FindPath(world.level, k.dog.pos, to);
                if (!Js.Truthy(path?.Count)) return true;
                k.path = path;
                k.pathAt = world.t + 0.5;
            }
            var s = WalkRules.WalkStep(world, k.dog.pos, k.path, speed, 0.25);
            k.dog.yaw = s.yaw;
            return s.arrived;
        }

        internal static void Face(K9Unit k, Vec3 p)
        {
            if (SharedMath.Dist2d(k.dog.pos, p) > 0.05) k.dog.yaw = V8.Atan2(p.x - k.dog.pos.x, p.z - k.dog.pos.z);
        }

        /// <summary>Called to a call with no stopped car to sniff: straight to the officer who wanted him.</summary>
        internal static bool Arriving(World world)
        {
            var k = world.k9;
            if (k.asked != true || k.phase != "waiting" && k.toOfficer != true) return false;
            if (k.phase == "waiting")
            {
                if (world.t < k.at) return true;
                if (world.mission.ended)
                {
                    k.phase = "gone";
                    return true;
                }
                // Somebody is waving a weapon about: he stays in the car until that is over.
                if (Armed(world)) return true;
                if (StopRules.IsStop(world)
                    && world.driver.state == "in_car"
                    && Points.PointAt(world, "suspectCar") != null)
                    return false;
                k.toOfficer = true;
                k.phase = "approach";
                k.since = world.t;
                k.path = new List<Vec3>();
                world.events.Add(new SimEvent { t = world.t, type = "k9", result = "arrived" });
                MissionRules.Radio(world, Dice(world, 0x4e2e).Pick(HERE_LINES));
            }
            var held = Armed(world);
            k.dog.mode = held ? "stand" : "walk";
            if (!held && (GoTo(world, Backup.LeadOfficer(world).pos, 2.2, RUN) || world.t - k.since > LEG_S))
            {
                k.toOfficer = null;
                k.phase = "result";
                k.since = world.t;
                k.path = new List<Vec3>();
                k.dog.mode = "sit";
            }
            return true;
        }

        /// <summary>A reachable spot a few metres off, where the wrong thing turns up.</summary>
        internal static Vec3 Elsewhere(World world, Rng rng, Vec3 at)
        {
            for (int i = 0; i < 8; i++)
            {
                var a = rng.Range(0, Math.PI * 2);
                var r = rng.Range(3, 6);
                var p = new Vec3 { x = at.x + V8.Sin(a) * r, y = 0, z = at.z + V8.Cos(a) * r };
                if (Nav.Walkable(world.level, p, p)
                    && Quiet(world, p)
                    && Nav.FindPath(world.level, world.k9.dog.pos, p) != null)
                    return p;
            }
            return null;
        }

        internal static bool Begin(World world)
        {
            var k = world.k9;
            var what = Loot(world);
            if (what == null || !Quiet(world, what.at) || Nav.FindPath(world.level, k.dog.pos, what.at) == null)
                return false;
            k.found = new List<string>(k.found ?? new List<string>()) { what.what };
            var rng = Dice(world, 0xb15c17 + k.found.Count);
            var f = new K9Find(what) { leg = "seek", since = world.t };
            if (rng.Next() < WRONG_CHANCE)
            {
                var spot = Elsewhere(world, rng, what.at);
                if (spot != null) (f.leg, f.spot, f.wrong) = ("fetch", spot, rng.Pick(WRONG_THINGS.Keys()));
            }
            k.find = f;
            k.phase = "result";
            k.path = new List<Vec3>();
            return true;
        }

        internal static void Next(World world, string leg)
        {
            var k = world.k9;
            k.find.leg = leg;
            k.find.since = world.t;
            k.path = new List<Vec3>();
        }

        internal static void Done(World world, string mode)
        {
            var k = world.k9;
            k.find = null;
            k.path = new List<Vec3>();
            k.phase = "result";
            k.since = world.t;
            k.dog.mode = mode;
        }

        /// <summary>Called off after a runner: whatever is in his mouth is dropped, and he looks for the real thing again later.</summary>
        public static void DropFind(World world)
        {
            var f = world.k9.find;
            if (f == null) return;
            if (f.leg == "over")
            {
                world.k9.find = null;
                return;
            }
            f.item = null;
            f.leg = "seek";
            f.since = world.t;
        }

        /// <summary>Nose down for the last couple of metres.</summary>
        internal static bool NoseTo(World world, Vec3 to)
        {
            var near = SharedMath.Dist2d(world.k9.dog.pos, to) < 2.4;
            world.k9.dog.mode = near ? "sniff" : "walk";
            return GoTo(world, to, 0.55, near ? K9.SNIFF : K9.TROT);
        }

        /// <summary>Runs his arrival when called, and his finds. True while he is busy with it (the rest of his visit waits).</summary>
        public static bool UpdateFind(World world)
        {
            if (!OrdinaryCall(world)) return false;
            if (Arriving(world)) return true;
            var k = world.k9;
            if (k.phase != "result" && k.phase != "leaving") return false;
            if (Armed(world))
            {
                if (k.find == null) return false;
                k.find.since += Types.DT;
                k.dog.mode = "stand";
                return true;
            }
            if (k.find == null && !Begin(world)) return false;
            var f = k.find;
            var late = world.t - f.since > LEG_S;
            // Somebody picked it up before he got to it.
            if (new List<string> { "seek", "nose", "over" }.Contains(f.leg)
                && f.what != "bag"
                && !world.groundGun.visible)
            {
                Done(world, f.leg == "over" ? "play" : "stand");
                return true;
            }
            switch (f.leg)
            {
                case "fetch":
                    if (NoseTo(world, f.spot) || late)
                    {
                        f.item = f.wrong;
                        Next(world, "bring");
                    }
                    break;
                case "bring":
                    k.dog.mode = "walk";
                    if (GoTo(world, Backup.LeadOfficer(world).pos, 1.4, K9.TROT) || late)
                    {
                        Next(world, "show");
                        OfficerLine(world, WRONG_THINGS[f.wrong]);
                    }
                    break;
                case "show":
                    k.dog.mode = "sit";
                    Face(k, Backup.LeadOfficer(world).pos);
                    if (world.t - f.since > SHOW_S)
                    {
                        var pos = k.dog.pos;
                        var yaw = k.dog.yaw;
                        var at = new Vec3 { x = pos.x + V8.Sin(yaw) * 0.6, y = 0.01, z = pos.z + V8.Cos(yaw) * 0.6 };
                        world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                            new Litter { item = f.item, pos = at, ry = yaw },
                        };
                        f.item = null;
                        Next(world, "seek");
                    }
                    break;
                case "seek":
                    if (NoseTo(world, f.at)) Next(world, "nose");
                    else if (late) Done(world, "stand");
                    break;
                case "nose":
                    k.dog.mode = "sniff";
                    Face(k, f.at);
                    if (world.t - f.since > NOSE_S)
                    {
                        Next(world, "over");
                        // The same alert a sniff gives: Internal Affairs already counts it as evidence.
                        world.events.Add(new SimEvent { t = world.t, type = "k9", result = "alert" });
                        MissionRules.Radio(world, FOUND_LINES[f.what]);
                        var d = Suspects.MainSuspect(world);
                        var his = f.what == "bag"
                        && world.tossed?.si == 0
                        && !d.escaped
                        && d.hp > 0;
                        if (his && SharedMath.Dist2d(d.pos, Backup.LeadOfficer(world).pos) < 15)
                            DialogueFloor.Say(
                                world,
                                new Line {
                                    type = "speak",
                                    who = "driver",
                                    text = Dice(world, 0xde27).Pick(DENY_LINES),
                                },
                                new SayOpts { how = "remark" }
                            );
                    }
                    break;
                case "over":
                    k.dog.mode = "stand";
                    Face(k, f.at);
                    if (f.what == "bag" && world.t - f.since > BAG_S)
                    {
                        world.litter = world.litter.Filter((_, i) => i != world.tossed.li);
                        Done(world, "play");
                    }
                    else if (world.t - f.since > GUARD_S) Done(world, "stand");
                    break;
            }
            return true;
        }
    }
}
