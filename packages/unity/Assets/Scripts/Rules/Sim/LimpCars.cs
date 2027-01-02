// From packages/sim/src/limpCars.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class LimpAmongResult
    {
        public List<Box> colliders;
        public List<CarSolid> cars;
    }

    public static class LimpCars
    {
        /// <summary>Limp bodies and cars: which cars a body can touch, and what happens to it on one (see `carHit.ts`).</summary>
        /// <summary>They wait this long after they have come off a car before they try to get up.</summary>
        public const double OFF_CAR_S = 1.2;

        /// <summary>Touching a car now, or a moment ago.</summary>
        public static bool OnCar(Ragdoll rd) => (rd.onCar ?? 99) < 5;

        internal static bool Near(Ragdoll rd, double x, double z, double r) =>
            V8.Hypot(rd.pos[(int)(RagdollBody.P.pelvis * 3)] - x, rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)] - z) < r;

        /// <summary>Where a car stands: on a grassy hill it is up on the slope.</summary>
        internal static Vec3 Stands(World world, Vehicle car) =>
            new Vec3(car.pos) { y = car.pos.y + SharedTerrain.CarOnGround(world.level, car.pos, car.yaw).y };

        /// <summary>
        /// Something to sit on as it is drawn (`InteriorViews.cs`, `WorldDetails.cs`), in metres: how high the seat is and from where
        /// to where it goes (from the middle, the back is below 0), the arms (wide, high), and the back (its middle, how thick).
        /// Nothing said: as deep as the block.
        /// </summary>
        internal sealed class SeatShape { public double seat, arm, armTop = 0.64, back; public double? backAt, from, to; }

        internal static readonly Dictionary<string, SeatShape> SHAPES = new Dictionary<string, SeatShape> {
            ["furniture:sofa"] = new SeatShape { seat = 0.46, arm = 0.2, back = 0.3 },
            ["furniture:armchair"] = new SeatShape { seat = 0.46, arm = 0.16, back = 0.3 },
            ["furniture:chair"] = new SeatShape { seat = 0.495, back = 0.06 },
            ["furniture:toilet"] = new SeatShape { seat = 0.445, back = 0.22 },
            ["bench"] = new SeatShape { seat = 0.47, back = 0.06, backAt = -0.26, from = -0.28, to = 0.23 },
        };

        internal static readonly WeakMap<object, List<Box>> seats = new WeakMap<object, List<Box>>();

        /// <summary>
        /// What one sits on is one solid block to everybody else. A limp body lies on the seat, and whoever sat there
        /// is on it already: he was inside the block, and was thrown out of it into the table (Eric, Dec 24). Chairs, toilets and
        /// benches since Jan 1: people thrown onto a row of chairs lay a metre up, on nothing.
        /// </summary>
        public static List<Box> SoftSeat(Level level, LevelGeometry geometry, Box b)
        {
            // Without `Mayhem.On` only what the old game had: sofas and armchairs.
            if (b.tag == null || !SHAPES.TryGetValue(b.tag, out var s) || !Mayhem.On && s.arm == 0) return new List<Box> { b };
            var hit = seats.Get(b);
            if (hit != null) return hit;
            // The block and the drawn piece are made from the very same middle.
            var turns = b.tag == "bench"
                ? SharedInterior.QuarterTurns(level.props.Find(p => p.kind == "decor" && p.pos.x == b.center.x && p.pos.z == b.center.z)?.rotY ?? 0)
                : geometry.pieces.Find(p => p.center == b.center)?.turns ?? 0;
            var c = b.center;
            var h = b.half;
            var floor = c.y - h.y;
            var odd = turns % 2 != 0;
            var (w, d) = odd ? (h.z, h.x) : (h.x, h.z);
            Box Part(double x, double z, double hx, double top, double hz)
            {
                var (dx, dz) = (turns % 4) switch { 0 => (x, z), 1 => (z, -x), 2 => (-x, -z), _ => (-z, x) };
                return new Box {
                    center = new Vec3 { x = c.x + dx, y = floor + top / 2, z = c.z + dz },
                    half = odd ? new Vec3 { x = hz, y = top / 2, z = hx } : new Vec3 { x = hx, y = top / 2, z = hz },
                    tag = b.tag,
                };
            }
            double z0 = s.from ?? -d, z1 = s.to ?? d;
            var @out = new List<Box> {
                Part(0, (z0 + z1) / 2, w, s.seat, (z1 - z0) / 2),
                Part(0, s.backAt ?? s.back / 2 - d, w, h.y * 2, s.back / 2),
            };
            if (s.arm > 0)
            {
                @out.Add(Part(w - s.arm / 2, 0, s.arm / 2, s.armTop, d));
                @out.Add(Part(s.arm / 2 - w, 0, s.arm / 2, s.armTop, d));
            }
            seats.Set(b, @out);
            return @out;
        }

        static readonly WeakMap<LevelGeometry, List<Box>> panes = new WeakMap<LevelGeometry, List<Box>>();

        /// <summary>
        /// The window panes, as thick as the sill they stand on. Shots and eyes go through them, so they are not among the
        /// level's boxes, and people tipped over the sill and hung there with their heads through the glass (Jan 1).
        /// </summary>
        public static List<Box> Panes(Level level)
        {
            var g = SharedInterior.LevelGeometry(level);
            var hit = panes.Get(g);
            if (hit != null) return hit;
            const double thick = SharedInterior.WALL_THICK / 2;
            var @out = g.glass.ConvertAll(p => new Box {
                center = p.center,
                half = new Vec3 { x = Math.Max(thick, p.half.x), y = p.half.y, z = Math.Max(thick, p.half.z) },
                tag = "window",
            });
            panes.Set(g, @out);
            return @out;
        }

        /// <summary>
        /// The doors that are shut, as thick as the wall they are in. Nothing but feet and shots ever asked about doors, and somebody
        /// thrown against a shut one lay half way through it (Jan 2). One that is open or swinging gives way, as it always did.
        /// </summary>
        public static List<Box> ShutDoors(World world, double x = 0, double z = 0, double reach = double.PositiveInfinity)
        {
            var @out = new List<Box>();
            var defs = world.level.doors;
            if (defs == null) return @out;
            const double thick = SharedInterior.WALL_THICK / 2;
            for (var i = 0; i < defs.Count; i++)
            {
                var d = defs[i];
                if (d.kind == "gate" || Math.Abs(d.hinge.x - x) > reach + d.width || Math.Abs(d.hinge.z - z) > reach + d.width) continue;
                var now = world.doors.At(i);
                if (now == null || now.open || now.off != null || Math.Abs(now.angle) > 0.02) continue;
                double wx = V8.Cos(d.rotY) * d.width / 2, wz = -V8.Sin(d.rotY) * d.width / 2;
                // (The solver knows only boxes that stand straight, and so do nearly all walls.)
                if (Math.Min(Math.Abs(wx), Math.Abs(wz)) > 0.02) continue;
                @out.Add(new Box {
                    center = new Vec3 { x = d.hinge.x + wx, y = d.hinge.y + Raycast.DOOR_HEIGHT / 2, z = d.hinge.z + wz },
                    half = new Vec3 { x = Math.Max(thick, Math.Abs(wx)), y = Raycast.DOOR_HEIGHT / 2, z = Math.Max(thick, Math.Abs(wz)) },
                    tag = "door",
                });
            }
            return @out;
        }

        /// <summary>The boxes near enough to touch, sofas in their own shape.</summary>
        internal static List<Box> BoxesBy(World world, Ragdoll rd)
        {
            var now = StopCar.GeometryNow(world);
            var all = now.colliders;
            var hips = (int)RagdollBody.P.pelvis * 3;
            double x = rd.pos[hips], z = rd.pos[hips + 2];
            var near = new List<Box>();
            for (var i = 0; i < all.Count; i++)
            {
                var b = all[i];
                if (!(Math.Abs(b.center.x - x) < b.half.x + REACH && Math.Abs(b.center.z - z) < b.half.z + REACH)) continue;
                if (b.tag != null && SHAPES.ContainsKey(b.tag)) near.AddRange(SoftSeat(world.level, now, b));
                else near.Add(b);
            }
            // (Without `Mayhem.Apart` as in the old game, to compare with.)
            if (Mayhem.Apart)
                foreach (var b in Panes(world.level))
                    if (Math.Abs(b.center.x - x) < b.half.x + REACH && Math.Abs(b.center.z - z) < b.half.z + REACH) near.Add(b);
            if (Mayhem.Apart) near.AddRange(ShutDoors(world, x, z, REACH));
            return near;
        }

        /// <summary>As far as `stepRagdoll` looks, and a bit (m).</summary>
        internal const double REACH = 2.5;

        /// <summary>What a limp body can run into: the level, and the cars in their own shape instead of as boxes.</summary>
        public static LimpAmongResult LimpAmong(World world, Ragdoll rd)
        {
            var colliders = BoxesBy(world, rd);
            var close = world.cars.FindAll(c => Near(rd, c.pos.x, c.pos.z, (c.half?.z ?? 2.4) + 3));
            if (close.Count == 0) return new LimpAmongResult { colliders = colliders, cars = new List<CarSolid>() };
            bool Same(Box b) =>
                b.tag == "car"
                && close.Exists(c => V8.Hypot(c.pos.x - b.center.x, c.pos.z - b.center.z) < 0.6);
            return new LimpAmongResult {
                colliders = colliders.Exists(Same) ? colliders.FindAll(b => !Same(b)) : colliders,
                cars = close.ConvertAll(c => {
                    var solid = RagdollCarSolid.CarSolid(new CarSolidCar(c) { pos = Stands(world, c) });
                    if (c.shunt is { } s && s.still == null) solid.across = s.x * V8.Cos(c.yaw) - s.z * V8.Sin(c.yaw);
                    return solid;
                }),
            };
        }

        /// <summary>Hips further apart than this (m) and two bodies can't touch.</summary>
        internal const double TOUCH = 1.9;

        /// <summary>The other limp bodies this one may be lying on (or under): everybody's, the suspects' too.</summary>
        public static List<Ragdoll> LimpBeside(World world, Ragdoll rd)
        {
            var @out = new List<Ragdoll>();
            void Look(Ragdoll o)
            {
                if (o != null
                    && o != rd
                    && Near(
                        rd,
                        o.pos[(int)(RagdollBody.P.pelvis * 3)],
                        o.pos[(int)(RagdollBody.P.pelvis * 3 + 2)],
                        TOUCH
                    ))
                    @out.Add(o);
            }
            Look(world.driver.ragdoll);
            foreach (var x in world.extras.Each()) Look(x.ragdoll);
            if (world.bodies != null) foreach (var (_, b) in world.bodies.Entries()) Look(b.rd);
            return @out;
        }

        /// <summary>Whoever they were lying on is gone (carried off, dragged away, up again): they drop the rest of the way.</summary>
        public static void DropOff(World world, Ragdoll rd)
        {
            if (!rd.sleeping || !Js.Truthy(rd.piled) || LimpBeside(world, rd).Count >= rd.piled.Value) return;
            rd.sleeping = false;
            rd.calmTime = 0;
        }

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        /// <summary>A car's nose this far up (radians) is pointing up a hill.</summary>
        internal const double UPHILL = 0.1;

        /// <summary>A thump this hard (m/s) against the metal is heard, and not more often than this (s).</summary>
        internal const double LOUD = 3;

        internal const double AGAIN = 0.35;

        /// <summary>The windshield throws them on: this share of the speed they hit it with goes into the air.</summary>
        internal const double VAULT = 0.35;

        /// <summary>How often a hard one is flung right off the car.</summary>
        internal const double FLUNG = 0.4;

        /// <summary>One tick, before the bodies move: woken by a car that is coming, run over, thrown on, or slid off.</summary>
        public static void LimpNearCars(World world, string id, Ragdoll rd, bool dead)
        {
            var thump = rd.thump ?? 0;
            rd.thump = null;
            // Pushing up onto their knees against a bumper is no crash: it used to fling them back down, over and over.
            if (thump > LOUD && !(rd.drive != null && rd.tased == null) && world.t - (world.thumps?[id] ?? -9) > AGAIN)
            {
                (world.thumps ??= new Table<double?>())[id] = world.t;
                double At(double k) => Js.Round(rd.pos[(int)(RagdollBody.P.pelvis * 3 + k)] * 100) / 100;
                world.events.Add(
                    new SimEvent {
                        t = world.t,
                        type = "carThump",
                        who = id,
                        speed = Js.Round(thump * 10) / 10,
                        at = new Vec3 { x = At(0), y = At(1), z = At(2) },
                        dead = dead ? dead : (bool?)null,
                    }
                );
                // Off the glass and up: mostly a hop, and now and then right off the car, turning over as they go.
                if (At(1) - SharedTerrain.HeightAt(world.level, At(0), At(2)) > 0.8)
                {
                    var rng = world.rngFx;
                    var big = thump > 4.5
                    && rng.Next() < FLUNG;
                    var up = big ? Math.Min(6, thump * 0.75) : Math.Min(3.6, thump * VAULT) * rng.Range(0.3, 1.2);
                    RagdollForces.PushBody(
                        rd,
                        new Vec3 { x = rng.Range(-0.25, 0.25), y = 1, z = rng.Range(-0.25, 0.25) },
                        up
                    );
                    var turn = rng.Range(0, Math.PI * 2);
                    if (big) RagdollForces.Cartwheel(rd, V8.Sin(turn), V8.Cos(turn), rng.Range(4, 8));
                }
            }
            foreach (var car in world.cars.Each())
            {
                var fast = Math.Abs(car.speed);
                if (!Near(rd, car.pos.x, car.pos.z, (car.half?.z ?? 2.4) + 1.2)) continue;
                if (rd.sleeping && (fast > 0.2 || Mayhem.Apart && RagdollCarSolid.In(RagdollCarSolid.CarSolid(new CarSolidCar(car) { pos = Stands(world, car) }), rd.pos)))
                {
                    rd.sleeping = false;
                    rd.calmTime = 0;
                }
                var s = V8.Sin(car.yaw);
                var c = V8.Cos(car.yaw);
                var dx = rd.pos[(int)(RagdollBody.P.pelvis * 3)] - car.pos.x;
                var dz = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 2)] - car.pos.z;
                var lx = dx * c - dz * s;
                var lz = dx * s + dz * c;
                var half = car.half ?? new XZ { x = 0.95, z = 2.4 };
                var y = rd.pos[(int)(RagdollBody.P.pelvis * 3 + 1)] - Stands(world, car).y;
                // Hung over the edge, hips past the nose, is still on it: let go there, they stayed draped for half a minute.
                var edge = y > 0.6 && OnCar(rd) ? 0.9 : 0.3;
                if (Math.Abs(lx) > half.x + edge || Math.Abs(lz) > half.z + edge) continue;
                if (y > 0.6)
                {
                    // Lying on a car that has stopped: they slither off it, over the nose if they are on the hood
                    // (off its side when it points up a hill: that way they were pushed into the slope and stuck there).
                    if (fast > 2.5 || !OnCar(rd) || rd.sleeping) continue;
                    var nose = lz > 1
                    && SharedTerrain.CarOnGround(world.level, car.pos, car.yaw).nose < UPHILL;
                    var way = nose ? 1 : Js.Or(Js.Sign(lx), 1);
                    // Hooked on something, it takes more and more to get them loose.
                    rd.draped = (rd.draped ?? 0) + RagdollBody.TICK;
                    var go = (5 + 10 * Math.Max(0, rd.draped.Value - 1)) * RagdollBody.TICK * H;
                    for (int o = 0; o < rd.pos.Length; o += 3)
                    {
                        rd.prev[o] -= (nose ? s : c * way) * go;
                        rd.prev[o + 2] -= (nose ? c : -s * way) * go;
                    }
                }
                else if (y < 0.3 && fast > 1.5 && world.rngFx.Next() < 0.3)
                {
                    // Run over where they lie: every wheel gives them a thump.
                    var i = world.rngFx.Pick(
                        new List<double> {
                            RagdollBody.P.head,
                            RagdollBody.P.pelvis,
                            RagdollBody.P.kneeL,
                            RagdollBody.P.kneeR,
                            RagdollBody.P.handL,
                            RagdollBody.P.handR,
                        }
                    );
                    RagdollForces.ApplyImpulse(
                        rd,
                        i,
                        new Vec3 { x = s * car.speed * 0.1, y = 1, z = c * car.speed * 0.1 },
                        Math.Min(3, 1 + fast * 0.2)
                    );
                }
            }
        }
    }
}
