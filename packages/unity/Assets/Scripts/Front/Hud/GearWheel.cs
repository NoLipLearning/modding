using System;
using System.Linq;

namespace PaidLeave.Front
{
    /// What hangs on the officer's belt (packages/unity/bridge/front/gearWheel.ts).
    public sealed class GearFacts
    {
        /// 0 hands free, 1 pistol, 2 taser, 3 pepper spray, 4 long gun.
        public int Weapon;
        public double Ammo, MagSize, Mags, TaserSpares, Pepper;
        public bool Taser, Light;
        /// The long gun on him, by its name; null: none.
        public string LongGun;
        public double Mag, Spare;
        public static GearFacts Read(Json f) => new GearFacts
        {
            Weapon = (int)f["weapon"].Number, Ammo = f["ammo"].Number, MagSize = f["magSize"].Number, Mags = f["mags"].Number,
            Taser = f["taser"].IsTrue, TaserSpares = f["taserSpares"].Number, Light = f["light"].IsTrue, Pepper = f["pepper"].Number,
            LongGun = f["longGun"]?["name"].Text, Mag = f["longGun"]?["mag"].Number ?? 0, Spare = f["longGun"]?["spare"].Number ?? 0,
        };
    }

    /// Hold B: a small wheel for the gear on the belt (packages/client/src/hud/gear.ts). The game goes on while it is open.
    public sealed class GearWheel
    {
        /// What a piece does: draws a weapon (0 puts everything away), or switches the flashlight.
        public const int Light = -1;
        sealed class Piece
        {
            public string Label;
            public int Pick;
            public Func<GearFacts, string, string> Sub;
        }
        /// Short enough for a piece; the rank's name is on the Career screen.
        static string LockedUntil(int rank) => $"locked · Rank {rank + 1}";
        /// What you carry and its rounds, or where it is, or the lock.
        static string LongGunSub(GearFacts w, string trunkKey)
        {
            if (w.LongGun != null) return $"{w.LongGun}  ·  {Js.Str(w.Mag)} + {Js.Str(w.Spare)}";
            if (new[] { "beanbag", "shotgun", "rifle" }.Any(Locker.LongGunUnlocked)) return $"in the trunk ({trunkKey})";
            var first = Locker.Gears.First(g => g.Id == "beanbag");
            return first.Ready ? LockedUntil(first.Rank) : "back-ordered";
        }
        /// Clockwise from the top.
        static readonly Piece[] pieces =
        {
            new Piece { Label = "Pistol", Pick = 1, Sub = (w, _) => $"{Js.Str(w.Ammo)} / {Js.Str(w.MagSize)}  ·  {Js.Str(w.Mags)} mags" },
            new Piece { Label = "Taser", Pick = 2, Sub = (w, _) => $"{(w.Taser ? "ready" : "empty")}  ·  {Js.Str(w.TaserSpares)} spare" },
            new Piece { Label = "Flashlight", Pick = Light, Sub = (w, _) => w.Light ? "on" : "off" },
            new Piece { Label = "Hands free", Pick = 0, Sub = (w, _) => "holster" },
            new Piece { Label = "Pepper spray", Pick = 3, Sub = (w, _) => Locker.PepperUnlocked ? $"{Js.Str(w.Pepper)} bursts" : LockedUntil(Locker.PepperRank) },
            new Piece { Label = "Long gun", Pick = 4, Sub = LongGunSub },
        };
        static bool On(Piece s, GearFacts w) => s.Pick == Light ? w.Light : w.Weapon == s.Pick;

        const double Radius = 170, Inner = 58;
        /// Room for a piece's small print (px).
        const double SubW = 104;

