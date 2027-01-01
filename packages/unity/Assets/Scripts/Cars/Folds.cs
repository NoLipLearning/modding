using System;
using System.Collections.Generic;

namespace PaidLeave
{
    /// How the metal of one kind of car folds in a hard crash, with `Smash.On`. In the car's own space: x to its left, z to its front (m).
    public sealed class Creases
    {
        /// One end of it. `zone`: how much of it folds, from the very end. `push`: how far it goes in at full depth. It does so up to the
        /// height `full`, and `left` of that is left at `top`.
        internal sealed class End
        {
            public double zone, push, full, top, left;
            /// Where its wheels end, seen from the middle: the corners beside them stop there.
            public double wheel;
            /// The lid over it (hood or trunk), `lid` half as wide, buckles up by `high`: from, ridge and to are shares of the zone. Metal under
            /// `low` stays down, over `lifts` it goes along.
            public double lid, high, from, ridge, to, low, lifts;
        }
        internal double half, wide;
        internal End front, back;
        /// Its windows can be shot out one by one (`CarWindows`).
        internal bool panes = true;
        /// Its wheels: where along it, how big, and how high the arches are.
        internal double[] wheels;
        internal double tyre, arch;
        /// How far a side goes in, and how much of that at which height.
        internal double cave;
        internal (double y, double k)[] side;

        static readonly (double, double)[] LOW = { (0.2, 0.6), (0.42, 0.85), (0.62, 1), (0.8, 0.85), (0.97, 0.5), (1.35, 0.32), (1.8, 0.2) };
        static readonly (double, double)[] HIGH = { (0.3, 0.6), (0.6, 0.9), (0.95, 1), (1.3, 0.75), (1.7, 0.4), (2.2, 0.18), (2.7, 0.08) };
        static Creases Car(double wheel, double tyre, End front, End back) => new Creases
        {
            half = 2.4, wide = 0.93, front = front, back = back, wheels = new[] { 1.45, wheel }, tyre = tyre, arch = 0.8, cave = 0.42, side = LOW,
        };
        static End Hood(double from = 0.1, double lifts = 0.87) => new End
        {
            zone = 1.28, push = 0.74, full = 1.1, top = 1.8, left = 0.3, wheel = 1.81, lid = 0.66, high = 0.4, from = from, ridge = 0.5, to = 0.97, low = lifts - 0.1, lifts = lifts,
        };
        static End Tail(double zone, double high, double full = 1.02) => new End
        {
            zone = zone, push = 0.66, full = full, top = 1.8, left = 0.25, wheel = 1.83, lid = 0.66, high = high, from = 0.3, ridge = 0.66, to = 0.97, low = 0.8, lifts = 0.9,
        };
        static readonly Creases SEDAN = Car(-1.45, 0.34, Hood(), Tail(1.1, 0.3)), HATCH = Car(-1.45, 0.34, Hood(), Tail(1.1, 0)), PICKUP = Car(-1.5, 0.34, Hood(), Tail(0.88, 0, 1.3)),
            SUV = Car(-1.45, 0.36, Hood(0.22, 0.98), Tail(1.1, 0));
        static readonly Creases AMBULANCE = new Creases
        {
            half = 2.95, wide = 1, wheels = new[] { 2, -1.72 }, tyre = 0.4, arch = 0.92, cave = 0.46, side = HIGH,
            front = new End { zone = 1, push = 0.86, full = 1.4, top = 2.1, left = 0.3, wheel = 2.42, lid = 0.8, high = 0.5, from = 0.12, ridge = 0.5, to = 0.95, low = 1.0, lifts = 1.16 },
            back = new End { zone = 0.9, push = 0.7, full = 1.15, top = 2.5, left = 0.12, wheel = 2.14 },
        };
        static readonly Creases ENGINE = new Creases
        {
            half = 3.55, wide = 1.08, panes = false, wheels = new[] { 2.2, -1.95 }, tyre = 0.5, arch = 1.08, cave = 0.46, side = HIGH,
            front = new End { zone = 0.95, push = 1, full = 1.15, top = 2.4, left = 0.18, wheel = 2.72 },
            back = new End { zone = 1, push = 0.72, full = 1.05, top = 2.2, left = 0.12, wheel = 2.47 },
        };
        /// `kind` as `MovingCars` has it, or the body of an ordinary car (`PaintedCars.TypeOf`).
        public static Creases Of(string kind) => kind switch
        {
            "fireEngine" => ENGINE, "ambulance" => AMBULANCE, "ambulanceWreck" => AMBULANCE, "suv" => SUV, "hatch" => HATCH, "pickup" => PICKUP, _ => SEDAN,
        };
    }

