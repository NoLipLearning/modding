// From packages/sim/src/emsVan.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CabGrip
    {
        public double r;
        public double y;
    }

    public static class EmsVan
    {
        /// <summary>The two medics and their ambulance: getting in and out, its back doors, and the stretcher through them.</summary>
        /// <summary>How high the floor in the back is (m).</summary>
        internal const double FLOOR = 0.56;

        /// <summary>Where whoever works the back doors walks up to, up close to the handles, and out of the way of them.</summary>
        internal static readonly double AT_DOORS = EmsDoors.BACK - 0.95;

        internal static readonly double CLOSE = EmsDoors.BACK - 0.34;

        internal static readonly double CLEAR = EmsDoors.BACK - 0.98;

        /// <summary>Beside the door that is shut next, well clear of whoever climbs in.</summary>
        internal static readonly XZ BY_LEAF = new XZ { x = 1.23, z = EmsDoors.BACK - 1.22 };

        /// <summary>Where they stand with the stretcher right out of it.</summary>
        public static readonly double AT_BACK = EmsDoors.BACK - 2.6;

        /// <summary>And with it right in.</summary>
        internal static readonly double STOWED = EmsDoors.BACK - 0.22;

        /// <summary>The one who isn't pushing waits here: clear of the doors as they swing.</summary>
        public static readonly XZ ASIDE = new XZ { x = 1.3, z = EmsDoors.BACK - 1.6 };

        internal const string TAIL = "tail";

        public static bool IsMoving(Vehicle car) => Math.Abs(car.speed) > 0.3;

        /// <summary>Sits a medic in it.</summary>
        public static void Seat(World world, Vehicle car, Medic m, string where)
        {
            HopFrom(world, m);
            var part1 = VehicleRules.SeatsIn(car);
            var wheel = part1.At(0);
            var side = part1.At(1);
            m.path = new List<Vec3>();
            m.goal = null;
            m.seat = where == "back"
                ? new MedicSeat { x = -0.68, z = -1.35, turn = Math.PI / 2 }
                : new MedicSeat(where == "wheel" ? wheel : side) { turn = 0 };
            m.act = where == "wheel" ? "drive" : where == "side" ? "ride" : "attend";
        }

        /// <summary>Whoever is sat in it goes where it goes.</summary>
        public static void Ride(World world, Vehicle car, Medic m)
        {
            if (m.seat == null || car == null) return;
            var up = m.act == "attend" ? FLOOR - 0.12 : VehicleRules.VAN_PERCH;
            HopTo(world, m, VehicleRules.CarPoint(car, m.seat), SharedMath.WrapAngle(car.yaw + m.seat.turn), up);
            var pose = EmsPose.MedicPose(m.act, world.t).Slice();
            // In: the door after them, pulled by its handle.
            var d = m.door;
            if (d?.way == "in" && m.hop == null)
            {
                d.sat ??= world.t;
                var t = world.t - d.sat.Value;
                var leaf = LeafOf(d.side);
                EmsDoors.Swing(
                    car,
                    leaf,
                    Math.Min(EmsDoors.LeafAt(car, leaf), EmsDoors.CAB_OPEN * (1 - EmsPose.Ease((t - 0.12) / 0.38)))
                );
                if (Js.Truthy(d.side))
                {
                    EmsDoors.Hold(
                        car,
                        m,
                        pose,
                        Js.Make(new StandGrips { hand = d.side > 0 ? "L" : "R", leaf = leaf }, o1 =>
                        {
                            o1.Assign(CAB_GRIP);
                            o1.k = Math.Min(t / 0.15, (0.62 - t) / 0.15);
                        })
                    );
                }
                if (t > 0.62) m.door = null;
            }
            EmsCrew.Settle(m, pose, d != null ? 18 : 10);
        }

        /// <summary>The door they use on that side (at the back, the one on the bench's side).</summary>
        internal static double LeafOf(double side) => side > 0 ? 2 : side < 0 ? 3 : 1;

        internal static readonly CabGrip CAB_GRIP = new CabGrip {
            r = EmsDoors.HINGE.cab.edge,
            y = EmsDoors.HINGE.cab.y,
        };

        /// <summary>Seconds into or out of a seat.</summary>
        internal const double HOP_S = 0.5;

        internal static void HopFrom(World world, Medic m)
        {
            m.hop = new MedicHop { pos = new Vec3(m.pos), yaw = m.yaw, up = m.up ?? 0, at = world.t };
        }

        /// <summary>Part of the way there, or all of it once the time is up.</summary>
        internal static void HopTo(World world, Medic m, Vec3 pos, double yaw, double up)
        {
            var h = m.hop;
            var k = h != null ? EmsPose.Ease((world.t - h.at) / HOP_S) : 1;
            if (h == null || k >= 1)
            {
                m.hop = null;
                m.pos = pos;
                m.yaw = yaw;
                m.up = up;
                return;
            }
            m.pos = new Vec3 { x = h.pos.x + (pos.x - h.pos.x) * k, y = 0, z = h.pos.z + (pos.z - h.pos.z) * k };
            m.yaw = SharedMath.WrapAngle(h.yaw + SharedMath.WrapAngle(yaw - h.yaw) * k);
            m.up = h.up + (up - h.up) * k;
        }

        /// <summary>Seconds till the cab door is open enough to step out; and from their feet landing to its being shut.</summary>
        internal const double DOOR_S = 0.38;

        internal const double SHUT_S = 0.62;

        /// <summary>Beside the cab, in its own frame (the driver's side): where they land, and out of the way of the door.</summary>
        internal static readonly XZ LAND = new XZ { x = 1.45, z = 0.78 };

        internal static readonly XZ BY_CAB = new XZ { x = 1.78, z = 0.66 };

        /// <summary>
        /// Getting out of the cab: its door open, a step down, and the door shut behind them. True while they are at it:
        /// nothing else moves them.
        /// </summary>
        public static bool Hopping(World world, Medic m)
        {
            if (m.seat != null || m.@out == null) return false;
            var d = m.door;
            var car = d != null ? world.cars.Find(
                c => c.ambulance == true
                && c.engine != true
                && SharedMath.Dist2d(c.pos, m.pos) < 4
            ) : null;
            if (d != null && car != null && Js.Truthy(d.side))
            {
                var t = world.t - d.at;
                var leaf = LeafOf(d.side);
                var s = d.side;
                var hand = s > 0 ? "L" : "R";
                var down = t - DOOR_S - HOP_S;
                if (down < 0)
                {
                    EmsDoors.Swing(car, leaf, EmsDoors.CAB_OPEN * EmsPose.Ease(t / DOOR_S));
                    HopTo(world, m, m.@out.land, car.yaw, 0);
                    if (t > DOOR_S && m.act != "stepOut") (m.act, m.since) = ("stepOut", world.t);
                    var pose = EmsPose.MedicPose(
                        t > DOOR_S ? "stepOut" : "ride",
                        t > DOOR_S ? world.t - m.since : world.t
                    ).Slice();
                    EmsDoors.Hold(
                        car,
                        m,
                        pose,
                        Js.Make(new StandGrips { hand = hand, leaf = leaf }, o1 =>
                        {
                            o1.Assign(CAB_GRIP);
                            o1.k = Math.Min(t / 0.12, 1);
                        })
                    );
                    EmsCrew.Settle(m, pose, 18);
                    return true;
                }
                m.hop = null;
                if (down < SHUT_S)
                {
                    // Back out of its way, and it swings shut past them.
                    var k = EmsPose.Ease(down / 0.42);
                    EmsDoors.Swing(car, leaf, EmsDoors.CAB_OPEN * (1 - EmsPose.Ease((down - 0.12) / 0.4)));
                    var from = EmsCrew.ToLocal(car, m.@out.land);
                    var to = EmsCrew.ToLocal(car, m.@out.pos);
                    var spot = new MedicSeat {
                        x = from.x + (to.x - from.x) * k,
                        z = from.z + (to.z - from.z) * k,
                        turn = -s * 0.75 * k,
                    };
                    var grip = Math.Min(1, (0.48 - down) / 0.12);
                    EmsDoors.Stand(
                        world,
                        car,
                        m,
                        spot,
                        "cabDoor",
                        new List<StandGrips> {
                            Js.Make(new StandGrips { hand = s > 0 ? "R" : "L", leaf = leaf }, o2 =>
                            {
                                o2.Assign(CAB_GRIP);
                                o2.k = grip;
                            }),
                        }
                    );
                    m.up = null;
                    return true;
                }
                EmsDoors.Swing(car, leaf, 0);
            }
            m.act = "stand";
            m.door = null;
            m.hop = null;
            m.@out = null;
            m.up = null;
            // The way they planned from their seat starts here now.
            m.goal = null;
            m.path = new List<Vec3>();
            return false;
        }

        /// <summary>Out of the cab, beside their own door.</summary>
        public static void GetOut(World world, Vehicle car, Medic m, double side)
        {
            HopFrom(world, m);
            // Not before the door is open.
            m.hop.at = world.t + DOOR_S;
            m.door = new MedicDoor { side = side, way = "out", at = world.t };
            m.seat = null;
            // Parked up against a post or a hedge: beside it, not in it.
            Vec3 Clear(XZ at)
            {
                var p = VehicleRules.CarPoint(car, new XZ { x = side * at.x, z = at.z });
                Player.Collide(
                    p,
                    EmsCrew.RADIUS,
                    ColliderGrid.SolidsNearPoint(StopCar.GeometryNow(world).solids, p.x, p.z, 0.4),
                    world.level.bounds
                );
                return p;
            }
            m.@out = new MedicOut { pos = Clear(BY_CAB), yaw = car.yaw, land = Clear(LAND) };
            m.act = "stand";
        }

        /// <summary>Moves them by hand, facing the way the ambulance does: `z` behind its middle, `x` to its left.</summary>
        internal static void Put(World world, Vehicle car, Medic m, double x, double z, string act, double since)
        {
            m.pos = VehicleRules.CarPoint(car, new XZ { x = x, z = z });
            m.yaw = car.yaw;
            m.path = new List<Vec3>();
            m.goal = null;
            if (m.act != act) m.since = since;
            m.act = act;
            EmsCrew.Settle(m, EmsPose.MedicPose(act, world.t - m.since));
        }

        /// <summary>With the stretcher this far out of the back, how high its wheels are, and how far its legs are down.</summary>
        public static void Threshold(EmsCall e, Vehicle car)
        {
            var s = V8.Sin(car.yaw);
            var c = V8.Cos(car.yaw);
            var z = (e.gurney.pos.x - car.pos.x) * s + (e.gurney.pos.z - car.pos.z) * c;
            // Its middle passes from well behind the bumper to just inside.
            var k = EmsPose.Ease((z - (EmsDoors.BACK - 1.1)) / 0.9);
            e.gurney.up = FLOOR * k;
            e.gurney.deck = EmsCare.DECK_HIGH + (EmsCare.DECK_LOW - EmsCare.DECK_HIGH) * k;
        }

        internal static readonly CabGrip BACK_GRIP = new CabGrip {
            r = EmsDoors.HINGE.back.handle,
            y = EmsDoors.HINGE.back.y,
        };

        /// <summary>Shutting one back door: they take it by its edge and walk it round, always behind it. `u` 0 to 1.</summary>
        internal static void ShutLeaf(World world, Vehicle car, Medic m, double leaf, double t, double secs)
        {
            double s = Js.Truthy(leaf) ? -1 : 1;
            EmsDoors.Swing(car, leaf, EmsDoors.OPEN * (1 - EmsPose.Ease(t / secs)));
            var a = EmsDoors.LeafAt(car, leaf);
            var edge = EmsDoors.OnLeaf(leaf, a, EmsDoors.HINGE.back.edge);
            var k = EmsPose.Ease((1.5 - a) / 1.5);
            EmsDoors.Stand(
                world,
                car,
                m,
                new StandSpot { x = edge.x - s * 0.25, z = BY_LEAF.z + (CLOSE - BY_LEAF.z) * k },
                "shut",
                new List<StandGrips> {
                    new StandGrips {
                        hand = s > 0 ? "L" : "R",
                        leaf = leaf,
                        r = EmsDoors.HINGE.back.edge,
                        y = EmsDoors.HINGE.back.y,
                        k = Math.Min(1, (t + 0.15) / 0.15),
                    },
                }
            );
        }

        /// <summary>The next step of a little routine, and how long this one has gone on.</summary>
        internal static void Next(World world, EmsCall e)
        {
            e.part++;
            e.partAt = world.t;
        }

        /// <summary>
        /// The driver, on scene: round to the back, doors open, stretcher out. True once they are behind it with the
        /// stretcher in their hands. Out of the scripted steps `m.busy` keeps the walking code off them.
        /// </summary>
        public static bool Unload(World world, EmsCall e, Vehicle car, Medic m)
        {
            var t = world.t - e.partAt;
            switch (e.part)
            {
                case 0:
                    if (!EmsCrew.GoTo(
                            world,
                            m,
                            VehicleRules.CarPoint(car, new XZ { x = 0, z = AT_DOORS }),
                            car.yaw,
                            12
                        ))
                        return false;
                    if (Math.Abs(SharedMath.WrapAngle(m.yaw - car.yaw)) > 0.25) return false;
                    e.gurney = new EmsCallGurney {
                        pos = VehicleRules.CarPoint(car, new XZ { x = 0, z = STOWED + EmsCrew.GURNEY_REACH }),
                        yaw = car.yaw,
                        visible = true,
                        up = FLOOR,
                        deck = EmsCare.DECK_LOW,
                    };
                    Next(world, e);
                    return false;
                case 1:
                {
                    // A step in, a hand on each handle, back with them, and let them fly.
                    m.busy = car.loading = true;
                    EmsDoors.Swing(car, 0, EmsDoors.OPEN * EmsPose.Ease((t - 0.36) / 0.8));
                    EmsDoors.Swing(car, 1, EmsDoors.OPEN * EmsPose.Ease((t - 0.44) / 0.8));
                    var back = EmsPose.Ease(EmsDoors.LeafAt(car, 0) / 0.75);
                    var z = t < 0.4
                        ? AT_DOORS + (CLOSE - AT_DOORS) * EmsPose.Ease(t / 0.34)
                        : CLOSE + (CLEAR - CLOSE) * back;
                    double Grip(double leaf) =>
                        Math.Min(Math.Min(t / 0.3, 1), (1.05 - EmsDoors.LeafAt(car, leaf)) / 0.25);
                    EmsDoors.Stand(
                        world,
                        car,
                        m,
                        new StandSpot { x = 0, z = z },
                        "doors",
                        new List<StandGrips> {
                            Js.Make(new StandGrips { hand = "L", leaf = 0 }, o1 =>
                            {
                                o1.Assign(BACK_GRIP);
                                o1.k = Grip(0);
                            }),
                            Js.Make(new StandGrips { hand = "R", leaf = 1 }, o2 =>
                            {
                                o2.Assign(BACK_GRIP);
                                o2.k = Grip(1);
                            }),
                        }
                    );
                    if (t > 1.4) Next(world, e);
                    return false;
                }
                case 2:
                {
                    // In for its handles, then back with it.
                    var k = EmsPose.Ease(t / 0.45);
                    car.loading = true;
                    Put(world, car, m, 0, CLEAR + (STOWED - CLEAR) * k, "push", world.t);
                    if (t > 0.55) Next(world, e);
                    return false;
                }
                default:
                {
                    var k = EmsPose.Ease(t / 1.5);
                    car.loading = true;
                    Put(world, car, m, 0, STOWED + (AT_BACK - STOWED) * k, "pull", world.t);
                    e.grip = true;
                    if (t < 1.5) return false;
                    m.busy = false;
                    m.act = "push";
                    m.since = world.t;
                    return true;
                }
            }
        }

        /// <summary>
        /// The stretcher into the back (with somebody on it: the other medic after them), doors shut, both aboard.
        /// True once they are ready to go.
        /// </summary>
        public static bool LoadUp(World world, EmsCall e, Vehicle car, Medic a, Medic b)
        {
            var t = world.t - e.partAt;
            var taking = e.held;
            if (e.part < 3) car.loading = true;
            var way = e.clear ?? 1;
            var part1 = way > 0 ? new List<double> { 0, 1 } : new List<double> { 1, 0 };
            var first = part1[0];
            var last = part1[1];
            switch (e.part)
            {
                case 0:
                {
                    var k = EmsPose.Ease(t / 1.4);
                    b.busy = true;
                    Put(world, car, b, 0, AT_BACK + (STOWED - AT_BACK) * k, "push", world.t);
                    e.grip = true;
                    car.rear = EmsDoors.OPEN;
                    if (t > 1.5)
                    {
                        // Out of it on the side their partner is not on, and that is the door they shut first.
                        var dx = a.pos.x - car.pos.x;
                        var dz = a.pos.z - car.pos.z;
                        e.clear = dx * V8.Cos(car.yaw) - dz * V8.Sin(car.yaw) > 0 ? -1 : 1;
                        Next(world, e);
                    }
                    return false;
                }
                case 1:
                {
                    // Right out of the way, beside the first door to shut, and only then does the other one get in.
                    e.grip = false;
                    var k = EmsPose.Ease((t - 0.32) / 0.6);
                    var z = STOWED + (BY_LEAF.z - STOWED) * EmsPose.Ease(t / 0.55);
                    EmsDoors.Stand(
                        world,
                        car,
                        b,
                        new StandSpot { x = way * BY_LEAF.x * k, z = z },
                        t < 0.3 ? "push" : "shut"
                    );
                    if (!taking)
                    {
                        if (t > 0.95) Next(world, e);
                        return false;
                    }
                    var up = (t - 0.6) / 1.7;
                    if (up < 0) return false;
                    a.busy = true;
                    // Up to the bumper, then one big step in between the doors and round to the bench.
                    var from = new XZ { x = -0.45, z = EmsDoors.BACK - 0.5 };
                    var to = new XZ { x = -0.62, z = -1.6 };
                    a.climbFrom ??= new Spot(a.pos) { yaw = a.yaw };
                    var f = EmsPose.Ease(up / 0.35);
                    var s = EmsPose.Ease((up - 0.35) / 0.5);
                    var at = VehicleRules.CarPoint(
                        car,
                        new XZ { x = from.x + (to.x - from.x) * s, z = from.z + (to.z - from.z) * s }
                    );
                    a.pos = new Vec3 {
                        x = a.climbFrom.x + (at.x - a.climbFrom.x) * f,
                        y = 0,
                        z = a.climbFrom.z + (at.z - a.climbFrom.z) * f,
                    };
                    a.up = FLOOR * EmsPose.Ease((up - 0.33) / 0.3);
                    var faces = SharedMath.WrapAngle(car.yaw - a.climbFrom.yaw) * f + Math.PI / 2 * EmsPose.Ease(
                        (up - 0.65) / 0.35
                    );
                    a.yaw = SharedMath.WrapAngle(a.climbFrom.yaw + faces);
                    if (a.act != "climb") a.since = world.t;
                    a.act = "climb";
                    EmsCrew.Settle(a, EmsPose.MedicPose("climb", world.t - a.since));
                    if (up >= 1)
                    {
                        a.busy = false;
                        Seat(world, car, a, "back");
                        Next(world, e);
                    }
                    return false;
                }
                case 2:
                {
                    // One door, across, the other one, and two slaps on it: good to go.
                    if (t < 0.7)
                    {
                        ShutLeaf(world, car, b, first, t, 0.7);
                        return false;
                    }
                    EmsDoors.Swing(car, first, 0);
                    if (t < 1.3)
                    {
                        var k = EmsPose.Ease((t - 0.7) / 0.6);
                        var x = way * (-0.22 + (0.22 - BY_LEAF.x) * k);
                        EmsDoors.Stand(
                            world,
                            car,
                            b,
                            new StandSpot { x = x, z = CLOSE + (BY_LEAF.z - CLOSE) * Math.Min(1, k * 1.5) },
                            "shut"
                        );
                        return false;
                    }
                    if (t < 2)
                    {
                        ShutLeaf(world, car, b, last, t - 1.3, 0.7);
                        return false;
                    }
                    EmsDoors.Swing(car, last, 0);
                    var slap = Math.Abs(V8.Sin((t - 2) / 0.5 * Math.PI * 2));
                    var flat = EmsDoors.OnLeaf(last, 0, 0.62);
                    var palm = VehicleRules.CarPoint(car, new XZ { x = flat.x, z = flat.z - 0.06 - 0.2 * slap });
                    EmsDoors.Stand(world, car, b, new StandSpot { x = way * 0.12, z = CLOSE }, "shut");
                    var pose = EmsPose.MedicPose("shut", 0).Slice();
                    EmsDoors.Reach(pose, new Vec3(b.pos), b.yaw, way > 0 ? "R" : "L", new Vec3(palm) { y = 1.22 });
                    EmsCrew.Settle(b, pose, 30);
                    if (t < 2.5) return false;
                    b.busy = false;
                    e.gurney.visible = false;
                    TookThem(world, e);
                    Next(world, e);
                    return false;
                }
                default:
                {
                    // Off without them? They stand there until it stops.
                    if (IsMoving(car))
                    {
                        foreach (var m in new List<Medic> { a, b })
                        {
                            if (m.door != null && m.seat == null)
                            {
                                m.door = null;
                                m.busy = false;
                            }
                        }
                        return false;
                    }
                    // An officer at the wheel of it: they don't argue, they get in the other side.
                    var taken = car.seats[0] >= 0;
                    if (taken && !e.done.Contains("lift"))
                    {
                        e.done.Add("lift");
                        EmsCare.MedicSay(
                            world,
                            "You're driving? Fine. Mercy General. The brakes are more of a suggestion."
                        );
                    }
                    if (a.seat == null && ClimbIn(world, car, a, car.seats[1] >= 0 ? "back" : "side"))
                        Seat(world, car, a, car.seats[1] >= 0 ? "back" : "side");
                    var mine = !taken
                        ? "wheel"
                        : car.seats[1] >= 0 || a.seat?.x == VehicleRules.SeatsIn(car)[1].x ? "back" : "side";
                    if (b.seat == null && ClimbIn(world, car, b, mine)) Seat(world, car, b, mine);
                    return new List<Medic> { a, b }.TrueForAll(m => m.seat != null && m.hop == null && m.door == null);
                }
            }
        }

        /// <summary>Seconds from a hand on the cab door to a foot on the step.</summary>
        internal const double OPEN_S = 0.55;

        /// <summary>To their door, and it open. True once they can get in: it is shut after them from the seat (`ride`).</summary>
        internal static bool ClimbIn(World world, Vehicle car, Medic m, string where)
        {
            double s = where == "wheel" ? 1 : where == "side" ? -1 : 0;
            if (m.door?.way != "in" || m.door.side != s)
            {
                var at = VehicleRules.CarPoint(
                    car,
                    Js.Truthy(s) ? new XZ { x = s * 1.75, z = 0.5 } : new XZ { x = 0, z = AT_DOORS }
                );
                if (!EmsCrew.GoTo(world, m, at, car.yaw - s * 0.7, 12) || SharedMath.Dist2d(m.pos, at) >= 4)
                    return false;
                m.door = new MedicDoor { side = s, way = "in", at = world.t };
                m.climbFrom = new Spot(m.pos) { yaw = m.yaw };
            }
            var t = world.t - m.door.at;
            var leaf = LeafOf(s);
            m.busy = true;
            EmsDoors.Swing(car, leaf, EmsDoors.CAB_OPEN * EmsPose.Ease((t - 0.18) / (OPEN_S - 0.18)));
            var to = Js.Truthy(s) ? new XZ { x = s * 1.36, z = 0.5 } : new XZ { x = 0, z = AT_DOORS };
            var k = EmsPose.Ease(t / 0.25);
            var r = Js.Truthy(s) ? EmsDoors.HINGE.cab.handle : EmsDoors.HINGE.back.handle;
            var y = Js.Truthy(s) ? EmsDoors.HINGE.cab.y : EmsDoors.HINGE.back.y;
            EmsDoors.Stand(
                world,
                car,
                m,
                new StandSpot(to) { turn = -s * 0.7 },
                "cabDoor",
                new List<StandGrips> {
                    new StandGrips { hand = s < 0 ? "L" : "R", leaf = leaf, r = r, y = y, k = t / 0.15 },
                }
            );
            var from = m.climbFrom ?? m.pos;
            m.pos = new Vec3 { x = from.x + (m.pos.x - from.x) * k, y = 0, z = from.z + (m.pos.z - from.z) * k };
            if (m.climbFrom != null)
                m.yaw = SharedMath.WrapAngle(m.climbFrom.yaw + SharedMath.WrapAngle(m.yaw - m.climbFrom.yaw) * k);
            if (t < OPEN_S) return false;
            m.climbFrom = null;
            m.busy = false;
            return true;
        }

        /// <summary>The doors are shut on whoever they came for: they go where the ambulance goes, and are off this call.</summary>
        public static void TookThem(World world, EmsCall e)
        {
            if (!e.held || !Js.Truthy(e.patient)) return;
            world.events.Add(new SimEvent { t = world.t, type = "emsTransport", patient = e.patient });
            EmsPatient.TakeAway(world, e.patient, e.@base);
            e.held = false;
            e.done.Add("took");
        }

        /// <summary>The other one is hurt in the middle of it: the stretcher is let down off the back of the ambulance.</summary>
        public static void RollOut(EmsCall e, Vehicle car)
        {
            if (car == null || !e.gurney.visible || !(e.gurney.up > 0)) return;
            e.gurney.pos = EmsCrew.Ahead(e.gurney.pos, e.gurney.yaw, -1.6 * Types.DT);
            Threshold(e, car);
        }

        /// <summary>The stretcher is where its pusher is, unless they have let go of it.</summary>
        public static void Follow(EmsCall e, Medic b, Vehicle car)
        {
            if (!e.gurney.visible || !e.grip) return;
            e.gurney.pos = new Vec3(EmsCrew.Ahead(b.pos, b.yaw, EmsCrew.CotReach(e.gurney.tilt ?? 0))) { y = 0 };
            e.gurney.yaw = b.yaw;
            if (car != null && (e.phase == "board" || !e.@out)) Threshold(e, car);
            else
            {
                e.gurney.up = 0;
                // Pumped back up to pushing height as they set off.
                if (b.path.Count != 0) e.gurney.deck = Math.Min(EmsCare.DECK_HIGH, e.gurney.deck + Types.DT * 0.6);
            }
        }

        /// <summary>Straight on (or back: -1), if there is a clear road that way: how far it can go (m), up to `far`.</summary>
        public static double RoadAhead(World world, Vehicle car, double far, double way = 1)
        {
            var probe = new Vehicle(car) { id = TAIL, pos = new Vec3(car.pos), seats = new List<double>() };
            var rest = world.cars;
            world.cars = rest.FindAll(c => c != car);
            double d = 0;
            while (d < far)
            {
                probe.pos = VehicleRules.CarPoint(car, new XZ { x = 0, z = way * (d + 1) });
                if (VehicleRules.CarBlocked(world, probe)) break;
                d++;
            }
            world.cars = rest;
            return d;
        }

        /// <summary>He keeps to one spot beside it for at least this long (s).</summary>
        internal const double SAME_SPOT = 0.8;

        /// <summary>Beside the stretcher as it goes, a hand on it: a spot that moves, so no planned path. True when there.</summary>
        public static void Alongside(World world, EmsCall e, Medic m, Medic b)
        {
            var g = e.gurney;
            var s = V8.Sin(g.yaw);
            var c = V8.Cos(g.yaw);
            double side = (m.pos.x - g.pos.x) * c - (m.pos.z - g.pos.z) * s >= 0 ? 1 : -1;
            Vec3 At(double x, double z) => new Vec3 { x = g.pos.x + x * c + z * s, y = 0, z = g.pos.z - x * s + z * c };
            // Level with their chest; with no room there, further back on the same side (never across, through whoever
            // is on it); through a door, or along a wall, behind whoever is pushing.
            // (And only where he can walk straight to it: behind a fence he held up the stretcher for five seconds.)
            bool Fits(Vec3 p) => Nav.Walkable(world.level, m.pos, p) && world.cars.TrueForAll(q => EmsCrew.Clearance(q, p) > 0.3);
            // (Level with the front of it before further back: as it swings in along the ambulance, the back is where it pinches.)
            var spots = new List<double> { 0.25, 0.9, 1.4, -0.7, -1.5 };
            // (The last one is behind them. Where he was a moment ago, if that will still do: between two he ran back and forth.)
            double pick = spots.FindIndex(z => Fits(At(side * 0.8, z)));
            if (pick < 0) pick = spots.Count;
            if (m.beside != null && pick != m.beside && world.t - m.besideAt < SAME_SPOT) pick = m.beside.Value;
            if (pick != m.beside) (m.beside, m.besideAt) = (pick, world.t);
            var to = pick < spots.Count ? At(side * 0.8, spots[(int)pick]) : At(side * 0.3, -EmsCrew.GURNEY_REACH - 0.8);
            var d = SharedMath.Dist2d(m.pos, to);
            if (d > 3 || pick == spots.Count && !Nav.Walkable(world.level, m.pos, to))
            {
                EmsCrew.GoTo(world, m, to, b.yaw);
                return;
            }
            m.path = new List<Vec3>();
            m.goal = null;
            // (Round an open door, not through it.)
            if (EmsCrew.RoundLeaf(world, m.pos, to, out _) is { } round) (to, d) = (round, SharedMath.Dist2d(m.pos, round));
            // Up to speed and down again, as anybody walks.
            var step = Math.Min(d, Math.Min(3.2, Math.Min(m.going + 0.4, Math.Max(0.6, d * 6))) * Types.DT);
            if (d > 0.05)
            {
                var p = new Vec3 {
                    x = m.pos.x + (to.x - m.pos.x) / d * step,
                    y = 0,
                    z = m.pos.z + (to.z - m.pos.z) / d * step,
                };
                if (EmsCrew.Standable(world, p)) m.pos = p;
            }
            m.face = b.yaw;
        }
    }
}
