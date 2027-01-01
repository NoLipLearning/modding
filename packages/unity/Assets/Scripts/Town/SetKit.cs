using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.AnchorKit;
using static PaidLeave.Town.BankKit;
using static PaidLeave.Town.BankRoom;
using static PaidLeave.Town.BrotherKit;
using static PaidLeave.Town.CourtKit;
using static PaidLeave.Town.CrashKit;
using static PaidLeave.Town.DataCenterPlace;
using static PaidLeave.Town.DiaperKit;
using static PaidLeave.Town.DonutKit;
using static PaidLeave.Town.FireKit;
using static PaidLeave.Town.FuelPlace;
using static PaidLeave.Town.HillPlace;
using static PaidLeave.Town.HomeKit;
using static PaidLeave.Town.JailKit;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.PlazaPlace;
using static PaidLeave.Town.PondKit;
using static PaidLeave.Town.PumpCallKit;
using static PaidLeave.Town.QuikFuelKit;
using static PaidLeave.Town.RaccoonPlace;
using static PaidLeave.Town.RailKit;
using static PaidLeave.Town.RobberyKit;
using static PaidLeave.Town.SetOddball;
using static PaidLeave.Town.SlumpKit;
using static PaidLeave.Town.StationLots;
using static PaidLeave.Town.ThirdTimeKit;
using static PaidLeave.Town.TicketPlace;
using static PaidLeave.Town.YardKit;

namespace PaidLeave.Town
{
    public sealed class SetView
    {
        public Group group;
        /// Called every frame: the state an act put it in (undefined at first), how long ago, and the time.
        public Action<string, double, double> update;
        public static implicit operator SetView(Group g) => g == null ? null : new SetView { group = g };
    }