    /// One shape of a car that crashed hard: cut along the lines it folds on, and folded. On bare numbers, beside the picture. It follows from
    /// the dents alone, so that everybody in a co-op call sees the same wreck. Every corner keeps where it was on the car as it was built
    /// (`REST`): the next crash folds it on the same lines, and never further than there is room.
    sealed class Folds
    {
        internal sealed class List { public string name; public float[] all; public int size; }
        internal const string REST = "rest";
        readonly List<List> had = new();
        float[] rest;
        readonly int[] index;
        readonly double[] to, back;
        readonly Creases car;
        readonly bool whole, sheet;
        readonly double proud;
        /// Afterwards: what there is for every corner, three of its own to a triangle. Null: none of it was hit.
        internal List<List> made;
        /// The ball round it: its middle, and how big.
        internal double[] ball;

        /// `whole`: its corners stay as many as they are (a window is taken out by their numbers). `sheet`: a flat picture that lies on the metal.
        /// `proud`: how far more (m) it stands out from a crumpled end than the metal under it, or a fold of that cuts through it.
        internal Folds(int[] triangles, double[] at, double[] inverse, Creases car, bool whole, bool sheet, double proud) =>
            (index, to, back, this.car, this.whole, this.sheet, this.proud) = (triangles, at, inverse, car, whole, sheet, proud);
        internal void Has(string name, float[] all, int size) { if (name == REST) rest = all; else had.Add(new List { name = name, all = all, size = size }); }

        /// Corner after corner: where it was on the new car, where it is, where it was before this, and then all it `Has`.
        double[] points;
        int used, wideAs;
        /// The triangles, by their corners.
        int[] faces = new int[0], next = new int[0];
        int many, kept;
        /// And those no fold is near, by their numbers in what it `Has`.
        int[] stays;
        int still;

