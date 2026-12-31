using System;
using System.Collections.Generic;

namespace PaidLeave
{
    // The input is the expression and sound selected in bridge/faceMotion.ts. No Unity clock or world RNG.
    public sealed class FaceMotion
    {
        public const int Stride = 68;
        const int EyeL = 4, EyeR = 5, X = 6, Y = 7, Pitch = 24, Yaw = 25, Roll = 26;
        const int Jaw = 41, Open = 42, Wide = 43, Round = 44, Shut = 45, Loud = 49;
        const double Step = 1.0 / 120;
        readonly Dictionary<int, Actor> actors = new Dictionary<int, Actor>();
        int call, last = -1;

        public void Move(int seed, int tick, int count, float[] rows)
        {
            if (call != seed || tick < last) actors.Clear();
            call = seed;
            last = tick;
            for (int b = 0; b < count * Stride; b += Stride)
            {
                int id = (int)rows[b + 50];
                Actor a;
                if (!actors.TryGetValue(id, out a) || tick - a.at > 15)
                    actors[id] = a = new Actor(unchecked((uint)seed ^ (uint)(id + 1) * 2654435761u), tick, rows, b);
                a.Move(tick, rows, b);
            }
        }

        static double Limit(double x, double bound) => Math.Max(-bound, Math.Min(bound, x));
        sealed class Actor
        {
            readonly double[] pose = new double[50], v = new double[50], goal = new double[50];
            readonly double[] skull = new double[3], speed = new double[3], drag = new double[3], dv = new double[3];
            readonly float[] result = new float[55];
            readonly uint seed;
            public int at;
            bool moving, rolling;
            int rollAt, blink, nextBlink;
            double talk, shock, accent, release, emphasis;

            double Noise(int n)
            {
                unchecked
                {
                    uint x = seed + (uint)n * 0x9e3779b9u;
                    x ^= x >> 16; x *= 0x7feb352du;
                    x ^= x >> 15; x *= 0x846ca68bu;
                    return (x ^ (x >> 16)) / 4294967296.0;
                }
            }

            public Actor(uint s, int tick, float[] r, int b)
            {
                seed = s;
                at = tick - 1;
                blink = tick - 100;
                nextBlink = tick + 18 + (int)(Noise(1) * 80);
                for (int j = 0; j < 50; j++) pose[j] = r[b+j];
                for (int j = 0; j < 3; j++) skull[j] = r[b+62+j];
            }

            public void Move(int tick, float[] r, int b)
            {
                // An impact between two ticks must survive a repeated render of the first tick.
                for (int j = 0; j < 3; j++) dv[j] += r[b+65+j];
                int gap = tick - at;
                if (gap > 0)
                {
                    for (int j = 0; j < 3; j++)
                    {
                        double delta = r[b+62+j] - skull[j];
                        double incoming = delta * 30 / gap;
                        if (Math.Abs(delta) > 0.5 * gap) { incoming = 0; drag[j] = dv[j] = 0; }
                        else if (moving) dv[j] -= Limit(incoming - speed[j], 2) * (j == 1 ? 0.23 : 0.55);
                        speed[j] = incoming;
                        skull[j] = r[b+62+j];
                    }
                    moving = true;
                    while (at < tick) Animate(++at, r, b);
                }
                Array.Copy(result, 0, r, b, result.Length);
            }

