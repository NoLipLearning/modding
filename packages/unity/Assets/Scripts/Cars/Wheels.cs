using System;
using System.Collections.Generic;
using Microsoft.ClearScript.JavaScript;

namespace PaidLeave
{
    /// The wheels of the cars, each by itself: they hop over kerbs, run on flat tyres until the rubber is gone, and leave
    /// rubber on the road where they slide. For the eye only, like the rest: how fast a car goes on flat tyres and where it ends
    /// up stays with the rules, which also say which tyres are flat.
    public sealed partial class Cars
    {
        /// A kerb is this high (m): KERB in client/src/render/groundKit.ts.
        const float High = 0.05f;
        /// How far a flat tyre goes (m) until strips of it hang loose, and until the last one is gone.
        public const float Loosens = 4, Bare = 26;
        /// The rubber left under the rim of a flat tyre (m).
        const float Left = 0.02f;
        float[] kerbs = new float[0];
        readonly List<float> fresh = new(), laid = new();

        /// The kerbs of this place, four numbers each: least and most x, least and most z.
        public void Kerbs(object boxes) => Kerbs(Read(boxes));
        public void Kerbs(float[] boxes) => kerbs = boxes;

        /// Before a tick, when it changed: which tyres are flat (1 front left, 2 front right, 4 rear left, 8 rear right, added up),
        /// and 1 if the rear ones slide (handbrake, tail out), 2 if it digs up a lawn.
        public void Tyres(int id, int flats, int slides)
        {
            if (!cars.TryGetValue(id, out var c)) return;
            c.slides = slides;
            for (var i = 0; i < 4; i++)
            {
                var flat = (flats >> i & 1) != 0;
                // (New tyres: at once, and the body jumps up on them.)
                if (!flat) (c.wheels[i].ran, c.wheels[i].drop) = (0, 0);
                c.wheels[i].flat = flat;
            }
        }

        /// What `Sits` says of each wheel, after the parts: how high it is over the road it belongs on, how much of that is its flat
        /// tyre, how far it went on that (m), and how hard it slides (0 to 1).
        public const int Wheel = 4;
        /// What `Marks` says of each: from where to where (x, z), how dark (0 to 1; -1: a rut in a lawn), how wide.
        public const int Mark = 6;
        /// The rubber laid on the road since it was last asked, up to one tick ago: the cars are drawn on their way to the last.
        public int Marks(object to)
        {
            var n = Math.Min(laid.Count, (int)((ITypedArray<float>)to).Length / Mark * Mark);
            if (n > 0) ((ITypedArray<float>)to).Write(laid.GetRange(0, n).ToArray(), 0, (ulong)n, 0);
            laid.RemoveRange(0, n);
            return n / Mark;
        }
        public List<float> Marks()
        {
            var all = new List<float>(laid);
            laid.Clear();
            return all;
        }

        struct Wheeled
        {
            public bool flat, on;
            /// Up over a kerb and how fast; down on its flat tyre; the two together a tick ago.
            public float hop, fast, drop, was, wasDrop;
            public float ran, slide, load;
            /// Where it touched the road a tick ago.
            public float x, z;
            public float Road => hop + drop;
        }

        /// The kerbs a car could reach in this tick.
        void Kerbed(Car c)
        {
            c.kerbs.Clear();
            var far = c.lng + 2;
            for (var i = 0; i + 3 < kerbs.Length; i += 4)
                if (c.at.x > kerbs[i] - far && c.at.x < kerbs[i + 1] + far && c.at.z > kerbs[i + 2] - far && c.at.z < kerbs[i + 3] + far) c.kerbs.Add(i);
        }
        /// How far a wheel of this size is lifted there, by the edge it rolls up on.
        float Kerb(Car c, float x, float z, float sin, float cos)
        {
            var (r, up) = (c.shape.hub, 0f);
            foreach (var i in c.kerbs)
            {
                var (hx, hz) = ((kerbs[i + 1] - kerbs[i]) / 2, (kerbs[i + 3] - kerbs[i + 2]) / 2);
                var (dx, dz) = (Math.Abs(x - kerbs[i] - hx) - hx, Math.Abs(z - kerbs[i + 2] - hz) - hz);
                var along = hz > hx;
                if ((along ? dz : dx) > 0.1f) continue;
                // How square on it comes: a car that stands beside a kerb is not on it.
                var square = Math.Abs(along ? sin : cos);
                var d = Math.Max(0, (along ? dx : dz) - 0.1f * (1 - square)) / Math.Max(square, 0.05f);
                if (d < r) up = Math.Max(up, MathF.Sqrt(r * r - d * d) - (r - High));
            }
            return up;
        }
        /// The kerb under a hubcap that rolls away.
        float Ridge(V3 p)
        {
            for (var i = 0; i + 3 < kerbs.Length; i += 4)
                if (p.x > kerbs[i] && p.x < kerbs[i + 1] && p.z > kerbs[i + 2] && p.z < kerbs[i + 3]) return High;
            return 0;
        }

