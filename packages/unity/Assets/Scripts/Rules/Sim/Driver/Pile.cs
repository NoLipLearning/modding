// From packages/sim/src/driver/pile.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Pile
    {
        /// <summary>One swing: up, down, and back on guard (s). Things land `land` seconds in.</summary>
        public double up;
        public double land;
        public double strike;
        public double swing;
        /// <summary>Every so many times one of them is hit, they go over, and are up again after this long.</summary>
        public double over;
        public double @out;
        /// <summary>Close enough to their own spot to fight from it.</summary>
        public double near;
        /// <summary>An arm and a fish (m).</summary>
        public double reach;
    }

    public sealed partial class DriverPilePile
    {
        /// <summary>Where each of them fights from.</summary>
        public Table<XZ> spots;
        /// <summary>Who is swinging at whom, since when; `n` counts the swings.</summary>
        public double n;
        public double from;
        public string by;
        public string to;
        public bool? landed;
        /// <summary>How often each of them has been hit.</summary>
        public Table<double?> hits;
        public bool? over;
    }

    public sealed partial class NextResult
    {
        public string by;
        public string to;
    }

    public sealed partial class InPileResult
    {
        public List<double> pose;
        public double yaw;
        public XZ to;
        public double k;
    }

    public static class DriverPile
    {
        /// <summary>
        /// The rest of a bar fight (Eric, Dec 24: "more intense and closer together"): whoever has `brawls` in the call is
        /// in the pile round the two who started it, with whatever was in reach. One swing at a time, each with room for the
        /// arm and the thing in it, so nobody is hit through somebody else. It ends the moment the two are pulled apart.
        /// </summary>
        public static readonly Pile PILE = new Pile {
            up = 0.5,
            land = 0.6,
            strike = 0.85,
            swing = 1.15,
            over = 3,
            @out = 1.6,
            near = 0.18,
            reach = 1.45,
        };

        // The arm is out far enough that the fish never goes through its owner's own face (pile.qa.test.ts).
        public static readonly List<double> GUARD = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.92,
                ["spineX"] = 0.18,
                ["spineY"] = -0.25,
                ["shRx"] = -1.4,
                ["shRz"] = -0.8,
                ["elR"] = -0.5,
                ["shLx"] = -0.95,
                ["shLz"] = 0.35,
                ["elL"] = -1.45,
                ["kneeL"] = 0.3,
                ["hipLx"] = -0.3,
                ["kneeR"] = 0.2,
            }
        );

        internal static readonly List<double> RAISE = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.94,
                ["spineX"] = -0.2,
                ["spineY"] = 0,
                ["shRx"] = -2.4,
                ["shRz"] = -0.4,
                ["elR"] = 0,
                ["shLx"] = -0.8,
                ["shLz"] = 0.3,
                ["elL"] = -0.8,
                ["kneeR"] = 0.3,
            }
        );

        internal static readonly List<double> CHOP = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.9,
                ["spineX"] = 0.6,
                ["spineY"] = 0.35,
                ["shRx"] = -1.2,
                ["shRz"] = -0.4,
                ["elR"] = -0.5,
                ["shLx"] = 0.4,
                ["shLz"] = 0.5,
                ["elL"] = -0.6,
                ["kneeL"] = 0.4,
                ["hipLx"] = -0.5,
            }
        );

        internal static readonly List<double> HURT = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.9,
                ["spineX"] = 0.4,
                ["headX"] = 0.25,
                ["shRx"] = -1.4,
                ["shLx"] = -1.2,
                ["elR"] = -0.5,
                ["elL"] = -1.9,
                ["shRz"] = -0.9,
            }
        );

        /// <summary>Leaning back into it against somebody's grip, both arms out at the other man.</summary>
        public static readonly List<double> HAULED = SkeletonRules.Pose(
            new Table<double?> {
                ["hipsY"] = 0.93,
                ["spineX"] = 0.28,
                ["spineY"] = 0.2,
                ["headX"] = -0.15,
                ["shRx"] = -1.25,
                ["shRz"] = -0.35,
                ["elR"] = -0.35,
                ["shLx"] = -0.95,
                ["shLz"] = 0.4,
                ["elL"] = -0.6,
                ["kneeL"] = 0.35,
                ["hipLx"] = -0.35,
                ["kneeR"] = 0.15,
            }
        );

        /// <summary>What each of them got hold of, by the order they stand in.</summary>
        internal static List<CivilianDef> Brawlers(World world) =>
            (world.incident.civilians ?? new List<CivilianDef>()).FindAll(d => Js.Truthy(d.brawls));

        internal static Civilian Civ(World world, string id) => world.civilians.Find(c => c.id == id);

        /// <summary>Up close from the start: two on one side, one on the other, a metre from whoever they are after.</summary>
        public static void StartPile(World world)
        {
            var d = world.driver;
            // Part of the staging: without the call's scenes they are only three more people in the bar.
            if (world.incident.scenes == null) return;
            var foe = Js.Truthy(d.brawl) ? Civ(world, d.brawl) : null;
            var all = Brawlers(world).FlatMap(
                def => Js.ListOf<Civilian>((object)Civ(world, def.id) ?? new List<Civilian>())
            );
            if (foe == null || all.Count == 0) return;
            var l = Js.Or(SharedMath.Dist2d(foe.pos, d.pos), 1);
            var u = new XZ { x = (d.pos.x - foe.pos.x) / l, z = (d.pos.z - foe.pos.z) / l };
            var solids = StopCar.GeometryNow(world).solids;
            Vec3 At(double side, double along, double off) =>
                new Vec3 {
                    x = foe.pos.x + u.x * along - u.z * off * side,
                    y = foe.pos.y,
                    z = foe.pos.z + u.z * along + u.x * off * side,
                };
            List<Vec3> Lay(double side) =>
                new List<Vec3> { At(side, -0.1, 1.05), At(side, 0.95, 1.12), At(-side, 0.45, 0.98) };
            // The two on the side with the room.
            double Pushed(double side) =>
                Lay(side).Reduce(
                    0d,
                    (sum, p, i) =>
                    {
                        var q = new Vec3(p);
                        Player.Collide(q, 0.3, solids, PersonalSpace.ANYWHERE);
                        return sum + SharedMath.Dist2d(p, q) * (i < 2 ? 3 : 1);
                    }
                );
            var spots = Lay(Pushed(1) <= Pushed(-1) ? 1 : -1);
            var pile = new DriverPilePile {
                spots = new Table<XZ>(),
                n = 0,
                from = world.t,
                hits = new Table<double?>(),
            };
            all.Slice(0, spots.Count).ForAll(
                (c, i) =>
                {
                    var p = spots[(int)i];
                    Player.Collide(p, 0.3, solids, PersonalSpace.ANYWHERE);
                    c.pos.Assign(p);
                    pile.spots[c.id] = new XZ { x = p.x, z = p.z };
                    c.yaw = V8.Atan2(foe.pos.x - p.x, foe.pos.z - p.z);
                    c.pose = GUARD.Slice();
                    c.blend = GUARD.Slice();
                    var def = Brawlers(world).Find(b => b.id == c.id);
                    StageRules.RunAct(world, new PersonAct { who = c.id, face = "furious" });
                    c.stage = Js.Make(new StageBody { body = "stand", arms = "free", busy = false }, o1 =>
                    {
                        o1.Assign(c.stage);
                        o1.hold = def.brawls;
                        if (Js.Truthy(def.cap)) {
                            o1.wear = new List<string> { "bareHead", def.cap };
                        }
                    });
                }
            );
            world.pile = pile;
        }

        internal static bool UpFor(World world, string id)
        {
            var c = Civ(world, id);
            return c != null && c.state == "idle" && !c.scared && world.bodies?[id] == null && world.reels?[id] == null;
        }

        /// <summary>On their spot and able to fight.</summary>
        internal static bool Ready(World world, string id)
        {
            var s = world.pile?.spots[id];
            return s != null && UpFor(world, id) && V8.Hypot(
                Civ(world, id).pos.x - s.x,
                Civ(world, id).pos.z - s.z
            ) < 0.35;
        }

        /// <summary>Whose turn it is: the first two go at each other, the third at the two in the middle.</summary>
        internal static NextResult Next(World world, DriverPilePile p)
        {
            var part1 = p.spots.Keys();
            var a = part1.At(0);
            var b = part1.At(1);
            var c = part1.At(2);
            var mid = p.n % 4 == 1 ? world.driver.brawl : "driver";
            var turns = new List<object> {
                Js.Truthy(a)
                && Js.Truthy(b) ? new List<string> { a, b } : null,
                Js.Truthy(c) ? new List<string> { c, mid } : null,
                Js.Truthy(a)
                && Js.Truthy(b) ? new List<string> { b, a } : null,
                Js.Truthy(c) ? new List<string> { c, mid } : null,
            };
            for (int i = 0; i < 4; i++)
            {
                object t = turns.At((p.n + i) % 4);
                if (!Js.Truthy(t)) continue;
                var part2 = Js.ListOf<string>(t);
                var by = part2.At(0);
                var to = part2.At(1);
                if (!Ready(world, by) || DriverPull.IsHeld(world, by) || DriverPull.IsHeld(world, to)) continue;
                if (p.spots[to] != null && !Ready(world, to)) continue;
                // Not across the big man's own punch.
                if (p.spots[to] == null && (Tells.WindingUp(world.driver, "swing") || world.driver.punchT > 0))
                    continue;
                p.n += i;
                return new NextResult { by = by, to = to };
            }
            return null;
        }

        /// <summary>The hats end up on the wrong heads, and a shoe comes off.</summary>
        internal static void MixUp(World world, Civilian by, Civilian to)
        {
            string Hat(Civilian c) => c.stage?.wear?.Find(w => w.Starts("hat:"));
            var x = Hat(by);
            var y = Hat(to);
            void Swap(Civilian c, string off = null, string on = null)
            {
                c.stage = new StageBody(c.stage) {
                    wear = new List<string>((c.stage?.wear ?? new List<string>()).FindAll(
                        w => w != off
                    )) { Js.Spread(Js.Truthy(on) ? new List<string> { on } : new List<string>()) },
                };
            }
            if (Js.Truthy(x) && Js.Truthy(y))
            {
                Swap(by, x, y);
                Swap(to, y, x);
            }
            if (to.stage?.wear?.Contains("sockL") != true)
            {
                Swap(to, null, "sockL");
                world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                    new Litter {
                        item = "lostShoe",
                        pos = new Vec3 { x = to.pos.x, y = 0.01, z = to.pos.z },
                        ry = world.t % 6,
                    },
                };
            }
        }

        internal static void Land(World world, DriverPilePile p, Civilian by)
        {
            p.landed = true;
            var id = p.to;
            // They moved: a big swing at nothing.
            var at = id == "driver" ? world.driver.pos : Civ(world, id)?.pos;
            if (at == null || SharedMath.Dist2d(at, by.pos) > PILE.reach) return;
            world.events.Add(new SimEvent { t = world.t, type = "brawlHit", by = by.id, id = id });
            var to = Civ(world, id);
            if (to == null) return;
            to.stagger = 0.5;
            if (p.spots[id] == null) return;
            var n = p.hits[id] = (p.hits[id] ?? 0) + 1;
            if (n.Value % PILE.over != 1) return;
            // Over they go, away from the others.
            var l = Js.Or(SharedMath.Dist2d(by.pos, to.pos), 1);
            var x = (to.pos.x - by.pos.x) / l;
            var z = (to.pos.z - by.pos.z) / l;
            MixUp(world, by, to);
            Bodies.DropPerson(
                world,
                id,
                "fall",
                new Drop {
                    up = PILE.@out,
                    thrown = new BlowThrown {
                        vel = new Vec3 { x = x * 2.4, y = 1.7, z = z * 2.4 },
                        at = RagdollBody.P.neck,
                    },
                }
            );
            to.state = "down";
            to.t = 0;
        }

        /// <summary>Pulled apart: suddenly nobody here was ever fighting.</summary>
        internal static void CalmDown(World world, DriverPilePile p)
        {
            p.over = true;
            p.spots.Keys().ForAll(
                id =>
                {
                    var c = Civ(world, id);
                    var s = c?.stage;
                    if (c == null || s == null || c.scared || c.state == "gone") return;
                    StageRules.RunAct(world, new PersonAct { who = id, face = null });
                    if (s.hold == "trafficCone")
                    {
                        // It was a hat all along.
                        s.wear = new List<string>((s.wear ?? new List<string>()).FindAll(
                            w => !w.Starts("hat:")
                        )) { "coneHat" };
                        s.hold = null;
                        s.busy = true;
                        s.arms = "foldArms";
                        s.shy = true;
                    }
                    else if (s.hold == "foldingChair")
                    {
                        var y = c.yaw;
                        world.litter = new List<Litter>(world.litter ?? new List<Litter>()) {
                            new Litter {
                                item = s.hold,
                                pos = new Vec3 {
                                    x = c.pos.x + V8.Sin(y) * 0.4,
                                    y = 0.01,
                                    z = c.pos.z + V8.Cos(y) * 0.4,
                                },
                                ry = y,
                            },
                        };
                        s.hold = null;
                        s.busy = true;
                        s.arms = "holdNose";
                    }
                }
            );
        }

        /// <summary>Once a tick: whose swing it is, and what it hits.</summary>
        public static void UpdatePile(World world)
        {
            var p = world.pile;
            if (p == null || p.over == true) return;
            if (!Js.Truthy(world.driver.brawl))
            {
                CalmDown(world, p);
                return;
            }
            var s = world.t - p.from;
            var by = Js.Truthy(p.by) ? Civ(world, p.by) : null;
            if (by != null && s < PILE.swing && UpFor(world, by.id))
            {
                if (p.landed != true && s >= PILE.land) Land(world, p, by);
                return;
            }
            var turn = Next(world, p);
            p.by = null;
            p.to = null;
            p.landed = null;
            if (turn == null) return;
            p.Assign(turn);
            p.from = world.t;
            p.n = p.n + 1;
        }

        /// <summary>What somebody in the pile does this tick; null when they are not (or no longer) in it.</summary>
        public static InPileResult InPile(World world, Civilian c)
        {
            var p = world.pile;
            var drag = DriverPull.PulledTo(world, c.id);
            if (drag != null && !c.scared)
            {
                // Hauled off by an officer, still looking at whoever he was hitting; or on his way back to it.
                var off = V8.Hypot(drag.x - c.pos.x, drag.z - c.pos.z);
                var d = world.driver.pos;
                return new InPileResult {
                    pose = DriverPull.IsHeld(world, c.id) ? HAULED : GUARD,
                    yaw = V8.Atan2(d.x - c.pos.x, d.z - c.pos.z),
                    to = off > 0.12 ? drag : null,
                    k = 8,
                };
            }
            var spot = p?.spots[c.id];
            if (p == null || p.over == true || spot == null || !Js.Truthy(world.driver.brawl) || c.scared) return null;
            var part1 = p.spots.Keys();
            var a = part1.At(0);
            var b = part1.At(1);
            var swing = p.by == c.id;
            var foe = swing ? p.to : c.id == a && Js.Truthy(b) ? b : c.id == b ? a : world.driver.brawl;
            var at = foe == "driver" ? world.driver.pos : Civ(world, foe)?.pos;
            var yaw = at != null ? V8.Atan2(at.x - c.pos.x, at.z - c.pos.z) : c.yaw;
            var s = world.t - p.from;
            var off1 = V8.Hypot(spot.x - c.pos.x, spot.z - c.pos.z);
            if (off1 > PILE.near)
                return new InPileResult {
                    pose = GUARD,
                    yaw = V8.Atan2(spot.x - c.pos.x, spot.z - c.pos.z),
                    to = spot,
                    k = 8,
                };
            if (c.stagger > 0) return new InPileResult { pose = HURT, yaw = yaw, k = 14 };
            if (swing && s < PILE.strike)
                return new InPileResult { pose = s < PILE.up ? RAISE : CHOP, yaw = yaw, k = s < PILE.up ? 9 : 24 };
            return new InPileResult { pose = GUARD, yaw = yaw, k = 8 };
        }
    }
}
