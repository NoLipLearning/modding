using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.StationEasts;
using static PaidLeave.Town.StationKit;
using static PaidLeave.Town.StationParts;
using static PaidLeave.Town.StationWests;

namespace PaidLeave.Town
{
    public static partial class StationLots
    {
        /// The car park beside the station. Its middle is the piece's own, the street is to +z.
        internal static readonly List<(double, string, double)> BAYS = new List<(double, string, double)> { (-5.6, "CHIEF", 0xffd45a), (-3, "UNIT 14", 0xf4efe0),
            (-0.4, "K9", 0xaef0d0), (2.2, "CHIEF", 0xffd45a), (4.8, "UNIT 9", 0xf4efe0) };
        internal static void Cruiser(StationKitStation s, bool wreck)
        {
            var g = new Group();
            Loose.car(new CarParams { color = 0x1b2234, plate = "PD", police = true, type = wreck ? null : "patrolSuv" }, g);
            var size = new Vector3();
            s.Bake(g, m =>
                {
                    m.geometry.ComputeBoundingBox();
                    m.geometry.boundingBox.GetSize(size);
                    // All four wheels are one shape, and so are their rims.
                    return wreck && size.x > 1.9 && size.y < 0.7 && size.z > 3.3 && size.z < 3.7;
            });
        }
        /// What it says on the doors.
        internal static void Livery(StationKitStation s, string unit)
        {
            foreach (var e in new List<double> { -1, 1 })
                s.Pic((e * 1.0, 0.84, 0.1), (1.5, 0.34), e * H, (c, w, h) =>
                {
                    Fill(c, w, h, 0xf2f2ee);
                    Words(c, $"POLICE {unit}", (w * 0.04, h * 0.1, w * 0.92, h * 0.8), "#1b2234");
                }, 160);
        }
        public static Group StationLot()
        {
            var s = new StationKitStation(0.03, 512, 0.1);
            // Tarmac, patched, and the bays.
            s.Box(0x474b54, (18.9, 0.02, 10.4), (0, 0, 0.1));
            foreach (var (x, z, w, d) in new List<(double, double, double, double)> { (-7.4, 2.2, 2.2, 1.4), (3.4, 2.6, 3, 1.1), (7.6, 0.4, 1.4, 2) })
                s.Box(0x3a3d46, (w, 0.004, d), (x, 0.02, z));
            for (var i = 0; i < 6; i++)
                s.Box(0xe9e4d2, (0.1, 0.006, 4.6), (-6.9 + i * 2.6, 0.02, -2.9));
            foreach (var (x, name, ink) in BAYS)
            {
                s.Box(0xb9b6aa, (1.7, 0.13, 0.18), (x, 0.02, -5.0));
                s.Box(IRON, (0.06, 1.15, 0.06), (x, 0, -5.35));
                s.Box(BLACK, (1.24, 0.42, 0.05), (x, 1.13, -5.35));
                s.Pic((x, 1.34, -5.322), (1.18, 0.36), 0, (c, w, h) =>
                    {
                        Fill(c, w, h, 0x1a1b22);
                        Words(c, name, (w * 0.05, h * 0.06, w * 0.9, h * 0.88), Css(ink));
                    }, 200);
            }
            // The Chief's first bay: freshly painted, never used, going back to nature.
            s.Pic((-5.6, 0.032, -2.2), (1.9, 0.8), 0, (c, w, h) =>
                {
                    Fill(c, w, h, 0x474b54);
                    Words(c, "CHIEF", (0, 0, w, h), "#ffd45a");
                }, 120, -H);
            for (var i = 0; i < 26; i++)
            {
                var (x, z) = (-5.6 + (Wob(i, 1) - 0.5) * 2.1, -4.7 + Wob(i, 2) * 2);
                for (var k = 0; k < 3; k++)
                    s.Add(k % 2 != 0 ? 0x5a9a40 : 0x3f7a34, new ConeGeometry(0.03, 0.2 + 0.3 * Wob(i, k), 4), (x + k * 0.04, 0.12 + 0.15 * Wob(i, k), z), (0.3 * (k - 1), i, 0.2));
                if (i % 4 == 0)
                    s.Ball(GOLD, 0.045, (x, 0.36, z), (1, 0.5, 1));
            }
            s.Tube(0xf08030, (0.03, 0.16, 0.5), (-5.6, 0.04, -0.4));
            s.Box(0xf08030, (0.36, 0.03, 0.36), (-5.6, 0.02, -0.4));
            s.Tube(WHITE, (0.075, 0.105, 0.12), (-5.6, 0.26, -0.4));
            // Unit 14: on bricks since the wheels went, with a wheel clamp on the one that is left.
            s.Put((-3, 0.02, -3), Math.PI, () =>
                {
                    Cruiser(s, true);
                    foreach (var (x, z) in new List<(double, double)> { (-0.75, 1.42), (0.75, 1.42), (-0.75, -1.4) })
                    {
                        for (var i = 0; i < 3; i++)
                            s.Box(0xa8553a, (0.34, 0.1, 0.22), (x, i * 0.105, z), (0, i * 0.5, 0));
                    }
                    s.Put((0.86, 0.34, -1.4), H, () =>
                        {
                            s.Tube(BLACK, (0.34, 0.34, 0.24), (0, -0.12, 0), (H, 0, 0), 16);
                            s.Tube(GOLD, (0.27, 0.27, 0.05), (0, 0, 0.14), (H, 0, 0), 12);
                            s.Box(GOLD, (0.14, 0.5, 0.06), (0, 0, 0.12));
                            s.Box(0xc23a2a, (0.1, 0.1, 0.06), (0, 0.02, 0.18));
                    });
                    Note(s, (0.2, 1.17, 0.98), (0.3, 0.2), 0, "BACK IN\n5 MIN", 0xc23a2a, true);
            });
            // K9: the only car that is ready, and what happened to its headrest.
            s.Put((-0.4, 0.02, -3), Math.PI, () =>
                {
                    Cruiser(s, false);
                    Livery(s, "K9");
            });
            // The other Chief's bay: the boat, which is what the overtime was.
            s.Put((2.2, 0.02, -2.9), Math.PI, () =>
                {
                    foreach (var e in new List<double> { -1, 1 })
                    {
                        s.Box(STEEL, (0.07, 0.07, 3.4), (e * 0.45, 0.34, 0));
                        s.Tube(BLACK, (0.26, 0.26, 0.16), (e * 0.98, 0.18, -0.4), (0, 0, H), 14);
                        s.Tube(STEEL, (0.12, 0.12, 0.17), (e * 0.98, 0.175, -0.4), (0, 0, H), 10);
                    }
                    s.Rod(STEEL, 0.035, (0.45, 0.38, 1.7), (0, 0.42, 2.35));
                    s.Rod(STEEL, 0.035, (-0.45, 0.38, 1.7), (0, 0.42, 2.35));
                    s.Rod(STEEL, 0.03, (0, 0.42, 2.3), (0, 0, 2.3));
                    var hull = new Shape(new List<List<double>> { new List<double> { -0.85, -2 }, new List<double> { 0.85, -2 }, new List<double> { 0.92, 0.2 },
                        new List<double> { 0.6, 1.4 }, new List<double> { 0, 2.1 }, new List<double> { -0.6, 1.4 }, new List<double> { -0.92, 0.2 } }.Map(a_ =>
                        {
                            var a = a_.At(0);
                            var b = a_.At(1);
                            return new Vector2(a, b);
                    }));
                    var deck = new ExtrudeGeometry(hull, new ExtrudeOptions { depth = 0.62, bevelEnabled = false }).RotateX(H);
                    var p = deck.attributes["position"];
                    for (var i = 0; i < p.count; i++)
                    {
                        if (p.GetY(i) < -0.3)
                            p.SetXYZ(i, p.GetX(i) * 0.45, p.GetY(i), p.GetZ(i) * 0.82);
                    }
                    deck.ComputeVertexNormals();
                    s.Add(WHITE, deck, (0, 1.06, 0));
                    s.Add(0x2f5f8e, new ExtrudeGeometry(hull, new ExtrudeOptions { depth = 0.1, bevelEnabled = false }).RotateX(H), (0, 1.12, 0));
                    s.Box(0x8a5a34, (1.3, 0.03, 2.2), (0, 1.12, -0.7));
                    s.Box(WHITE, (1.1, 0.42, 0.5), (0, 1.12, 0.4));
                    s.Box(0x8fd0e8, (1.1, 0.34, 0.03), (0, 1.52, 0.55), (-0.4, 0, 0));
                    foreach (var e in new List<double> { -1, 1 })
                        s.Box(0xc23a44, (0.45, 0.5, 0.4), (e * 0.32, 1.14, -0.5));
                    s.Box(BLACK, (0.34, 0.55, 0.36), (0, 1.0, -2.1));
                    s.Box(BLACK, (0.12, 0.7, 0.16), (0, 0.4, -2.12));
                    s.Box(0xd02a2a, (0.3, 0.1, 0.16), (-0.16, 1.86, 0.45));
                    s.Box(0x2a52d0, (0.3, 0.1, 0.16), (0.16, 1.86, 0.45));
                    foreach (var e in new List<double> { -0.28, 0.28 })
                        s.Rod(STEEL, 0.015, (e, 1.5, 0.45), (e, 1.87, 0.45), 4);
                    foreach (var e in new List<double> { -1, 1 })
                        s.Pic((e * 0.905, 0.95, -0.8), (1.5, 0.2), e * H, (c, w, h) =>
                        {
                            Fill(c, w, h, 0xffffff);
                            Words(c, "OVERTIME", (0, 0, w, h), "#1f3a6a", HAND);
                        }, 140);
            });
            // Unit 9: a golf cart, and the last of the light bars.
            s.Put((4.8, 0.02, -3.4), 0.12, () =>
                {
                    foreach (var x in new List<double> { -0.5, 0.5 })
                    {
                        foreach (var z in new List<double> { -0.75, 0.75 })
                            s.Tube(BLACK, (0.22, 0.22, 0.18), (x, 0.13, z), (0, 0, H), 12);
                    }
                    s.Box(WHITE, (1.1, 0.16, 2.2), (0, 0.26, 0));
                    s.Box(0x1b2234, (1.1, 0.4, 0.5), (0, 0.4, 0.86), (-0.12, 0, 0));
                    s.Box(0x1b2234, (1.1, 0.34, 0.8), (0, 0.4, -0.55));
                    s.Box(0xd8c8a0, (1.02, 0.12, 0.5), (0, 0.74, -0.42));
                    s.Box(0xd8c8a0, (1.02, 0.42, 0.1), (0, 0.84, -0.72), (-0.12, 0, 0));
                    foreach (var x in new List<double> { -0.5, 0.5 })
                    {
                        foreach (var z in new List<double> { -0.85, 0.7 })
                            s.Rod(STEEL, 0.018, (x, 0.6, z), (x, 1.8, z * 0.9), 5);
                    }
                    s.Box(WHITE, (1.2, 0.06, 1.9), (0, 1.8, -0.05));
                    s.Box(0xd02a2a, (0.4, 0.12, 0.2), (-0.22, 1.86, 0));
                    s.Box(0x2a52d0, (0.4, 0.12, 0.2), (0.22, 1.86, 0));
                    s.Add(BLACK, new TorusGeometry(0.15, 0.018, 5, 14), (-0.25, 0.95, 0.42), (-0.7, 0, 0));
                    s.Pic((0, 0.62, 1.145), (0.8, 0.2), 0, (c, w, h) =>
                        {
                            Fill(c, w, h, 0x1b2234);
                            Words(c, "POLICE", (0, 0, w, h), "#ffffff");
                        }, 160, -0.12);
            });
            // Impounded: a child's pedal car, clamped, with three tickets on it.
            s.Put((7.3, 0.02, -1.2), -0.6, () =>
                {
                    s.Box(0xd02a2a, (0.42, 0.2, 0.9), (0, 0.12, 0));
                    s.Box(0xd02a2a, (0.4, 0.16, 0.3), (0, 0.3, -0.28));
                    foreach (var x in new List<double> { -0.24, 0.24 })
                    {
                        foreach (var z in new List<double> { -0.3, 0.3 })
                            s.Tube(BLACK, (0.12, 0.12, 0.07), (x, 0.085, z), (0, 0, H), 10);
                    }
                    s.Tube(GOLD, (0.14, 0.14, 0.05), (0.3, 0.095, 0.3), (0, 0, H), 10);
                    s.Box(GOLD, (0.06, 0.3, 0.1), (0.32, 0.0, 0.3));
                    for (var i = 0; i < 3; i++)
                        s.Box(WHITE, (0.1, 0.004, 0.15), (-0.1 + i * 0.1, 0.325, 0.2), (0, i * 0.4, 0));
            });
            s.Box(IRON, (0.05, 1.05, 0.05), (8.1, 0, -1.7));
            s.Box(BLACK, (0.9, 0.36, 0.05), (8.1, 1.05, -1.7));
            s.Pic((8.1, 1.23, -1.672), (0.86, 0.32), 0, Paper("IMPOUND", 0xffb04a, null, 0x1a1b22), 200);
            // The gatehouse and its arm: everyone who works here has driven through it.
            s.Put((-6.2, 0, 4.3), 0, () =>
                {
                    s.Box(0xb9b6aa, (1.5, 0.12, 1.5), (0, 0, 0));
                    s.Box(TEAL, (1.1, 0.9, 1.1), (0, 0.12, 0));
                    foreach (var x in new List<double> { -0.5, 0.5 })
                    {
                        foreach (var z in new List<double> { -0.5, 0.5 })
                            s.Box(TEAL, (0.1, 1.05, 0.1), (x, 1.0, z));
                    }
                    s.Box(0x2a2c34, (0.96, 0.02, 0.96), (0, 1.02, 0));
                    s.Box(WHITE, (1.45, 0.12, 1.45), (0, 2.05, 0));
                    s.Box(GOLD, (1.46, 0.05, 1.46), (0, 2.02, 0));
                    Crt(s, (-0.2, 1.04, -0.2), 0, (c, w, h) =>
                        {
                            Fill(c, w, h, 0x2a2a30);
                            for (var i = 0; i < 160; i++)
                            {
                                c.fillStyle = i % 2 != 0 ? "#9a9aa4" : "#5a5a64";
                                c.FillRect(Wob(i, 1) * w, Wob(i, 2) * h, w * 0.08, 2);
                            }
                        }, 0.7);
                    Mug(s, (0.3, 1.04, 0.2), PINK);
                    Stack(s, (0.25, 1.04, -0.25), 3, 2);
                    s.Pic((0, 0.58, 0.556), (0.96, 0.3), 0, Paper("BACK SOON", 0xc23a2a, HAND), 200);
            });
            s.Box(GOLD, (0.3, 1.0, 0.3), (-4.95, 0, 4.3));
            for (var i = 0; i < 4; i++)
                s.Box(i % 2 != 0 ? WHITE : 0xc9402f, (0.42, 0.11, 0.06), (-4.6 + i * 0.41, 0.86 + i * 0.06, 4.3), (0, 0, 0.145));
            for (var i = 0; i < 6; i++)
                s.Box(i % 2 != 0 ? 0xc9402f : WHITE, (0.42, 0.06, 0.11), (-2.5 + i * 0.4, 0.02, 3.6 + i * 0.11), (0, -0.27, 0));
            s.Box(0xc9402f, (0.3, 0.09, 0.02), (-2.9, 0.86, 4.3), (0, 0, 1.2));
            // Lamps, and the flag at a height nobody can explain.
            foreach (var x in new List<double> { -1.7, 6.1 })
            {
                s.Box(IRON, (0.13, 4.7, 0.13), (x, 0, -5.4));
                s.Box(IRON, (0.13, 0.09, 1.3), (x, 4.65, -4.85));
                s.Glow(0xfff1c8, 1.3, new BoxGeometry(0.24, 0.05, 0.6), (x, 4.62, -4.55));
            }
            s.Tube(STEEL, (0.045, 0.06, 6.4), (2.4, 0, 4.9));
            s.Ball(GOLD, 0.1, (2.4, 6.45, 4.9));
            s.Tube(0xb9b6aa, (0.35, 0.4, 0.14), (2.4, 0, 4.9), null, 14);
            for (var i = 0; i < 6; i++)
            {
                double y = 4.3 + Math.Sin(i * 0.9) * 0.03;
                double z = 4.9 + Math.Sin(i * 1.1) * 0.03 + i * 0.05;
                s.Box(0x2c5aa0, (0.25, 0.9, 0.06), (2.57 + i * 0.23, y, z));
                s.Box(WHITE, (0.25, 0.2, 0.07), (2.57 + i * 0.23, y + 0.35, z));
            }
            // Where the meetings are held.
            s.Put((7.4, 0.02, 2.6), 0.25, () =>
                {
                    s.Box(OAK, (1.9, 0.06, 0.8), (0, 0.72, 0));
                    foreach (var e in new List<double> { -1, 1 })
                    {
                        s.Box(0x8a5a34, (1.9, 0.05, 0.28), (0, 0.42, e * 0.72));
                        s.Rod(DARK, 0.04, (e * 0.7, 0, -0.75), (e * 0.7, 0.74, 0.25));
                        s.Rod(DARK, 0.04, (e * 0.7, 0, 0.75), (e * 0.7, 0.74, -0.25));
                    }
                    Donuts(s, (-0.5, 0.78, 0.05), 0.3, 2);
                    for (var i = 0; i < 4; i++)
                        Mug(s, (0.05 + i * 0.2, 0.78, (i % 2) * 0.24 - 0.12), new List<double> { TEAL, PINK, GOLD, WHITE }[i]);
                    s.Rod(WHITE, 0.025, (0.1, 0.1, 0), (0.1, 2.35, 0), 6);
                    for (var i = 0; i < 8; i++)
                    {
                        var cone = new ConeGeometry(1.35, 0.45, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4);
                        s.Add(i % 2 != 0 ? WHITE : PINK, cone, (0.1, 2.25, 0));
                        s.Add(i % 2 != 0 ? 0xc8c4ba : 0xa84070, new ConeGeometry(1.33, 0.42, 2, 1, true, (i * Math.PI) / 4, Math.PI / 4).Scale(-1, 1, 1), (0.1, 2.22, 0));
                    }
            });
            // The bin: what the shredder could not get through.
            s.Put((-8.4, 0, -4.8), 0, () =>
                {
                    s.Box(0x2f6a4a, (1.7, 1.0, 1.0), (0, 0.1, 0));
                    s.Box(0x255a3c, (1.76, 0.08, 1.06), (0, 1.06, 0));
                    s.Box(0x1f4a32, (0.86, 0.05, 1.06), (-0.44, 1.24, -0.28), (-0.75, 0, 0));
                    for (var i = 0; i < 30; i++)
                        s.Box(i % 5 != 0 ? WHITE : 0xf2d58a, (0.3, 0.012, 0.03),
                            (-0.42 + (Wob(i, 1) - 0.5) * 0.8, 1.14 + 0.16 * Wob(i, 2), 0.1 + (Wob(i, 3) - 0.3) * 0.7), (Wob(i, 4) - 0.5, i, Wob(i, 5) - 0.5));
                    s.Pic((0, 0.6, 0.506), (1.1, 0.34), 0, (c, w, h) =>
                        {
                            Fill(c, w, h, 0x2f6a4a);
                            Words(c, "ARCHIVE", (0, 0, w, h), "#ffffff", PLAIN);
                        }, 160);
            });
            return s.Build("stationLot");
        }
        public static readonly Table<Func<Group>> STATION_PIECES = new Table<Func<Group>> { ["stationWest"] = StationWest, ["stationLobby"] = StationLobby,
            ["stationEast"] = StationEast, ["stationFront"] = StationFront, ["stationLot"] = StationLot };
    }

    public sealed class StationLotThing
    {
        public string type;
        public double color;
        public string plate;
        public bool police;
    }

}
