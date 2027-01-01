// From packages/sim/src/ragdoll/carSolid.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A car as a limp body meets it (Eric, Dec 23: "make sure when the car is hitting them they aren't levitating,
    /// and that their ragdoll interacts with the car"). Not a box: the same outline the car is drawn with, so a body
    /// lies ON the hood, folds against the windshield and slides off the roof, touching the metal all the way.
    /// </summary>
    public sealed partial class CarSolid
    {
        public double x;
        public double y;
        public double z;
        public double yaw;
        /// <summary>Metres a second along its nose.</summary>
        public double speed;
        /// <summary>And to its side, while it is being shoved (`Smash.cs`).</summary>
        public double across;
        /// <summary>Half its width low down and at the roof.</summary>
        public double low;
        public double high;
        /// <summary>Half its length.</summary>
        public double @long;
        /// <summary>The outline from the side, nose to tail over the top: [ahead of the middle, height].</summary>
        public List<List<double>> line;
    }

    public sealed partial class Touch
    {
        public double depth;
        public double nx;
        public double ny;
        public double nz;
    }

    /// <summary>Something small and loose: a raccoon, the K9, or one point of either.</summary>
    public sealed partial class Loose
    {
        public double x;
        public double y;
        public double z;
        public double vx;
        public double vy;
        public double vz;
    }

    public static class RagdollCarSolid
    {
        /// <summary>How high the roof of an ordinary car is, drawn and touched: people sit up under it (`HEADROOM`).</summary>
        public const double CAR_ROOF = 1.78;

        internal static readonly List<List<double>> SEDAN = new List<List<double>> {
            new List<double> { 2.33, 0.2 },
            new List<double> { 2.36, 0.62 },
            new List<double> { 2.3, 0.84 },
            new List<double> { 2.05, 0.91 },
            new List<double> { 1.6, 0.95 },
            new List<double> { 0.95, 0.97 },
            new List<double> { 0.7, CAR_ROOF },
            new List<double> { -1.28, CAR_ROOF },
            new List<double> { -1.62, 0.97 },
            new List<double> { -2.05, 0.98 },
            new List<double> { -2.3, 0.93 },
            new List<double> { -2.36, 0.7 },
            new List<double> { -2.33, 0.2 },
        };

        internal static readonly List<List<double>> SUV = new List<List<double>> {
            new List<double> { 2.36, 0.2 },
            new List<double> { 2.4, 0.56 },
            new List<double> { 2.37, 0.82 },
            new List<double> { 2.14, 1.01 },
            new List<double> { 1.6, 1.05 },
            new List<double> { 0.95, 1.05 },
            new List<double> { 0.64, 1.75 },
            new List<double> { 0.3, 1.81 },
            new List<double> { -1.4, 1.82 },
            new List<double> { -2.18, 1.77 },
            new List<double> { -2.36, 0.94 },
            new List<double> { -2.38, 0.5 },
            new List<double> { -2.36, 0.2 },
        };

        internal static readonly List<List<double>> TRUCK = new List<List<double>> {
            new List<double> { 2.9, 0.3 },
            new List<double> { 2.9, 1 },
            new List<double> { 2.84, 1.12 },
            new List<double> { 2.6, 1.2 },
            new List<double> { 1.3, 1.22 },
            new List<double> { 0.85, 1.93 },
            new List<double> { -1.1, 1.95 },
            new List<double> { -1.33, 1.1 },
            new List<double> { -1.5, 1.03 },
            new List<double> { -2.95, 1.03 },
            new List<double> { -2.95, 0.3 },
        };

        internal static readonly List<List<double>> AMBULANCE = new List<List<double>> {
            new List<double> { 2.42, 0.2 },
            new List<double> { 2.42, 0.85 },
            new List<double> { 2.3, 1.05 },
            new List<double> { 1.35, 1.15 },
            new List<double> { 0.8, 1.9 },
            new List<double> { 0.8, 2.5 },
            new List<double> { -2.4, 2.5 },
            new List<double> { -2.42, 0.2 },
        };

        internal static readonly List<List<double>> ENGINE = new List<List<double>> {
            new List<double> { 3.42, 0.3 },
            new List<double> { 3.42, 1.3 },
            new List<double> { 3.3, 2.2 },
            new List<double> { 3.02, 2.6 },
            new List<double> { 1.5, 2.6 },
            new List<double> { -3.5, 2.6 },
            new List<double> { -3.6, 0.3 },
        };

        public static CarSolid CarSolid(ICarSolidCar car)
        {
            var line = car.engine == true
                ? ENGINE
                : car.ambulance == true ? AMBULANCE : car.suv == true ? SUV : (car.half?.z ?? 0) > 2.7 ? TRUCK : SEDAN;
            var low = Math.Min(0.92, car.half?.x ?? 0.92);
            var boxy = car.engine == true || car.ambulance == true;
            return new CarSolid(car.pos) {
                yaw = car.yaw,
                speed = car.speed,
                low = boxy ? car.half?.x ?? 0.99 : low,
                high = boxy ? car.half?.x ?? 0.99 : 0.74,
                @long = Js.Max(line.ConvertAll(pair => pair[0])),
                line = line,
            };
        }

        /// <summary>
        /// How deep a ball of radius `r` at (lx, ly, lz) in the car's own frame is in the metal, and the way out.
        /// Negative: that far clear of it.
        /// </summary>
        internal static Touch Touch(CarSolid c, double lx, double ly, double lz, double r)
        {
            var line = c.line;
            var best = double.PositiveInfinity;
            double bz = 0;
            double by = 1;
            var inside = false;
            for (int i = 0; i < line.Count; i++)
            {
                var part1 = line[i];
                var az = part1[0];
                var ay = part1[1];
                var last = i == line.Count - 1;
                var part2 = line[last ? 0 : i + 1];
                var ez = part2[0];
                var ey = part2[1];
                if (ay > ly != ey > ly && lz < (ez - az) * (ly - ay) / (ey - ay) + az) inside = !inside;
                // The floor pan: nobody is pushed out through it.
                if (last) continue;
                var dz = ez - az;
                var dy = ey - ay;
                var k = Math.Min(1, Math.Max(0, ((lz - az) * dz + (ly - ay) * dy) / (dz * dz + dy * dy)));
                var oz = lz - (az + dz * k);
                var oy = ly - (ay + dy * k);
                var d = V8.Hypot(oz, oy);
                if (d >= best) continue;
                best = d;
                // Square on to the panel, or away from its corner.
                var l = V8.Hypot(dz, dy);
                if (d < 1e-6 || k > 0 && k < 1) (bz, by) = (dy / l, -dz / l);
                else (bz, by) = (oz / d, oy / d);
                if (k == 0 || k == 1)
                {
                    var @out = oz * (dy / l) + oy * (-dz / l);
                    if (@out < 0 && d >= 1e-6) (bz, by) = (-bz, -by);
                }
            }
            var top = Math.Min(1, Math.Max(0, (ly - 1) / 0.5));
            var wide = c.low + (c.high - c.low) * top;
            var flank = wide + r - Math.Abs(lx);
            var over = (inside ? best : -best) + r;
            if (flank < over) return new Touch { depth = flank, nx = Js.Or(Js.Sign(lx), 1), ny = 0, nz = 0 };
            return new Touch { depth = over, nx = 0, ny = by, nz = bz };
        }

        /// <summary>
        /// A ball `r` thick against one car's metal, the same way a person meets it (`meetCars`). True: it touches.
        /// `c.x`, `c.z` are where the car is at that moment.
        /// </summary>
        public static bool BallOnCar(CarSolid c, ILoose b, double r)
        {
            var dx = b.x - c.x;
            var dz = b.z - c.z;
            if (Math.Abs(dx) + Math.Abs(dz) > c.@long * 2 + 1) return false;
            var s = V8.Sin(c.yaw);
            var k = V8.Cos(c.yaw);
            var t = Touch(c, dx * k - dz * s, b.y - c.y, dx * s + dz * k, r);
            if (t.depth <= 0) return false;
            var nx = t.nx * k + t.nz * s;
            var nz = t.nz * k - t.nx * s;
            var ny = t.ny;
            var vx = b.vx - s * c.speed;
            var vy = b.vy;
            var vz = b.vz - k * c.speed;
            var into = vx * nx + vy * ny + vz * nz;
            if (into < 0)
            {
                var hop = into * (1 + (into < -1.5 ? SPRING : 0));
                vx -= nx * hop;
                vy -= ny * hop;
                vz -= nz * hop;
            }
            b.vx = vx + s * c.speed;
            b.vy = vy;
            b.vz = vz + k * c.speed;
            var @out = Math.Min(PUSH, t.depth);
            b.x += nx * @out;
            b.y += ny * @out;
            b.z += nz * @out;
            return true;
        }

        /// <summary>Clear air (metres) between a body and a car's metal: 0 or less is touching.</summary>
        public static double CarGap(CarSolid c, double[] pos)
        {
            var s = V8.Sin(c.yaw);
            var k = V8.Cos(c.yaw);
            var gap = double.PositiveInfinity;
            for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
            {
                var dx = pos[i * 3] - c.x;
                var dz = pos[i * 3 + 2] - c.z;
                var t = Touch(
                    c,
                    dx * k - dz * s,
                    pos[i * 3 + 1] - c.y,
                    dx * s + dz * k,
                    RagdollBody.PARTICLE_RADIUS[i]
                );
                gap = Math.Min(gap, -t.depth);
            }
            return gap;
        }

        internal static readonly double H = RagdollBody.TICK / RagdollBody.SUBSTEPS;

        /// <summary>Slower than this (m/s) a car runs over nobody: whoever lies half under its side slides out.</summary>
        internal const double CRAWL = 1.5;

        /// <summary>That much (m) in a substep, so that he slides and doesn't jump.</summary>
        internal const double SLIDE = 0.01;

        /// <summary>
        /// The outline stops where the metal does, 20 cm up, and somebody lying flat is lower: he lay with his side in the sill of a car that
        /// stood there or was shoved onto him. With `Mayhem.On` a car that (nearly) stands goes down to the road.
        /// </summary>
        static Touch Sill(CarSolid c, double lx, double ly, double lz, double r, Touch t)
        {
            var low = c.line[0][1];
            return !Mayhem.Apart || t.depth > 0 || ly >= low || ly + r < low - 0.1 || Math.Abs(c.speed) > CRAWL ? t : Touch(c, lx, low + 0.01, lz, r);
        }

        /// <summary>Whether any of him is in the metal, its sill included: a car that was shoved sideways onto a sleeper has no speed of its own.</summary>
        internal static bool In(CarSolid c, double[] pos)
        {
            double s = V8.Sin(c.yaw), k = V8.Cos(c.yaw);
            for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
            {
                double dx = pos[i * 3] - c.x, dz = pos[i * 3 + 2] - c.z, lx = dx * k - dz * s, ly = pos[i * 3 + 1] - c.y, lz = dx * s + dz * k, r = RagdollBody.PARTICLE_RADIUS[i];
                if (Sill(c, lx, ly, lz, r, Touch(c, lx, ly, lz, r)).depth > 0.03) return true;
            }
            return false;
        }

        /// <summary>Bounce off sheet metal, and how much of the sliding it takes away each substep.</summary>
        internal const double SPRING = 0.28;

        internal const double PAINT = 0.03;

        /// <summary>The most a part is moved out of the metal in a substep.</summary>
        internal const double PUSH = 0.16;

        /// <summary>The trunk of a body: what makes the thump.</summary>
        internal static readonly List<double> HEAVY = new List<double> {
            RagdollBody.P.head,
            RagdollBody.P.neck,
            RagdollBody.P.pelvis,
        };

        /// <summary>
        /// One substep of a limp body against the cars. `sub` counts from 0: the cars have already moved this tick, so
        /// they are wound back to where they were at that moment.
        /// </summary>
        public static void MeetCars(Ragdoll rd, List<CarSolid> cars, double sub)
        {
            var pos = rd.pos;
            var prev = rd.prev;
            foreach (var c in cars.Each())
            {
                var s = V8.Sin(c.yaw);
                var k = V8.Cos(c.yaw);
                var back = (RagdollBody.SUBSTEPS - 1 - sub) * H * c.speed;
                var aside = (RagdollBody.SUBSTEPS - 1 - sub) * H * c.across;
                var cx = c.x - s * back - k * aside;
                var cz = c.z - k * back + s * aside;
                for (int i = 0; i < RagdollBody.PARTICLE_COUNT; i++)
                {
                    double o = i * 3;
                    var dx = pos[(int)o] - cx;
                    var dz = pos[(int)(o + 2)] - cz;
                    var t = Touch(
                        c,
                        dx * k - dz * s,
                        pos[(int)(o + 1)] - c.y,
                        dx * s + dz * k,
                        RagdollBody.PARTICLE_RADIUS[i]
                    );
                    var sill = t.depth <= 0;
                    if (sill) t = Sill(c, dx * k - dz * s, pos[(int)(o + 1)] - c.y, dx * s + dz * k, RagdollBody.PARTICLE_RADIUS[i], t);
                    if (t.depth <= 0) continue;
                    var nx = t.nx * k + t.nz * s;
                    var nz = t.nz * k - t.nx * s;
                    var ny = t.ny;
                    // Speed against the metal, not against the road.
                    var vx = (pos[(int)o] - prev[(int)o]) / H - s * c.speed - k * c.across;
                    var vy = (pos[(int)(o + 1)] - prev[(int)(o + 1)]) / H;
                    var vz = (pos[(int)(o + 2)] - prev[(int)(o + 2)]) / H - k * c.speed + s * c.across;
                    var into = vx * nx + vy * ny + vz * nz;
                    if (into < 0)
                    {
                        if (HEAVY.Contains(i)) rd.thump = Math.Max(rd.thump ?? 0, -into);
                        var hop = into * (1 + (into < -1.5 ? SPRING : 0));
                        vx -= nx * hop;
                        vy -= ny * hop;
                        vz -= nz * hop;
                    }
                    var slip = vx * nx + vy * ny + vz * nz;
                    vx -= (vx - nx * slip) * PAINT;
                    vy -= (vy - ny * slip) * PAINT;
                    vz -= (vz - nz * slip) * PAINT;
                    var @out = Math.Min(sill ? SLIDE + Math.Abs(c.across) * H : PUSH, t.depth);
                    pos[(int)o] = pos[(int)o] + nx * @out;
                    pos[(int)(o + 1)] = pos[(int)(o + 1)] + ny * @out;
                    pos[(int)(o + 2)] = pos[(int)(o + 2)] + nz * @out;
                    prev[(int)o] = pos[(int)o] - (vx + s * c.speed + k * c.across) * H;
                    prev[(int)(o + 1)] = pos[(int)(o + 1)] - vy * H;
                    prev[(int)(o + 2)] = pos[(int)(o + 2)] - (vz + k * c.speed - s * c.across) * H;
                    rd.sleeping = false;
                    rd.calmTime = 0;
                    // Lying against its wheel is not being on it.
                    if (pos[(int)(RagdollBody.P.pelvis * 3 + 1)] - c.y > 0.6) rd.onCar = 0;
                }
            }
        }
    }
}
