using System;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// Clean edges between hair and skin, a neckline and skin, a vest and a shirt, a sole and its shoe (edges.ts).
    public sealed class Edges
    {
        readonly bool[] over, skin;
        readonly int plainOver, plainSkin;
        readonly double reach;
        Edges(bool[] over, bool[] skin, int plainOver, int plainSkin, double reach) =>
            (this.over, this.skin, this.plainOver, this.plainSkin, this.reach) = (over, skin, plainOver, plainSkin, reach);

        static readonly Edges
            hair = new(Carver.Slots(Slot.Hair, Slot.HairDim, Slot.Hat), Carver.Slots(Slot.Skin, Slot.Brow, Slot.Pupil, Slot.Mouth), Slot.Hair, Slot.Skin, 2.5),
            collar = new(Carver.Slots(Slot.TopDark), Carver.Slots(Slot.Skin), Slot.TopDark, Slot.Skin, 1.5),
            vest = new(Carver.Slots(Slot.Wear), Carver.Slots(Slot.Top, Slot.TopRing, Slot.TopDark), Slot.Wear, Slot.Top, 1.5),
            shoe = new(Carver.Slots(Slot.Sole, Slot.Lace, Slot.Skin), Carver.Slots(Slot.Shoe), Slot.Sole, Slot.Shoe, 1);

        public static Edges Of(Segment seg, Variant v)
        {
            if (seg.kind == Segment.Kind.Neck) return hair;
            if (v.bare) return null;
            if (seg.kind == Segment.Kind.Spine)
                return v.neckline != Neckline.none ? collar
                    : !v.vest && (v.wear == Outfit.hivis || v.wear == Outfit.bartender || v.wear == Outfit.biker) ? vest : null;
            if (seg.kind != Segment.Kind.Knee) return null;
            var foot = v.Foot(seg.side);
            return foot == Footwear.sneaker || foot == Footwear.boot || foot == Footwear.dress || foot == Footwear.flat || foot == Footwear.slipper ? shoe : null;
        }

        /// Sets how much of each there is at every corner by the edge.
        public static void Set(Mesh mesh, Segment seg, Variant v, double cell)
        {
            var e = Of(seg, v);
            if (e == null) return;
            var (p, slots) = (mesh.position, mesh.slots);
            var body = new Anatomy();
            for (int i = 0; i < p.Length; i += 3)
            {
                int a = (int)slots[i], b = (int)slots[i + 1];
                if (!(e.over[a] || e.skin[a]) || !(e.over[b] || e.skin[b])) continue;
                body.Sample(seg, p[i], p[i + 1], p[i + 2], v);
                double much = Clamp01(0.5 - (body.over - body.skin) / (2 * e.reach * cell));
                int top = e.over[a] ? a : e.over[b] ? b : e == shoe ? body.near : e.plainOver;
                int under = e.skin[a] ? a : e.skin[b] ? b : e.plainSkin;
                if (much == 0 && a == under && e.skin[b]) continue;
                // The one there is most of comes first: the drawn face goes on every corner that is skin first.
                (slots[i], slots[i + 1], slots[i + 2]) = much > 0.5 ? (top, under, (float)(1 - much)) : (under, top, (float)much);
            }
        }

        /// The colour of what is over minus that of what is under, and how much of it a corner is. No edge shows through blood (`wet`).
        public float[] Attribute(float[] slots, float[] palette, byte[] wet)
        {
            var to = new float[slots.Length / 3 * 4];
            for (int i = 0, n = 0; i < slots.Length; i += 3, n += 4)
            {
                int a = (int)slots[i], b = (int)slots[i + 1];
                bool first = over[a];
                bool on = (first && skin[b]) || (skin[a] && over[b]);
                double show = on ? 1 - (wet != null ? wet[n + 3] / 255.0 : 0) : 0;
                if (show != 0)
                {
                    // The face drawn on a head is over its skin; everywhere else the other colour is the one that is there.
                    int top = (first ? a : b) * 3, under = (this == hair ? Slot.Skin : first ? b : a) * 3;
                    for (int k = 0; k < 3; k++) to[n + k] = (float)(show * ((double)palette[top + k] - palette[under + k]));
                }
                to[n + 3] = first ? (float)(1 - (double)slots[i + 2]) : slots[i + 2];
            }
            return to;
        }
    }

    /// What each corner of a part wears: its colour and its cloth (`paint` in body.ts, `dress` in fabric.ts, `fabricMask` in clothDetail.ts).
    public static class Dress
    {
        public static float[] Paint(float[] slots, float[] palette)
        {
            var color = new float[slots.Length];
            for (int i = 0; i < slots.Length; i += 3)
            {
                int a = (int)slots[i] * 3, b = (int)slots[i + 1] * 3;
                double w = slots[i + 2];
                for (int k = 0; k < 3; k++) color[i + k] = (float)(palette[a + k] + ((double)palette[b + k] - palette[a + k]) * w);
            }
            return color;
        }

        /// Cotton, denim, wool, and how it shines: 0 to 1 each.
        static readonly float[] none = { 0, 0, 0, 0 }, cotton = { 1, 0, 0, 0 }, twill = { 0.5f, 0.45f, 0, 0 }, denim = { 0, 1, 0, 0 }, wool = { 0, 0, 1, 0 },
            leather = { 0.35f, 0, 0, 1 }, nylon = { 0.5f, 0, 0, 0.55f }, tape = { 0, 0, 0, 0.8f };
        static float[] Fabric(Look c, int slot)
        {
            var o = c.vest ? Outfit.none : c.outfit;
            switch (slot)
            {
                case Slot.Top:
                case Slot.TopDark:
                case Slot.TopRing:
                case Slot.TopStitch:
                    if (c.bare) return none;
                    if (o == Outfit.hoodie || o == Outfit.sweatshirt || o == Outfit.robe || o == Outfit.cardigan) return wool;
                    return o == Outfit.turnout || o == Outfit.workwear || o == Outfit.medic || c.vest ? twill : cotton;
                case Slot.Bottom:
                case Slot.BottomSeam:
                case Slot.BottomHem:
                case Slot.Stitch:
                    if (c.bare) return none;
                    return c.Jeans ? denim : o == Outfit.jogger || o == Outfit.robe ? cotton : twill;
                case Slot.Wear:
                case Slot.WearDark:
                    if (c.bare) return none;
                    return o == Outfit.biker ? leather : o == Outfit.quilted ? nylon : o == Outfit.hivis || o == Outfit.turnout ? tape : cotton;
                case Slot.WearLight:
                case Slot.WearAccent: return o == Outfit.hivis || o == Outfit.turnout ? tape : cotton;
                case Slot.Vest: return nylon;
                case Slot.Belt: return leather;
                default: return none;
            }
        }

        static readonly bool[] pictured = Carver.Slots(Slot.Top, Slot.TopDark, Slot.TopRing, Slot.Bottom, Slot.BottomSeam, Slot.BottomHem, Slot.Belt,
            Slot.Buckle, Slot.Vest, Slot.Wear, Slot.WearDark, Slot.WearLight, Slot.WearAccent, Slot.Skin);
        static readonly bool[] shoes = Carver.Slots(Slot.Shoe, Slot.Sole, Slot.Lace);
        static readonly bool[] fabric = Carver.Slots(Slot.Top, Slot.TopDark, Slot.TopRing, Slot.Bottom, Slot.BottomHem, Slot.BottomSeam, Slot.Vest,
            Slot.Wear, Slot.WearDark, Slot.WearLight, Slot.WearAccent, Slot.Rim, Slot.RimDark);

        /// `cloth`: the four fabrics. `paint`: which picture, how much of it shows, how ribbed, and how bloody (`Carver.Soak`). `whole`: the part
        /// before any hole, for one that has some: where a wound has changed the surface the picture is off. `bareShins`: pants round the ankles.
        public static (byte[] cloth, byte[] paint) Cloth(Look c, Segment seg, float[] position, float[] slots, Grid whole, bool bareShins)
        {
            int n = slots.Length / 3;
            var (cloth, paint) = (new byte[n * 4], new byte[n * 4]);
            bool shin = seg.kind == Segment.Kind.Knee;
            var kinds = new float[Slot.Count][];
            var shown = new bool[Slot.Count];
            for (int q = 0; q < Slot.Count; q++)
            {
                kinds[q] = bareShins && q != Slot.BottomHem ? none : Fabric(c, q);
                shown[q] = pictured[q] && !(shin && (q == Slot.Skin || bareShins));
            }
            // Knitted bands that stretch: the cuffs, neck and hem of these.
            bool ribbed = !c.vest && (c.outfit == Outfit.hoodie || c.outfit == Outfit.sweatshirt || c.outfit == Outfit.cardigan);
            for (int i = 0; i < n; i++)
            {
                int a = (int)slots[i * 3], b = (int)slots[i * 3 + 1];
                double w = slots[i * 3 + 2];
                float[] ka = kinds[a], kb = kinds[b];
                for (int k = 0; k < 4; k++) cloth[i * 4 + k] = ToByte(255 * (ka[k] + ((double)kb[k] - ka[k]) * w));
                bool on = shown[a] && shown[b];
                // The picture has the edge where a trouser leg meets the shoe as well.
                if (shin && (shown[a] || shown[b]) && (shoes[a] || shoes[b])) on = true;
                if (on && whole != null && Abs(whole.At(position[i * 3], position[i * 3 + 1], position[i * 3 + 2])) > whole.cell * 0.3) on = false;
                paint[i * 4] = (byte)seg.painted;
                paint[i * 4 + 1] = on ? (byte)255 : (byte)0;
                if (!ribbed) continue;
                double ra = a == Slot.TopDark ? 255 : 0, rb = b == Slot.TopDark ? 255 : 0;
                paint[i * 4 + 2] = ToByte(ra + (rb - ra) * w);
            }
            return (cloth, paint);
        }

        /// How much of each corner is cloth that blood soaks into.
        public static float[] Mask(float[] slots)
        {
            var mask = new float[slots.Length / 3];
            for (int i = 0; i < mask.Length; i++)
            {
                double a = fabric[(int)slots[i * 3]] ? 1 : 0, b = fabric[(int)slots[i * 3 + 1]] ? 1 : 0;
                mask[i] = (float)(a + (b - a) * slots[i * 3 + 2]);
            }
            return mask;
        }
    }
}
