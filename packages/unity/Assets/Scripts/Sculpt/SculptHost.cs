using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using Microsoft.ClearScript.JavaScript;
using PaidLeave.Sculpting;

namespace PaidLeave
{
    /// Makes the browser game's people in C#: their shapes, clothes and wounds (`hosts.sculpt`; render/sculpt/host.ts asks). Whole parts at a
    /// time: a call answers in words, and the lists of numbers the words name are then fetched in one go with `Size` and `Fill`.
    /// Without it, or with --old-sculpt, TypeScript makes them as in a browser.
    public sealed class SculptHost
    {
        readonly Sculpting.Shapes shapes = new();
        readonly Dictionary<string, Variant> variants = new();
        string lastLook;
        Look look;
        byte[] bytes = Array.Empty<byte>();

        /// `side`: whoever does the browser's worker files. The bodies of people who may turn up are made here instead, on a thread of their own.
        public SculptHost(Side side) => side?.Own.Add("shapes", (job, wanted, give) => Ahead.Make(shapes, job, wanted, give));

        /// Which blood and holes are on show (goreStyle.ts).
        public void Blood(string style, string hole, double ring, double stain, bool comic, bool painted) =>
            Gore.Shown = new Gore { style = style, pro = hole == "pro", oldest = hole == "now", ring = ring, stain = stain, comic = comic, painted = painted };

        public int Size => bytes.Length;
        public void Fill(ITypedArray<byte> to)
        {
            to.Write(bytes, 0, (ulong)bytes.Length, 0);
            bytes = Array.Empty<byte>();
        }
        string Answer(Parcel p)
        {
            bytes = p.Bytes();
            return p.Words;
        }

        Variant Who(string variant) => variants.TryGetValue(variant, out var v) ? v : variants[variant] = Variant.Read(variant);
        Look Seen(string json)
        {
            if (json != lastLook) (lastLook, look) = (json, Look.Read(json));
            return look;
        }

        public void Palette(string look, ITypedArray<float> to) => to.Write(Sculpting.Palette.Of(Seen(look)), 0, Slot.Count * 3, 0);

        /// An untouched part.
        public string Part(string name, string variant, string quality) =>
            Answer(new Parcel().Say("{").Part(shapes.Get(Segment.Named(name), Who(variant), quality == "low", true)).Say("}"));

        /// The picture of a part's clothes; "null" for a part without any.
        public string Tile(string name, string variant, string quality)
        {
            var tile = shapes.Tile(Segment.Named(name), Who(variant), quality == "low", true);
            return tile == null ? "null" : Answer(new Parcel().Say("{").List("tile", tile).Say("}"));
        }

        /// What an untouched part wears: its colours, its cloth and its clean edges.
        public string Dress(string name, string variant, string quality, string look, ITypedArray<float> palette, ITypedArray<float> edges, bool bareShins)
        {
            var v = Who(variant);
            var part = shapes.Get(Segment.Named(name), v, quality == "low", true);
            var (colours, other) = (palette.ToArray(), edges.ToArray());
            var p = new Parcel().Say("{").List("color", Sculpting.Dress.Paint(part.mesh.slots, colours));
            if (part.seg.painted >= 0)
            {
                var (cloth, paint) = Sculpting.Dress.Cloth(Seen(look), part.seg, part.mesh.position, part.mesh.slots, null, bareShins);
                p.List("cloth", cloth).List("paint", paint);
            }
            return Answer(p.List("edge", Edges.Of(part.seg, v)?.Attribute(part.mesh.slots, other, null)).Say("}"));
        }

        /// The clothes' picture in somebody's colours. `ready`: the parts to put in it, with a comma between. Thighs and shins have colours of
        /// their own while the pants are down.
        public void Picture(string variant, string quality, string ready, ITypedArray<float> palette, ITypedArray<float> thighs, ITypedArray<float> shins, ITypedArray<byte> to)
        {
            if (ready == "") return;
            var v = Who(variant);
            var all = ClothPainter.Colours(palette.ToArray());
            var (high, low) = (thighs == null ? all : ClothPainter.Colours(thighs.ToArray()), shins == null ? all : ClothPainter.Colours(shins.ToArray()));
            if (to.Length < ClothPainter.Width * ClothPainter.Height * 4) throw new ArgumentException("the picture is too small");
            to.InvokeWithDirectAccess(at =>
            {
                foreach (var name in ready.Split(','))
                {
                    var seg = Segment.Named(name);
                    int row = ClothPainter.RowOf(seg);
                    ClothPainter.Colour(seg, shapes.Tile(seg, v, quality == "low", true), seg.kind == Segment.Kind.Hips || seg.kind == Segment.Kind.Thigh ? high : seg.kind == Segment.Kind.Knee ? low : all,
                        (pixels, from, place) => Marshal.Copy(pixels, from, at + place, row));
                }
            });
        }