            void Animate(int tick, float[] r, int b)
            {
                bool still = r[b+59] != 0, blind = r[b+56] != 0;
                if (still) emphasis = accent = release = 0;
                double t = tick / 30.0, beat = Noise(0) * 6.28;
                double left = r[b+57], right = r[b+58];
                for (int j = 0; j < 50; j++) goal[j] = r[b+j];
                talk += ((still ? 0 : r[b+60]) - talk) * 0.54;
                shock += ((still ? 0 : r[b+55]) - shock) * 0.42;
                if (!still)
                {
                    // Small fixations, then the head catches up. The target still belongs to the script.
                    int spot = (tick + (int)(Noise(2)*23)) / 23;
                    double gaze = r[b+51], high = r[b+52];
                    goal[X] = Limit(goal[X] + gaze * (Math.Abs(goal[X]) > .5 ? .28 : .9)
                        + (Noise(spot*2+9)-.5)*.18, 1.1);
                    goal[Y] = Limit(goal[Y] + high*.88 + (Noise(spot*2+10)-.5)*.12, 1.1);
                    if (r[b+61] != 0 && !rolling) rollAt = tick;
                    rolling = r[b+61] != 0;
                    if (rolling && tick-rollAt < 26)
                    {
                        double angle = (tick-rollAt)*Math.PI/26;
                        goal[X] = -Math.Cos(angle); goal[Y] = Math.Sin(angle);
                    }
                    double breath = Math.Sin(t*1.65+beat);
                    // A stressed syllable lifts one brow first. Let the head settle back
                    // more slowly so consecutive vowels don't produce a string of nods.
                    double side = Noise(6) < .5 ? -1 : 1;
                    double attack = Math.Max(goal[Loud]-pose[Loud], .7*(goal[Jaw]-pose[Jaw]));
                    accent = Math.Max(accent*.70, Math.Min(1, 1.8*talk*Math.Max(0, attack)));
                    release += (accent-release)*.2;
                    double pulse = accent-.68*release;
                    // Hold the stressed vowel across its onset. Give a sideways look
                    // a delayed head tilt and a raised brow on the near side.
                    double voice = talk*Math.Min(1,goal[Jaw]+.6*goal[Loud])*(1-goal[Shut]);
                    emphasis += (voice-emphasis)*(voice>emphasis ? .56 : .22);
                    double glance = Limit(gaze,1)*(1-.8*talk);
                    double arch = .38*glance + .24*side*emphasis;
                    goal[0] += arch + .25*emphasis;
                    goal[1] -= arch - .25*emphasis;
                    goal[EyeL] *= 1+.23*arch+.16*emphasis;
                    goal[EyeR] *= 1-.23*arch+.16*emphasis;
                    goal[Roll] += .115*glance+.075*side*emphasis;
                    goal[Pitch] += .085*emphasis;
                    goal[Jaw] = Math.Min(1.18, goal[Jaw]*(1+.23*voice));
                    goal[Wide] = Math.Min(1.2, goal[Wide]*(1+.18*voice));
                    goal[0] += (.46+.18*side)*accent + .035*breath - .5*left;
                    goal[1] += (.46-.18*side)*accent + .03*breath - .5*right;
                    // Keep scripted squints and closed eyes. Follow the lip shape with
                    // the cheeks, leaving the timing of each sound to the voice track.
                    double round = talk*goal[Round]*(1-goal[Shut]);
                    double stretch = talk*goal[Wide]*(1-goal[Shut]);
                    goal[11] += .32*round + .10*stretch;
                    goal[12] += .32*round + .10*stretch;
                    goal[19] += .38*round;
                    goal[10] += .16*stretch;
                    goal[17] += .13*side*pulse;
                    goal[EyeL] *= 1+.29*accent;
                    goal[EyeR] *= 1+.29*accent;
                    goal[EyeL] *= 1-.75*left; goal[EyeR] *= 1-.75*right;
                    goal[11] += .6*left; goal[12] += .6*right;
                    goal[17] += .9*(right-left);
                    goal[Pitch] += .014*breath - high*.06 + .17*pulse;
                    goal[Yaw] += .017*Math.Sin(t*.91+beat) + .065*gaze;
                    goal[Roll] += .012*Math.Cos(t*1.23+beat) + .062*side*pulse;
                    goal[29] += .009*breath + .07*pulse;
                    goal[8] = Math.Max(goal[8], Math.Min(.8, Math.Max(0, Math.Abs(goal[X])-.25)*1.7));
                    goal[18] = Math.Max(goal[18], shock);
                }
                // Four fixed substeps. Mouth tracks have already been aligned and smoothed at 100 Hz.
                for (int sub = 0; sub < 4; sub++)
                {
                    for (int j = 0; j < Jaw; j++)
                    {
                        double w = j == X || j == Y ? 49 : j <= EyeR ? 25 : j >= Pitch && j <= Roll ? 13 : 17;
                        v[j] += (w*w*(goal[j]-pose[j]) - 1.58*w*v[j])*Step;
                        pose[j] += v[j]*Step;
                    }
                    for (int j = 0; j < 3; j++)
                    {
                        dv[j] += (-625*drag[j]-14*dv[j])*Step;
                        drag[j] = Limit(drag[j]+dv[j]*Step, .10);
                    }
                }
                for (int j = Jaw; j <= Loud; j++)
                    pose[j] += ((still ? 0 : goal[j])-pose[j]) * (still ? 1 : r[b+60] == 0 ? .55 : j == Jaw ? .86 : 1);
                if (pose[Shut] > .8)
                {
                    pose[Jaw] = Math.Min(pose[Jaw], .08);
                    pose[Open] = Math.Min(pose[Open], .08);
                }
                for (int j = 0; j < 50; j++) result[j] = (float)pose[j];
                if (!still && tick >= nextBlink)
                {
                    blink = tick;
                    nextBlink = tick + (int)((52+Noise(tick+73)*95)/Math.Max(.1,r[b+53]));
                }
                double age = (tick-blink) / Math.Max(.25,r[b+54]);
                double close = still || age >= 7 ? 0 : age < 2 ? age*.5 : age < 3 ? 1 : .5+.5*Math.Cos((age-3)*Math.PI/4);
                result[EyeL] *= (float)(blind ? 0 : 1-close);
                result[EyeR] *= (float)(blind ? 0 : 1-close);
                result[0] -= (float)(.12*close); result[1] -= (float)(.12*close);
                result[Pitch] += (float)(.03*shock*Math.Sin(67*t));
                result[Roll] += (float)(.04*shock*Math.Sin(53*t));
                result[50] = (float)shock; result[51] = (float)talk;
                for (int j = 0; j < 3; j++) result[52+j] = (float)drag[j];
            }
        }
    }
}
