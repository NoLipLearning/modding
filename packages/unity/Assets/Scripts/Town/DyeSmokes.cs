using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Points = PaidLeave.Three.Points;

namespace PaidLeave.Town
{
    public sealed class SmokePuff
    {
        public double x;
        public double y;
        public double z;
        public double r;
        public double alpha;
    }

    public sealed class DyeSmoke
    {
        public Object3D points;
        public Action<double?> update;
    }

    public static partial class DyeSmokes
    {
        /// The cloud a dye pack throws up: hot pink smoke you can half see through, that bursts out, rolls up
        /// and thins away to nothing. It used to be a few solid dark red lumps, and Eric read them as clouds of
        /// blood (Dec 24), so it must never go back to a blood colour or to something solid.
        public static readonly double DYE_SMOKE_LIFE = 6.5;
        internal static readonly double PUFFS = 70;
        internal static double Rnd(double i, double k)
        {
            double v = V8.Sin(i * 12.9898 + k * 78.233) * 43758.5453;
            return v - Math.Floor(v);
        }
        /// Where puff `i` is `since` seconds after the bang, how big, and how much of it is left.
        public static SmokePuff DyePuff(double i, double since)
        {
            double turn = i * 2.39996;
            double life = 2.4 + Rnd(i, 1) * (DYE_SMOKE_LIFE - 2.4);
            double k = Math.Min(1, Math.Max(0, since / life));
            // Thrown out hard, stopped by the air, then it only drifts and climbs.
            double @out = 1 - Math.Exp(-since * (4 + 3 * Rnd(i, 2)));
            double far = Math.Sqrt(Rnd(i, 3)) * 1.05 * @out + since * 0.09;
            double swirl = turn + since * 0.12;
            return new SmokePuff { x = Math.Cos(swirl) * far, y = 0.3 + 1.45 * Rnd(i, 4) * @out + since * (0.05 + 0.09 * Rnd(i, 5)), z = Math.Sin(swirl) * far,
                r = (0.2 + 0.26 * Rnd(i, 6)) * Math.Min(1, 0.25 + since * 5) + since * 0.085, alpha = Math.Min(1, since * 12) * Math.Pow((1 - k), 1.6) * 0.6 };
        }
        /// `dark` and `light`: its shaded and its lit side, linear; the dye pack's pink when left out.
        public static DyeSmoke CreateDyeSmoke(Color dark = null, Color light = null)
        {
            dark ??= new Color(0.34, 0.008, 0.1);
            light ??= new Color(0.95, 0.07, 0.34);
            // Every puff a soft picture that faces the lens, of one of a few shapes and shades.
            var shapes = new Texture[SHAPES];
            for (var i = 0; i < SHAPES; i++) shapes[i] = PuffPicture(dark, light, (i + 0.5) / SHAPES);
            var points = new Group { name = "dyeSmoke", visible = false };
            for (var i = 0; i < PUFFS; i++)
            {
                var map = shapes[(int)(Rnd(i, 7) * SHAPES)];
                points.Add(new Sprite(new MeshBasicMaterial { map = map, transparent = true, depthWrite = false, fog = false, toneMapped = false })
                    { frustumCulled = false, castShadow = false, receiveShadow = false });
            }
            return new DyeSmoke { points = points, update = since =>
                {
                    points.visible = since != null && since.Value >= 0 && since.Value < DYE_SMOKE_LIFE;
                    if (!points.visible)
                        return;
                    points.UpdateWorldMatrix(true, false);
                    var e = points.matrixWorld.elements;
                    for (var i = 0; i < PUFFS; i++)
                    {
                        var p = DyePuff(i, since.Value);
                        var puff = (Sprite)points.children[i];
                        puff.position.Set(p.x, p.y, p.z);
                        puff.scale.SetScalar(p.r);
                        // A puff right on the lens would be a flat pink screen: it clears as it gets there.
                        var far = Views.Unseen.Away(e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12], e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13], e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]);
                        var clear = Math.Min(1, Math.Max(0, far - 0.3));
                        puff.material.opacity = p.alpha * clear * clear * (3 - 2 * clear);
                    }
                } };
        }
        const int SHAPES = 6;
        /// One puff: a lumpy edge, no two alike, lit from above like everything else in the room.
        static Texture PuffPicture(Color dark, Color light, double own)
        {
            const int n = 64;
            var px = new byte[n * n * 4];
            for (var i = 0; i < n * n; i++)
            {
                // The first row is the bottom one.
                double x = (i % n + 0.5) / n * 2 - 1, up = (i / n + 0.5) / n * 2 - 1, a = V8.Atan2(-up, x);
                var edge = 0.8 + 0.09 * V8.Sin(a * 5 + own * 40) + 0.06 * V8.Sin(a * 9 - own * 71);
                var k = Math.Min(1, Math.Max(0, (Js.Hypot(x, up) - edge * 0.35) / (edge * 0.65)));
                var lit = Math.Min(1, Math.Max(0, 0.5 + up * 0.45 + (own - 0.5) * 0.9));
                byte Say(double from, double to)
                {
                    var c = from + (to - from) * lit;
                    return (byte)Math.Round(255 * Math.Min(1, c <= 0.0031308 ? c * 12.92 : 1.055 * Math.Pow(c, 1 / 2.4) - 0.055));
                }
                (px[i * 4], px[i * 4 + 1], px[i * 4 + 2]) = (Say(dark.r, light.r), Say(dark.g, light.g), Say(dark.b, light.b));
                px[i * 4 + 3] = (byte)Math.Round(255 * (1 - k * k * (3 - 2 * k)));
            }
            return new DataTexture(px, n, n) { minFilter = Three.Filter.Linear, magFilter = Three.Filter.Linear, srgb = true, needsUpdate = true };
        }
    }
}
