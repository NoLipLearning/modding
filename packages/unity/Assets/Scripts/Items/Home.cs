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

namespace PaidLeave.Items
{
    /// As `render/homeKit.ts`.
    public static class Home
    {
        public const int ORANGE = 0xe8701c;

        /// Things lie along +x in a fist (see carryKit); these are easier to draw along +z.
        public static Group AlongX(Group g)
        {
            var @out = new Group();
            @out.name = g.name;
            g.rotation.y = Math.PI / 2;
            @out.Add(g);
            return @out;
        }

        /// Held by the back handle, blade forward; also what lies on the step when it is put down.
        public static Group Trimmer() =>
            AlongX(new PartKit()
                .Box(ORANGE, (0.1, 0.12, 0.24), (0, 0.06, 0.04))
                .Box(0x23252a, (0.04, 0.2, 0.05), (0, 0.19, 0.02))
                .Box(0x23252a, (0.04, 0.04, 0.26), (0, 0.29, 0.11))
                .Box(0x23252a, (0.04, 0.2, 0.04), (0, 0.2, 0.22), (0.35, 0, 0))
                .Box(0xb8bdc4, (0.05, 0.016, 0.52), (0, 0.05, 0.42))
                .Box(0x6a7078, (0.085, 0.01, 0.48), (0, 0.05, 0.41))
                .Build("hold:trimmer"));

        public static Group Controller() =>
            new PartKit()
                .Box(0x202228, (0.15, 0.035, 0.07), (0, 0.02, 0))
                .Box(0x202228, (0.045, 0.03, 0.08), (-0.065, 0.012, 0.045), (0.3, 0.2, 0))
                .Box(0x202228, (0.045, 0.03, 0.08), (0.065, 0.012, 0.045), (0.3, -0.2, 0))
                .Tube(0x5a5e68, (0.013, 0.013, 0.02), (-0.035, 0.045, 0.01))
                .Tube(0x5a5e68, (0.013, 0.013, 0.02), (0.035, 0.045, 0.01))
                .Add(Shine(0x59a8ff, 1.2), new BoxGeometry(0.03, 0.004, 0.008), (0, 0.04, -0.02))
                .Build("hold:controller");

        /// Half a metre of something hard in a paper bag. You can't see what.
        public static Group BreadBag() =>
            AlongX(new PartKit()
                .Box(0xb98f5c, (0.09, 0.09, 0.5), (0, 0.05, 0.16), (0, 0, 0.1))
                .Box(0xa57d4c, (0.11, 0.1, 0.06), (0, 0.05, 0.4), (0, 0, 0.35))
                .Box(0xa57d4c, (0.075, 0.075, 0.1), (0, 0.05, -0.1), (0, 0, -0.2))
                .Build("hold:breadBag"));

        /// Two pizzas deep, carried flat in front.
        public static Group PizzaBox() =>
            new PartKit()
                .Box(0xd9c39a, (0.4, 0.045, 0.4), (0.16, 0.022, 0))
                .Box(0xd9c39a, (0.4, 0.045, 0.4), (0.165, 0.069, 0.005))
                .Box(0xc23a2a, (0.2, 0.002, 0.2), (0.165, 0.0925, 0.005))
                .Box(0xf6f2e6, (0.12, 0.002, 0.07), (0.27, 0.0935, 0.13), (0, 0.2, 0))
                .Build("hold:pizzaBox");

        public static readonly Table<Func<Group>> HOME_HOLDS = new Table<Func<Group>>
        {
            ["trimmer"] = Trimmer,
            ["controller"] = Controller,
            ["breadBag"] = BreadBag,
            ["pizzaBox"] = PizzaBox,
        };
    }
}