        /// One small step of the four wheels of a car, before its body.
        void Turn4(Car c, float k)
        {
            var yaw = c.at.yaw;
            var (s, o) = (MathF.Sin(yaw), MathF.Cos(yaw));
            var fast = c.v.Long;
            for (var i = 0; i < 4; i++)
            {
                ref var w = ref c.wheels[i];
                var (x, z) = ((i & 1) == 0 ? c.shape.far[i / 2] : -c.shape.far[i / 2], c.shape.wheel[i / 2]);
                var floor = c.kerbs.Count == 0 ? 0 : Kerb(c, c.at.x + x * o + z * s, c.at.z - x * s + z * o, s, o);
                if (c.Fresh) (w.hop, w.fast) = (floor, 0);
                else
                {
                    // Its spring throws it down again, but at speed it leaves the kerb first.
                    w.fast -= 40 * Step;
                    w.hop += w.fast * Step;
                    if (w.hop <= floor)
                    {
                        w.fast = Math.Max(0, Math.Min((floor - w.hop) / Step + w.fast, Math.Min(2.1f, fast * 0.28f)));
                        w.hop = floor;
                    }
                }
                if (!w.flat) continue;
                w.ran += fast * Step;
                var down = c.shape.hub - c.shape.rim - (w.ran < Bare ? Left : 0);
                // What is left of it is wound round the rim in a lump.
                if (w.ran > Loosens && w.ran < Bare) down -= 0.012f * (1 + MathF.Sin(w.ran / c.shape.rim));
                w.drop = c.Fresh ? -down : w.drop + Within(-down - w.drop, 0.6f * Step);
            }
        }

        /// After a tick: which of its wheels slide, how hard, and what that leaves on the road.
        void Slides(Car c)
        {
            var (s, o) = (MathF.Sin(c.at.yaw), MathF.Cos(c.at.yaw));
            var fast = c.v.Long;
            var brake = c.crash || fast < 5 ? 0 : Math.Max(0, Math.Min(1, (c.Brakes - 9) / 12));
            var side = c.crash || fast < 7 ? 0 : Math.Max(0, Math.Min(1, (c.Sideways - 14) / 12));
            for (var i = 0; i < 4; i++)
            {
                ref var w = ref c.wheels[i];
                var rear = i > 1;
                // Braking is mostly the front wheels' work, and in a bend the outer ones carry the car.
                var hard = Math.Max(brake * (rear ? 0.6f : 1), side) * Math.Min(1.6f, w.load);
                if (rear && (c.slides & 1) != 0) hard = Math.Max(hard, 0.8f);
                // A flat tyre smears all the way, and a rim does not.
                if (w.flat && fast > 0.5f) hard = w.ran < Bare ? Math.Max(hard, 0.35f) : 0;
                if (w.load <= 0 || w.hop > 0.03f || fast < 0.3f) hard = 0;
                w.slide += (Math.Min(1, hard) - w.slide) * 0.5f;
                if (hard == 0 || w.slide < 0.1f) w.slide = 0;
                var (x, z) = ((i & 1) == 0 ? c.shape.far[i / 2] : -c.shape.far[i / 2], c.shape.wheel[i / 2]);
                var (wx, wz) = (c.at.x + x * o + z * s, c.at.z - x * s + z * o);
                var mud = rear && (c.slides & 2) != 0;
                var on = mud || (w.slide > 0 && (c.slides & 2) == 0);
                if (on && w.on && !c.Fresh && fresh.Count < 1200)
                    fresh.AddRange(new[] { w.x, w.z, wx, wz, mud ? -1 : w.slide, c.shape.wide[i / 2] });
                (w.on, w.x, w.z) = (on, wx, wz);
            }
        }
    }
}