        internal void Bend(IReadOnlyList<(double x, double z, double deep)> dents)
        {
            var places = had.Find(h => h.name == "position").all;
            var n = places.Length / 3;
            wideAs = 9;
            foreach (var h in had) wideAs += h.size;
            (double x, double y, double z) Is(int i) => Put(to, places[i * 3], places[i * 3 + 1], places[i * 3 + 2]);
            (double x, double y, double z) At(int i) => rest == null ? Is(i) : (rest[i * 3], rest[i * 3 + 1], rest[i * 3 + 2]);
            var boxes = new List<Box>();
            foreach (var d in dents) boxes.Add(Zone(d));
            // Only what lies where something folds is looked at: that is little of it, or nothing.
            var number = new int[n];
            var count = (index?.Length ?? n) / 3 * 3;
            faces = new int[count];
            stays = new int[count];
            used = many = still = 0;
            int Mine(int k) => (number[k] > 0 ? number[k] : number[k] = ++used) - 1;
            for (var i = 0; i < count; i += 3)
            {
                var (p, q, r) = index == null ? (i, i + 1, i + 2) : (index[i], index[i + 1], index[i + 2]);
                var (P, Q, R) = (At(p), At(q), At(r));
                if (!whole && !boxes.Exists(b => b.Touches(P, Q, R))) { (stays[still], stays[still + 1], stays[still + 2]) = (p, q, r); still += 3; continue; }
                (faces[many], faces[many + 1], faces[many + 2]) = (Mine(p), Mine(q), Mine(r));
                many += 3;
            }
            if (many == 0) return;
            points = new double[Math.Max(64, used * 3) * wideAs];
            for (var i = 0; i < n; i++)
            {
                if (number[i] == 0) continue;
                var o = (number[i] - 1) * wideAs;
                (points[o], points[o + 1], points[o + 2]) = At(i);
                (points[o + 3], points[o + 4], points[o + 5]) = (points[o + 6], points[o + 7], points[o + 8]) = Is(i);
                o += 9;
                foreach (var h in had) for (var c = 0; c < h.size; c++) points[o++] = h.all[i * h.size + c];
            }
            var moved = false;
            foreach (var d in dents)
            {
                if (IsEnd(d)) EndCuts(d); else SideCuts(d);
                for (var i = 0; i < used; i++)
                {
                    var o = i * wideAs;
                    double x = points[o], y = points[o + 1], z = points[o + 2];
                    // How far it has come already.
                    var gone = (x: points[o + 3] - x, y: points[o + 4] - y, z: points[o + 5] - z);
                    var (ax, ay, az) = IsEnd(d) ? PushEnd(d, x, y, z, gone) : PushSide(d, x, y, z, gone.x);
                    if (ax == 0 && ay == 0 && az == 0) continue;
                    moved = true;
                    // (A picture comes off the metal a little, or a fold of that cuts through it. Only once, however often it is hit.)
                    double Lifted(double dx, double dz) => LIFT * Math.Min(1, (Math.Abs(dx) + Math.Abs(dz)) * 8);
                    var off = sheet ? Math.Max(0, Lifted(gone.x + ax, gone.z + az) - Lifted(gone.x, gone.z)) : 0;
                    points[o + 3] += ax + to[8] * off;
                    points[o + 4] += ay + to[9] * off;
                    points[o + 5] += az + to[10] * off;
                }
            }
            if (moved) Make(At);
            points = null;
            (faces, next, off, stays) = (null, null, null, null);
        }

        const double LIFT = 0.022;

        /// From one corner to the other.
        readonly struct Box
        {
            readonly (double x, double y, double z) a, b;
            public Box((double, double, double) from, (double, double, double) to) => (a, b) = (from, to);
            // (What only just reaches it does not: the cuts end there, and rounding would decide.)
            public bool Touches((double x, double y, double z) p, (double x, double y, double z) q, (double x, double y, double z) r) =>
                Math.Max(p.x, Math.Max(q.x, r.x)) > a.x + NEAR && Math.Min(p.x, Math.Min(q.x, r.x)) < b.x - NEAR
                && Math.Max(p.y, Math.Max(q.y, r.y)) > a.y + NEAR && Math.Min(p.y, Math.Min(q.y, r.y)) < b.y - NEAR
                && Math.Max(p.z, Math.Max(q.z, r.z)) > a.z + NEAR && Math.Min(p.z, Math.Min(q.z, r.z)) < b.z - NEAR;
        }
        /// Everything ahead of `at`, or behind it.
        static Box Past(double way, double at) => way > 0 ? new Box((-9, -9, at), (9, 9, 9)) : new Box((-9, -9, -9), (9, 9, -at));
        /// Where that dent folds anything.
        Box Zone((double x, double z, double deep) d) =>
            IsEnd(d) ? Past(d.z, car.half - (d.z > 0 ? car.front : car.back).zone)
            : d.x > 0 ? new Box((INNER, -9, d.z - REACH), (9, 9, d.z + REACH)) : new Box((-9, -9, d.z - REACH), (-INNER, 9, d.z + REACH));

        static (double, double, double) Put(double[] m, double x, double y, double z) => (
            m[0] * x + m[4] * y + m[8] * z + m[12], m[1] * x + m[5] * y + m[9] * z + m[13], m[2] * x + m[6] * y + m[10] * z + m[14]);
        static double Clamp(double v) => v < 0 ? 0 : v > 1 ? 1 : v;
        /// 0 at `a`, 1 at `b`, straight in between.
        static double Ramp(double v, double a, double b) => Clamp((v - a) / (b - a));
        bool IsEnd((double x, double z, double deep) d) => Math.Abs(d.z) > car.half - 0.5;

        // ---- an end: pushed in, its sides in pleats, its lid up in the middle ----

