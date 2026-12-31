using System;
using System.Collections.Generic;

namespace PaidLeave.Replay
{
    public struct DogShot { public double x, y, z, yaw, pitch, roll; }
    /// Where he is, how hard he runs (0 to 1), which way he goes and how far up he looks.
    public struct DogMount { public double x, z, run, yaw, look; }

    /// The K9's own chest camera for the incident video (client/src/video/dogCam.ts). It is worked out from the frames
    /// around `t` alone, so it runs smoothly through thinned-out recordings and is the same after a seek.
    public static class DogCam
    {
        /// Chest height, and how far ahead of his middle the lens sits at a run (closer in when he stands).
        const double ChestM = 0.45, AheadM = 0.3;
        /// Strides a second at a full gallop.
        const double Strides = 2.6;
        /// Half the stretch of time averaged over (seconds): his place, and the way he faces.
        const double PlaceS = 0.18, TurnS = 0.5;
        const int Steps = 60;

        struct Spot { public double t, x, z, yaw, look; }
        static readonly Func<Spot, double> X = s => s.x, Z = s => s.z, Yaw = s => s.yaw, Look = s => s.look;

        /// How far up he looks: at whoever pets him, down at the man he has, otherwise ahead, at the pants.
        static double LookOf(string mode) => mode == "pet" ? 0.42 : mode == "tug" ? -0.18 : 0.12;

        /// The dog in every kept frame around `t`, with his turns added up so they never jump by a full circle.
        static List<Spot> SpotsNear(IReadOnlyList<Frame> frames, double t)
        {
            var o = new List<Spot>();
            for (var i = Frames.Index(frames, t - 1); i < frames.Count; i++)
            {
                var at = frames[i].t;
                if (frames[i].k9?.dog is K9.Dog dog)
                {
                    var yaw = o.Count > 0 ? o[o.Count - 1].yaw : dog.yaw;
                    o.Add(new Spot { t = at, x = dog.pos.x, z = dog.pos.z, yaw = yaw + Num.Wrap(dog.yaw - yaw), look = LookOf(dog.mode) });
                }
                if (at > t + 1) break;
            }
            return o;
        }

        static double SpotAt(List<Spot> spots, double t, Func<Spot, double> key)
        {
            var i = 0;
            while (i < spots.Count - 2 && spots[i + 1].t <= t) i++;
            Spot a = spots[i], b = i + 1 < spots.Count ? spots[i + 1] : a;
            return Num.Lerp(key(a), key(b), b.t > a.t ? Math.Min(1, Math.Max(0, (t - a.t) / (b.t - a.t))) : 0);
        }

        /// The average around `t`, counting the middle most.
        static double Soft(List<Spot> spots, double t, Func<Spot, double> key, double half)
        {
            double sum = 0, all = 0;
            for (var i = 1; i < Steps; i++)
            {
                var u = (double)i / Steps * 2 - 1;
                var w = 1 + Math.Cos(Math.PI * u);
                sum += w * SpotAt(spots, t + u * half, key);
                all += w;
            }
            return sum / all;
        }

        /// Null without a dog.
        public static DogMount? Mount(IReadOnlyList<Frame> frames, double t)
        {
            if (frames.Count == 0 || frames[Frames.Index(frames, t)].k9 == null) return null;
            var spots = SpotsNear(frames, t);
            (double x, double z) At(double s) => (Soft(spots, s, X, PlaceS), Soft(spots, s, Z, PlaceS));
            var (x, z) = At(t);
            var (x0, z0) = At(t - 0.15);
            var (x1, z1) = At(t + 0.15);
            return new DogMount
            {
                x = x, z = z, run = Math.Min(1, Num.Hypot(x1 - x0, z1 - z0) / 0.3 / 5), yaw = Soft(spots, t, Yaw, TurnS), look = Soft(spots, t, Look, TurnS),
            };
        }

        /// Where his camera is and looks at `t`, or null without a dog.
        public static DogShot? Shot(IReadOnlyList<Frame> frames, double t)
        {
            if (!(Mount(frames, t) is DogMount m)) return null;
            var ahead = AheadM * (0.3 + 0.7 * m.run);
            var leg = t * Strides * 2 * Math.PI;
            return new DogShot
            {
                x = m.x + Math.Sin(m.yaw) * ahead, y = ChestM + m.run * 0.05 * Math.Sin(leg), z = m.z + Math.Cos(m.yaw) * ahead,
                yaw = m.yaw + Math.PI, pitch = m.look + m.run * 0.045 * Math.Cos(leg), roll = m.run * 0.03 * Math.Sin(leg / 2),
            };
        }
    }
}
