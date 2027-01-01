using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    /// As `render/bankKit.ts`.
    public static class Bank
    {
        /// The bank heist at the Petty Cash Credit Union: the crew's duffel bags, the one whose dye pack goes
        /// off, and the queue ropes. The bank itself is in `bankRoom.ts`. Pieces stand on the
        /// ground at the origin and face +z; worn things sit in the neck joint's own space.
        public const double H = Math.PI / 2;
        public const int DYE = 0xf0409a; // LIQUID.dye.air

        public static double Rnd(int i, double k)
        {
            double v = Math.Sin(i * 87.3 + k * 191.9) * 43758.5453;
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
            foreach (var y in new[] { 0.074, 0.058 })
                k.Box(0x24262c, (0.07, 0.007, 0.004), (0, y, 0.082), (-0.16, 0, 0));
            for (var i = 0; i < 9; i++)
            {
                double len = 0.2 + 0.09 * Rnd(i, 4);
                var leaf = new SphereGeometry(0.5, 7, 6).Scale(0.07, len, 0.018).Translate(0, len / 2, 0);
                k.Add(Paint(i % 3 != 0 ? 0x4c9a52 : 0x357a42), leaf, (0, 0.13, 0), (0.2 + 0.6 * Rnd(i, 5), i * 2.4, 0));
            }
            return k.Build("set:deskPlant");
        }

        /// The bag, once it is dyed, and its straps.
        public const int DYED_BAG = 0xb01a6c;
        public const int DYED_WEB = 0xd9428f;
        public const int NYLON = 0x1b1b1b;
        public const int WEB = 0x3a3a3a;

        /// A strapped bundle of bills.
        public static void Bundle(PartKit k, (double, double, double) at, (double, double, double) rot = default, int hex = 0x7fa36a)
        {
            k.Box(hex, (0.15, 0.035, 0.07), at, rot);
            k.Box(hex == DYE ? DYED_WEB : 0xf0e8cc, (0.03, 0.037, 0.072), at, rot);
        }

        /// A duffel bag lying along x, its middle at the origin: `fat` is how full it is (0 to 1).
        public static PartKit Duffel(PartKit k, double fat, bool open, int hex = NYLON, int web = WEB)
        {
            double r = 0.125 + 0.065 * fat;
            double @long = 0.56 + 0.08 * fat;
            var body = new CapsuleGeometry(r, @long - r, 5, 14).RotateZ(H).Scale(1, 0.92, 1);
            var p = body.attributes["position"];
            // It sags between its straps, and more the emptier it is.
            for (var i = 0; i < p.count; i++)
            {
                double x = p.GetX(i), y = p.GetY(i);
                if (y > 0)
                    p.SetY(i, y * (1 - (0.4 - 0.32 * fat) * (0.6 + 0.4 * Math.Cos(x * 21))));
            }
            body.ComputeVertexNormals();
            k.Add(Paint(hex), body, (0, 0, 0));
            foreach (var s in new[] { -1, 1 })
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
        public static Group OnBack(BodyFit fit, string name, double fat, int hex = NYLON, int web = WEB)
        {
            double r = 0.125 + 0.065 * fat;
            double tilt = 0.42;
            var spots = new[] { 0.2, 0.0, -0.2 }.FlatMap(x => Patch(x, 0.24 - x * 0.45, -0.15, 0.1, 0.2));
            double z = -0.15 - Shove(fit, spots, (0, 0, -1)) - r;
            var bag = Duffel(new PartKit(), fat, fat < 0.9, hex, web);
            if (fat >= 0.9)
            {
                // It would not zip.
                var cash = hex == NYLON ? 0x7fa36a : DYE;
                Bundle(bag, (-0.07, r * 0.92, -0.02), (0.3, 0.5, 0.35), cash);
                Bundle(bag, (0.08, r * 0.95, -0.01), (-0.2, -0.4, 0.2), cash);
                Bundle(bag, (0.0, r * 1.02, 0.02), (0.1, 1.2, -0.3), cash);
            }
            var g = bag.Build(name);
            var lie = new Group();
            while (g.children.Count != 0)
                lie.Add(g.children[0]);
            lie.position.Set(0, 0.25, z);
            lie.rotation.Set(0, 0, -tilt);
            g.Add(lie);
            double w = web;
            var k = new PartKit();
            // Up over the right shoulder and down across the chest to the left hip.
            k.Add(Paint(w), Strap(fit, (0.05, 0.66, 0.014), (0.01, 0.28, 0.15), (0, 0, 0.56)), (0, 0, 0));
            k.Add(Paint(w), Strap(fit, (0.05, 0.3, 0.014), (-0.11, 0.46, -0.15), (0, 0, -0.5)), (0, 0, 0));
            k.Add(Paint(w), Strap(fit, (0.05, 0.014, 0.24), (-0.165, 0.56, 0), (0, 0, 0.2)), (0, 0, 0));
            k.Box(0x9aa0a8, (0.06, 0.05, 0.012), (0.02, 0.3, 0.17 + Shove(fit, new List<(double, double, double)> { (0.02, 0.3, 0.17) }, (0, 0, 1), 0.02)), (0, 0, 0.56));
            foreach (var m in Js.Cat<Object3D>(k.Build("strap").children))
                g.Add(m);
            return g;
        }

        public static readonly Table<Worn> DUFFEL_WEARS = new Table<Worn>
        {
            /// A black duffel across the back, nothing in it yet.
            ["duffel"] = new Worn
            {
                on = "spine",
                make = fit => OnBack(fit, "wear:duffel", 0.45),
            },
            /// So full it does not close.
            ["duffelFull"] = new Worn
            {
                on = "spine",
                make = fit => OnBack(fit, "wear:duffelFull", 1),
            },
            /// After the dye pack.
            ["duffelRed"] = new Worn
            {
                on = "spine",
                make = fit => OnBack(fit, "wear:duffelRed", 1, DYED_BAG, DYED_WEB),
            },
        };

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
}