        /// The lines it folds on, as shares of the zone, and which way the sides go there (1 out, -1 in).
        static readonly double[] LINES = { 0, 0.18, 0.34, 0.5, 0.66, 0.82, 1 }, PLEATS = { 0, -0.3, 1, -0.7, 1, -0.9, 0.5 };
        /// Across it, and up: the nose is not pushed in flat.
        static readonly double[] ACROSS = { -0.95, -0.34, 0.03, 0.36, 0.95 }, UP = { 0.42, 0.56, 0.72, 0.86, 1.15, 1.5 };
        static readonly double[,] CRINKLE = { { 0.2, 0.9, 0.1, 0.7, 0.3 }, { 0.6, 0.2, 1, 0.3, 0.8 }, { 1, 0.5, 0, 0.9, 0.1 }, { 0.2, 1, 0.5, 0.1, 0.7 }, { 0, 0.4, 0.8, 0.5, 0.2 }, { 0, 0.1, 0.2, 0.1, 0 } };
        /// The folds run a little askew.
        const double SKEW = 0.1;

        static double Line(double[] at, double[] says, double v)
        {
            if (v <= at[0]) return says[0];
            for (var i = 1; i < at.Length; i++) if (v < at[i]) return says[i - 1] + (says[i] - says[i - 1]) * (v - at[i - 1]) / (at[i] - at[i - 1]);
            return says[^1];
        }
        static double Crinkle(double x, double y)
        {
            int i = 0, j = 0;
            while (i < UP.Length - 2 && y > UP[i + 1]) i++;
            while (j < ACROSS.Length - 2 && x > ACROSS[j + 1]) j++;
            double a = Ramp(y, UP[i], UP[i + 1]), b = Ramp(x, ACROSS[j], ACROSS[j + 1]);
            return (CRINKLE[i, j] * (1 - b) + CRINKLE[i, j + 1] * b) * (1 - a) + (CRINKLE[i + 1, j] * (1 - b) + CRINKLE[i + 1, j + 1] * b) * a;
        }

        void EndCuts((double x, double z, double deep) d)
        {
            double way = d.z > 0 ? 1 : -1;
            var e = d.z > 0 ? car.front : car.back;
            double from = car.half - e.zone, zone = e.zone - NOSE;
            var all = Zone(d);
            foreach (var u in LINES) Slice(all, SKEW * 4 * u * (1 - u), 0, way, from + u * zone);
            Slice(all, 0, 0, way, e.wheel + GAP);
            // (Up the sides only where the arches and the lid begin: the rest is for the nose.)
            var nose = Past(way, from + zone * 0.55);
            foreach (var y in UP) if (y < e.top) Slice(nose, 0, 1, 0, y);
            Slice(all, 0, 1, 0, car.arch - 0.12);
            Slice(all, 0, 1, 0, car.arch + 0.08);
            if (e.high > 0) Slice(all, 0, 1, 0, e.lifts);
            Slice(all, 0, 1, 0, e.full);
            foreach (var s in new[] { -1, 1 })
            {
                Slice(all, s, 0, 0, (e.high > 0 ? e.lid : 0.66) + SEAM);
                if (e.high > 0) Slice(all, s, 0, 0, e.lid);
            }
            for (var i = 1; i < ACROSS.Length - 1; i++) Slice(nose, 1, 0, 0, ACROSS[i]);
        }
        /// The corners stop so far in front of a wheel; the lid comes off its edges within so much.
        const double GAP = 0.04, SEAM = 0.06;
        /// So much of it, at the very end, goes in as one: lamps, grille and bumper stay in front of the metal they sit on.
        const double NOSE = 0.14;

