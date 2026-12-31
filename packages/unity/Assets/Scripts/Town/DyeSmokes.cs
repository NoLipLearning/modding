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
        public Points points;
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
            var geo = new BufferGeometry();
            var at = new BufferAttribute(new float[(int)(PUFFS * 3)], 3);
            // Size, how much is left, and a number of its own for its shape and shade.
            var look = new BufferAttribute(new float[(int)(PUFFS * 3)], 3);
            geo.SetAttribute("position", at);
            geo.SetAttribute("look", look);
            var mat = new ShaderMaterial { name = "dyeSmoke", transparent = true, depthWrite = false };
            // How many dots high the picture is: whoever draws it keeps this right.
            mat.uniforms["tall"] = 720.0;
            mat.uniforms["dark"] = dark;
            mat.uniforms["light"] = light;
            var points = new Points(geo, mat);
            points.name = "dyeSmoke";
            points.frustumCulled = false;
            points.visible = false;
            return new DyeSmoke { points = points, update = since =>
                {
                    points.visible = since != null && since.Value >= 0 && since.Value < DYE_SMOKE_LIFE;
                    if (!points.visible)
                        return;
                    for (var i = 0; i < PUFFS; i++)
                    {
                        var p = DyePuff(i, since.Value);
                        at.SetXYZ(i, p.x, p.y, p.z);
                        look.SetXYZ(i, p.r, p.alpha, Rnd(i, 7));
                    }
                    at.needsUpdate = look.needsUpdate = true;
                } };
        }
    }
}
