using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    public static partial class HomeKit
    {
        /// Things for the calls at people's homes and the donut shop: the old man's phone and cane, the
        /// gamer's screen and boxes, half a hedge and the cord that gives Glenn away, and a baguette.
        internal static readonly double H = Math.PI / 2;
        internal static readonly List<double> LEAF = new List<double> { 0x2f5a2c, 0x3a6b34, 0x274d26 };
        internal static readonly double ORANGE = 0xe8701c;
        /// A hedge along x: tall on the left half, hacked down to knee height on the right.
        internal static PartKit HalfHedge()
        {
            var k = new PartKit();
            PartKit Bump(double x, double y, double z, double s, double i) => k.Box(LEAF[(int)(i % 3)], (s, s * 0.8, s), (x, y, z), (i * 0.7, i * 1.3, i * 0.4));
            k.Box(LEAF[2], (1.8, 1.5, 0.5), (-0.9, 0.75, 0));
            k.Box(LEAF[2], (1.8, 0.42, 0.5), (0.9, 0.21, 0));
            for (var i = 0; i < 44; i++)
            {
                double x = -1.75 + ((i * 0.618) % 1) * 1.7;
                double y = 0.15 + ((i * 0.377) % 1) * 1.35;
                Bump(x, y, (i % 2 != 0 ? 1 : -1) * 0.24, 0.26, i);
            }
            for (var i = 0; i < 8; i++)
                Bump(-1.65 + i * 0.22, 1.5, (i % 3) * 0.12 - 0.12, 0.27, i);
            for (var i = 0; i < 14; i++)
                Bump(0.12 + ((i * 0.618) % 1) * 1.6, 0.2, (i % 2 != 0 ? 1 : -1) * 0.24, 0.24, i);
            // The cut: pale stubs, never at the same height twice.
            for (var i = 0; i < 16; i++)
                k.Tube(0xb99a62, (0.014, 0.018, 0.14), (0.1 + i * 0.11, 0.46 + 0.06 * Math.Sin(i * 2.3), (i % 3) * 0.14 - 0.14), (0.2 * Math.Sin(i), 0, 0.2));
            // What came off, all over the grass.
            for (var i = 0; i < 26; i++)
                k.Box(LEAF[i % 2], (0.1 + (i % 3) * 0.05, 0.04, 0.09), (0.1 + ((i * 0.618) % 1) * 1.9, 0.02, 0.4 + ((i * 0.37) % 1) * 0.8), (0, i * 1.1, 0.1));
            return k;
        }
        /// Things lie along +x in a fist (see carryKit); these are easier to draw along +z.
        internal static Group AlongX(Group g)
        {
            var @out = new Group();
            @out.name = g.name;
            g.rotation.y = Math.PI / 2;
            @out.Add(g);
            return @out;
        }
        /// Held by the back handle, blade forward; also what lies on the step when it is put down.
        public static Group Trimmer() => AlongX(new PartKit().Box(ORANGE, (0.1, 0.12, 0.24), (0, 0.06, 0.04)).Box(0x23252a, (0.04, 0.2, 0.05),
            (0, 0.19, 0.02)).Box(0x23252a, (0.04, 0.04, 0.26), (0, 0.29, 0.11)).Box(0x23252a, (0.04, 0.2, 0.04), (0, 0.2, 0.22), (0.35, 0, 0)).Box(0xb8bdc4, (0.05, 0.016, 0.52),
            (0, 0.05, 0.42)).Box(0x6a7078, (0.085, 0.01, 0.48), (0, 0.05, 0.41)).Build("hold:trimmer"));
        public static Group Controller() => new PartKit().Box(0x202228, (0.15, 0.035, 0.07), (0, 0.02, 0)).Box(0x202228, (0.045, 0.03, 0.08), (-0.065, 0.012, 0.045),
            (0.3, 0.2, 0)).Box(0x202228, (0.045, 0.03, 0.08), (0.065, 0.012, 0.045), (0.3, -0.2, 0)).Tube(0x5a5e68, (0.013, 0.013, 0.02), (-0.035, 0.045, 0.01)).Tube(0x5a5e68,
            (0.013, 0.013, 0.02), (0.035, 0.045, 0.01)).Add(Shine(0x59a8ff, 1.2), new BoxGeometry(0.03, 0.004, 0.008), (0, 0.04, -0.02)).Build("hold:controller");
        /// Half a metre of something hard in a paper bag. You can't see what.
        public static Group BreadBag() => AlongX(new PartKit().Box(0xb98f5c, (0.09, 0.09, 0.5), (0, 0.05, 0.16), (0, 0, 0.1)).Box(0xa57d4c, (0.11, 0.1, 0.06),
            (0, 0.05, 0.4), (0, 0, 0.35)).Box(0xa57d4c, (0.075, 0.075, 0.1), (0, 0.05, -0.1), (0, 0, -0.2)).Build("hold:breadBag"));
        /// Two pizzas deep, carried flat in front.
        public static Group PizzaBox() => new PartKit().Box(0xd9c39a, (0.4, 0.045, 0.4), (0.16, 0.022, 0)).Box(0xd9c39a, (0.4, 0.045, 0.4),
            (0.165, 0.069, 0.005)).Box(0xc23a2a, (0.2, 0.002, 0.2), (0.165, 0.0925, 0.005)).Box(0xf6f2e6, (0.12, 0.002, 0.07), (0.27, 0.0935, 0.13),
            (0, 0.2, 0)).Build("hold:pizzaBox");
        public static readonly HOMEHOLDS HOME_HOLDS = new HOMEHOLDS { trimmer = Trimmer, controller = Controller, breadBag = BreadBag, pizzaBox = PizzaBox };
        internal static PartKit Baguette()
        {
            var k = new PartKit().Tube(0xc8883e, (0.042, 0.042, 0.5), (0, 0.042, 0), (H, 0, 0), 10);
            k.Tube(0xb87630, (0.02, 0.042, 0.07), (0, 0.042, 0.28), (H, 0, 0), 10);
            k.Tube(0xf0dcae, (0.04, 0.04, 0.01), (0, 0.042, -0.254), (H, 0, 0), 10);
            for (var i = 0; i < 5; i++)
                k.Box(0xe8c98c, (0.05, 0.008, 0.02), (0, 0.083, -0.18 + i * 0.09), (0, 0.6, 0));
            return k;
        }
        public static readonly Table<Func<Table<object>, SetView>> HOME_PIECES = new Table<Func<Table<object>, SetView>> {
            // A plain old mobile phone, face down on whatever `off.y` puts it on.
            ["phoneDown"] = _ => new PartKit().Box(0x1c1e24, (0.075, 0.012, 0.15), (0, 0.006, 0)).Box(0x3a3d46, (0.022, 0.004, 0.022), (-0.02, 0.013, 0.05)).Build("set:phoneDown"), ["caneDown"] = _ => new PartKit().Tube(0x6a4428, (0.013, 0.015, 0.82), (0, 0.016, 0), (H, 0, 0)).Tube(0x6a4428, (0.014, 0.014, 0.12), (0.05, 0.016, 0.41), (0, 0, H)).Tube(0x22242a, (0.019, 0.019, 0.04), (0, 0.018, -0.42), (H, 0, 0)).Build("set:caneDown"),
            // Boxes and bottles of somebody who hasn't got up in two days.
            ["takeout"] = _ =>
            {
                var k = new PartKit();
                k.Box(0xc9a878, (0.36, 0.045, 0.36), (0, 0.022, 0), (0, 0.3, 0));
                k.Box(0xc9a878, (0.36, 0.045, 0.36), (0.03, 0.068, 0.02), (0, 0.7, 0));
                k.Box(0xf0ece2, (0.11, 0.1, 0.11), (0.36, 0.05, 0.1), (0, 0.4, 0));
                k.Box(0xf0ece2, (0.11, 0.1, 0.11), (0.32, 0.05, -0.16), (H, 0.2, 0));
                for (var i = 0; i < 4; i++)
                    k.Tube(0x9fc4dc, (0.032, 0.032, 0.2), (-0.32 - (i % 2) * 0.1, 0.1, -0.2 + i * 0.13)).Tube(0xf4f4f0, (0.015, 0.015, 0.02),
                        (-0.32 - (i % 2) * 0.1, 0.21, -0.2 + i * 0.13));
                return k.Build("set:takeout");
            },
            // A game on the television: shapes that rush about. Stands in front of the set, facing +z.
            ["tvGame"] = _ =>
            {
                var group = new Group();
                group.name = "set:tvGame";
                var back = new PartKit();
                back.Add(Shine(0x1a3f66, 0.9), new BoxGeometry(1.0, 0.56, 0.01), (0, 0.31, 0));
                back.Add(Shine(0x2e7a3a, 0.8), new BoxGeometry(1.0, 0.16, 0.012), (0, 0.11, 0));
                for (var i = 0; i < 3; i++)
                    back.Add(Shine(0xb8a070, 0.8), new BoxGeometry(0.06, 0.2, 0.014), (-0.36 + i * 0.36, 0.25, 0));
                group.Add(back.Build("set:tvGame:back", false));
                var men = new List<double> { 0xff5040, 0x50b0ff, 0xffe060 }.Map((c, i) =>
                    {
                        var m = new PartKit().Add(Shine(c, 1.5), new BoxGeometry(0.05, 0.08, 0.016), (0, 0, 0)).Build($"set:tvGame:{Js.Str(i)}", false);
                        m.position.y = 0.15;
                        group.Add(m);
                        return m;
                });
                return new SetView { group = group, update = (_set, _since,
                    t) => men.ForEach((m, i) => m.position.Set(0.42 * Math.Sin(t * (1.1 + i * 0.5) + i * 2), 0.15 + 0.05 * Math.Abs(Math.Sin(t * 5 + i)), 0.004)) };
            }, ["halfHedge"] = _ => HalfHedge().Build("set:halfHedge"),
            // Runs along +z from the plug end, a few lazy bends in it (`len`). Set to `tug` it is pulled a foot and stops.
            ["orangeCord"] = p =>
            {
                double len = Js.Number(p["len"] ?? 2.7);
                var k = new PartKit();
                double n = 12;
                (double, double) At(double i) => (0.16 * Math.Sin((i / n) * 7) * (1 - i / n), (i / n) * len);
                for (var i = 0; i < n; i++)
                {
                    var (x0, z0) = At(i);
                    var (x1, z1) = At(i + 1);
                    double l = Js.Hypot(x1 - x0, z1 - z0) + 0.02;
                    k.Box(ORANGE, (0.026, 0.02, l), ((x0 + x1) / 2, 0.014, (z0 + z1) / 2), (0, Math.Atan2(x1 - x0, z1 - z0), 0));
                }
                k.Box(ORANGE, (0.05, 0.035, 0.08), (0, 0.02, -0.04));
                var group = k.Build("set:orangeCord");
                var inner = new Group();
                inner.name = "set:orangeCord";
                inner.Add(group);
                return new SetView { group = inner, update = (set, since, _) =>
                    {
                        group.position.z = set == "tug" ? 0.3 * Math.Min(1, since / 0.7) : 0;
                    } };
            }, ["breadDown"] = _ => Baguette().Build("set:breadDown"),
            // Six pink ones on a tray.
            ["pinkOnes"] = _ =>
            {
                var dough = new MeshLambertMaterial { color = 0xd9a35c };
                var icing = new MeshLambertMaterial { color = 0xff7fb4 };
                var k = new PartKit().Box(0xd8dce2, (0.5, 0.015, 0.34), (0, 0.008, 0));
                for (var i = 0; i < 6; i++)
                {
                    double x = -0.16 + (i % 3) * 0.16;
                    double z = i < 3 ? -0.08 : 0.08;
                    k.Add(dough, new TorusGeometry(0.045, 0.025, 7, 14), (x, 0.035, z), (H, 0, 0));
                    k.Add(icing, new TorusGeometry(0.045, 0.021, 7, 14), (x, 0.045, z), (H, 0, 0));
                }
                return k.Build("set:pinkOnes");
            },
            // Two fifty-pound sacks of flour, one on the other, and a dusting of it.
            ["flourSacks"] = _ => new PartKit().Box(0xe9e2cf, (0.62, 0.2, 0.4), (0, 0.1, 0)).Box(0xe9e2cf, (0.6, 0.2, 0.38), (0.03, 0.3, 0.01), (0, 0.12, 0.03)).Box(0x3f6fa8, (0.3, 0.12, 0.006), (0, 0.1, 0.202)).Box(0x3f6fa8, (0.3, 0.12, 0.006), (0.05, 0.3, 0.203), (0, 0.12, 0.03)).Box(0xf7f4ec, (0.8, 0.004, 0.6), (0, 0.002, 0.05), (0, 0.2, 0)).Build("set:flourSacks"),
            // The last box: lid up, four twisted ones in it.
            ["crullerBox"] = _ =>
            {
                var k = new PartKit().Box(0xf3a6c6, (0.34, 0.07, 0.24), (0, 0.035, 0)).Box(0xf3a6c6, (0.34, 0.24, 0.01), (0, 0.18, -0.13), (-0.25, 0, 0));
                for (var i = 0; i < 8; i++)
                    k.Box(i % 2 != 0 ? 0xc98a3c : 0xdca458, (0.045, 0.035, 0.06), (-0.11 + ((i >> 1)) * 0.073, 0.085, (i % 2) * 0.07 - 0.035), (0, 0.6, 0));
                return k.Build("set:crullerBox");
            },
            // Two paper cups from a shop: somebody has been here a while.
            ["coffeeCups"] = _ =>
            {
                var k = new PartKit();
                foreach (var (x, z) in new List<(double, double)> { (0, 0), (0.13, 0.06) })
                    k.Tube(0xf4f1ea, (0.042, 0.03, 0.12), (x, 0.06, z)).Tube(0x7a4a2a, (0.041, 0.036, 0.05), (x, 0.06, z)).Tube(0x2a2c31, (0.044, 0.044, 0.014), (x, 0.126, z));
                return k.Build("set:coffeeCups");
            } };
    }

    public sealed class HOMEHOLDS
    {
        public Func<Group> trimmer;
        public Func<Group> controller;
        public Func<Group> breadBag;
        public Func<Group> pizzaBox;
    }

}