        (double, double, double) PushEnd((double x, double z, double deep) d, double x, double y, double z, (double x, double y, double z) gone)
        {
            double way = d.z > 0 ? 1 : -1, ahead = z * way;
            var e = d.z > 0 ? car.front : car.back;
            double from = car.half - e.zone, u = (ahead - from) / (e.zone - NOSE);
            if (u <= 0) return default;
            u = u >= 1 ? 1 : Clamp(u + SKEW * x * 4 * u * (1 - u) / (e.zone - NOSE));
            var wide = Math.Abs(x);
            var high = 1 - (1 - e.left) * Ramp(y, e.full, e.top);
            var into = e.push * d.deep * high * (1 - 0.4 * Math.Min(1, Math.Abs(x - d.x) / 1.7));
            double share = u * Math.Sqrt(Math.Sqrt(u)), goes = into * share, most = Math.Min(e.push * 1.08, e.zone * 0.68) * share;
            // Beside the wheels only what is in front of them gives.
            var beside = Ramp(wide, 0.55, 0.72) * (1 - Ramp(y, car.arch - 0.12, car.arch + 0.08));
            if (beside > 0)
            {
                double room = (car.half - NOSE - e.wheel - GAP) * 0.95, there = Ramp(ahead, e.wheel + GAP, car.half - NOSE);
                goes += beside * (Math.Min(goes, Math.Min(into, room) * there) - goes);
                most += beside * (Math.Min(most, room * there) - most);
            }
            var crinkle = 0.1 * Crinkle(x, y) * Ramp(u, 0.6, 0.95) * (1 - beside * 0.7);
            goes = Math.Max(0, Math.Min(goes + crinkle * d.deep * high, most + crinkle + gone.z * way));
            goes = Math.Max(0, goes - proud * d.deep * Ramp(u, 0.75, 1));
            double x1 = 0, y1 = 0;
            // The sides: out in the middle of it, and in pleats.
            var flank = Ramp(wide, 0.6, 0.8) * (1 - Ramp(wide, car.wide + 0.14, car.wide + 0.34)) * high;
            var pleat = Line(LINES, PLEATS, u);
            if (flank > 0)
            {
                var bulge = flank * (0.1 * Math.Sin(Math.PI * Math.Min(1, u * 1.05)) + 0.06 * pleat);
                x1 = Math.Sign(x) * Within(bulge * d.deep, gone.x * Math.Sign(x), bulge);
            }
            // The lid: a ridge across it, higher where the hit was.
            if (e.high > 0)
            {
                var lid = 1 - Ramp(wide, e.lid, e.lid + SEAM);
                var up = Ramp(y, e.low, e.lifts) * (1 - Ramp(y, e.lifts + 0.2, e.lifts + 0.55));
                var tent = u < e.ridge ? Ramp(u, e.from, e.ridge) : 1 - Ramp(u, e.ridge, e.to);
                var rise = up * (lid * e.high * tent * (1 - 0.25 * Math.Min(1, Math.Abs(x - d.x * 0.5))) + (1 - lid) * 0.05 * pleat);
                y1 = Within(rise * d.deep, gone.y, rise);
            }
            return (x1, y1, -way * goes);
        }
        /// What is left of `goes` when it has `gone` so far and may go to `most`, either way.
        static double Within(double goes, double gone, double most) => most > 0 ? Math.Max(0, Math.Min(goes, most - gone)) : Math.Min(0, Math.Max(goes, most - gone));

        // ---- a side: caved in where it was hit, most at the height of a bumper ----

        const double REACH = 1.15, INNER = 0.42;
        static readonly double[] ALONG = { -1.15, -0.85, -0.5, -0.2, 0.06, 0.34, 0.66, 0.9, 1.15 }, CAVES = { 0, -0.14, 0.36, 0.78, 1, 0.7, 0.3, -0.12, 0 };

        void SideCuts((double x, double z, double deep) d)
        {
            var all = Zone(d);
            foreach (var a in ALONG) Slice(all, 0.0, 0.12, 1, d.z + a + 0.12 * 0.65);
            foreach (var (y, _) in car.side) Slice(all, 0, 1, 0, y);
        }