        double cx, cy;
        public bool Open { get; private set; }
        public int? Hover { get; private set; }
        int? Done(int? i)
        {
            Open = false;
            return i is { } n && n >= 0 && n < pieces.Length ? pieces[n].Pick : (int?)null;
        }
        public void Show()
        {
            Open = true;
            cx = cy = 0;
            Hover = null;
        }
        public void Close() => Open = false;
        /// As another one has it (PlayDisplay.cs).
        public void Stand(bool open, int? hover) => (Open, Hover) = (open, hover);
        public void Move(double dx, double dy)
        {
            cx += dx;
            cy += dy;
            var l = HudRead.Hypot(cx, cy);
            if (l > 110) (cx, cy) = (cx / l * 110, cy / l * 110);
            Hover = Wheel.Pick(pieces.Length, cx, cy);
        }
        /// A number key or a click: takes that piece (or the one pointed at) and closes. A weapon's number, `Light`, or null for nothing.
        public int? Select(int? i = null) => Done(i ?? Hover);
        /// The key was let go: takes the piece pointed at, or nothing if the cursor stayed in the middle.
        public int? Release() => Done(Hover);

        /// The wheel in the middle of the screen, with the rounds and the taser on each piece.
        public static void DrawGear(Pen pen, GearFacts w, GearWheel g, string trunkKey = "H")
        {
            const double x = Draw.W / 2, y = Draw.H / 2;
            var step = Math.PI * 2 / pieces.Length;
            pen.Save();
            pen.FillStyle = "rgba(0,0,0,.22)";
            pen.FillRect(0, 0, Draw.W, Draw.H);
            for (var i = 0; i < pieces.Length; i++)
            {
                var a0 = -Math.PI / 2 + i * step - step / 2;
                var a1 = a0 + step;
                var cur = On(pieces[i], w);
                pen.BeginPath();
                pen.Arc(x, y, Radius, a0 + 0.02, a1 - 0.02);
                pen.Arc(x, y, Inner, a1 - 0.05, a0 + 0.05, true);
                pen.ClosePath();
                pen.FillStyle = g.Hover == i ? "rgba(235,238,242,.92)" : cur ? "rgba(40,58,82,.82)" : "rgba(18,22,28,.78)";
                pen.Fill();
                pen.StrokeStyle = cur ? "rgba(255,211,77,.8)" : "rgba(255,255,255,.18)";
                pen.LineWidth = cur ? 2.5 : 1.5;
                pen.Stroke();
            }
            for (var i = 0; i < pieces.Length; i++)
            {
                var s = pieces[i];
                var hov = g.Hover == i;
                var mid = -Math.PI / 2 + i * step - step / 2 + step / 2;
                var r = (Radius + Inner) / 2 + 4;
                var (tx, ty) = (x + Math.Cos(mid) * r, y + Math.Sin(mid) * r);
                Draw.Txt(pen, Js.Str(i + 1), tx, ty + 4 - Scale.Fs(20), 14, hov ? "rgba(0,0,0,.65)" : "rgba(255,255,255,.7)", "center");
                Draw.Txt(pen, s.Label, tx, ty + 4, 18, hov ? "#0b0d10" : "#f2f2f2", "center", Draw.Display, "700");
                // The small print, as big as its piece has room for.
                var sub = s.Sub(w, trunkKey);
                var size = 15;
                double Wide()
                {
                    pen.Font = $"600 {Js.Str(Scale.Fs(size))}px {Draw.Display}";
                    return pen.MeasureText(sub);
                }
                while (size > 12 && Wide() > SubW) size--;
                Draw.Txt(pen, sub, tx, ty + 4 + Scale.Fs(19), size, hov ? "rgba(0,0,0,.75)" : "rgba(255,255,255,.8)", "center", Draw.Display, "600");
            }
            Draw.Txt(pen, "GEAR", x, y + 6, 16, "#ffffff", "center", Draw.Display, "700");
            pen.Restore();
        }
        /// How to use it while it is open.
        public static void DrawGearTip(Pen pen, string key, double capTop) =>
            Draw.WheelTip(pen, $"Move the mouse and let go of {key} · 1-{Js.Str(pieces.Length)} pick", Radius, capTop);
    }
}
