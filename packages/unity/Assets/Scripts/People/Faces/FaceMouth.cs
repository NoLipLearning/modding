using System;
using System.Collections.Generic;

namespace PaidLeave.People
{
    /// A syllable that is leaned on: when, and how hard (0 to 1).
    public struct LipBeat { public double t, k; }
    /// How the mouth moves through a line, 100 steps a second (`LipTrack` in audio/lipSync.ts, without the sounds' own names).
    public sealed class LipTrack
    {
        public int n;
        /// By `MouthKey`: jaw, open, wide, round, shut, bite, teeth, tongue, loud.
        public readonly float[][] sounds = new float[MouthKey.Count][];
        public List<LipBeat> beats = new List<LipBeat>();
    }
    /// What a mouth should be doing now: the line's sounds and how far into them it is, or just how loud (`Speaking` in audio/mouthTrack.ts).
    public sealed class Speaking { public LipTrack track; public double at, rough; }

    public static class FaceMouth
    {
        /// How wide and how tall each shape of the lips makes the mouth: nothing special, spread, rounded, shut, lip to teeth.
        static readonly double[] LipW = { 1, 1.14, 0.5, 1, 0.92 }, LipH = { 1, 0.8, 1.35, 1, 0.7 };
        public static double Wide(int lips) => lips >= 0 && lips < LipW.Length ? LipW[lips] : 1;
        public static double Tall(int lips) => lips >= 0 && lips < LipH.Length ? LipH[lips] : 1;
        /// One control at a moment, slid between the steps.
        public static double Read(float[] a, double t)
        {
            var x = t * 100;
            var i = Math.Floor(x);
            if (x < 0 || i >= a.Length - 1) return 0;
            double from = a[(int)i];
            return from + (a[(int)i + 1] - from) * (x - i);
        }
    }
}
