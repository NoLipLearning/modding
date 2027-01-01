using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    /// Everything for the call about the man in the adult diaper: the diaper itself (always worn over his
    /// trousers), fresh or in use, the pack of eighteen, the evidence laid out in a row, the sting crew's
    /// ring light and the back seat with bin bags on it.
    public static partial class DiaperKit
    {
        private static readonly double WHITE = 0xf3f3ee;
        private static readonly double TAPE = 0x6fa8d8;

        /// The diaper is cut to the body it goes on: every spot of it is found by going in from the outside until
        /// the body is there, plus the thickness of the padding. The seat is one piece on the hips; each leg hole is
        /// a padded cuff that hangs from its own thigh, so it goes along when he sits, runs or falls.
        private sealed class State
        {
            public double hex;
            /// How far the seat hangs, in metres.
            public double sag;
            /// How far up what is in it has come through: 0 (clean) to 1.
            public double dirt;
            /// Extra padding: the one on top of another one.
            public double over;
        }
        private static readonly State CLEAN = new State { hex = WHITE, sag = 0, dirt = 0, over = 0 };
        private static readonly State FULL = new State { hex = 0xefe8cf, sag = 0.085, dirt = 1, over = 0 };
        /// The clean one on top is already losing.
        private static readonly State LID = new State { hex = WHITE, sag = 0.075, dirt = 0.42, over = 0.03 };

        private static double Smooth(double a, double b, double x)
        {
            double k = Math.Min(1, Math.Max(0, (x - a) / (b - a)));
            return k * k * (3 - 2 * k);
        }
        /// Uneven, but the same on everybody.
        private static double Mottle(double a, double y) => (Math.Sin(a * 3 + y * 31) + Math.Sin(a * 7 - y * 47 + 1.3) + Math.Sin(a * 13 + y * 90 + 4)) / 3;
        private static readonly Color YELLOW = new Color(0xd9b84e);
        private static readonly Color BROWN = new Color(0x6e4a1c);
        private static readonly Color DARK = new Color(0x3a2812);
        /// What gets out: greener than it looks here, or warm lamps turn it red, like blood.
        private static readonly Color MUCK = new Color(0x5e451a);
        /// The same on a dark floor, where it has to show.
        private static readonly Color LYING = new Color(0x846424);

        /// How far out the body goes at height `y` in direction `a`, or 0 where there is none.
        private static double Reach(BodyFit fit, double a, double y)
        {
            var (x, z) = (Math.Sin(a), Math.Cos(a));
            for (var r = 0.46; r > 0.02; r -= 0.004)
                if (fit.depth(new Vector3(x * r, y, z * r)) < 0.002)
                    return r;
            return 0;
        }

        private const int ROUND = 56;
        /// Rows of rings, top to bottom, as one skin with its colours in the corners.
        private static BufferGeometry Skin(int rows, Func<double, double, (double r, double y, double dx, double dz)> at, Action<double, double, double, Color> tint)
        {
            var pos = new List<double>();
            var col = new List<double>();
            var index = new List<int>();
            var c = new Color();
            for (var j = 0; j <= rows; j++)
                for (var i = 0; i <= ROUND; i++)
                {
                    double a = ((double)(i % ROUND) / ROUND) * Math.PI * 2;
                    var (r, y, dx, dz) = at(a, (double)j / rows);
                    pos.Push(Math.Sin(a) * r + dx, y, Math.Cos(a) * r + dz);
                    tint(a, (double)j / rows, y, c);
                    col.Push(c.r, c.g, c.b);
                    if (j == rows || i == ROUND)
                        continue;
                    var n2 = j * (ROUND + 1) + i;
                    index.Push(n2, n2 + ROUND + 1, n2 + 1, n2 + 1, n2 + ROUND + 1, n2 + ROUND + 2);
                }
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            geo.SetAttribute("color", new Float32BufferAttribute(col, 3));
            geo.SetIndex(index);
            geo.ComputeVertexNormals();
            // The seam at the back is one line, not an edge.
            var n = geo.attributes["normal"];
            for (var j = 0; j <= rows; j++)
            {
                var k = j * (ROUND + 1);
                n.SetXYZ(k + ROUND, n.GetX(k), n.GetY(k), n.GetZ(k));
            }
            return geo;
        }
        private static Mesh Meshed(BufferGeometry geo)
        {
            var m = new Mesh(geo, BakedPaint());
            m.castShadow = m.receiveShadow = true;
            return m;
        }
        /// From dry through damp to what it is: `k` under 0 is clean.
        private static void Soil(double k, double hex, Color @out)
        {
            @out.Set(hex);
            if (k <= 0)
                return;
            @out.Lerp(YELLOW, Smooth(0, 0.16, k) * 0.85);
            @out.Lerp(BROWN, Smooth(0.16, 0.26, k));
            @out.Lerp(DARK, Smooth(0.5, 0.95, k) * 0.8);
        }

        private static readonly double TOP = 0.112;
        private static readonly double LOW = -0.045;
        /// What is in there pulls it down, most at the back.
        private static double LoadOf(double sag, double a) => (sag / 0.085) * (0.45 + 0.55 * ((1 - Math.Cos(a)) / 2));
        /// How thick it is on the hips, from the waist (`u` 0) to where it closes underneath (1).
        private static double Padding(State how, double a, double u)
        {
            // Room for his jacket at the front, where he folds when he sits.
            double room = 0.012 * Math.Max(0, Math.Cos(a));
            return 0.013 + room + how.over + 0.025 * Smooth(0.03, 0.5, u) + LoadOf(how.sag, a) * 0.03 * Smooth(0.35, 1, u);
        }
        /// The seat: snug and gathered at the waist, padded below it, closed between the legs.
        private static Mesh Seat(BodyFit fit, State how)
        {
            var (hex, sag, dirt, over) = (how.hex, how.sag, how.dirt, how.over);
            var memo = new Dictionary<string, double>();
            double Body(double a, double y)
            {
                var key = $"{Js.Fixed(a, 3)} {Js.Fixed(y, 3)}";
                if (!memo.TryGetValue(key, out var r))
                    memo[key] = r = Reach(fit, a, y);
                return r;
            }
            double END = 0.62; // the share of the rows that lies against the hips; the rest closes underneath
            (double, double, double, double) At(double a, double v)
            {
                double load = LoadOf(sag, a);
                if (v < END)
                {
                    double u2 = v / END;
                    double y = TOP + (LOW - TOP) * u2;
                    double ruffle = 0.004 * Math.Sin(a * 28) * (1 - Smooth(0.04, 0.3, u2));
                    double rim = u2 < 0.07 ? 0.004 : 0;
                    double pad = Padding(how, a, u2);
                    return (Body(a, y) + pad + ruffle + rim, y - load * 0.02 * u2, 0, 0);
                }
                double u = (v - END) / (1 - END);
                double r = Body(a, LOW) + 0.038 + over + load * 0.03;
                double round = Math.Pow(Math.Cos((u * Math.PI) / 2), 0.8);
                double lump = load * 0.013 * Mottle(a, u * 0.2) * Math.Sin(Math.PI * u);
                return (Math.Max(0.0005, r * round + lump), LOW - load * 0.02 - (0.165 + over + sag * 1.25) * Math.Sin((u * Math.PI) / 2) + lump,
                    0, -sag * 0.55 * Math.Sin((u * Math.PI) / 2));
            }
            return Meshed(Skin(40, At, (a, v, _, @out) =>
                {
                    double back = (1 - Math.Cos(a)) / 2;
                    // Up the back, as every parent knows, and up the front in the middle.
                    double high = 0.36 + 0.42 * Math.Pow(back, 3) + 0.5 * Math.Pow(Math.Max(0, Math.Cos(a)), 4);
                    double from = 1 - dirt * high;
                    Soil(dirt != 0 ? (v - from) * 1.5 + 0.1 * Mottle(a, v * 0.3) : 0, hex, @out);
                    if (v < 0.045)
                        @out.MultiplyScalar(0.9); // the gathered edge
                }));
        }

        /// One leg hole, in the space of the thigh: a padded ring with a gathered edge.
        private static Group Cuff(BodyFit fit, State how, double side)
        {
            var (hex, sag, dirt, over) = (how.hex, how.sag, how.dirt, how.over);
            var g = new Group();
            double END = -0.115 - sag * 0.45;
            double HIGH = -0.02;
            var wide = new Dictionary<double, double>();
            double Body(double a, double y)
            {
                var key = Js.Round(a * 100) * 1000 + Js.Round((y + 0.3) * 500);
                if (!wide.TryGetValue(key, out var r))
                    wide[key] = r = Js.Or(Reach(fit, a, y), 0.12);
                return r;
            }
            g.Add(Meshed(Skin(26,
                (a, v) =>
                {
                    // The top is closed: it shows when the knee comes up.
                    if (v < 0.3)
                    {
                        double u2 = v / 0.3;
                        return (Math.Max(0.0005, (Body(a, HIGH) + 0.03 + over) * Math.Sin((u2 * Math.PI) / 2)), HIGH + 0.07 * Math.Cos((u2 * Math.PI) / 2), 0, 0);
                    }
                    double u = Math.Min(1, (v - 0.3) / 0.6);
                    double y = HIGH + (END - HIGH) * u;
                    double tight = Smooth(0.62, 0.86, u);
                    double flare = Smooth(0.88, 1, u);
                    double pad = (0.03 + over + sag * 0.12) * (1 - tight) + 0.009 + over * tight * 0.6;
                    double ruffle = 0.006 * Math.Sin(a * 20) * flare;
                    // The last rows turn in, so there is no gap to look into.
                    if (v > 0.9)
                        return (Body(a, END) + 0.006 + (1 - v) * 0.08, END - 0.002, 0, 0);
                    return (Body(a, y) + pad + 0.012 * flare + ruffle, y, 0, 0);
                },
                (a, v, _, @out) =>
                {
                    // Most of it is on the inside of the leg, and at the edge, where it gets out.
                    double inner = (1 - Math.Sin(a) * side) / 2;
                    Soil(dirt != 0 ? dirt * (0.62 * inner + 0.5 * Smooth(0.5, 0.95, v)) - 0.42 + 0.12 * Mottle(a, v * 0.3) : 0, hex, @out);
                })));
            if (dirt > 0.9)
                foreach (var run in new List<Object3D>(Leaks(Body, END + 0.012, -0.225, LEAKS[side > 0 ? 0 : 1]).children))
                    g.Add(run);
            return g;
        }
        /// And out it comes, down the trousers. `low` is where this part of the leg ends.
        private static Group Leaks(Func<double, double, double> body, double top, double low, (double, double, double)[] list)
        {
            var pos = new List<double>();
            var col = new List<double>();
            var index = new List<int>();
            var (LONG, WIDE) = (18, 8);
            foreach (var (a, len, w) in list)
            {
                var first = pos.Count / 3;
                for (var i = 0; i <= LONG; i++)
                {
                    double u = (double)i / LONG;
                    double y = top - len * u;
                    double r = body(a, Math.Max(low, y)) - 0.002;
                    // One run: uneven on the way, a fat drop at the end.
                    double drop = Math.Sqrt(Math.Max(0, 1 - Math.Pow((u - 0.88) / 0.12, 2)));
                    double half = Math.Max(0.0005, u > 0.88 ? w * 1.2 * drop : w * (0.75 + 0.2 * Math.Sin(u * 11 + a * 5) + 0.45 * Math.Pow(u, 4)));
                    double way = a + 0.05 * Math.Sin(u * 7 + a * 3);
                    for (var j = 0; j <= WIDE; j++)
                    {
                        double t = ((double)j / WIDE) * 2 - 1;
                        double @out = r + half * (0.35 + 0.35 * u) * Math.Sqrt(1 - t * t);
                        double side = t * half;
                        pos.Push(Math.Sin(way) * @out + Math.Cos(way) * side, y, Math.Cos(way) * @out - Math.Sin(way) * side);
                        var c = MUCK.Clone().Lerp(DARK, 0.25 + 0.5 * u);
                        col.Push(c.r, c.g, c.b);
                        if (i == LONG || j == WIDE)
                            continue;
                        var n = first + i * (WIDE + 1) + j;
                        index.Push(n, n + WIDE + 1, n + 1, n + 1, n + WIDE + 1, n + WIDE + 2);
                    }
                }
            }
            var geo = new BufferGeometry();
            geo.SetAttribute("position", new Float32BufferAttribute(pos, 3));
            geo.SetAttribute("color", new Float32BufferAttribute(col, 3));
            geo.SetIndex(index);
            geo.ComputeVertexNormals();
            var group = new Group();
            group.Add(Meshed(geo));
            return group;
        }
        /// Which way round the leg, how long and how wide: left leg, right leg.
        private static readonly (double, double, double)[][] LEAKS = {
            new (double, double, double)[] { (0.35, 0.1, 0.014), (-0.5, 0.07, 0.011), (2.7, 0.11, 0.016) },
            new (double, double, double)[] { (-0.15, 0.115, 0.015), (0.75, 0.06, 0.01), (-2.6, 0.09, 0.014) } };

        /// The same three on the shins, where you see them from the door.
        private static readonly (double, double, double)[][] SHINS = {
            new (double, double, double)[] { (0.3, 0.13, 0.016), (-0.7, 0.08, 0.012), (2.8, 0.14, 0.018) },
            new (double, double, double)[] { (-0.2, 0.09, 0.013), (0.6, 0.14, 0.016), (-2.7, 0.12, 0.016) } };
        private static Func<BodyFit, Group> Shin(int n) => fit => Leaks((a, y) => Js.Or(Reach(fit, a, y), 0.13), 0.01, -0.16, SHINS[n]);

        /// One diaper: the seat and its tapes.
        private static Group Brief(BodyFit fit, string name, State how)
        {
            var k = new PartKit();
            // Two tapes a side, at the front, where the wings meet.
            foreach (var s in new List<double> { -1, 1 })
                foreach (var y in new List<double> { 0.075, 0.02 })
                {
                    var tab = new BoxGeometry(0.1, 0.036, 0.01, 8, 1, 1);
                    var p = tab.attributes["position"];
                    for (var i = 0; i < p.count; i++)
                    {
                        double a = s * 0.68 + p.GetX(i) / 0.24;
                        double u = (TOP - y) / (TOP - LOW);
                        double r = Reach(fit, a, y) + Padding(how, a, u) + 0.005 + p.GetZ(i);
                        p.SetXYZ(i, Math.Sin(a) * r, y + p.GetY(i), Math.Cos(a) * r);
                    }
                    tab.ComputeVertexNormals();
                    k.Add(Paint(TAPE, 0.3), tab, (0, 0, 0));
                }
            var g = k.Build(name);
            g.Add(Seat(fit, how));
            return g;
        }
        private static List<DiaperKitPart> Legs(State how) => new List<DiaperKitPart> {
            new DiaperKitPart { on = "thighL", make = fit => Cuff(fit, how, 1) },
            new DiaperKitPart { on = "thighR", make = fit => Cuff(fit, how, -1) } };

        private const int PUFFS = 11;
        private const int FLIES = 7;
        private const int DROPS = 2;
        private static MeshBasicMaterial airMat;
        private static MeshBasicMaterial flyMat;
        /// Seconds between two drips from the same spot, and how long one takes to the floor.
        private static readonly double DRIP = 2.6;
        private static readonly double FALL = 0.34;
        /// What it smells like, drawn: slow green puffs and a few flies.
        private static Group Smell(Group g)
        {
            airMat ??= new MeshBasicMaterial { color = new Color(0x8fc63a), transparent = true, opacity = 0.34, depthWrite = false };
            flyMat ??= new MeshBasicMaterial { color = new Color(0x15150f) };
            for (var i = 0; i < PUFFS + FLIES; i++)
            {
                var fly = i >= PUFFS;
                var m = new Mesh(new IcosahedronGeometry(fly ? 0.016 : 0.07, fly ? 0 : 1), fly ? flyMat : airMat);
                m.castShadow = m.receiveShadow = false;
                m.userData[fly ? "fly" : "puff"] = fly ? i - PUFFS : (double)i / PUFFS;
                g.Add(m);
            }
            for (var i = 0; i < DROPS; i++)
            {
                var d = new Mesh(new SphereGeometry(0.017, 8, 6).Scale(1, 1.4, 1), Paint(0x3f3212, 0.1));
                d.userData["drop"] = (double)i;
                g.Add(d);
            }
            return g;
        }
        private static void Drift(Group g, double t)
        {
            foreach (var p in g.children)
            {
                if (p.userData.ContainsKey("drop"))
                {
                    double n = Js.Number(p.userData["drop"]);
                    double s = (t + n * 1.1) % DRIP;
                    // It swells under the seat, lets go and falls.
                    double f = Math.Max(0, s - (DRIP - FALL)) / FALL;
                    p.position.Set(n != 0 ? 0.05 : -0.03, -0.33 - 0.55 * f * f, n != 0 ? 0.02 : -0.09);
                    p.scale.SetScalar(Math.Max(0.01, Smooth(0.6, DRIP - FALL, s)));
                    continue;
                }
                if (p.userData.ContainsKey("puff"))
                {
                    double u = Js.Number(p.userData["puff"]);
                    double k = (t * 0.24 + u) % 1;
                    double a = u * 6.3 + 0.8;
                    double r = 0.44 + 0.07 * Math.Sin(t * 1.7 + u * 9);
                    p.position.Set(Math.Sin(a) * r, 0.02 + k * 1.05, Math.Cos(a) * r);
                    p.scale.SetScalar(0.3 + 1.1 * Math.Sin(Math.PI * k));
                }
                else if (p.userData.ContainsKey("fly"))
                {
                    double n = Js.Number(p.userData["fly"]);
                    double a = t * (3.1 + n * 0.8) + n * 2.1;
                    p.position.Set(Math.Sin(a) * (0.46 + 0.05 * Math.Sin(t * 5 + n)), 0.2 + 0.2 * Math.Sin(t * 2.3 + n * 2),
                        Math.Cos(a) * (0.46 + 0.05 * Math.Cos(t * 4 + n)));
                }
            }
        }

        public static readonly DIAPERWEARS DIAPER_WEARS = new DIAPERWEARS {
            // A clean one, over the trousers.
            diaper = new DiaperKitWear { on = "hips", make = fit => Brief(fit, "wear:diaper", CLEAN), more = Legs(CLEAN) },
            // One that has been in use: it hangs, it has come through, it runs down his legs and it drips.
            diaperFull = new DiaperKitWear { on = "hips", make = fit => Smell(Brief(fit, "wear:diaperFull", FULL)),
                more = new List<DiaperKitPart>(Legs(FULL)) { new DiaperKitPart { on = "shinL", make = Shin(0) }, new DiaperKitPart { on = "shinR", make = Shin(1) } },
                update = Drift },
            // A clean one over the one in use, like a lid.
            diaperLid = new DiaperKitWear { on = "hips", make = fit => Smell(Brief(fit, "wear:diaperLid", LID)), more = Legs(LID), update = Drift } };

        /// Folded flat in three, the way they come out of the pack: as a hold it lies along +x.
        private static PartKit Folded(PartKit k, (double, double, double) at, double ry = 0, double n = 0)
        {
            var (x, y, z) = at;
            k.Box(WHITE, (0.2, 0.035, 0.13), (x, y + 0.018, z), (0, ry, 0));
            k.Box(0xe2e5e2, (0.205, 0.012, 0.1), (x, y + 0.04, z), (0, ry, 0));
            k.Box(TAPE, (0.03, 0.006, 0.09), (x, y + 0.048, z), (0, ry, 0));
            if (n != 0)
                k.Box(0xf2c21a, (0.05, 0.05, 0.004), (x, y + 0.075, z + 0.03), (-0.35, ry, 0));
            return k;
        }
        public static readonly Table<Func<Group>> DIAPER_HOLDS = new Table<Func<Group>> { ["diaper"] = () => Folded(new PartKit(), (0, 0, 0)).Build("hold:diaper") };

        /// A flat brown puddle with an uneven edge, a wet yellow rim and a few bits round it.
        private static PartKit Splat(double w, double d, int bits)
        {
            var k = new PartKit();
            BufferGeometry Flat(double r, double h, double seed)
            {
                var geo = new SphereGeometry(1, 28, 6, 0, Math.PI * 2, 0, Math.PI / 2);
                var p = geo.attributes["position"];
                for (var i = 0; i < p.count; i++)
                {
                    double wave = r * (1 + 0.24 * Mottle(Math.Atan2(p.GetX(i), p.GetZ(i)), seed));
                    p.SetXYZ(i, p.GetX(i) * w * wave, p.GetY(i) * h, p.GetZ(i) * d * wave);
                }
                geo.ComputeVertexNormals();
                return geo;
            }
            void Put(BufferGeometry geo, Color c, (double, double, double) at) => k.Add(Toon(c.GetHex(), new ToonOpts { raw = true }), geo, at);
            Put(Flat(1.14, 0.005, 0.1), YELLOW, (0, 0, 0));
            Put(Flat(1, 0.014, 0.1), LYING, (0, 0, 0));
            Put(Flat(0.5, 0.024, 0.7), MUCK, (w * 0.15, 0, -d * 0.1));
            for (var i = 0; i < bits; i++)
            {
                double a = i * 2.4 + 0.5;
                var bit = new SphereGeometry(0.012 + 0.006 * (i % 3), 7, 5).Scale(1, 0.5, 1);
                Put(bit, LYING, (Math.Sin(a) * w * 1.5, 0.003, Math.Cos(a) * d * 1.6));
            }
            return k;
        }

        public static readonly Table<Func<Group>> DIAPER_PIECES = new Table<Func<Group>> {
            // The pack of eighteen, torn open at the top. Put on a table with `off.y`.
            ["diaperPack"] = () =>
            {
                var k = new PartKit();
                k.Box(0x3f86c4, (0.42, 0.3, 0.22), (0, 0.15, 0));
                k.Box(0xf4f4ef, (0.422, 0.11, 0.222), (0, 0.17, 0));
                k.Box(0x2b5f94, (0.2, 0.05, 0.224), (-0.06, 0.17, 0));
                k.Box(0xe8b020, (0.09, 0.08, 0.226), (0.13, 0.17, 0));
                for (var i = 0; i < 5; i++)
                    k.Box(WHITE, (0.055, 0.06, 0.17), (-0.15 + i * 0.075, 0.315, 0), (0, 0, 0.05 * (i - 2)));
                k.Box(0x3f86c4, (0.4, 0.07, 0.01), (0, 0.33, 0.115), (0.4, 0, 0));
                return k.Build("set:diaperPack");
            },
            // One on its own: what comes out of a pocket.
            ["diaperOne"] = () => Folded(new PartKit(), (0, 0, 0)).Build("set:diaperOne"),
            // Evidence: diapers laid out on the floor in two rows, each with its yellow number.
            ["diaperRow"] = () =>
            {
                var k = new PartKit();
                for (var i = 0; i < 10; i++)
                    Folded(k, (-0.6 + (i % 5) * 0.3, 0, i < 5 ? -0.13 : 0.13), 0.06 * Math.Sin(i * 2.3), i + 1);
                return k.Build("set:diaperRow");
            },
            // The same ones after somebody has run through them.
            ["diaperSpill"] = () =>
            {
                var k = new PartKit();
                for (var i = 0; i < 10; i++)
                {
                    double a = i * 2.4;
                    double r = 0.22 + 0.075 * i;
                    Folded(k, (Math.Sin(a) * r, 0, Math.Cos(a) * r), i * 1.7);
                    if (i % 2 != 0)
                        k.Box(0xf2c21a, (0.05, 0.004, 0.05), (Math.Sin(a + 0.4) * r, 0.003, Math.Cos(a + 0.4) * r), (0, i, 0));
                }
                return k.Build("set:diaperSpill");
            },
            // What he leaves where he sat.
            ["diaperSmear"] = () => Splat(0.19, 0.12, 5).Bake("set:diaperSmear", false),
            // And what he leaves behind him on the floor.
            ["diaperSplat"] = () => Splat(0.075, 0.06, 4).Bake("set:diaperSplat", false),
            // The kind of light people film themselves with, on its tripod.
            ["ringLight"] = () =>
            {
                var k = new PartKit();
                k.Add(Shine(0xfff4e0, 1.7), new TorusGeometry(0.17, 0.018, 6, 24), (0, 1.42, 0));
                k.Add(Paint(0x1b1c20), new TorusGeometry(0.17, 0.024, 6, 24), (0, 1.42, -0.012));
                k.Tube(0x1b1c20, (0.012, 0.014, 1.0), (0, 0.75, -0.02));
                for (var i = 0; i < 3; i++)
                {
                    double a = i * (Math.PI / 1.5);
                    k.Tube(0x1b1c20, (0.01, 0.01, 0.48), (Math.Sin(a) * 0.16, 0.18, Math.Cos(a) * 0.16 - 0.02), (-0.72 * Math.Cos(a), 0, 0.72 * Math.Sin(a)));
                }
                return k.Build("set:ringLight");
            },
            // Bin bags over a back seat, with the ends hanging down.
            ["baggedSeat"] = () =>
            {
                var k = new PartKit();
                double bag = 0x23262b;
                k.Box(bag, (0.62, 0.03, 0.9), (0, 0.015, 0), (0, 0.04, 0));
                k.Box(0x2f333a, (0.5, 0.02, 0.5), (0.03, 0.035, -0.1), (0, 0.3, 0.02));
                k.Box(0x3a3f47, (0.2, 0.05, 0.12), (-0.1, 0.045, 0.25), (0, 0.8, 0.1));
                return k.Build("set:baggedSeat");
            } };
    }

    /// A part of a worn thing that hangs from another joint.
    public sealed class DiaperKitPart
    {
        public string on;
        public Func<BodyFit, Group> make;
    }

    public sealed class DiaperKitWear
    {
        public string on;
        public Func<BodyFit, Group> make;
        public List<DiaperKitPart> more;
        public Action<Group, double> update;
    }

    public sealed class DIAPERWEARS
    {
        /// A clean one, over the trousers.
        public DiaperKitWear diaper;
        /// One that has been in use: it hangs, it has come through, it runs down his legs and it drips.
        public DiaperKitWear diaperFull;
        /// A clean one over the one in use, like a lid.
        public DiaperKitWear diaperLid;
    }

}