        (double, double, double) PushSide((double x, double z, double deep) d, double x, double y, double z, double gone)
        {
            double s = d.x < 0 ? -1 : 1, @out = x * s;
            // (The creases lean a little.)
            var along = z - d.z + 0.12 * (y - 0.65);
            if (@out <= INNER || along <= -REACH || along >= REACH) return default;
            var k = Line(ALONG, CAVES, along);
            var side = car.side;
            var high = y <= side[0].y ? side[0].k : side[^1].k;
            for (var i = 1; i < side.Length; i++)
                if (y > side[i - 1].y && y <= side[i].y) high = side[i - 1].k + (side[i].k - side[i - 1].k) * Ramp(y, side[i - 1].y, side[i].y);
            // A wheel stays where it is, and so does what is round it.
            var wheel = 0.0;
            foreach (var w in car.wheels) wheel = Math.Max(wheel, 1 - Ramp(Math.Abs(z - w), car.tyre + 0.04, car.tyre + 0.3));
            high *= 1 - wheel * (0.95 - 0.45 * Ramp(y, car.arch, car.arch + 0.15));
            var most = car.cave * high * Ramp(@out, INNER, car.wide - 0.12);
            return (-s * Within(most * k * d.deep, -gone * s, k < 0 ? most * k : most), 0, 0);
        }

        // ---- cutting: along a line through the whole car, so sheets that meet stay together ----

        /// How far each corner is from the plane that cuts now.
        double[] off = new double[0];
        int Corner() { if (used * wideAs + wideAs > points.Length) Array.Resize(ref points, points.Length * 2); return used++; }

        /// Cuts all triangles that reach into the box `within` along the plane a·x + b·y + c·z = d.
        void Slice(Box within, double a, double b, double c, double d)
        {
            if (whole) return;
            kept = 0;
            if (off.Length < points.Length / wideAs) off = new double[points.Length / wideAs];
            for (int i = 0, o = 0; i < used; i++, o += wideAs) off[i] = a * points[o] + b * points[o + 1] + c * points[o + 2] - d;
            for (var i = 0; i < many; i += 3)
            {
                int p = faces[i], q = faces[i + 1], r = faces[i + 2];
                double P = off[p], Q = off[q], R = off[r];
                // (So near the line, a corner is on it.)
                if (!(Math.Min(P, Math.Min(Q, R)) < -NEAR && Math.Max(P, Math.Max(Q, R)) > NEAR) || !Reaches(p, q, r)) { Keep(p, q, r); continue; }
                // Turned so that `p` is on it, or alone on its side of it.
                while (Side(P) != 0 && Side(Q) != Side(R)) (p, q, r, P, Q, R) = (q, r, p, Q, R, P);
                if (Side(P) == 0) { var m = Between(q, r, Q, R); Keep(p, q, m); Keep(p, m, r); continue; }
                int g = Between(p, q, P, Q), h = Between(p, r, P, R);
                Keep(p, g, h);
                Keep(g, q, r);
                Keep(g, r, h);
            }
            (faces, next, many) = (next, faces, kept);

            void Keep(int p, int q, int r)
            {
                if (kept + 3 > next.Length) Array.Resize(ref next, Math.Max(faces.Length, next.Length * 2));
                (next[kept], next[kept + 1], next[kept + 2]) = (p, q, r);
                kept += 3;
            }
            bool Reaches(int p, int q, int r)
            {
                (p, q, r) = (p * wideAs, q * wideAs, r * wideAs);
                double Long(int k) => Math.Max(points[p + k], Math.Max(points[q + k], points[r + k])) - Math.Min(points[p + k], Math.Min(points[q + k], points[r + k]));
                // (Small things go along as they are.)
                if (Long(0) < SMALL && Long(1) < SMALL && Long(2) < SMALL) return false;
                (double, double, double) On(int o) => (points[o], points[o + 1], points[o + 2]);
                return within.Touches(On(p), On(q), On(r));
            }
        }
        const double NEAR = 1e-4, SMALL = 0.2;
        static int Side(double v) => v > NEAR ? 1 : v < -NEAR ? -1 : 0;

        int Between(int p, int q, double P, double Q)
        {
            var m = Corner();
            // (Always from the same end, whichever triangle asks.)
            if (P > Q) (p, q, P, Q) = (q, p, Q, P);
            var k = P / (P - Q);
            for (var i = 0; i < wideAs; i++) points[m * wideAs + i] = points[p * wideAs + i] + (points[q * wideAs + i] - points[p * wideAs + i]) * k;
            return m;
        }

