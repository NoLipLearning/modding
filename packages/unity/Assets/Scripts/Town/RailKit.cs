using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;

namespace PaidLeave.Town
{
    public static partial class RailKit
    {
        /// The rail crossing: the pickup that comes down a closed line on its own little rail wheels, the
        /// barrier it leaves open behind it, and rails nobody has used for years.
        /// Its tyres ride on top of the rails.
        public static readonly double RAIL_TOP = 0.3;
        public static RailTruck BuildRailTruck(Group root)
        {
            var view = Loose.car(new CarParams { color = 0xe07818, police = false, headOn = true, plate = "MOW-117", type = "pickup" }, root);
            var k = new PartKit();
            double steel = 0x6d7278;
            foreach (var z in new List<double> { 2.62, -2.62 })
            {
                k.Box(steel, (1.3, 0.09, 0.09), (0, 0.28, z));
                foreach (var x in new List<double> { -0.72, 0.72 })
                {
                    k.Tube(0x9aa0a8, (0.17, 0.17, 0.09), (x, 0.17, z), (0, 0, Math.PI / 2), 14);
                    k.Tube(steel, (0.22, 0.22, 0.03), (x * 0.92, 0.17, z), (0, 0, Math.PI / 2), 14);
                    k.Box(steel, (0.08, 0.36, 0.08), (x * 0.75, 0.42, z * 0.97), (z > 0 ? -0.3 : 0.3, 0, 0));
                }
            }
            // A bar over the cab for the beacon, and a couple of cones in the back.
            k.Box(0x26282c, (1.2, 0.05, 0.12), (0, 1.63, -0.1));
            foreach (var x in new List<double> { -0.45, 0, 0.45 })
            {
                k.Box(0xe8641c, (0.32, 0.03, 0.32), (x, 1.06, -1.9));
                k.Tube(0xe8641c, (0.03, 0.12, 0.5), (x, 1.32, -1.9));
                k.Tube(0xf4f1ea, (0.065, 0.085, 0.1), (x, 1.36, -1.9));
            }
            var lamp = ToonUnique(new ToonOpts { color = 0xff9a20, emissive = 0xff8a10, emissiveIntensity = 0 });
            k.Add(lamp, new CylinderGeometry(0.1, 0.12, 0.17, 12), (0, 1.74, -0.1));
            view.group.Add(k.Build("railTruck"));
            return new RailTruck { car = view, beacon = lamp };
        }
        internal static readonly double UP = 1.42;
        public static readonly Table<Func<SetView>> RAIL_PIECES = new Table<Func<SetView>> {
            // The barrier across the lane, from its hinge along +x. `up`: it goes up, and shakes at the top.
            ["crossingArm"] = () =>
            {
                var group = new Group();
                group.name = "set:crossingArm";
                var bar = new PartKit();
                for (var i = 0; i < 10; i++)
                    bar.Box(i % 2 != 0 ? 0xf4f1ea : 0xc8352a, (0.37, 0.12, 0.1), (0.185 + i * 0.37, 0, 0));
                var arm = bar.Build("set:crossingArm:bar");
                var hinge = new Group();
                hinge.position.y = 1.05;
                hinge.Add(arm);
                var foot = new PartKit().Box(0x3a3d42, (0.3, 1.2, 0.3), (-0.05, 0.6, 0)).Box(0x6d7278, (0.36, 0.36, 0.36), (-0.05, 1.05, 0)).Build("set:crossingArm:foot");
                group.Add(hinge, foot);
                return new SetView { group = group, update = (set, since, _) =>
                    {
                        if (set != "up")
                        {
                            hinge.rotation.z = 0;
                            return;
                        }
                        // It sticks, jerks free, and swings up.
                        double go = Math.Max(0, since - 0.9) / 2.6;
                        double k = go >= 1 ? 1 : go * go * (3 - 2 * go);
                        double stick = since < 0.9 ? 0.03 * Math.Abs(Math.Sin(since * 16)) : 0;
                        double wobble = go > 1 ? 0.06 * Math.Exp(-(go - 1) * 4) * Math.Sin((go - 1) * 28) : 0;
                        hinge.rotation.z = stick + UP * k + wobble;
                    } };
            },
            // Sixty metres of rust and weeds over a pair of rails that run along x, clear of the road.
            ["weedyRails"] = () =>
            {
                var k = new PartKit();
                double Rnd(double i, double n)
                {
                    double v = V8.Sin(i * 91.7 + n * 47.3) * 43758.5453;
                    return v - Math.Floor(v);
                }
                foreach (var s in new List<double> { -1, 1 })
                {
                    foreach (var z in new List<double> { -0.72, 0.72 })
                        k.Box(0x7a4a2c, (26, 0.116, 0.12), (s * 18, 0.27, z));
                }
                var green = new List<Material> { Paint(0x5f7a36), Paint(0x86803c), Paint(0x48662f) };
                for (var i = 0; i < 150; i++)
                {
                    double x = (Rnd(i, 1) < 0.5 ? -1 : 1) * (5.2 + Rnd(i, 2) * 25);
                    double z = (Rnd(i, 3) - 0.5) * 3;
                    double h = 0.16 + Rnd(i, 4) * 0.42;
                    for (var j = 0; j < 3; j++)
                        k.Add(green[i % 3], new ConeGeometry(0.03, h * (1 - j * 0.2), 3),
                            (x + (Rnd(i, 5 + j) - 0.5) * 0.18, 0.16 + h / 2 - j * 0.04, z + (Rnd(i, 8 + j) - 0.5) * 0.18), ((Rnd(i, 11 + j) - 0.5) * 0.7, 0, (Rnd(i, 14 + j) - 0.5) * 0.7));
                }
                return k.Build("set:weedyRails", false);
            } };
    }

    public sealed class RailTruck
    {
        public CarView car;
        /// The lamp on the bar over its cab.
        public MeshToonMaterial beacon;
    }

}
