using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.DyeSmokes;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public static partial class DonutKit
    {
        /// Probable Cause Donuts for a crew: the glass case over the pink ones, with a full bag of powdered sugar on top of it,
        /// the box the clerk put aside, and the birthday boy's hat. Pieces stand on their base at the origin and face +z.
        /// Where a hat's edge sits on a head, how far it drops towards the back, and the middle of its band (`sculpt/hatLine.ts`).
        internal const double EDGE_Y = 0.262, EDGE_Z = 0.13, EDGE_DROP = 0.11, BAND_MID = 0.012;
        /// The block a hat is cut on (`outfitKit.ts`).
        internal static readonly (double w, double d, double z, double top) HAT = (0.116, 0.126, 0.003, 0.352);
        internal static readonly double PINK = 0xf3a6c6;
        internal static readonly double STEEL = 0xb8bec8;
        internal static readonly Color DUST = new Color(0xa9b0bd);
        internal static readonly Color WHITE = new Color(0xffffff);
        internal static MeshBasicMaterial Glass() => new MeshBasicMaterial { color = 0xcfe6ee, transparent = true, opacity = 0.16, depthWrite = false };
        /// A paper bag of it, two pounds, blue band round the middle.
        internal static PartKit SugarBag(PartKit k, bool open)
        {
            k.Box(0xf4f1e8, (0.2, 0.24, 0.13), (0, 0.12, 0));
            k.Box(0x2f5fb0, (0.204, 0.09, 0.134), (0, 0.12, 0));
            k.Box(0xf4f1e8, (0.12, 0.03, 0.137), (0, 0.12, 0));
            if (open)
                k.Tube(0xffffff, (0.062, 0.05, 0.05), (0, 0.255, 0), (0.1, 0, 0.2), 9);
            else
                k.Box(0xe4dfd0, (0.19, 0.05, 0.05), (0, 0.262, 0));
            return k;
        }
        /// The hat, standing on its rim: striped cardboard, a pompom, and the elastic that went.
        internal static PartKit Hat(PartKit k, double y = 0, double z = 0)
        {
            PartKit At(double r1, double r2, double h, double up, double c) => k.Tube(c, (r1, r2, h), (0, y + up, z), (0, 0, 0), 18);
            // Every band ends where the next begins, so the cone is one cone.
            double Wide(double up) => 0.105 * (1 - up / 0.3);
            var bands = new List<double> { 0xff5fa8, 0xffe45c, 0x38b6e0, 0xff5fa8, 0xffe45c };
            bands.ForEach((c, i) => At(Wide((i + 1) * 0.05), Wide(i * 0.05), 0.05, i * 0.05 + 0.025, c));
            k.Add(Paint(0xffffff), new IcosahedronGeometry(0.034, 1), (0, y + 0.262, z));
            return k;
        }
        public static readonly Table<Func<Table<object>, SetView>> DONUT_PIECES = new Table<Func<Table<object>, SetView>> {
            // Set to `open`: the lid comes up all at once, and what stood on it goes over.
            ["pinkCase"] = _ =>
            {
                var (W, T, D) = (0.6, 0.3, 0.42);
                var group = new Group();
                var frame = new PartKit();
                foreach (var x in new List<double> { -W / 2, W / 2 })
                {
                    foreach (var z in new List<double> { -D / 2, D / 2 })
                        frame.Box(STEEL, (0.016, T, 0.016), (x, T / 2, z));
                }
                foreach (var z in new List<double> { -D / 2, D / 2 })
                    frame.Box(STEEL, (W, 0.016, 0.016), (0, 0.008, z));
                foreach (var x in new List<double> { -W / 2, W / 2 })
                    frame.Box(STEEL, (0.016, 0.016, D), (x, 0.008, 0));
                group.Add(frame.Bake("set:pinkCase"));
                var pane = Glass();
                pane.side = Side.Double;
                var panes = new PartKit();
                foreach (var z in new List<double> { -D / 2, D / 2 })
                    panes.Add(pane, new PlaneGeometry(W, T), (0, T / 2, z));
                foreach (var x in new List<double> { -W / 2, W / 2 })
                    panes.Add(pane, new PlaneGeometry(D, T), (x, T / 2, 0), (0, Math.PI / 2, 0));
                group.Add(panes.Build("set:pinkCase:glass", false));
                // The lid turns about its back edge.
                var lid = new PartKit().Box(STEEL, (W + 0.02, 0.018, D + 0.02), (0, 0.009, D / 2)).Box(0x3a3e46, (0.14, 0.02, 0.02), (0, 0.024, D - 0.02)).Bake("set:pinkCase:lid");
                lid.position.Set(0, T, -D / 2);
                var shut = SugarBag(new PartKit(), false).Bake("set:pinkCase:bag");
                shut.position.Set(0.12, T + 0.018, -0.02);
                shut.rotation.y = 0.25;
                var spilt = new Group();
                var burst = SugarBag(new PartKit(), true).Bake("set:pinkCase:burst");
                burst.position.Set(0.34, 0.065, 0.12);
                burst.rotation.Set(Math.PI / 2, 0, 0.5);
                var heap = new PartKit();
                foreach (var (x, z, r) in new List<(double, double, double)> { (0.42, 0.33, 0.13), (0.3, 0.4, 0.08), (0.5, 0.2, 0.09), (0, 0.05, 0.12) })
                    heap.Add(Paint(0xfbfaf5), new SphereGeometry(1, 10, 6).Scale(r, r * 0.24, r * 0.9), (x, r * 0.18, z));
                spilt.Add(burst, heap.Build("set:pinkCase:sugar"));
                var cloud = CreateDyeSmoke(DUST, WHITE);
                group.Add(lid, shut, spilt, cloud.points);
                return new SetView { group = group, update = (set, since, _) =>
                    {
                        var open = set == "open";
                        double k = open ? Math.Min(1, since * 7) : 0;
                        lid.rotation.x = -1.9 * k * (1 + 0.12 * Math.Sin(since * 14) * Math.Exp(-since * 4));
                        shut.visible = !open;
                        spilt.visible = open;
                        cloud.update(open ? since : (double?)null);
                    } };
            },
            // Shut, taped, and a note on it in marker.
            ["debBox"] = _ => new PartKit().Box(PINK, (0.36, 0.09, 0.26), (0, 0.045, 0)).Box(0xe88fb6, (0.366, 0.02, 0.266), (0, 0.09, 0)).Box(0xfff27a, (0.14, 0.004, 0.12), (0.03, 0.102, 0.02), (0, 0.12, 0)).Box(0x1c1e26, (0.08, 0.003, 0.02), (0.03, 0.105, -0.005), (0, 0.12, 0)).Box(0xb02a22, (0.11, 0.003, 0.014), (0.03, 0.105, 0.035), (0, 0.12, 0)).Build("set:debBox"),
            // On its side, where it came off.
            ["partyHat"] = _ =>
            {
                var g = new Group();
                var h = Hat(new PartKit()).Build("set:partyHat");
                h.rotation.z = Math.PI / 2 - 0.34;
                h.position.Set(0.12, 0.1, 0);
                g.Add(h);
                return g;
            } };
        public static readonly DONUTWEARS DONUT_WEARS = new DONUTWEARS { partyHat = new PartyHat { on = "head", make = () => Hat(new PartKit(), EDGE_Y + BAND_MID - EDGE_DROP * EDGE_Z + 0.06, HAT.z).Build("wear:partyHat") } };
    }

    public sealed class PartyHat
    {
        public string on;
        public Func<Group> make;
    }

    public sealed class DONUTWEARS
    {
        public PartyHat partyHat;
    }

    public sealed class DonutKitThing
    {
        public double w;
        public double d;
        public double z;
        public double top;
    }

}
