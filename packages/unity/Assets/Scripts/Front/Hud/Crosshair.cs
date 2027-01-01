using System;

namespace PaidLeave.Front
{
    /// What the officer aims with (bridge/front/crosshair.ts).
    public sealed class CrosshairFacts
    {
        /// 0 nothing, 1 pistol, 2 taser, 3 pepper spray, 4 long gun.
        public int Weapon;
        public double VelX, VelZ, Aim, Recoil;
        /// How wide the pellets go (a tangent), with the shotgun in hand; else 0.
        public double Cone;
        public static CrosshairFacts Read(Json j) => new CrosshairFacts
        {
            Weapon = (int)j.Num("weapon"), VelX = j.Num("velX"), VelZ = j.Num("velZ"), Aim = j.Num("aim"), Recoil = j.Num("recoil"), Cone = j.Num("cone"),
        };
    }

    /// How the picture is taken right now: degrees from top to bottom, and how much the bodycam bends it.
    public sealed class Lens
    {
        public readonly double Fov, Fx;
        public Lens(double fov, double fx) => (Fov, Fx) = (fov, fx);
    }

    /// A dot with four short ticks while a weapon is out, wider on the hip and while moving, tight when aimed; only a faint dot with
    /// none (packages/client/src/hud/crosshair.ts).
    public static class Crosshair
    {
        /// How much the bodycam bends the picture (`LENS_K` in render/bodycamPass.ts).
        const double LensK = 0.34;

        public static double CrosshairGap(CrosshairFacts o)
        {
            if (o.Weapon == 0) return 0;
            var moving = Math.Min(1, HudRead.Hypot(o.VelX, o.VelZ) / 2.4);
            var aimed = Math.Max(0, Math.Min(1, o.Aim));
            return 5 + (1 - aimed) * 9 + moving * 8 + o.Recoil * 6;
        }

        /// As wide as the shotgun's pellets spread, so whatever is inside gets some of them, near or far. 0 with anything else in hand.
        public static double ShotgunRing(CrosshairFacts o, Lens lens)
        {
            if (o.Cone == 0) return 0;
            var flat = o.Cone / Math.Tan(lens.Fov * Math.PI / 360) / 2;
            // The bodycam pulls the middle of the picture up a little.
            var k = LensK * lens.Fx;
            return flat * (1 + k * 0.5) / (1 + k * flat * flat) * Draw.H;
        }

        static readonly (int x, int y)[] Ticks = { (1, 0), (-1, 0), (0, 1), (0, -1) };

        public static void DrawCrosshair(Pen pen, CrosshairFacts o, Lens lens = null)
        {
            const double cx = Draw.W / 2, cy = Draw.H / 2, len = 7;
            pen.Save();
            pen.LineCap = "round";
            void Dot(double r, double a)
            {
                pen.FillStyle = $"rgba(0,0,0,{Js.Str(a * 0.6)})";
                pen.BeginPath();
                pen.Arc(cx, cy, r + 1.2, 0, Math.PI * 2);
                pen.Fill();
                pen.FillStyle = $"rgba(255,255,255,{Js.Str(a)})";
                pen.BeginPath();
                pen.Arc(cx, cy, r, 0, Math.PI * 2);
                pen.Fill();
            }
            if (o.Weapon == 0)
            {
                Dot(1.6, 0.45);
                pen.Restore();
                return;
            }
            var ring = lens != null ? ShotgunRing(o, lens) : 0;
            var gap = ring != 0 ? ring : CrosshairGap(o);
            for (var pass = 0; pass < 2; pass++)
            {
                pen.StrokeStyle = pass == 0 ? "rgba(0,0,0,.55)" : o.Weapon == 2 ? "rgba(255,224,90,.95)" : "rgba(255,255,255,.92)";
                pen.LineWidth = pass == 0 ? 4 : 2;
                if (ring != 0)
                {
                    pen.BeginPath();
                    pen.Arc(cx, cy, ring, 0, Math.PI * 2);
                    pen.Stroke();
                }
                pen.BeginPath();
                foreach (var (x, y) in Ticks)
                {
                    pen.MoveTo(cx + x * gap, cy + y * gap);
                    pen.LineTo(cx + x * (gap + len), cy + y * (gap + len));
                }
                pen.Stroke();
            }
            Dot(1.5, 0.9);
            pen.Restore();
        }
    }
}
