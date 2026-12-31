using System;
using System.Collections.Generic;
using static PaidLeave.Sculpting.Sums;

namespace PaidLeave.Sculpting
{
    /// Which blood and holes are on show (goreStyle.ts). Said once, when the game starts.
    public sealed class Gore
    {
        public string style = "now";
        /// `pro`: the look the game has. `now`: the oldest one. The others were ideas between the two.
        public bool pro = true, oldest;
        public double ring = 1, stain = 1;
        public bool comic, painted;
        /// Blood that soaks through cloth, thread by thread.
        public bool Soaks => pro && !painted && !comic;
        public static Gore Shown = new();
    }

    /// A wound's place on its part, when it was made, and how big its stain gets.
    public struct Soak
    {
        public double x, y, z, t0, size;
    }

    /// Digs holes and spreads the blood round them (carve.ts).
    public static class Carver
    {
        const double ClothDeep = 0.015, SkinDeep = 0.007;
        static readonly bool[] cloth = Slots(Slot.Top, Slot.TopDark, Slot.TopRing, Slot.Bottom, Slot.BottomSeam, Slot.BottomHem, Slot.Vest,
            Slot.Belt, Slot.Shoe, Slot.Sole, Slot.Lace, Slot.Hat, Slot.Strap, Slot.Slab);
        internal static bool[] Slots(params int[] on)
        {
            var all = new bool[256];
            foreach (int s in on) all[s] = true;
            return all;
        }

        /// Digs a ragged sphere out of `g`. `whole` is the part before any hole; `tall` how much shorter than wide it is drawn; `thin` how
        /// thick its cloth and skin are. Every number comes from `seed`. Says which points may have changed: from and to, each way.
        public static (int i0, int i1, int j0, int j1, int k0, int k1) Dig(Grid g, Grid whole, Segment seg, double cx, double cy, double cz, double radius, double seed, double tall, double thin)
        {
            var gore = Gore.Shown;
            uint r = Hash32(seed, 7);
            double nox = Next(ref r) * 6.28, noy = Next(ref r) * 6.28, noz = Next(ref r) * 6.28;
            double reach = radius * 1.4 + 0.03, cell = g.cell;
            int Lo(double c, double o, double far) => (int)Max(0, Math.Floor((c - far - o) / cell));
            int Hi(double c, double o, int n, double far) => (int)Min(n - 1, Math.Ceiling((c + far - o) / cell));
            double up = reach / tall;
            double sd = Hash32(seed, 11);
            var box = (i0: Lo(cx, g.ox, reach), i1: Hi(cx, g.ox, g.nx, reach), j0: Lo(cy, g.oy, up), j1: Hi(cy, g.oy, g.ny, up), k0: Lo(cz, g.oz, reach), k1: Hi(cz, g.oz, g.nz, reach));
            bool ribs = seg.kind == Segment.Kind.Spine;
            // Past the raggedest hole and its ring, a point outside the body stays as it is: no need for the noise there.
            double clear = Max(0.025, 0.048 * gore.ring);
            for (int j = box.j0; j <= box.j1; j++)
                for (int k = box.k0; k <= box.k1; k++)
                    for (int i = box.i0; i <= box.i1; i++)
                    {
                        int n = (j * g.nz + k) * g.nx + i;
                        double x = g.ox + i * cell, y = g.oy + j * cell, z = g.oz + k * cell;
                        double e = Hypot(x - cx, (y - cy) * tall, z - cz);
                        double d = g.d[n], least = e - radius * 1.381;
                        if (least > clear && -least < d - 0.005) continue;
                        double carve = e - radius * (1 + 0.38 * Vnoise(x + nox, y + noy, z + noz));
                        if (-carve > d - 0.004 && d < 0.02)
                        {
                            double q = Rnd(n * 0.37 + sd * 1e-5);
                            if (gore.painted && gore.pro && e < radius * 0.55) g.slot[n] = Slot.FleshDark;
                            else
                            {
                                double deep = -(double)whole.d[n];
                                int was = whole.slot[n];
                                bool worn = cloth[was];
                                if (seg.Bone(x, y, z) < cell * 0.8)
                                    g.slot[n] = (byte)(!gore.oldest && ribs && Math.Floor((y + 10) / 0.03) % 2 == 1 ? Slot.FleshDark : q < 0.8 ? Slot.Bone : Slot.BoneDark);
                                else if (worn && deep < ClothDeep * thin)
                                    g.slot[n] = (byte)(gore.Soaks ? q < 0.76 ? Slot.FleshDark : q < 0.92 ? Slot.Rim : was : q < 0.3 ? Slot.RimDark : was);
                                else if (deep < (worn ? ClothDeep + SkinDeep : SkinDeep) * thin) g.slot[n] = (byte)(worn ? Slot.Skin : was);
                                else if (!gore.oldest)
                                    g.slot[n] = (byte)(deep > 0.045 ? Slot.FleshDark : deep > 0.03 ? q < 0.55 ? Slot.Flesh : Slot.FleshDark : q < 0.6 ? Slot.FleshB : Slot.Flesh);
                                else g.slot[n] = (byte)(q < 0.55 ? Slot.Flesh : q < 0.85 ? Slot.FleshB : Slot.FleshDark);
                            }
                        }
                        else if (gore.pro)
                        {
                            double wide = gore.ring * Min(1, Max(0.45, radius / 0.03));
                            if (gore.Soaks && cloth[whole.slot[n]] && d < 0)
                            {
                                double edge = carve / (wide * (0.8 + 0.4 * Rnd(n + sd)));
                                if (edge < 0.013) g.slot[n] = Slot.FleshDark;
                                else if (edge < 0.024) g.slot[n] = Slot.Rim;
                            }
                            else if (carve < 0.04 * wide && d < 0)
                                g.slot[n] = (byte)(gore.comic ? carve < 0.03 * wide ? Slot.Flesh : Slot.FleshDark
                                    : carve < 0.016 * wide ? Slot.Flesh : carve < 0.028 * wide ? Slot.Rim : Slot.RimDark);
                        }
                        else if (carve < 0.025 && d < 0) g.slot[n] = (byte)(carve < 0.012 ? Slot.RimDark : Slot.Rim);
                        if (-carve > d) g.d[n] = (float)Min(-carve, seg.Bone(x, y, z));
                    }
            return box;
        }