    public static partial class SetKit
    {
        /// The same small spread every time for the same piece.
        internal static double Jitter(double i, double k)
        {
            double v = V8.Sin(i * 127.1 + k * 311.7) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static readonly double H = Math.PI / 2;
        internal static PartKit Stool(PartKit k, bool lying)
        {
            // Lying down, the whole thing is turned onto its side about the seat's rim.
            PartKit Put(double hex, (double, double, double) dims, double x, double y, double z, double tilt = 0) => lying ? k.Tube(hex, dims,
                (0.17 - x, z + 0.19, y - 0.35), (H, 0, tilt), 12) : k.Tube(hex, dims, (x, y, z), (0, 0, tilt), 12);
            Put(0x8a2a22, (0.18, 0.18, 0.07), 0, 0.72, 0);
            Put(0xb8bcc8, (0.185, 0.185, 0.02), 0, 0.68, 0);
            Put(0x9aa0a8, (0.03, 0.03, 0.66), 0, 0.34, 0);
            Put(0x9aa0a8, (0.15, 0.17, 0.03), 0, 0.015, 0);
            Put(0x9aa0a8, (0.13, 0.13, 0.015), 0, 0.26, 0);
            return k;
        }
        internal static readonly Table<Func<Table<object>, SetView>> PIECES = new Table<Func<Table<object>,
            SetView>> { ["stool"] = _ => Stool(new PartKit(), false).Build("set:stool"), ["stoolDown"] = _ => Stool(new PartKit(), true).Build("set:stoolDown"),
            ["brokenBottle"] = _ =>
            {
                var k = new PartKit();
                var glass = Paint(0x8a4a10, 0.35);
                // The neck, snapped off and lying down, and a scatter of pieces in a wet patch.
                k.Add(Paint(0x2c1c10, 0.05), new CircleGeometry(0.3, 12).Scale(1, 0.7, 1), (0, 0.012, 0), (-H, 0, 0));
                k.Add(glass, new CylinderGeometry(0.014, 0.034, 0.13, 8, 1, true), (0.1, 0.034, 0.03), (H, 0.7, 0));
                for (var i = 0; i < 11; i++)
                {
                    double a = i * 2.4;
                    double r = 0.06 + 0.24 * Jitter(i, 1);
                    double s = 0.016 + 0.026 * Jitter(i, 2);
                    k.Add(glass, new ConeGeometry(s, s * 2, 3), (Math.Cos(a) * r, 0.018, Math.Sin(a) * r * 0.75), (Jitter(i, 3) * 3, Jitter(i, 4) * 3, Jitter(i, 5) * 3));
                }
                return k.Build("set:brokenBottle");
            },
            // Somebody's phone, face up on the floor, cracked and still lit.
            ["lostPhone"] = _ =>
            {
                var k = new PartKit();
                k.Add(Paint(0x16181c, 0.4), new BoxGeometry(0.1, 0.014, 0.19), (0, 0.012, 0));
                k.Add(Shine(0x4a90c8, 1.1), new BoxGeometry(0.086, 0.004, 0.165), (0, 0.02, 0));
                // The picture on it: a white boat on the lake.
                k.Add(Shine(0xf4f2ea, 1.2), new BoxGeometry(0.05, 0.003, 0.018), (0, 0.0225, 0.015));
                k.Add(Shine(0xf4f2ea, 1.2), new BoxGeometry(0.024, 0.003, 0.02), (0, 0.0225, -0.004));
                var crack = Paint(0x0c0d10, 0.6);
                foreach (var (x, z, l, r) in new List<(double, double, double, double)> { (0.012, -0.04, 0.09, 0.5), (-0.01, -0.03, 0.07, -0.9), (0.02, 0.02, 0.08, 1.2) })
                    k.Add(crack, new BoxGeometry(0.003, 0.003, l), (x, 0.0235, z), (0, r, 0));
                return k.Build("set:lostPhone");
            },
            // One back tooth, bigger than life so it can be found, on a bar napkin.
            ["tooth"] = _ =>
            {
                var k = new PartKit();
                // A dark napkin, so the tooth shows in the flashlight.
                k.Add(Paint(0x23483f, 0.95), new BoxGeometry(0.2, 0.006, 0.2), (0, 0.006, 0));
                k.Add(Paint(0xb03028, 0.5), new CylinderGeometry(0.045, 0.05, 0.003, 12), (0.015, 0.0105, 0.015));
                var ivory = Paint(0xe6d9ae, 0.45);
                double S = 1.5;
                k.Add(ivory, new BoxGeometry(0.044 * S, 0.034 * S, 0.044 * S), (-0.02, 0.03 * S, 0));
                foreach (var x in new List<double> { -0.013, 0.013 })
                {
                    foreach (var z in new List<double> { -0.013, 0.013 })
                        k.Add(ivory, new SphereGeometry(0.0125 * S, 8, 6), (-0.02 + x * S, 0.047 * S, z * S));
                }
                // Its roots, lying off to one side.
                foreach (var z in new List<double> { -0.012, 0.012 })
                    k.Add(ivory, new ConeGeometry(0.011 * S, 0.045 * S, 6), (-0.02 + 0.042 * S, 0.028 * S, z * S), (0, 0, -H));
                return k.Build("set:tooth");
            },
            // Red party cups on a car seat, in two stacks and one loose, every one with a straw.
            ["partyCups"] = _ =>
            {
                var k = new PartKit();
                var red = Paint(0xc8281e, 0.45);
                var white = Paint(0xf4f2ea, 0.5);
                foreach (var (x, z, n) in new List<(double, double, double)> { (-0.07, 0, 5), (0.06, 0.05, 4), (0.03, -0.1, 2) })
                {
                    for (var i = 0; i < n; i++)
                    {
                        k.Add(red, new CylinderGeometry(0.047, 0.032, 0.11, 14), (x, 0.056 + i * 0.022, z));
                        k.Add(white, new CylinderGeometry(0.0485, 0.0485, 0.006, 14), (x, 0.111 + i * 0.022, z));
                    }
                    double top = 0.14 + (n - 1) * 0.022;
                    for (var i = 0; i < n; i++)
                        k.Add(i % 2 != 0 ? white : red, new CylinderGeometry(0.004, 0.004, 0.13, 6),
                            (x + 0.018 * Math.Cos(i * 1.9), top, z + 0.018 * Math.Sin(i * 1.9)), (0.25 * Math.Sin(i * 2.3), 0, 0.25 * Math.Cos(i * 1.7)));
                }
                return k.Build("set:partyCups");
            },
            // A greeting card standing open on a dashboard, with a heart on it.
            ["giftCard"] = _ =>
            {
                var k = new PartKit();
                var pink = Paint(0xf2b8c6, 0.8);
                foreach (var side in new List<double> { -1, 1 })
                    k.Add(pink, new BoxGeometry(0.15, 0.2, 0.004), (side * 0.066, 0.1, 0.035), (0, side * 0.5, 0));
                var heart = Paint(0xc8281e, 0.6);
                foreach (var side in new List<double> { -1, 1 })
                    k.Add(heart, new SphereGeometry(0.02, 10, 8), (0.066 + side * 0.013, 0.12, 0.03), (0, 0.5, 0));
                k.Add(heart, new ConeGeometry(0.031, 0.045, 10), (0.066, 0.092, 0.03), (Math.PI, 0, 0));
                return k.Build("set:giftCard");
            }, ["brokenPlate"] = _ =>
            {
                var k = new PartKit();
                var white = Paint(0xf2f0e8, 0.3);
                for (var i = 0; i < 10; i++)
                {
                    double a = i * 2.4;
                    double r = 0.05 + 0.3 * Jitter(i, 6);
                    double cut = 0.5 + Jitter(i, 7) * 0.7;
                    k.Add(white, new CylinderGeometry(0.07 + 0.04 * Jitter(i, 8), 0.05, 0.012, 5, 1, false, a, cut), (Math.Cos(a) * r, 0.014, Math.Sin(a) * r),
                        (0.1 * Jitter(i, 9), a * 2, 0));
                }
                return k.Build("set:brokenPlate");
            }, ["mail"] = _ =>
            {
                var k = new PartKit();
                var COLORS = new List<double> { 0xf2f0e8, 0xf2f0e8, 0xe8dcb8, 0xd0dce8, 0xf2f0e8, 0xe0c8c0 };
                for (var i = 0; i < 14; i++)
                {
                    double x = (Jitter(i, 1) - 0.5) * 0.7;
                    double z = (Jitter(i, 2) - 0.5) * 0.55;
                    k.Box(COLORS[i % 6], (0.23, 0.005, 0.11), (x, 0.01 + i * 0.004, z), (0, Jitter(i, 3) * 3, 0));
                    if (i % 3 == 0)
                        k.Box(0xc02a22, (0.09, 0.0055, 0.02), (x, 0.0125 + i * 0.004, z), (0, Jitter(i, 3) * 3, 0));
                }
                // The local paper, rolled in its bag, twice over.
                k.Tube(0xc8c4b8, (0.035, 0.035, 0.3), (0.28, 0.05, 0.2), (H, 0.5, 0));
                k.Tube(0xc8c4b8, (0.035, 0.035, 0.3), (-0.3, 0.05, -0.1), (H, -0.9, 0));
                return k.Build("set:mail");
            },
            // The bag from a backpack call, set down. `params.look`: 'chicken' shows the grease, 'steaks' the wet patch, 'blue' is the plain blue one.
            ["bagDown"] = p =>
            {
                var k = new PartKit();
                var (hex, dark) = Equals(p["look"], "blue") ? new List<double> { 0x2c4a7a, 0x1a2c4c } : new List<double> { 0xf2f0e8, 0xb8b4a8 };
                k.Box(hex, (0.36, 0.4, 0.2), (0, 0.2, 0));
                k.Tube(hex, (0.18, 0.18, 0.2), (0, 0.38, 0), (H, 0, 0), 12);
                k.Box(dark, (0.28, 0.17, 0.05), (0, 0.12, 0.11));
                k.Box(dark, (0.05, 0.02, 0.24), (-0.24, 0.012, 0.02), (0, 0.4, 0));
                double? stain = Equals(p["look"], "chicken") ? (double?)0xb07a2a : Equals(p["look"], "steaks") ? 0xd8788a : (double?)null;
                if (Js.Truthy(stain))
                    k.Add(Paint(stain.Value, 0.12), new CircleGeometry(0.1, 12), (0.05, 0.3, 0.102), (0, 0, 0));
                return k.Build("set:bagDown");
            },
            // A foil roasting tray, licked clean, and a scrap of fat.
            ["tray"] = _ =>
            {
                var k = new PartKit();
                double foil = 0xd4d8dc;
                k.Box(foil, (0.46, 0.01, 0.3), (0, 0.01, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Box(foil, (0.48, 0.05, 0.012), (0, 0.03, s * 0.155), (s * 0.3, 0, 0));
                    k.Box(foil, (0.012, 0.05, 0.31), (s * 0.235, 0.03, 0), (0, 0, -s * 0.3));
                }
                k.Add(Paint(0x5a2a14, 0.1), new CircleGeometry(0.1, 10), (-0.05, 0.017, 0.02), (-H, 0, 0));
                k.Box(0xe8d8b0, (0.05, 0.014, 0.025), (0.12, 0.022, -0.05), (0, 0.6, 0));
                return k.Build("set:tray");
            },
            // An old brown dog flat out on his side, very full. He breathes. Head toward +x.
            ["oldDog"] = _ =>
            {
                var coat = Paint(0x8a5a34);
                var pale = Paint(0xc8b8a4);
                var nose = Paint(0x1c1816);
                BufferGeometry Ball(double r, double x, double y, double z) => new SphereGeometry(r, 14, 10).Scale(x, y, z);
                var group = new Group();
                var belly = new PartKit().Add(coat, Ball(0.2, 1.35, 0.95, 1.05), (-0.02, 0.17, 0)).Add(pale, Ball(0.16, 1.2, 0.85, 0.7), (0, 0.14, 0.12)).Build("set:oldDog:belly");
                var k = new PartKit();
                k.Add(coat, Ball(0.15, 1.1, 0.9, 1), (0.24, 0.14, -0.02));
                k.Add(coat, Ball(0.11, 1.1, 0.8, 0.95), (0.46, 0.09, 0.02));
                k.Add(pale, Ball(0.062, 1.5, 0.75, 0.85), (0.58, 0.065, 0.04));
                k.Add(nose, Ball(0.022, 1, 1, 1), (0.67, 0.075, 0.045));
                k.Add(coat, Ball(0.06, 0.7, 0.25, 1.4), (0.43, 0.15, 0.1), (0.5, 0, 0));
                k.Add(nose, Ball(0.03, 1, 0.15, 0.3), (0.51, 0.145, 0.07), (0.4, 0, 0));
                var legs = new List<(double, double, double)> { (0.28, 0.05, 0.25), (0.2, 0.12, 0.24), (-0.24, 0.05, 0.26), (-0.16, 0.12, 0.25) };
                legs.ForEach((a_, i) =>
                    {
                        var (x, y, z) = a_;
                        k.Tube(0x8a5a34, (0.035, 0.028, 0.28), (x, y, z), (H - 0.15, 0, i % 2 != 0 ? 0.25 : -0.15));
                        k.Add(pale, Ball(0.04, 1, 0.8, 1.3), (x + (i % 2 != 0 ? 0.03 : -0.02), y - 0.02, z + 0.14));
                });
                k.Tube(0x8a5a34, (0.02, 0.03, 0.32), (-0.38, 0.05, -0.08), (H, 0, 0.9));
                k.Tube(0xb02a22, (0.115, 0.115, 0.03), (0.345, 0.11, 0), (0, 0, H), 14);
                group.Add(belly, k.Build("set:oldDog"));
                return new SetView { group = group, update = (_set, _since, t) => belly.scale.SetScalar(1 + 0.03 * Math.Sin(t * 1.7)) };
            },
            // What they let you carry out on your last day: a stapler, a mug, a plant, a framed picture.
            ["officeBox"] = _ =>
            {
                var k = new PartKit();
                double card = 0xb08a58;
                k.Box(card, (0.44, 0.02, 0.32), (0, 0.012, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    k.Box(card, (0.44, 0.24, 0.015), (0, 0.13, s * 0.155));
                    k.Box(card, (0.015, 0.24, 0.32), (s * 0.215, 0.13, 0));
                }
                k.Tube(0x3a6ea5, (0.042, 0.042, 0.1), (-0.13, 0.25, 0.06));
                k.Box(0x2c2620, (0.17, 0.04, 0.045), (0.08, 0.255, 0.09), (0.1, 0.3, 0.12));
                k.Box(0x2c2620, (0.2, 0.25, 0.02), (0.06, 0.25, -0.08), (-0.25, 0, 0));
                k.Box(0xd8e0e4, (0.16, 0.2, 0.021), (0.06, 0.252, -0.078), (-0.25, 0, 0));
                k.Tube(0xb0603a, (0.05, 0.04, 0.08), (-0.13, 0.24, -0.08));
                for (var i = 0; i < 5; i++)
                    k.Tube(0x4a8a3a, (0.003, 0.016, 0.16), (-0.13, 0.35, -0.08), (0.5, i * 1.26, 0), 5);
                return k.Build("set:officeBox");
            },
            // A heap of everybody's coats.
            ["coatPile"] = _ =>
            {
                var k = new PartKit();
                var COLORS = new List<double> { 0x2c3442, 0x6a3a2a, 0x3a5a3a, 0xc0b49a, 0x7a2a3a, 0xd0a030 };
                for (var i = 0; i < 26; i++)
                {
                    double a = i * 2.4;
                    double h = (double)i / 26;
                    double r = (1 - h) * (0.25 + 0.4 * Jitter(i, 1));
                    k.Add(Paint(COLORS[i % 6]), new SphereGeometry(0.26, 9, 6).Scale(1.15, 0.3, 0.8), (Math.Cos(a) * r, 0.08 + h * 0.42, Math.Sin(a) * r * 0.8),
                        (0.25 * (Jitter(i, 2) - 0.5), a, 0.25 * (Jitter(i, 3) - 0.5)));
                }
                return k.Build("set:coatPile");
            },
            // A party speaker. The music itself is played by `audio/pieceMusic.ts`; the cones move while it is on.
            ["speaker"] = _ =>
            {
                var k = new PartKit();
                k.Box(0x1c1c22, (0.42, 0.95, 0.38), (0, 0.475, 0));
                k.Box(0x34343c, (0.38, 0.9, 0.02), (0, 0.475, 0.19));
                var group = k.Build("set:speaker");
                var c = new PartKit();
                c.Tube(0x6a6a74, (0.15, 0.11, 0.05), (0, 0.3, 0.21), (H, 0, 0), 16);
                c.Tube(0x6a6a74, (0.09, 0.06, 0.05), (0, 0.7, 0.21), (H, 0, 0), 14);
                var cones = c.Build("set:speaker:cones");
                group.Add(cones);
                return new SetView { group = group, update = (set, _since, t) =>
                    {
                        cones.position.z = set == "off" ? 0 : 0.018 * Math.Max(0, Math.Sin(t * 13));
                    } };
            },
            // Light showing under a shut door.
            ["doorLight"] = _ =>
            {
                var k = new PartKit();
                k.Add(Shine(0xffd9a0, 1.3), new BoxGeometry(0.8, 0.012, 0.03), (0, 0.008, 0));
                k.Add(Shine(0x6a5030, 0.6), new BoxGeometry(0.78, 0.004, 0.2), (0, 0.004, 0.11));
                return k.Build("set:doorLight", false);
            },
            // A plastic milk crate, upside down: a seat (h 0.3).
            ["crate"] = _ =>
            {
                var k = new PartKit();
                double blue = 0x2f5aa0;
                k.Box(blue, (0.36, 0.02, 0.36), (0, 0.3, 0));
                foreach (var s in new List<double> { -1, 1 })
                {
                    foreach (var y in new List<double> { 0.03, 0.15, 0.27 })
                    {
                        k.Box(blue, (0.36, 0.045, 0.016), (0, y, s * 0.172));
                        k.Box(blue, (0.016, 0.045, 0.36), (s * 0.172, y, 0));
                    }
                }
                foreach (var x in new List<double> { -1, 1 })
                {
                    foreach (var z in new List<double> { -1, 1 })
                        k.Box(blue, (0.03, 0.3, 0.03), (x * 0.165, 0.15, z * 0.165));
                }
                return k.Build("set:crate");
            },
            // A parked car. `params`: `color`, `plate`, `type`, and `open` for a driver's door standing open
            // with the inside light on. Set to `flash` it blinks its lights twice (unlocked by a key fob), set
            // to `shut` the door closes. The sounds are in `audio/pieceSounds.ts`. Give it a `solid`.
            ["parkedCar"] = p =>
            {
                var group = new Group();
                group.name = "set:parkedCar";
                var view = Loose.car(new CarParams { color = Js.Number(p["color"] ?? 0x3a5f8a), plate = Js.Str(p["plate"] ?? "KPL-4410"),
                    door = Js.Truthy(p["open"]), type = Js.Truthy(p["type"]) ? p["type"] as string : null }, group);
                var inside = new PartKit().Add(Shine(0xffe2a8, 2.2), new BoxGeometry(0.2, 0.02, 0.12), (0, 1.36, -0.1)).Build("set:parkedCar:light", false);
                inside.visible = Js.Truthy(p["open"]);
                group.Add(inside);
                double OPEN = -1.05;
                if (view.door != null)
                    view.door.rotation.y = OPEN;
                var head = view.lamps.head;
                var tail = view.lamps.tail;
                return new SetView { group = group, update = (set, since, _) =>
                    {
                        var shut = set == "shut";
                        if (view.door != null)
                            view.door.rotation.y = shut ? OPEN * Math.Max(0, 1 - since / 0.7) : OPEN;
                        inside.visible = Js.Truthy(p["open"]) && !(shut && since > 1.4);
                        var lit = set == "flash" && since < 0.8 && since % 0.4 < 0.22;
                        head.emissiveIntensity = lit ? 7 : 0;
                        tail.emissiveIntensity = lit ? 3.5 : 0.3;
                    } };
            } }
        .Merge(TICKET_PIECES)
        .Merge(YARD_PIECES)
        .Merge(RACCOON_PIECES)
        .Merge(HILL_PIECES)
        .Merge(Still(THIRD_TIME_PIECES))
        .Merge(CRASH_PIECES)
        .Merge(FUEL_PIECES)
        .Merge(PLAZA_PIECES)
        .Merge(FIRE_PIECES)
        .Merge(PUMP_PIECES)
        .Merge(HOME_PIECES)
        .Merge(BROTHER_PIECES)
        .Merge(ROBBERY_PIECES)
        .Merge(DONUT_PIECES)
        .Merge(Still(DIAPER_PIECES))
        .Merge(Still(SLUMP_PIECES))
        .Merge(Moving(RAIL_PIECES))
        .Merge(ANCHOR_PIECES)
        .Merge(BANK_PIECES)
        .Merge(BANK_ROOM)
        .Merge(Still(COURT_PIECES))
        .Merge(Still(JAIL_PIECES))
        .Merge(Still(STATION_PIECES))
        .Merge(QUIK_FUEL_PIECES)
        .Merge(POND_PIECES)
        .Merge(ODDBALL_PIECES)
        .Merge(DATA_CENTER_PIECES);
        /// Every name a piece's `kind` may use.
        /// Pieces that need no word on how they should look, and those that do but take no numbers.
        static Table<Func<Table<object>, SetView>> Still(Table<Func<Group>> all) { var t = new Table<Func<Table<object>, SetView>>(); foreach (var (k, make) in all) t[k] = _ => make(); return t; }
        static Table<Func<Table<object>, SetView>> Moving(Table<Func<SetView>> all) { var t = new Table<Func<Table<object>, SetView>>(); foreach (var (k, make) in all) t[k] = _ => make(); return t; }
        public static readonly List<string> SET_KINDS = Js.From(Js.Keys(PIECES));
        public static SetView BuildSet(string kind, Table<object> @params = null)
        {
            @params ??= new Table<object>();
            var made = PIECES[kind]?.Invoke(@params);
            return made;
        }
    }
}
