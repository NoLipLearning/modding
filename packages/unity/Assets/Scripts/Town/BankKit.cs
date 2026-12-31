using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.DyeSmokes;
using static PaidLeave.Town.Liquid;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    public static partial class BankKit
    {
        /// The bank heist at the Petty Cash Credit Union: the crew's duffel bags, the one whose dye pack goes
        /// off, and the queue ropes. The bank itself is in `bankRoom.ts`. Pieces stand on the
        /// ground at the origin and face +z; worn things sit in the neck joint's own space.
        internal static readonly double H = Math.PI / 2;
        internal static readonly double BRASS = 0xc9a24a;
        internal static readonly double DYE = LIQUID.dye.air;
        internal static double Rnd(double i, double k)
        {
            double v = V8.Sin(i * 87.3 + k * 191.9) * 43758.5453;
            return v - Math.Floor(v);
        }
        /// Glenn's pot plant: on the loan desk, or on an officer's open hand.
        public static Group DeskPlant()
        {
            var k = new PartKit();
            k.Tube(0xc8643c, (0.085, 0.06, 0.13), (0, 0.065, 0), (0, 0, 0), 14);
            k.Tube(0xc8643c, (0.093, 0.093, 0.025), (0, 0.125, 0), (0, 0, 0), 14);
            k.Tube(0x2a1c12, (0.08, 0.08, 0.01), (0, 0.136, 0), (0, 0, 0), 14);
            k.Box(0xf4f0de, (0.1, 0.05, 0.006), (0, 0.065, 0.078), (-0.16, 0, 0));
            foreach (var y in new List<double> { 0.074, 0.058 })
                k.Box(0x24262c, (0.07, 0.007, 0.004), (0, y, 0.082), (-0.16, 0, 0));
            for (var i = 0; i < 9; i++)
            {
                double len = 0.2 + 0.09 * Rnd(i, 4);
                var leaf = new SphereGeometry(0.5, 7, 6).Scale(0.07, len, 0.018).Translate(0, len / 2, 0);
                k.Add(Paint(i % 3 != 0 ? 0x4c9a52 : 0x357a42), leaf, (0, 0.13, 0), (0.2 + 0.6 * Rnd(i, 5), i * 2.4, 0));
            }
            return k.Build("set:deskPlant");
        }
        internal static Material wetMat = null;
        internal static Material DyeWet() => (wetMat ??= LiquidMaterial(LIQUID.dye.pool));
        /// The bag, once it is dyed, and its straps.
        internal static readonly double DYED_BAG = 0xb01a6c;
        internal static readonly double DYED_WEB = 0xd9428f;
        /// The splash it leaves: one big blob and what flew off it. x, z, size.
        internal static readonly List<(double, double, double)> STAIN = new List<(double, double, double)> { (0, 0, 0.8), (0.95, 0.2, 0.2), (-0.85, 0.6, 0.15),
            (-0.55, -0.85, 0.24), (0.6, 0.95, 0.12) };
        internal static readonly double NYLON = 0x1b1b1b;
        internal static readonly double WEB = 0x3a3a3a;
        /// A strapped bundle of bills.
        /// Banknotes, unless they have dye on them.
        internal const double CASH = 0x7fa36a;
        internal static void Bundle(PartKit k, (double, double, double) at, (double, double, double)? rotIn = null, double hex = CASH)
        {
            var rot = rotIn ?? (0, 0, 0);
            k.Box(hex, (0.15, 0.035, 0.07), at, rot);
            k.Box(hex == DYE ? DYED_WEB : 0xf0e8cc, (0.03, 0.037, 0.072), at, rot);
        }
        /// A duffel bag lying along x, its middle at the origin: `fat` is how full it is (0 to 1).
        internal static PartKit Duffel(PartKit k, double fat, bool open, double? hexIn = null, double? webIn = null)
        {
            var hex = hexIn ?? NYLON;
            var web = webIn ?? WEB;
            double r = 0.125 + 0.065 * fat;
            double @long = 0.56 + 0.08 * fat;
            var body = new CapsuleGeometry(r, @long - r, 5, 14).RotateZ(H).Scale(1, 0.92, 1);
            var p = body.attributes["position"];
            // It sags between its straps, and more the emptier it is.
            for (var i = 0; i < p.count; i++)
            {
                var (x, y) = (p.GetX(i), p.GetY(i));
                if (y > 0)
                    p.SetY(i, y * (1 - (0.4 - 0.32 * fat) * (0.6 + 0.4 * Math.Cos(x * 21))));
            }
            body.ComputeVertexNormals();
            k.Add(Paint(hex), body, (0, 0, 0));
            foreach (var s in new List<double> { -1, 1 })
            {
                var band = new TorusGeometry(r + 0.004, 0.011, 5, 20).RotateY(H).Scale(1.6, 0.92, 1);
                k.Add(Paint(web), band, (s * @long * 0.21, 0, 0));
                k.Box(web, (0.03, 0.1, 0.075), (s * (@long / 2 + 0.035 * fat), 0.005, 0));
            }
            if (!open)
                k.Box(0x9aa0a8, (@long * 0.8, 0.008, 0.012), (0, r * 0.9 * (0.72 + 0.26 * fat), 0));
            return k;
        }
        /// On his back, slung across from the right shoulder. In the spine's space.
        internal static Group OnBack(BodyFit fit, string name, double fat, double? hex = null, double? web = null)
        {
            double r = 0.125 + 0.065 * fat;
            double tilt = 0.42;
            var spots = new List<double> { 0.2, 0, -0.2 }.FlatMap(x => Patch(x, 0.24 - x * 0.45, -0.15, 0.1, 0.2));
            double z = -0.15 - Shove(fit, spots, (0, 0, -1)) - r;
            var bag = Duffel(new PartKit(), fat, fat < 0.9, hex, web);
            if (fat >= 0.9)
            {
                // It would not zip.
                double? cash = hex == null ? (double?)null : DYE;
                Bundle(bag, (-0.07, r * 0.92, -0.02), (0.3, 0.5, 0.35), cash ?? CASH);
                Bundle(bag, (0.08, r * 0.95, -0.01), (-0.2, -0.4, 0.2), cash ?? CASH);
                Bundle(bag, (0.0, r * 1.02, 0.02), (0.1, 1.2, -0.3), cash ?? CASH);
            }
            var g = bag.Build(name);
            var lie = new Group();
            while (g.children.Count != 0)
                lie.Add(g.children[0]);
            lie.position.Set(0, 0.25, z);
            lie.rotation.Set(0, 0, -tilt);
            g.Add(lie);
            double w = web ?? WEB;
            var k = new PartKit();
            // Up over the right shoulder and down across the chest to the left hip.
            k.Add(Paint(w), Strap(fit, (0.05, 0.66, 0.014), (0.01, 0.28, 0.15), (0, 0, 0.56)), (0, 0, 0));
            k.Add(Paint(w), Strap(fit, (0.05, 0.3, 0.014), (-0.11, 0.46, -0.15), (0, 0, -0.5)), (0, 0, 0));
            k.Add(Paint(w), Strap(fit, (0.05, 0.014, 0.24), (-0.165, 0.56, 0), (0, 0, 0.2)), (0, 0, 0));
            k.Box(0x9aa0a8, (0.06, 0.05, 0.012), (0.02, 0.3, 0.17 + Shove(fit, new List<(double, double, double)> { (0.02, 0.3, 0.17) }, (0, 0, 1), 0.02)), (0, 0, 0.56));
            foreach (var m in new List<Object3D>(k.Build("strap").children))
                g.Add(m);
            return g;
        }
        public static readonly DUFFELWEARS DUFFEL_WEARS = new DUFFELWEARS {
            // A black duffel across the back, nothing in it yet.
            duffel = new ThirdTimeKitBlanket { on = "spine", make = fit => OnBack(fit, "wear:duffel", 0.45) },
            // So full it does not close.
            duffelFull = new ThirdTimeKitBlanket { on = "spine", make = fit => OnBack(fit, "wear:duffelFull", 1) },
            // After the dye pack.
            duffelRed = new ThirdTimeKitBlanket { on = "spine", make = fit => OnBack(fit, "wear:duffelRed", 1, DYED_BAG, DYED_WEB) } };
        public static readonly Table<Func<Table<object>, SetView>> BANK_PIECES = new Table<Func<Table<object>, SetView>> {
            // Two posts and the velvet rope between them, `len` metres along x.
            ["queueRope"] = p =>
            {
                double len = p["len"] is double ? (double)p["len"] : 1.6;
                var k = new PartKit();
                foreach (var s in new List<double> { -1, 1 })
                {
                    double x = (s * len) / 2;
                    k.Tube(BRASS, (0.15, 0.16, 0.03), (x, 0.015, 0), (0, 0, 0), 16);
                    k.Tube(BRASS, (0.022, 0.022, 0.9), (x, 0.47, 0), (0, 0, 0), 8);
                    k.Add(Paint(BRASS, 0.3), new SphereGeometry(0.042, 10, 8), (x, 0.95, 0));
                }
                var sag = new CatmullRomCurve3(new List<double> { 0, 0.25, 0.5, 0.75, 1 }.Map(u => new Vector3((u - 0.5) * len, 0.84 - 0.2 * Math.Sin(Math.PI * u), 0)));
                k.Add(Paint(0x8a1c2c, 0.25), new TubeGeometry(sag, 12, 0.026, 6), (0, 0, 0));
                return k.Build("set:queueRope");
            },
            // Glenn's plant, still on what used to be his desk: a small pot with his name on it.
            ["deskPlant"] = _ => DeskPlant(),
            // Four tries at a holdup note on the back of deposit slips, crossed out, and the pen.
            ["practiceNotes"] = _ =>
            {
                var k = new PartKit();
                for (var i = 0; i < 4; i++)
                {
                    double turn = (Rnd(i, 6) - 0.5) * 1.1;
                    var (x, z) = ((i - 1.5) * 0.085, (Rnd(i, 7) - 0.5) * 0.07);
                    k.Box(i % 2 != 0 ? 0xfffbe8 : 0xf1e3b4, (0.15, 0.003, 0.1), (x, 0.003 + i * 0.004, z), (0, turn, 0));
                    var (s, co) = (Math.Sin(turn), Math.Cos(turn));
                    foreach (var d in new List<double> { -0.022, 0.004 })
                        k.Box(0x1c2a6a, (0.11, 0.002, 0.009), (x + s * d, 0.006 + i * 0.004, z + co * d), (0, turn, 0));
                    if (i < 3)
                        k.Box(0xc02a22, (0.15, 0.002, 0.008), (x, 0.0075 + i * 0.004, z), (0, turn + 0.5, 0));
                }
                return k.Build("set:practiceNotes");
            },
            // A duffel bag on the floor with its mouth open, full of cash. Set to `burst` the dye pack in it goes off; `red` is how it stays.
            ["dyeBag"] = _ =>
            {
                Group Make(bool red, string name)
                {
                    var k = Duffel(new PartKit(), 1, true, red ? DYED_BAG : NYLON, red ? DYED_WEB : WEB);
                    // The open mouth, and what is in it.
                    k.Add(Paint(0x101114), new SphereGeometry(0.5, 16, 8).Scale(0.4, 0.05, 0.2), (0, 0.142, 0));
                    for (var i = 0; i < 9; i++)
                        Bundle(k, (((i % 3) - 1) * 0.12, 0.16 + (i > 5 ? 0.034 : 0), (Math.Floor((double)i / 3) % 2) * 0.09 - 0.045),
                            ((Rnd(i, 1) - 0.5) * 0.5, (Rnd(i, 2) - 0.5) * 1.2, (Rnd(i, 3) - 0.5) * 0.5), red ? DYE : CASH);
                    var g = k.Bake(name);
                    g.scale.SetScalar(1.3);
                    g.position.y = 0.25;
                    return g;
                }
                var clean = Make(false, "set:dyeBag");
                var red2 = Make(true, "set:dyeBag:red");
                var blobs = SplashBlobs();
                var wet = new PartKit();
                STAIN.ForEach((a_, i) =>
                    {
                        var (x, z, r) = a_;
                        wet.Add(DyeWet(), blobs[(int)(i % blobs.Count)].Clone().Scale(r, r, 1), (x, 0.012, z), (-H, i, 0));
                });
                var stain = wet.Build("set:dyeBag:stain", false);
                var smoke = CreateDyeSmoke();
                red2.visible = stain.visible = false;
                var group = new Group();
                group.Add(clean, red2, stain, smoke.points);
                return new SetView { group = group, update = (set, since, _) =>
                    {
                        var gone = set == "burst" || set == "red";
                        clean.visible = !gone;
                        red2.visible = stain.visible = gone;
                        smoke.update(set == "burst" ? since : (double?)null);
                    } };
            } };
        /// What a dye pack does to a man who was holding it: pink down his front, lying on whatever front he has. In the spine's space.
        public static Group Dyed(BodyFit fit)
        {
            var k = new PartKit();
            var wet = Paint(DYE, 0.35);
            for (var i = 0; i < 9; i++)
            {
                double a = (Rnd(i, 1) - 0.5) * 2.1;
                double y = 0.02 + Rnd(i, 2) * 0.42;
                double r = 0.215 + 0.05 * Math.Sin((y / 0.44) * Math.PI);
                (double, double, double) way = (Math.Sin(a), 0, Math.Cos(a) * 0.86);
                (double, double, double) at = (way.Item1 * r, y, way.Item3 * r);
                double @out = Shove(fit, new List<(double, double, double)> { at }, way);
                double n = @out / Js.Hypot(way.Item1, way.Item3);
                k.Add(wet, new SphereGeometry(0.06 + 0.07 * Rnd(i, 3), 9, 7).Scale(1, 1, 0.3), (at.Item1 + way.Item1 * n, y, at.Item3 + way.Item3 * n), (0, a, 0));
            }
            return k.Build("wear:dyed");
        }
    }

    public sealed class DUFFELWEARS
    {
        /// A black duffel across the back, nothing in it yet.
        public ThirdTimeKitBlanket duffel;
        /// So full it does not close.
        public ThirdTimeKitBlanket duffelFull;
        /// After the dye pack.
        public ThirdTimeKitBlanket duffelRed;
    }

}
