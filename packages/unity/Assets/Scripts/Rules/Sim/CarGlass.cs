// From packages/sim/src/carGlass.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class End
    {
        public List<double> lo;
        public List<double> hi;
    }

    public sealed partial class Glazing
    {
        /// <summary>The side of the car, nose to tail over the top; the two sloped windows are stretches of it.</summary>
        public List<List<double>> line;
        /// <summary>Half its width below the windows.</summary>
        public double low;
        /// <summary>Where the sides start to lean in, where they stop, and half the width of the cabin at each.</summary>
        public List<double> sill;
        public List<double> eave;
        public End front;
        public End back;
        public List<List<double>> door;
        public List<List<double>> rear;
    }

    public sealed partial class Drawn
    {
        public double? color;
        public bool? police;
        public string plate;
        public string was;
        public string type;
    }

    public sealed partial class CarGlassPlace
    {
        public Level level;
        /// <summary>Drivable cars (the patrol car on a shift); empty on a story call.</summary>
        public List<Vehicle> cars;
        /// <summary>Broken windows of the cars parked about the place (see `carGlass.ts`).</summary>
        public Table<double?> glass;
    }

    public sealed partial class Target
    {
        /// <summary>What its broken windows are filed under: the car's id, or where a parked one stands.</summary>
        public string key;
        public Glazing shape;
        public Vec3 pos;
        public double yaw;
        public double nose;
        public double left;
        public Vehicle vehicle;
    }

    public sealed partial class Body
    {
        public double i;
        public double x;
        public double z;
    }

    /// <summary>What stays the same from one look to the next: the parked cars, and the boxes that are cars.</summary>
    public sealed partial class Parked
    {
        public List<Prop> props;
        public Prop stop;
        public List<Body> body;
        /// <summary>Each parked car as rounds meet it with its own boxes; not the ones that are only a picture.</summary>
        public List<ParkedHere> here;
        /// <summary>The last answer, and which of `here` were gone from their place in it.</summary>
        public string gone;
        public List<Target> left;
        public JsSet<double> mine;
    }

    public sealed partial class ParkedHere
    {
        public Prop p;
        public List<double> own;
        public Target car;
    }

    public sealed partial class CarsNowResult
    {
        public List<Target> cars;
        public JsSet<double> mine;
    }

    /// <summary>A window a round goes through on its way: whole until now.</summary>
    public sealed partial class PaneHit
    {
        public string car;
        public string pane;
        public Vec3 p;
        public Vec3 n;
        public double dist;
    }

    public sealed partial class Meets
    {
        public double dist;
        public Vec3 n;
        public string pane;
    }

    public sealed partial class FrameOfResult
    {
        public Func<Vec3, Vec3> into;
        public Func<Vec3, Vec3> @out;
    }

    public sealed partial class ThroughCarsResult
    {
        public IThroughCarsResultMetal metal;
        public List<PaneHit> panes;
        public JsSet<double> mine;
    }

    public sealed partial class ThroughCarsResultMetal
    {
        public double dist;
        public Vec3 n;
    }

    public static class CarGlass
    {
        public static readonly List<string> PANES = new List<string> {
            "front",
            "back",
            "driver",
            "passenger",
            "rearLeft",
            "rearRight",
        };

        internal static Glazing Car(double roof, double fb, double ft, double rb, double rt, List<List<double>> tail)
        {
            var gy = roof - 0.05;
            return new Glazing {
                line = new List<List<double>> {
                    new List<double> { 2.33, 0.2 },
                    new List<double> { 2.36, 0.62 },
                    new List<double> { 2.3, 0.84 },
                    new List<double> { 2.05, 0.91 },
                    new List<double> { 1.6, 0.95 },
                    new List<double> { fb, 0.97 },
                    new List<double> { ft, gy },
                    new List<double> { ft - 0.02, roof },
                    new List<double> { rt + 0.02, roof },
                    new List<double> { rt, gy },
                    new List<double> { rb, 0.97 },
                    Js.Spread(tail),
                    new List<double> { -2.33, 0.2 },
                },
                low = 0.92,
                sill = new List<double> { 0.97, 0.8 },
                eave = new List<double> { gy, 0.71 },
                front = new End { lo = new List<double> { fb, 0.97 }, hi = new List<double> { ft, gy } },
                back = new End { lo = new List<double> { rb, 0.97 }, hi = new List<double> { rt, gy } },
                door = new List<List<double>> {
                    new List<double> { fb, 0.97 },
                    new List<double> { ft, gy },
                    new List<double> { -0.3, gy },
                    new List<double> { -0.3, 0.97 },
                },
                rear = new List<List<double>> {
                    new List<double> { -0.3, 0.97 },
                    new List<double> { -0.3, gy },
                    new List<double> { rt, gy },
                    new List<double> { rb, 0.97 },
                },
            };
        }

        public static readonly Table<Glazing> GLAZING = new Table<Glazing> {
            ["sedan"] = Car(
                RagdollCarSolid.CAR_ROOF,
                0.95,
                0.7,
                -1.62,
                -1.28,
                new List<List<double>> {
                    new List<double> { -2.05, 0.98 },
                    new List<double> { -2.3, 0.93 },
                    new List<double> { -2.36, 0.7 },
                }
            ),
            ["hatch"] = Car(
                RagdollCarSolid.CAR_ROOF,
                0.95,
                0.7,
                -2.08,
                -1.88,
                new List<List<double>> { new List<double> { -2.2, 0.96 }, new List<double> { -2.36, 0.74 } }
            ),
            ["pickup"] = Car(
                RagdollCarSolid.CAR_ROOF,
                0.95,
                0.72,
                -1.5,
                -1.45,
                new List<List<double>> {
                    new List<double> { -1.53, 0.86 },
                    new List<double> { -2.3, 0.86 },
                    new List<double> { -2.3, 1.24 },
                    new List<double> { -2.36, 1.24 },
                }
            ),
            ["patrolSuv"] = new Glazing {
                line = new List<List<double>> {
                    new List<double> { 2.36, 0.2 },
                    new List<double> { 2.4, 0.56 },
                    new List<double> { 2.37, 0.82 },
                    new List<double> { 2.14, 1.01 },
                    new List<double> { 1.4, 1.03 },
                    new List<double> { 0.6, 1.7 },
                    new List<double> { 0.3, 1.81 },
                    new List<double> { -1.4, 1.82 },
                    new List<double> { -2.12, 1.77 },
                    new List<double> { -2.12, 1.71 },
                    new List<double> { -2.27, 0.96 },
                    new List<double> { -2.36, 0.9 },
                    new List<double> { -2.38, 0.5 },
                    new List<double> { -2.36, 0.2 },
                },
                low = 0.92,
                sill = new List<double> { 0.96, 0.84 },
                eave = new List<double> { 1.77, 0.73 },
                front = new End { lo = new List<double> { 1.4, 1.03 }, hi = new List<double> { 0.6, 1.7 } },
                back = new End { lo = new List<double> { -2.27, 0.96 }, hi = new List<double> { -2.12, 1.71 } },
                door = new List<List<double>> {
                    new List<double> { 0.95, 0.97 },
                    new List<double> { 0.62, 1.77 },
                    new List<double> { -0.3, 1.77 },
                    new List<double> { -0.3, 0.97 },
                },
                rear = new List<List<double>> {
                    new List<double> { -0.36, 0.96 },
                    new List<double> { -0.36, 1.69 },
                    new List<double> { -1.29, 1.69 },
                    new List<double> { -1.29, 0.96 },
                },
            },
            ["workTruck"] = new Glazing {
                line = new List<List<double>> {
                    new List<double> { 2.9, 0.3 },
                    new List<double> { 2.9, 1 },
                    new List<double> { 2.84, 1.12 },
                    new List<double> { 2.6, 1.2 },
                    new List<double> { 1.6, 1.24 },
                    new List<double> { 1.21, 1.17 },
                    new List<double> { 0.66, 1.9 },
                    new List<double> { 0.62, 1.95 },
                    new List<double> { -1.18, 1.95 },
                    new List<double> { -1.2, 1.85 },
                    new List<double> { -1.29, 1.16 },
                    new List<double> { -1.33, 1.03 },
                    new List<double> { -2.95, 1.03 },
                    new List<double> { -2.95, 0.3 },
                },
                low = 0.99,
                sill = new List<double> { 1.12, 0.945 },
                eave = new List<double> { 1.84, 0.8 },
                front = new End { lo = new List<double> { 1.21, 1.17 }, hi = new List<double> { 0.66, 1.9 } },
                back = new End { lo = new List<double> { -1.29, 1.16 }, hi = new List<double> { -1.2, 1.85 } },
                door = new List<List<double>> {
                    new List<double> { 1.02, 1.12 },
                    new List<double> { 0.6, 1.82 },
                    new List<double> { -0.23, 1.82 },
                    new List<double> { -0.23, 1.12 },
                },
                rear = new List<List<double>> {
                    new List<double> { -0.34, 1.12 },
                    new List<double> { -0.34, 1.84 },
                    new List<double> { -1.1, 1.84 },
                    new List<double> { -1.18, 1.12 },
                },
            },
            ["ambulance"] = new Glazing {
                line = new List<List<double>> {
                    new List<double> { 2.9, 0.4 },
                    new List<double> { 2.9, 1.02 },
                    new List<double> { 2.7, 1.22 },
                    new List<double> { 2.09, 1.39 },
                    new List<double> { 2.062, 1.43 },
                    new List<double> { 1.662, 2 },
                    new List<double> { 1.55, 2.14 },
                    new List<double> { 0.55, 2.14 },
                    new List<double> { 0.55, 2.56 },
                    new List<double> { -2.9, 2.56 },
                    new List<double> { -2.9, 0.4 },
                },
                low = 1,
                sill = new List<double> { 1.36, 0.95 },
                eave = new List<double> { 1.98, 0.95 },
                front = new End { lo = new List<double> { 2.062, 1.43 }, hi = new List<double> { 1.662, 2 } },
                door = new List<List<double>> {
                    new List<double> { 1.39, 1.36 },
                    new List<double> { 1.39, 1.98 },
                    new List<double> { 0.78, 1.98 },
                    new List<double> { 0.78, 1.36 },
                },
            },
        };

        /// <summary>The same number for the same words, always.</summary>
        public static double Hash(string s)
        {
            var h = 2166136261d;
            for (int i = 0; i < s.Length; i++) h = Js.Imul(Js.Xor32(h, s.CodeAt(i)), 16777619);
            return Js.Ushr(h, 0);
        }

        internal static readonly List<string> CIVILIAN = new List<string> { "sedan", "pickup", "hatch" };

        /// <summary>The body type of a civilian car: a fair mix, so sedans (the patrol car's shape) are only a third.</summary>
        public static string CarTypeFor(string plate, double color) =>
            CIVILIAN[(int)(Hash($"{plate}/{Js.Str(color)}") % 3)];

        /// <summary>The body a placed car is drawn with.</summary>
        public static string BodyTypeOf(Drawn p)
        {
            if (p.police == true) return p.type == "patrolSuv" ? "patrolSuv" : "sedan";
            if (Js.Truthy(p.type) && p.type != "patrolSuv") return p.type;
            return CarTypeFor((p.was ?? p.plate) ?? "HC-0000", p.color.Value);
        }

        /// <summary>The paint of a car in traffic that has none of its own.</summary>
        internal const double GREY = 0x6e7378;

        /// <summary>A parked car that is part of the place has no name: it goes by where it stands.</summary>
        public static string ParkedKey(XZ p) => $"at:{Js.ToFixed(p.x, 1)},{Js.ToFixed(p.z, 1)}";

        internal static readonly WeakMap<List<Box>, Parked> parkedIn = new WeakMap<List<Box>, Parked>();

        internal static List<double> BoxesAt(List<Body> body, XZ p)
        {
            var own = new List<double>();
            foreach (var b in body)
                if (Math.Abs(b.x - p.x) < 0.6 && Math.Abs(b.z - p.z) < 0.6 && V8.Hypot(b.x - p.x, b.z - p.z) < 0.6)
                    own.Add(b.i);
            return own;
        }

        /// <summary>
        /// Worked out once for a list of boxes, which nobody changes (`geometryNow` makes a new one when the stopped car
        /// moves): the HUD alone looks through car windows dozens of times a picture.
        /// </summary>
        internal static Parked ParkedAt(ICarGlassPlace world, List<Box> boxes)
        {
            var known = parkedIn.Get(boxes);
            if (known?.props == world.level.props) return known;
            var body = new List<Body>();
            boxes.ForAll(
                (b, i) =>
                {
                    if (b.tag == "car") body.Add(new Body { i = i, x = b.center.x, z = b.center.z });
                }
            );
            var cars = world.level.props.FindAll(p => p.kind == "car");
            var here = new List<ParkedHere>();
            foreach (var p in cars.Each())
            {
                var own = BoxesAt(body, p.pos);
                // One with no box of its own is only a picture: rounds have always gone by it.
                if (own.Count == 0) continue;
                var shape = GLAZING[BodyTypeOf(Js.FromTable<Drawn>(p.@params ?? new Table<object>()))];
                var car = new Target {
                    key = ParkedKey(p.pos),
                    shape = shape,
                    pos = p.pos,
                    yaw = p.rotY ?? 0,
                    nose = 0,
                    left = 0,
                };
                here.Add(new ParkedHere { p = p, own = own, car = car });
            }
            var made = new Parked {
                props = world.level.props,
                stop = cars.Find(p => p.id == Points.STOP_CAR),
                body = body,
                here = here,
                gone = "",
                left = here.ConvertAll(h => h.car),
                mine = new JsSet<double>(here.FlatMap(h => h.own)),
            };
            parkedIn.Set(boxes, made);
            return made;
        }

        /// <summary>The cars standing in this world, and which of the place's boxes they take the place of.</summary>
        internal static CarsNowResult CarsNow(ICarGlassPlace world, List<Box> boxes)
        {
            var parked = ParkedAt(world, boxes);
            var cars = new List<Target>();
            var under = new List<double>();
            foreach (var v in world.cars.Each())
            {
                // The fire engine and the railway's truck are left as they were: nobody in them can be hit.
                if (v.engine == true || v.hirail == true) continue;
                var stop = v.id == Points.STOP_CAR ? parked.stop : null;
                var type = v.ambulance == true
                    ? "ambulance"
                    : stop != null
                        ? BodyTypeOf(Js.FromTable<Drawn>(stop.@params))
                        : v.police
                            ? (v.suv == true ? "patrolSuv" : "sedan")
                            : CarTypeFor(SharedLevel.TrafficPlate(v.color), v.color ?? GREY);
                under.AddAll(BoxesAt(parked.body, v.pos));
                var on = SharedTerrain.CarOnGround(world.level, v.pos, v.yaw);
                cars.Add(
                    new Target {
                        key = v.id,
                        shape = GLAZING[type],
                        pos = new Vec3 { x = v.pos.x, y = stop != null ? v.pos.y : on.y, z = v.pos.z },
                        yaw = v.yaw,
                        nose = stop != null ? 0 : on.nose,
                        left = stop != null ? 0 : on.left,
                        vehicle = v,
                    }
                );
            }
            // One that drives now, or that another car stands in the place of, is not parked there.
            var gone = "";
            if (world.cars.Count != 0)
            {
                parked.here.ForAll(
                    (arg, i) =>
                    {
                        if (world.cars.Exists(
                                v => v.id == Points.STOP_CAR
                                && v.id == arg.p.id
                                || Math.Abs(v.pos.x - arg.p.pos.x) < 0.6
                                && V8.Hypot(v.pos.x - arg.p.pos.x, v.pos.z - arg.p.pos.z) < 0.6
                            ))
                            gone += $"{Js.Str(i)} ";
                    }
                );
            }
            if (gone != parked.gone)
            {
                var @out = new JsSet<string>(gone.SplitBy(" "));
                var left = parked.here.Filter((_, i) => !@out.Has(Js.Str(i)));
                parked.gone = gone;
                parked.left = left.ConvertAll(h => h.car);
                parked.mine = new JsSet<double>(left.FlatMap(h => h.own));
            }
            var left1 = parked.left;
            var mine = parked.mine;
            return new CarsNowResult {
                cars = cars.Count != 0 ? new List<Target>(cars) { Js.Spread(left1) } : left1,
                mine = under.Count != 0 ? new JsSet<double>(new List<double>(mine) { Js.Spread(under) }) : mine,
            };
        }

        internal static double Bit(string pane) => Js.Shl(1, PANES.IndexOf(pane));

        internal static double BrokenIn(IBrokenInWorld world, IBrokenInC c) =>
            c.vehicle != null ? c.vehicle.glass ?? 0 : world.glass?[c.key] ?? 0;

        internal static bool Within(List<List<double>> poly, double z, double y)
        {
            var odd = false;
            for (int i = 0; i < poly.Count; i++)
            {
                var part1 = poly[i];
                var az = part1[0];
                var ay = part1[1];
                var part2 = poly[(int)((double)(i + 1) % poly.Count)];
                var bz = part2[0];
                var by = part2[1];
                if (ay > y != by > y && z < (bz - az) * (y - ay) / (by - ay) + az) odd = !odd;
            }
            return odd;
        }

        /// <summary>The pillars are as wide as they are drawn: this much of a window's edge (m) is behind one.</summary>
        internal const double POST = 0.035;

        internal const double EPS = 1e-9;

        /// <summary>Every place a line goes through the skin of a car, in the car's own frame.</summary>
        internal static List<Meets> Skin(Glazing g, Vec3 o, Vec3 d, double max)
        {
            var @out = new List<Meets>();
            var y0 = g.sill[0];
            var x0 = g.sill[1];
            var y1 = g.eave[0];
            var x1 = g.eave[1];
            var lean = (x1 - x0) / (y1 - y0);
            double Cabin(double y) => x0 + (y - y0) * lean;
            double Wide(double y) => y > y0 ? Cabin(y) : g.low;
            Vec3 At(double t) => new Vec3 { x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t };
            // Nose, windshield, roof, back window, tail.
            g.line.ForAll(
                (pair, i) =>
                {
                    var part1 = g.line[(int)((i + 1) % g.line.Count)];
                    var bz = part1[0];
                    var by = part1[1];
                    var nz = -(by - pair[1]);
                    var ny = bz - pair[0];
                    var den = d.z * nz + d.y * ny;
                    if (Math.Abs(den) < EPS) return;
                    var t = ((pair[0] - o.z) * nz + (pair[1] - o.y) * ny) / den;
                    if (t < 0 || t > max) return;
                    var p = At(t);
                    var k = ((p.z - pair[0]) * (bz - pair[0]) + (p.y - pair[1]) * (by - pair[1])) / (V8.Pow(
                        bz - pair[0],
                        2
                    ) + V8.Pow(by - pair[1], 2));
                    if (k < 0 || k > 1 || Math.Abs(p.x) > Wide(p.y)) return;
                    var l = V8.Hypot(nz, ny) * -Js.Sign(den);
                    bool Is(End e = null) =>
                        e != null
                        && (pair[0] == e.lo[0]
                        && pair[1] == e.lo[1]
                        && bz == e.hi[0]
                        && by == e.hi[1]
                        || pair[0] == e.hi[0]
                        && pair[1] == e.hi[1]
                        && bz == e.lo[0]
                        && by == e.lo[1]);
                    var pane = Math.Abs(p.x) > Wide(p.y) - POST
                        ? null
                        : Is(g.front) ? "front" : Is(g.back) ? "back" : null;
                    @out.Add(
                        new Meets {
                            dist = t,
                            n = new Vec3 { x = 0, y = ny / l, z = nz / l },
                            pane = Js.Truthy(pane) ? pane : null,
                        }
                    );
                }
            );
            foreach (var s in new List<double> { 1, -1 })
            {
                // The doors, up to the windows.
                if (Math.Abs(d.x) > EPS)
                {
                    var t = (s * g.low - o.x) / d.x;
                    var p = At(t);
                    if (t >= 0 && t <= max && p.y <= y0 && Within(g.line, p.z, p.y))
                        @out.Add(new Meets { dist = t, n = new Vec3 { x = -Js.Sign(d.x), y = 0, z = 0 } });
                }
                // The windows and the posts between them, leaning in to the roof.
                var den = d.x - s * lean * d.y;
                if (Math.Abs(den) < EPS) continue;
                var t1 = (s * Cabin(o.y) - o.x) / den;
                var p1 = At(t1);
                if (t1 < 0 || t1 > max || p1.y <= y0 || !Within(g.line, p1.z, p1.y)) continue;
                bool Glassed(List<List<double>> w = null) =>
                    w != null
                    && Within(w, p1.z - POST, p1.y)
                    && Within(w, p1.z + POST, p1.y);
                var pane = Glassed(g.door)
                    ? (s > 0 ? "driver" : "passenger")
                    : Glassed(g.rear) ? (s > 0 ? "rearLeft" : "rearRight") : null;
                var l = V8.Hypot(1, lean) * -Js.Sign(den);
                @out.Add(
                    new Meets {
                        dist = t1,
                        n = new Vec3 { x = 1 / l, y = -s * lean / l, z = 0 },
                        pane = Js.Truthy(pane) ? pane : null,
                    }
                );
            }
            // The sill the windows stand back on.
            if (Math.Abs(d.y) > EPS)
            {
                var t = (y0 - o.y) / d.y;
                var p = At(t);
                var x = Math.Abs(p.x);
                if (t >= 0 && t <= max && x > x0 && x <= g.low && Within(g.line, p.z, y0 + 0.02))
                    @out.Add(new Meets { dist = t, n = new Vec3 { x = 0, y = -Js.Sign(d.y), z = 0 } });
            }
            return @out;
        }

        /// <summary>World to the car's own frame and back, turned the way the client turns it (yaw, then nose, then lean).</summary>
        internal static FrameOfResult FrameOf(Target c)
        {
            var sy = V8.Sin(c.yaw);
            var cy = V8.Cos(c.yaw);
            var sx = V8.Sin(-c.nose);
            var cx = V8.Cos(-c.nose);
            var sz = V8.Sin(c.left);
            var cz = V8.Cos(c.left);
            return new FrameOfResult {
                into = v =>
                {
                    var x = v.x * cy - v.z * sy;
                    var z = v.x * sy + v.z * cy;
                    var y = v.y * cx + z * sx;
                    return new Vec3 { x = x * cz + y * sz, y = y * cz - x * sz, z = z * cx - v.y * sx };
                },
                @out = v =>
                {
                    var x = v.x * cz - v.y * sz;
                    var y1 = v.x * sz + v.y * cz;
                    var y = y1 * cx - v.z * sx;
                    var z = y1 * sx + v.z * cx;
                    return new Vec3 { x = x * cy + z * sy, y = y, z = z * cy - x * sy };
                },
            };
        }

        /// <summary>The driver's window can be wound down: how high its glass comes.</summary>
        internal static bool Gone(Target c, string pane, double y, double broken)
        {
            if (Js.Truthy(Js.And32(broken, Bit(pane)))) return true;
            var up = c.vehicle?.window;
            if (pane != "driver" || up == null) return false;
            return y > c.shape.sill[0] + (c.shape.eave[0] - c.shape.sill[0]) * up.Value;
        }

        /// <summary>
        /// What a shot meets of the cars in its way: the first metal, and the whole windows in front of it. `boxes` are
        /// the place's boxes, and `mine` the ones these cars stand in for.
        /// </summary>
        public static ThroughCarsResult ThroughCars(
            ICarGlassPlace world,
            List<Box> boxes,
            Vec3 origin,
            Vec3 dir,
            double max
        )
        {
            var part1 = CarsNow(world, boxes);
            var cars = part1.cars;
            var mine = part1.mine;
            var panes = new List<PaneHit>();
            IThroughCarsResultMetal metal = null;
            foreach (var c in cars.Each())
            {
                var dx = c.pos.x - origin.x;
                var dz = c.pos.z - origin.z;
                var along = Math.Max(0, Math.Min(max, dx * dir.x + dz * dir.z));
                if (V8.Hypot(dx - dir.x * along, dz - dir.z * along) > 3.6) continue;
                var f = FrameOf(c);
                var o = f.into(new Vec3 { x = -dx, y = origin.y - c.pos.y, z = -dz });
                var d = f.into(dir);
                var broken = BrokenIn((IBrokenInWorld)world, c);
                foreach (var m in Skin(c.shape, o, d, max))
                {
                    if (!Js.Truthy(m.pane))
                    {
                        if (metal == null || m.dist < metal.dist)
                            metal = new ThroughCarsResultMetal { dist = m.dist, n = f.@out(m.n) };
                    }
                    else if (!Gone(c, m.pane, o.y + d.y * m.dist, broken))
                        panes.Add(
                            new PaneHit {
                                car = c.key,
                                pane = m.pane,
                                dist = m.dist,
                                n = f.@out(m.n),
                                p = new Vec3 {
                                    x = origin.x + dir.x * m.dist,
                                    y = origin.y + dir.y * m.dist,
                                    z = origin.z + dir.z * m.dist,
                                },
                            }
                        );
                }
            }
            var end = metal?.dist ?? double.PositiveInfinity;
            return new ThroughCarsResult {
                metal = metal,
                panes = panes.FindAll(p => p.dist < end).SortJs((a, b) => a.dist - b.dist),
                mine = mine,
            };
        }

        /// <summary>Brings down the windows a shot went through (each only once).</summary>
        public static void BreakPanes(World world, List<PaneHit> panes)
        {
            foreach (var item in panes.Each())
            {
                var key = item.car;
                var pane = item.pane;
                var p = item.p;
                var n = item.n;
                var v = world.cars.Find(c => c.id == key);
                var was = BrokenIn(world, new BrokenInC { key = key, vehicle = v });
                if (Js.Truthy(Js.And32(was, Bit(pane)))) continue;
                if (v != null) v.glass = Js.Or32(was, Bit(pane));
                else (world.glass ??= new Table<double?>())[key] = Js.Or32(was, Bit(pane));
                world.events.Add(new SimEvent { t = world.t, type = "carGlass", pane = pane, p = p, n = n });
            }
        }
    }
}
