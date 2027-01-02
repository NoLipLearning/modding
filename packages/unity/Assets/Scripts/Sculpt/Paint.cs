using System;
using System.Collections.Generic;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// The picture a person's clothes are painted from, looked at pixel by pixel (paint.ts).
    public static class ClothPainter
    {
        public const int Width = 352, Height = 460;
        /// Parts from here on are unrolled; the ones before are seen from the front and from behind.
        const int CylFrom = 2;
        /// Set on a pixel where one piece of clothing meets another: drawn darker, like an inked line.
        const int Edge = 128;
        /// After the pixels: five bytes for each one an edge of print runs through.
        const int Soft = 5;

        readonly struct Tile
        {
            public readonly int x, y, w, h;
            public Tile(int x, int y, int w, int h) => (this.x, this.y, this.w, this.h) = (x, y, w, h);
        }
        static readonly Tile[] tiles = { new(0, 0, 176, 232), new(0, 232, 176, 96), new(0, 328, 88, 132), new(88, 328, 88, 132), new(176, 328, 88, 132), new(264, 328, 88, 132) };
        static Tile Of(int part) => tiles[part < CylFrom ? part : CylFrom + ((part - CylFrom) >> 1)];

        static readonly bool[] printed = Carver.Slots(Slot.Wear, Slot.WearLight, Slot.WearDark, Slot.WearAccent);
        /// What counts as one piece, so that a stitch or a hem gets no line of its own.
        static int Layer(int s) => s == Slot.TopRing || s == Slot.TopStitch ? Slot.Top : s == Slot.BottomSeam || s == Slot.BottomHem || s == Slot.Stitch ? Slot.Bottom : s;

        /// Where a spot of the picture is, and which way in from there.
        readonly struct Place
        {
            public readonly double x, y, dx, dz;
            public Place(Segment seg, Tile t, double i, double j)
            {
                var box = seg.box;
                y = box[2] + j / t.h * (box[3] - box[2]);
                if (seg.painted < CylFrom)
                {
                    x = box[0] + i % t.w / t.w * (box[1] - box[0]);
                    dx = 0;
                    dz = i < t.w ? 1 : -1;
                    return;
                }
                double a = (i / t.w - 0.5) * Math.PI * 2;
                x = 0;
                dx = Math.Sin(a) * seg.side;
                dz = Math.Cos(a);
            }
        }

        /// The slot of every pixel of a part, or null for a part with no clothes on it. `low`: for slow machines. `wide`: on several threads.
        public static byte[] Bake(Segment seg, Variant v, Grid g, bool low, bool wide)
        {
            if (seg.painted < 0) return null;
            var t = Of(seg.painted);
            bool flat = seg.painted < CylFrom;
            int w = flat ? t.w * 2 : t.w, step = low ? 2 : 1;
            var slots = new byte[w * t.h];
            Array.Fill(slots, (byte)255);
            double reach = flat ? 0.3 : 0.125;
            var deep = !low && (v.wear == Outfit.medic || v.wear == Outfit.judge) ? new float[w * t.h] : null;
            Shapes.Share(t.h, 8, wide, (from, to) =>
            {
                var body = new Anatomy { fine = true };
                for (int j = from; j < to; j += step)
                {
                    double last = reach;
                    for (int i = 0; i < w; i += step)
                    {
                        var p = new Place(seg, t, i + 0.5, j + 0.5);
                        // In from outside until the skin: from just outside where the spot next to it was, if that is clear of the body.
                        double r = Min(reach, last + 0.02);
                        if (r < reach && g.At(p.x + p.dx * r, p.y, p.dz * r) < 0.004) r = reach;
                        for (int k = 0; k < 40 && r > -0.02; k++)
                        {
                            double d = g.At(p.x + p.dx * r, p.y, p.dz * r);
                            if (d < 0.0008) break;
                            r -= d >= 1 ? 0.02 : Max(0.0015, d * 0.8);
                        }
                        last = r <= -0.02 ? reach : r;
                        if (r <= -0.02 || (!flat && r <= 0.01)) continue;
                        body.Sample(seg, p.x + p.dx * r, p.y, p.dz * r, v);
                        if (deep != null) deep[j * w + i] = (float)r;
                        for (int b = 0; b < step; b++)
                            for (int a = 0; a < step; a++)
                                if (j + b < t.h && i + a < w) slots[(j + b) * w + i + a] = (byte)body.slot;
                    }
                }
            });
            var soft = deep == null ? null : Print(seg, v, t, w, slots, deep);

            // Past the outline the nearest colour goes on, so none of the empty picture shows at an edge.
            int half = flat ? t.w : w;
            for (int row = 0; row < slots.Length; row += half)
            {
                int first = row, last = row + half - 1;
                while (first <= last && slots[first] == 255) first++;
                if (first > last) continue;
                while (slots[last] == 255) last--;
                for (int i = row; i < first; i++) slots[i] = slots[first];
                for (int i = last + 1; i < row + half; i++) slots[i] = slots[last];
                for (int i = first; i < last; i++) if (slots[i] == 255) slots[i] = (byte)(slots[i - 1] & 127);
            }
            for (int j = 1; j < t.h; j++) if (slots[j * w] == 255) Array.Copy(slots, (j - 1) * w, slots, j * w, w);
            for (int j = t.h - 2; j >= 0; j--) if (slots[j * w] == 255) Array.Copy(slots, (j + 1) * w, slots, j * w, w);
            var plain = (byte[])slots.Clone();
            for (int j = 0; j < t.h; j++)
                for (int i = 0; i < w; i++)
                {
                    int at = j * w + i, me = Layer(plain[at]);
                    int right = i + 1 < w && (i + 1) % half != 0 ? Layer(plain[at + 1]) : me;
                    int up = j + 1 < t.h ? Layer(plain[at + w]) : me;
                    if (right != me || up != me) slots[at] |= Edge;
                }
            if (soft == null || soft.Count == 0) return slots;
            // Print has no inked line round it.
            for (int k = 0; k < soft.Count; k += Soft) slots[soft[k] + (soft[k + 1] << 8) + (soft[k + 2] << 16)] &= 127;
            var all = new byte[slots.Length + soft.Count];
            slots.CopyTo(all, 0);
            soft.CopyTo(all, slots.Length);
            return all;
        }

        /// What is sewn and printed on a uniform has edges finer than a pixel: a pixel one runs through is looked at in sixteen places.
        static List<byte> Print(Segment seg, Variant v, Tile t, int w, byte[] slots, float[] deep)
        {
            var body = new Anatomy { fine = true };
            var soft = new List<byte>();
            var kinds = new int[16];
            var counts = new int[16];
            for (int j = 1; j < t.h - 1; j++)
                for (int i = 1; i < w - 1; i++)
                {
                    int at = j * w + i, me = slots[at];
                    if (deep[at] == 0) continue;
                    bool Other(int s) => s != me && s != 255 && (printed[s] || printed[me]);
                    if (!Other(slots[at - 1]) && !Other(slots[at + 1]) && !Other(slots[at - w]) && !Other(slots[at + w])) continue;
                    int n = 0;
                    for (int k = 0; k < 16; k++)
                    {
                        var p = new Place(seg, t, i + ((k & 3) + 0.5) / 4, j + ((k >> 2) + 0.5) / 4);
                        body.Sample(seg, p.x + p.dx * deep[at], p.y, p.dz * deep[at], v);
                        int q = 0;
                        while (q < n && kinds[q] != body.slot) q++;
                        if (q == n) (kinds[n], counts[n++]) = (body.slot, 0);
                        counts[q]++;
                    }
                    int most = 0, next = -1;
                    for (int q = 1; q < n; q++) if (counts[q] > counts[most]) most = q;
                    for (int q = 0; q < n; q++) if (q != most && (next < 0 || counts[q] > counts[next])) next = q;
                    slots[at] = (byte)kinds[most];
                    soft.Add((byte)at);
                    soft.Add((byte)(at >> 8));
                    soft.Add((byte)(at >> 16));
                    soft.Add((byte)kinds[next < 0 ? most : next]);
                    soft.Add(next < 0 ? (byte)0 : (byte)(255 * counts[next] / (counts[most] + counts[next])));
                }
            return soft;
        }

        [ThreadStatic] static byte[] painting;
        /// Puts one part's colours in a person's picture (four bytes a pixel): hands on each row of it and where it goes.
        public static void Colour(Segment seg, byte[] slots, byte[] colours, Action<byte[], int, int> row)
        {
            var t = Of(seg.painted);
            int w = seg.painted < CylFrom ? t.w * 2 : t.w, size = w * t.h;
            // Every row is copied out of it before this is done.
            if (painting == null || painting.Length < size * 4) painting = new byte[size * 4];
            var pixels = painting;
            for (int i = 0, to = 0; i < size; i++, to += 4)
            {
                int from = slots[i] * 4;
                pixels[to] = colours[from];
                pixels[to + 1] = colours[from + 1];
                pixels[to + 2] = colours[from + 2];
                pixels[to + 3] = colours[from + 3];
            }
            for (int k = size; k < slots.Length; k += Soft)
            {
                int to = (slots[k] + (slots[k + 1] << 8) + (slots[k + 2] << 16)) * 4;
                double much = slots[k + 4] / 255.0;
                for (int b = 0; b < 3; b++) pixels[to + b] = ToByte(pixels[to + b] + (colours[slots[k + 3] * 4 + b] - pixels[to + b]) * much);
            }
            for (int j = 0; j < t.h; j++) row(pixels, j * w * 4, ((t.y + j) * Width + t.x) * 4);
        }
        public static int RowOf(Segment seg) => (seg.painted < CylFrom ? 2 : 1) * Of(seg.painted).w * 4;

        /// The four bytes of each slot's colour, as the screen has them.
        public static byte[] Colours(float[] palette)
        {
            var all = new byte[256 * 4];
            for (int s = 0; s < 256; s++)
            {
                int p = (s & 127) * 3;
                double dark = (s & Edge) != 0 ? 0.5 : 1;
                for (int k = 0; k < 3; k++) all[s * 4 + k] = ToByte(Palette.ToScreen((p + k < palette.Length ? palette[p + k] : 0) * dark) * 255);
                all[s * 4 + 3] = 255;
            }
            return all;
        }
    }
}
