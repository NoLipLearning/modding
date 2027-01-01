using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// What the officer's own hands hold during a gesture (handProps.ts), placed in hand space (wrist at the origin, fingers +y, thumb +x on
    /// the right hand, palm +z). Written for the right hand; `f` -1 puts a thing on the thumb's side of a left one.
    public static class HandProps
    {
        /// A flat thing (long side +x, face +y) lying along the fingers, its face the way the palm faces.
        static readonly Matrix4 FLAT = new Matrix4().MakeBasis(new Vector3(0, 1, 0), new Vector3(0, 0, 1), new Vector3(1, 0, 0));
        static Object3D Lay(Object3D o, double x, double y, double z, double turn = 0)
        {
            var g = new Group();
            o.ApplyMatrix4(FLAT);
            g.Add(o);
            g.position.Set(x, y, z);
            g.rotation.z = turn;
            return g;
        }
        /// Between the tips of the pinching thumb and finger.
        public static readonly (double x, double y, double z) PINCH = (0.04, 0.108, 0.074);

        static readonly Table<Func<double, Object3D>> MAKE = new Table<Func<double, Object3D>>
        {
            ["notepad"] = f => Lay(
                new PartKit()
                    .Box(0x20242e, (0.15, 0.007, 0.1), (0.075, 0.0035, 0))
                    .Box(0xf4f1e6, (0.142, 0.012, 0.094), (0.074, 0.013, 0))
                    .Box(0x8a9098, (0.012, 0.02, 0.09), (0.146, 0.01, 0))
                    .Box(0x3a4a80, (0.004, 0.001, 0.07), (0.115, 0.0195, 0.004))
                    .Box(0x3a4a80, (0.004, 0.001, 0.055), (0.098, 0.0195, -0.003))
                    .Box(0x3a4a80, (0.004, 0.001, 0.066), (0.081, 0.0195, 0.002))
                    .Build("hold:notepad"),
                0.004 * f, 0.055, 0.022),
            // Standing on the open palm.
            ["plant"] = f =>
            {
                var g = new Group();
                var p = BankKit.DeskPlant();
                p.rotation.x = Math.PI / 2;
                g.Add(p);
                g.position.Set(0.004 * f, 0.075, 0.03);
                g.scale.SetScalar(0.72);
                return g;
            },
            ["ticketBook"] = f => Lay(Paperwork.PAPERWORK["ticketBook"](), 0.004 * f, 0.045, 0.022),
            ["license"] = f => Lay(
                new PartKit()
                    .Box(0xe8eef4, (0.058, 0.002, 0.09), (0.029, 0.001, 0))
                    .Box(0x2a5ab0, (0.011, 0.001, 0.09), (0.0525, 0.0024, 0))
                    .Box(0xc49a78, (0.03, 0.001, 0.024), (0.024, 0.0024, -0.028))
                    .Box(0x3a2a20, (0.008, 0.001, 0.024), (0.037, 0.0026, -0.028))
                    .Box(0x3a3c44, (0.004, 0.001, 0.04), (0.038, 0.0024, 0.015))
                    .Box(0x3a3c44, (0.004, 0.001, 0.034), (0.028, 0.0024, 0.012))
                    .Box(0x3a3c44, (0.004, 0.001, 0.038), (0.018, 0.0024, 0.014))
                    .Build("hold:license"),
                (PINCH.x - 0.012) * f, PINCH.y - 0.008, PINCH.z - 0.004, 0.15 * f),
            ["pen"] = f =>
            {
                var g = new Group();
                var p = new PartKit()
                    .Tube(0x14161c, (0.0062, 0.0062, 0.13), (0, 0, 0))
                    .Tube(0xc8ccd2, (0.0062, 0.0014, 0.02), (0, -0.075, 0))
                    .Tube(0xc8ccd2, (0.0066, 0.0066, 0.014), (0, 0.057, 0))
                    .Build("hold:pen");
                g.Add(p);
                // From the web of the thumb, out past the fingertips.
                var down = new Vector3(-0.62 * f, 0.6, 0.5).Normalize();
                p.quaternion.SetFromUnitVectors(new Vector3(0, -1, 0), down);
                g.position.Set(PINCH.x * f, PINCH.y, PINCH.z);
                return g;
            },
            ["cuffs"] = f =>
            {
                var g = new Group();
                var m = Style.Toon(0xb8bec8, new ToonOpts { smooth = true });
                Mesh Ring(double y, double turn)
                {
                    var o = new Mesh(new TorusGeometry(0.031, 0.0052, 6, 18, Math.PI * 1.75), m);
                    o.position.Set(0, y, 0);
                    o.rotation.Set(0, turn, 0.4);
                    return o;
                }
                var link = new Mesh(new TorusGeometry(0.008, 0.0028, 5, 10), m);
                link.position.y = 0.043;
                var link2 = link.Clone();
                link2.position.y = 0.055;
                link2.rotation.y = Math.PI / 2;
                g.Add(Ring(0.008, 0.2), link, link2, Ring(0.092, 1.1));
                g.position.Set(PINCH.x * f, PINCH.y + 0.012, PINCH.z);
                g.rotation.x = 0.5;
                return g;
            },
            // The shoulder mic in the palm, its curly cord running back down the arm.
            ["mic"] = f =>
            {
                var g = new PartKit()
                    .Box(0x15181e, (0.05, 0.075, 0.03), (0, 0, 0))
                    .Box(0x2a2f38, (0.042, 0.03, 0.006), (0, 0.015, 0.017))
                    .Box(0x4a515c, (0.034, 0.003, 0.002), (0, 0.022, 0.021))
                    .Box(0x4a515c, (0.034, 0.003, 0.002), (0, 0.015, 0.021))
                    .Box(0x4a515c, (0.034, 0.003, 0.002), (0, 0.008, 0.021))
                    .Box(0xe0862a, (0.006, 0.028, 0.012), (0.027, 0.004, 0))
                    .Build("hold:mic");
                var cord = new Group();
                for (var i = 0; i < 9; i++)
                {
                    var r = new Mesh(new TorusGeometry(0.0075, 0.0026, 5, 9), Style.Toon(0x15181e, new ToonOpts { smooth = true }));
                    r.rotation.x = Math.PI / 2;
                    r.position.Set(0, -0.043 - i * 0.0075, i * 0.0022);
                    cord.Add(r);
                }
                g.Add(cord);
                g.position.Set(0.002 * f, 0.085, 0.046);
                return g;
            },
            ["gauze"] = f =>
            {
                var g = new PartKit()
                    .Tube(0xf4efe2, (0.026, 0.026, 0.055), (0, 0, 0), (0, 0, Math.PI / 2))
                    .Tube(0xc84a40, (0.009, 0.009, 0.057), (0, 0, 0), (0, 0, Math.PI / 2))
                    .Build("hold:gauze");
                g.position.Set(0.004 * f, 0.09, 0.05);
                return g;
            },
            // The folded spike strip, across both hands.
            ["strip"] = f =>
            {
                var k = new PartKit().Box(0x1a1c20, (0.3, 0.04, 0.03), (0.12 * f, 0, 0));
                for (var i = 0; i < 9; i++)
                    k.Box(0xc8ccd2, (0.008, 0.02, 0.008), ((0.12 + (i - 4) * 0.033) * f, 0.026, 0));
                var g = k.Build("hold:strip");
                g.position.Set(0, 0.088, 0.05);
                return g;
            },
        };

        /// The kinds there are, in the order above.
        public static readonly IReadOnlyList<string> HAND_PROPS = Names();
        static List<string> Names()
        {
            var to = new List<string>();
            foreach (var (k, _) in MAKE) to.Add(k);
            return to;
        }

        /// `side`: "L" or "R".
        public static Object3D HandProp(string kind, string side)
        {
            var p = MAKE[kind](side == "L" ? -1 : 1);
            p.Traverse(o => o.frustumCulled = false);
            return p;
        }
    }
}
