using System;

namespace PaidLeave.Front
{
    /// The patrol car in the locker, from the side: `drawLiveryPreview` of client/src/render/carLivery.ts.
    public static class CarPicture
    {
        const string Heavy = "Impact, \"Arial Black\", \"Helvetica Neue\", sans-serif";
        static string Css(int hex) => "#" + hex.ToString("x6");

        /// The front door: the shield and the department's name, on the livery's door colour. 512 by 256.
        static void Door(Pen x, Livery l)
        {
            x.FillStyle = l.Ground;
            x.FillRect(0, 0, 512, 256);
            // Shield badge: navy edge, a little pause symbol on it.
            x.BeginPath();
            x.MoveTo(30, 36);
            x.LineTo(150, 36);
            x.LineTo(150, 120);
            x.QuadraticCurveTo(150, 190, 90, 222);
            x.QuadraticCurveTo(30, 190, 30, 120);
            x.ClosePath();
            x.FillStyle = l.Badge;
            x.Fill();
            x.LineWidth = 9;
            x.StrokeStyle = l.Accent;
            x.Stroke();
            x.FillStyle = l.Accent;
            x.FillRect(66, 80, 20, 78);
            x.FillRect(96, 80, 20, 78);
            x.TextAlign = "left";
            x.FillStyle = l.Ink;
            x.Font = "54px " + Heavy;
            x.FillText(l.Name1, 170, 98, 330);
            x.Font = "44px " + Heavy;
            x.FillStyle = l.Accent;
            x.FillText(l.Name2, 172, 154, 330);
            x.FillStyle = l.Ink;
            x.FillRect(170, 174, 320, 5);
            x.Font = "bold 24px \"Arial Black\", sans-serif";
            x.FillText(l.Tag, 170, 212, 330);
        }

        static void Shape(Pen x, double w, double h, params double[] at)
        {
            x.BeginPath();
            for (var i = 0; i < at.Length; i += 2)
                if (i == 0) x.MoveTo(w * at[0], h * at[1]);
                else x.LineTo(w * at[i], h * at[i + 1]);
            x.ClosePath();
            x.Fill();
        }

        public static void Draw(Art c, Livery l)
        {
            var x = c.Pen;
            var (w, h) = (c.Width, c.Height);
            x.ClearRect(0, 0, w, h);
            var g = x.CreateLinearGradient(0, 0, 0, h);
            g.AddColorStop(0, "#202733");
            g.AddColorStop(1, "#10141b");
            x.FillStyle = g;
            x.FillRect(0, 0, w, h);
            x.FillStyle = "#0a0c10";
            x.FillRect(0, h * 0.8, w, h * 0.2);
            var ground = h * 0.78;
            // Body and cabin.
            x.FillStyle = Css(l.Paint);
            x.BeginPath();
            x.RoundRect(w * 0.07, h * 0.46, w * 0.86, h * 0.26, 14);
            x.Fill();
            Shape(x, w, h, 0.24, 0.46, 0.34, 0.24, 0.64, 0.24, 0.76, 0.46);
            // Windows.
            x.FillStyle = "#0b0e12";
            Shape(x, w, h, 0.275, 0.455, 0.35, 0.275, 0.49, 0.275, 0.49, 0.455);
            Shape(x, w, h, 0.51, 0.455, 0.51, 0.275, 0.63, 0.275, 0.725, 0.455);
            // Door panels in the door colour, with the door lettering squeezed in: straight onto this sheet, not by way of another.
            x.FillStyle = Css(l.Door);
            x.FillRect(w * 0.2, h * 0.5, w * 0.36, h * 0.16);
            x.FillRect(w * 0.58, h * 0.5, w * 0.2, h * 0.16);
            x.Save();
            x.Translate(w * 0.2, h * 0.5);
            x.Scale(w * 0.36 / 512, h * 0.16 / 256);
            Door(x, l);
            x.Restore();
            // Light bar, wheels, lamps.
            x.FillStyle = "#ff2a2a";
            x.FillRect(w * 0.43, h * 0.2, w * 0.07, h * 0.045);
            x.FillStyle = "#2a5aff";
            x.FillRect(w * 0.5, h * 0.2, w * 0.07, h * 0.045);
            foreach (var at in new[] { 0.24, 0.76 })
            {
                x.FillStyle = "#07080a";
                x.BeginPath();
                x.Arc(w * at, ground, h * 0.095, 0, Math.PI * 2);
                x.Fill();
                x.FillStyle = "#9ca2ac";
                x.BeginPath();
                x.Arc(w * at, ground, h * 0.045, 0, Math.PI * 2);
                x.Fill();
            }
            x.FillStyle = "#fff2d8";
            x.FillRect(w * 0.905, h * 0.52, w * 0.03, h * 0.05);
            x.FillStyle = "#ff2a1a";
            x.FillRect(w * 0.065, h * 0.52, w * 0.025, h * 0.05);
        }
    }
}