        // ---- what comes of it ----

        void Make(Func<int, (double, double, double)> built)
        {
            made = new List<List>();
            int n = still + many, at = 9;
            foreach (var h in had)
            {
                var all = new float[n * h.size];
                for (var i = 0; i < still; i++) Array.Copy(h.all, stays[i] * h.size, all, i * h.size, h.size);
                for (var i = 0; i < many; i++) for (var c = 0; c < h.size; c++) all[(still + i) * h.size + c] = (float)points[faces[i] * wideAs + at + c];
                made.Add(new List { name = h.name, all = all, size = h.size });
                at += h.size;
            }
            var rests = new float[n * 3];
            void Was(int o, (double x, double y, double z) v) => (rests[o], rests[o + 1], rests[o + 2]) = ((float)v.x, (float)v.y, (float)v.z);
            for (var i = 0; i < still; i++) Was(i * 3, built(stays[i]));
            for (var i = 0; i < many; i++) { var o = faces[i] * wideAs; Was((still + i) * 3, (points[o], points[o + 1], points[o + 2])); }
            made.Add(new List { name = REST, all = rests, size = 3 });
            float[] places = made.Find(m => m.name == "position").all, normals = made.Find(m => m.name == "normal")?.all;
            if (normals == null) made.Add(new List { name = "normal", size = 3, all = normals = new float[n * 3] });
            var t = new (double x, double y, double z)[3];
            for (var i = 0; i < many; i += 3)
            {
                (double x, double y, double z) Flat(int which)
                {
                    for (var k = 0; k < 3; k++) { var o = faces[i + k] * wideAs + which; t[k] = Put(back, points[o], points[o + 1], points[o + 2]); }
                    var (ux, uy, uz) = (t[1].x - t[0].x, t[1].y - t[0].y, t[1].z - t[0].z);
                    var (vx, vy, vz) = (t[2].x - t[0].x, t[2].y - t[0].y, t[2].z - t[0].z);
                    return Unit(uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx);
                }
                // What was round stays so; what was turned is turned by as much.
                var (was, now) = (Flat(6), Flat(3));
                for (var k = 0; k < 3; k++)
                {
                    var o = (still + i + k) * 3;
                    var (x, y, z) = t[k];
                    (places[o], places[o + 1], places[o + 2]) = ((float)x, (float)y, (float)z);
                    var f = Unit(normals[o] + now.x - was.x, normals[o + 1] + now.y - was.y, normals[o + 2] + now.z - was.z);
                    if (f.x * now.x + f.y * now.y + f.z * now.z < 0.3) f = now;
                    (normals[o], normals[o + 1], normals[o + 2]) = ((float)f.x, (float)f.y, (float)f.z);
                }
            }
            float x0 = 1e9f, y0 = 1e9f, z0 = 1e9f, x1 = -1e9f, y1 = -1e9f, z1 = -1e9f;
            for (var i = 0; i < places.Length; i += 3)
            {
                float x = places[i], y = places[i + 1], z = places[i + 2];
                (x0, y0, z0, x1, y1, z1) = (Math.Min(x0, x), Math.Min(y0, y), Math.Min(z0, z), Math.Max(x1, x), Math.Max(y1, y), Math.Max(z1, z));
            }
            ball = new double[] { (x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2, 0 };
            for (var i = 0; i < places.Length; i += 3)
                ball[3] = Math.Max(ball[3], (places[i] - ball[0]) * (places[i] - ball[0]) + (places[i + 1] - ball[1]) * (places[i + 1] - ball[1]) + (places[i + 2] - ball[2]) * (places[i + 2] - ball[2]));
            ball[3] = Math.Sqrt(ball[3]);
        }
        static (double x, double y, double z) Unit(double x, double y, double z)
        {
            var l = Math.Sqrt(x * x + y * y + z * z);
            return l < 1e-12 ? (0, 0, 0) : (x / l, y / l, z / l);
        }
    }
}
