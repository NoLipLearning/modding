using System;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// The parts of a body (`SEGMENTS` in anatomy.ts), in the same order.
    public sealed class Segment
    {
        public enum Kind { Hips, Spine, Neck, Shoulder, Elbow, Hand, Thigh, Knee }
        public readonly string name;
        public readonly Kind kind;
        /// 1 on the left (+x) and in the middle, -1 on the right.
        public readonly int side;
        /// minX, maxX, minY, maxY, minZ, maxZ round the pivot.
        public readonly double[] box;
        /// Its place in the clothes' picture (`PARTS` in paint.ts), or -1.
        public readonly int painted;
        public static readonly double[] BigBox = { -0.27, 0.27, -0.11, 0.54, -0.26, 0.35 };

        Segment(string name, Kind kind, int side, int painted, params double[] box) =>
            (this.name, this.kind, this.side, this.painted, this.box) = (name, kind, side, painted, box);

        public static readonly Segment[] All =
        {
            new("hips", Kind.Hips, 1, 1, -0.27, 0.27, -0.18, 0.12, -0.16, 0.2),
            new("spine", Kind.Spine, 1, 0, -0.3, 0.3, -0.12, 0.64, -0.22, 0.28),
            new("neck", Kind.Neck, 1, -1, -0.18, 0.18, -0.11, 0.45, -0.22, 0.25),
            new("shoulderL", Kind.Shoulder, 1, 2, -0.11, 0.11, -0.34, 0.11, -0.11, 0.11),
            new("shoulderR", Kind.Shoulder, -1, 3, -0.11, 0.11, -0.34, 0.11, -0.11, 0.11),
            new("elbowL", Kind.Elbow, 1, 4, -0.1, 0.1, -0.33, 0.1, -0.1, 0.1),
            new("elbowR", Kind.Elbow, -1, 5, -0.1, 0.1, -0.33, 0.1, -0.1, 0.1),
            new("handL", Kind.Hand, 1, -1, -0.09, 0.09, -0.26, 0.06, -0.1, 0.15),
            new("handR", Kind.Hand, -1, -1, -0.09, 0.09, -0.26, 0.06, -0.1, 0.15),
            new("hipL", Kind.Thigh, 1, 6, -0.12, 0.12, -0.5, 0.12, -0.12, 0.12),
            new("hipR", Kind.Thigh, -1, 7, -0.12, 0.12, -0.5, 0.12, -0.12, 0.12),
            new("kneeL", Kind.Knee, 1, 8, -0.1, 0.1, -0.53, 0.09, -0.13, 0.24),
            new("kneeR", Kind.Knee, -1, 9, -0.1, 0.1, -0.53, 0.09, -0.13, 0.24),
        };
        public static Segment Named(string name)
        {
            foreach (var s in All) if (s.name == name) return s;
            throw new ArgumentException("no part of a body: " + name);
        }

        /// What of somebody changes this part's shape: the browser's `variantKey`, and a "v" for an officer's thicker arms.
        public string VariantKey(Variant v)
        {
            string If(bool on, string s) => on ? s : "";
            string neckline = v.neckline == Neckline.none ? "" : v.neckline.ToString();
            string arm = v.bare ? "bare" : v.wear == Outfit.judge ? "judge" : v.longSleeves ? v.vest ? "lsv" : "ls"
                : v.neckline == Neckline.tank || v.neckline == Neckline.off ? neckline : "";
            switch (kind)
            {
                case Kind.Hips:
                    return v.belly + If(v.fem, "f") + If(v.old, "o") + If(v.wear == Outfit.western, "w") + If(v.loose, "l") + If(v.vest, "v") + If(v.bare, "bare");
                case Kind.Spine:
                    return If(v.vest, "v") + v.belly + If(v.fem, "f" + (v.bust < 0 ? 1 : v.bust)) + If(v.old, "o") + If(v.loose, "l") +
                        (v.vest ? 0 : v.shirt) + neckline + v.wearName + If(v.bare, "bare");
                case Kind.Neck:
                    return v.hairName + (v.under == Cover.none ? "" : v.under.ToString()) + (v.beard ? "b" : v.stache ? "s" : "") + If(v.fem, "f") +
                        If(v.old, "o") + (v.big == BigKind.none ? "" : v.big.ToString());
                case Kind.Shoulder: return arm;
                case Kind.Elbow: return arm + If(v.wear == Outfit.turnout, "t");
                case Kind.Hand: return If(v.fem, "f");
                case Kind.Thigh: return v.bare ? "bare" : v.noTrousers ? "none" : "";
                default: return v.Foot(side) + If(v.wear == Outfit.turnout, "t") + (v.bare ? "|cut" : v.noTrousers ? "|none" : "");
            }
        }
        public string Key(Variant v, bool low) => $"{name}|{VariantKey(v)}|{(low ? "low" : "high")}";
        /// The key of its picture. A right limb wears the mirror image of the left one.
        public string TileKey(Variant v, bool low) =>
            $"{(name.EndsWith("R") ? name.Substring(0, name.Length - 1) + "L" : name)}|{VariantKey(v)}|{v.wearName}{(v.vest ? "v" : "")}|{(low ? "low" : "high")}";

        /// The pale bone, well inside the flesh, that can never be dug away.
        public double Bone(double x, double y, double z)
        {
            x *= side;
            switch (kind)
            {
                case Kind.Neck:
                    return Min(Ell(x, y, z, 0, 1.82 + 0.013 - 1.65, 0.005, 0.078 * 1.22, 0.09 * 1.22, 0.084 * 1.22),
                        Cone(x, y, z, 0, -0.07, -0.012, 0, 1.82 + 0.013 - 1.65, -0.008, 0.022, 0.022));
                case Kind.Spine: return Min(Ell(x, y, z, 0, 0.36, 0, 0.13, 0.13, 0.062), Cone(x, y, z, 0, 0, -0.03, 0, 0.56, -0.03, 0.028, 0.026));
                case Kind.Hips: return Ell(x, y, z, 0, 0.03, 0, 0.105, 0.03, 0.04);
                case Kind.Shoulder: return Cone(x, y, z, 0, 0, 0, 0, -0.3, 0, 0.024, 0.02);
                case Kind.Elbow: return Cone(x, y, z, 0, 0, 0, 0, -0.29, 0.01, 0.02, 0.016);
                case Kind.Hand: return Cone(x, y, z, 0, -0.035, 0.008, 0, -0.14, 0.02, 0.015, 0.013);
                case Kind.Thigh: return Cone(x, y, z, 0, 0, 0, 0, -0.45, 0.012, 0.03, 0.026);
                default:
                    return Min(Cone(x, y, z, 0, 0, 0, 0, -0.44, -0.008, 0.026, 0.022), Cone(x, y, z, 0, -0.455, -0.01, 0, -0.455, 0.15, 0.02, 0.018));
            }
        }
    }

    public sealed partial class Anatomy
    {
        /// How far a spot (round the part's pivot) is from the part.
        public double Sample(Segment s, double x, double y, double z, Variant v)
        {
            x *= s.side;
            switch (s.kind)
            {
                case Segment.Kind.Hips: return Hips(x, y + 0.97, z, v);
                case Segment.Kind.Spine: return Spine(x, y + 1.05, z, v);
                case Segment.Kind.Neck: return v.big != BigKind.none ? BigHead(x, y, z, v) : Head(x, y + 1.65, z, v);
                case Segment.Kind.Shoulder: return Shoulder(x, y, z, v);
                case Segment.Kind.Elbow: return Elbow(x, y, z, v);
                case Segment.Kind.Hand: return v.fem ? Hand(x / 0.86, y / 0.86, z / 0.86) * 0.86 : Hand(x, y, z);
                case Segment.Kind.Thigh: return Thigh(x, y, z, v);
                default: return Knee(x, y, z, v, s.side);
            }
        }
    }
}