        /// A part of one body that is about to get its first hole.
        public Hurt Wound(string name, string variant, string quality)
        {
            var v = Who(variant);
            return new Hurt(this, new Wounded(shapes.Get(Segment.Named(name), v, quality == "low", true), v));
        }

        public sealed class Hurt
        {
            readonly SculptHost host;
            Wounded part;
            byte[] paint;
            internal Hurt(SculptHost host, Wounded part) => (this.host, this.part) = (host, part);

            /// Digs one hole and writes the distances that changed into `d`, the game's own copy (it looks there where a round goes in).
            public void Dig(double x, double y, double z, double radius, double seed, double tall, double thin, ITypedArray<float> d)
            {
                var (i0, i1, j0, j1, k0, k1) = part.Dig(x, y, z, radius, seed, tall, thin);
                var g = part.Grid;
                if (i1 < i0) return;
                if (d.Length != (ulong)g.d.Length) throw new ArgumentException("another part's distances");
                d.InvokeWithDirectAccess(at =>
                {
                    for (int j = j0; j <= j1; j++)
                        for (int k = k0; k <= k1; k++)
                        {
                            int n = (j * g.nz + k) * g.nx + i0;
                            Marshal.Copy(g.d, n, at + n * 4, i1 - i0 + 1);
                        }
                });
            }

            /// `what`: 0 makes its surface anew and dresses it; 1 only dresses it; 2 only lets the blood spread.
            /// `soaks`: five numbers for each wound (`Soak`), at `now`. `numbers`: how wide and how high the part is drawn, and which way is down in it.
            /// `flow`: a shader draws the blood, so all it needs is where there is cloth.
            public string Make(int what, string look, ITypedArray<float> palette, ITypedArray<float> edges, bool bareShins, bool flow, ITypedArray<double> soaks, double now, ITypedArray<double> numbers)
            {
                if (what == 0) part.Remake();
                var (mesh, seg) = (part.mesh, part.whole.seg);
                var (colours, n, s) = (palette.ToArray(), numbers.ToArray(), soaks.ToArray());
                var p = new Parcel().Say("{");
                if (what == 0)
                {
                    p.Mesh(mesh);
                    if (seg.kind == Segment.Kind.Knee)
                    {
                        var (bones, weights) = Sculpting.Shapes.Ankle(mesh.position, seg.side, n[1], n[0]);
                        p.List("bones", bones).List("weights", weights);
                    }
                    if (flow) p.List("mask", Sculpting.Dress.Mask(mesh.slots));
                }
                if (what < 2 && seg.painted >= 0)
                {
                    byte[] cloth;
                    (cloth, paint) = Sculpting.Dress.Cloth(host.Seen(look), seg, mesh.position, mesh.slots, part.whole.grid, bareShins);
                    p.List("cloth", cloth);
                }
                var color = Sculpting.Dress.Paint(mesh.slots, colours);
                byte[] wet = null;
                if (!flow && s.Length > 0)
                {
                    var wounds = new Soak[s.Length / 5];
                    for (int i = 0; i < wounds.Length; i++) wounds[i] = new Soak { x = s[i * 5], y = s[i * 5 + 1], z = s[i * 5 + 2], t0 = s[i * 5 + 3], size = s[i * 5 + 4] };
                    wet = paint ?? new byte[mesh.Corners * 4];
                    Carver.Soak(color, mesh.position, mesh.slots, wounds, colours, now, n[2], n[3], n[4], n[1] / n[0], wet);
                }
                p.List("color", color).List("paint", paint);
                return host.Answer(p.List("edge", Edges.Of(seg, part.variant)?.Attribute(mesh.slots, wet == null ? edges.ToArray() : colours, wet)).Say("}"));
            }

            /// It has healed: nobody asks for it any more.
            public void Drop() => part = null;
        }
    }
}