        const double SoakSeconds = 10, SoakFrom = 0.04, SoakTo = 0.16;

        struct Stain
        {
            public double x, y, z, age, reach, radius, length, seed;
        }

        /// Darkens the clothing round each wound, further out the older it is. `color` is freshly painted; `wet` gets how stained each
        /// corner is in every fourth place. `down`: which way the blood runs, in the part's own space.
        public static void Soak(float[] color, float[] position, float[] slots, IReadOnlyList<Soak> soaks, float[] palette, double now, double downX, double downY, double downZ, double tall, byte[] wet)
        {
            var gore = Gore.Shown;
            double dr = palette[Slot.RimDark * 3], dg = palette[Slot.RimDark * 3 + 1], db = palette[Slot.RimDark * 3 + 2];
            bool through = gore.Soaks;
            var active = new List<Stain>();
            foreach (var s in soaks)
            {
                if (!(s.t0 <= now)) continue;
                double age = Min(1, (now - s.t0) / SoakSeconds), width = gore.pro ? 1.6 * gore.stain : !gore.oldest ? 1.6 : 1;
                active.Add(new Stain
                {
                    x = s.x, y = s.y, z = s.z, age = age,
                    reach = (SoakFrom + (SoakTo - SoakFrom) * age) * width * s.size,
                    radius = (0.072 + 0.077 * Math.Sqrt(age)) * gore.stain * s.size,
                    length = (0.04 + 0.34 * Math.Sqrt(age)) * s.size,
                    seed = s.x * 33 + s.y * 7 + s.z * 21,
                });
            }
            var stains = active.ToArray();
            for (int i = 0; i < position.Length; i += 3)
            {
                int pixel = i / 3 * 4 + 3;
                wet[pixel] = 0;
                int own = (int)slots[i];
                // At a torn edge a corner is part wound, part cloth.
                bool mixed = through && (own == Slot.Rim || own == Slot.RimDark || own == Slot.FleshDark) && cloth[(int)slots[i + 1]];
                if (!cloth[own] && !mixed) continue;
                double w = 0;
                for (int n = 0; n < stains.Length; n++)
                {
                    ref var s = ref stains[n];
                    double vx = position[i] - s.x, vy = (position[i + 1] - s.y) * tall, vz = position[i + 2] - s.z;
                    double along = vx * downX + vy * downY + vz * downZ;
                    if (through)
                    {
                        if (along < -s.radius * 1.2 || along > s.length + 0.025) continue;
                        double squared = Max(0, vx * vx + vy * vy + vz * vz - along * along);
                        if (squared > s.radius * s.radius * 1.5) continue;
                        double side = Math.Sqrt(squared);
                        double grain = 0.97 + 0.058 * Math.Sin(vx * 68 + vy * 77 + vz * 51 + s.seed) + 0.033 * Math.Cos(vy * 131 - vx * 97 + vz * 64);
                        double radial = Math.Sqrt(squared + along * along * (along > 0 ? 0.84 : 1.6)) / (s.radius * grain);
                        w = Max(w, Min(1, (1 - radial) * 1.8));
                        if (along <= 0 || along > s.length) continue;
                        // Uneven paths that follow gravity.
                        double lateral = Abs(downX) < 0.8 ? vx - downX * along : vy - downY * along;
                        double flow = lateral + 0.006 * Math.Sin(22 * along + s.seed) + 0.002 * Math.Cos(51 * along);
                        double across = Max(0, side - Abs(lateral));
                        double fade = Max(0, 1 - across / 0.105);
                        double main = 1 - Abs(flow) / (0.031 - 0.009 * along / s.length);
                        double branch = 1 - Abs(flow - 0.052 + 0.018 * along) / 0.022;
                        double small = 1 - Abs(flow + 0.042) / 0.014;
                        double band = Max(main, along < s.length * 0.69 ? branch * 0.88 : 0, along < s.length * 0.49 ? small * 0.74 : 0);
                        w = Max(w, Min(1, band * 1.8) * fade * Min(1, (s.length - along) * 85));
                        continue;
                    }
                    if (gore.pro && along > 0)
                    {
                        double cut = along * (1 - 1 / (1 + 1.8 * s.age));
                        vx -= downX * cut;
                        vy -= downY * cut;
                        vz -= downZ * cut;
                    }
                    w = Max(w, 1 - Hypot(vx, vy, vz) / s.reach);
                    // A thin trickle that creeps down from the wound.
                    if (gore.pro && gore.painted)
                    {
                        double under = s.y - position[i + 1];
                        double off = Abs(position[i] - s.x + Math.Sin(under * 60) * 0.004);
                        if (under > 0 && under < 0.3 * s.age && off < 0.011 && Abs(position[i + 2] - s.z) < 0.09) w = Max(w, 0.9);
                    }
                }
                if (w <= 0) continue;
                double much = through ? Min(1, w * 1.48) : Min(0.85, w * 1.5);
                wet[pixel] = ToByte(255 * much);
                if (through)
                {
                    double red = dr * 1.5 + 0.085 * (1 - w * 0.56);
                    color[i] = (float)(color[i] * (1 - much) + red * much);
                    color[i + 1] = (float)(color[i + 1] * (1 - much) + dg * much);
                    color[i + 2] = (float)(color[i + 2] * (1 - much) + (db + 0.003) * much);
                }
                else
                {
                    color[i] = (float)(color[i] + (dr - color[i]) * much);
                    color[i + 1] = (float)(color[i + 1] + (dg - color[i + 1]) * much);
                    color[i + 2] = (float)(color[i + 2] + (db - color[i + 2]) * much);
                }
            }
        }
    }
}
