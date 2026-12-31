using System;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    using Livery = PaidLeave.Front.Livery;

    /// Every picture painted on a vehicle: doors, roof numbers, dials, screens, signs, and the dark under it.
    public static class CarPictures
    {
        const string HEAVY = "Impact, \"Arial Black\", \"Helvetica Neue\", sans-serif";
        const string RED = "#c4231a", BLUE = "#1f4fb4";

        static CanvasTexture CanvasTex(double w, double h, Action<Pen> draw, double sharp = 4, bool srgb = true)
        {
            var c = new Page { width = w, height = h };
            draw(c.GetContext());
            return new CanvasTexture(c) { srgb = srgb, anisotropy = sharp };
        }

        /// The front door: the shield and the department's name, on the livery's door colour.
        public static CanvasTexture DoorFrontTex(Livery l)
        {
            return CanvasTex(512, 256, x => DrawDoorFront(x, l));
        }

        public static void DrawDoorFront(Pen x, Livery l)
        {
            x.fillStyle = l.Ground;
            x.FillRect(0, 0, 512, 256);
            // Shield badge: navy edge, a little pause symbol on it.
            x.BeginPath();
            x.MoveTo(30, 36);
            x.LineTo(150, 36);
            x.LineTo(150, 120);
            x.QuadraticCurveTo(150, 190, 90, 222);
            x.QuadraticCurveTo(30, 190, 30, 120);
            x.ClosePath();
            x.fillStyle = l.Badge;
            x.Fill();
            x.lineWidth = 9;
            x.strokeStyle = l.Accent;
            x.Stroke();
            x.fillStyle = l.Accent;
            x.FillRect(66, 80, 20, 78);
            x.FillRect(96, 80, 20, 78);
            x.textAlign = "left";
            x.fillStyle = l.Ink;
            x.font = $"54px {HEAVY}";
            x.FillText(l.Name1, 170, 98, 330);
            x.font = $"44px {HEAVY}";
            x.fillStyle = l.Accent;
            x.FillText(l.Name2, 172, 154, 330);
            x.fillStyle = l.Ink;
            x.FillRect(170, 174, 320, 5);
            x.font = "bold 24px \"Arial Black\", sans-serif";
            x.FillText(l.Tag, 170, 212, 330);
        }

        /// The rear door: the motto.
        public static CanvasTexture DoorRearTex(Livery l)
        {
            return CanvasTex(512, 256, x =>
            {
                x.fillStyle = l.Ground;
                x.FillRect(0, 0, 512, 256);
                x.textAlign = "center";
                x.fillStyle = l.Ink;
                x.font = "italic bold 58px Georgia, \"Times New Roman\", serif";
                x.FillText(l.Motto1, 256, 84, 480);
                x.fillStyle = l.Accent;
                x.FillText(l.Motto2, 256, 150, 480);
                x.fillStyle = l.Ink;
                x.font = "bold 24px \"Arial Black\", sans-serif";
                x.FillText(l.Footer, 256, 214, 480);
            });
        }

        /// The unit number, big and white on black, for the roof and the trunk lid.
        public static CanvasTexture UnitTex(string unit)
        {
            return CanvasTex(256, 256, x =>
                {
                    x.fillStyle = "#101216";
                    x.FillRect(0, 0, 256, 256);
                    x.fillStyle = "#ffffff";
                    x.textAlign = "center";
                    x.textBaseline = "middle";
                    x.font = $"200px {HEAVY}";
                    x.FillText(unit, 128, 138, 240);
                });
        }

        static string Css(int hex) => $"#{hex:x6}";

        /// A side-on picture of the car for the locker (2D, no GPU).
        public static void DrawLiveryPreview(Page c, Livery l)
        {
            var x = c.GetContext();
            double W = c.width;
            double H = c.height;
            x.ClearRect(0, 0, W, H);
            var g = x.CreateLinearGradient(0, 0, 0, H);
            g.AddColorStop(0, "#202733");
            g.AddColorStop(1, "#10141b");
            x.fillStyle = g;
            x.FillRect(0, 0, W, H);
            x.fillStyle = "#0a0c10";
            x.FillRect(0, H * 0.8, W, H * 0.2);
            double @base = H * 0.78;
            var paint = Css(l.Paint);
            // Body and cabin.
            x.fillStyle = paint;
            x.BeginPath();
            x.RoundRect(W * 0.07, H * 0.46, W * 0.86, H * 0.26, 14);
            x.Fill();
            x.BeginPath();
            x.MoveTo(W * 0.24, H * 0.46);
            x.LineTo(W * 0.34, H * 0.24);
            x.LineTo(W * 0.64, H * 0.24);
            x.LineTo(W * 0.76, H * 0.46);
            x.ClosePath();
            x.Fill();
            // Windows.
            x.fillStyle = "#0b0e12";
            x.BeginPath();
            x.MoveTo(W * 0.275, H * 0.455);
            x.LineTo(W * 0.35, H * 0.275);
            x.LineTo(W * 0.49, H * 0.275);
            x.LineTo(W * 0.49, H * 0.455);
            x.ClosePath();
            x.Fill();
            x.BeginPath();
            x.MoveTo(W * 0.51, H * 0.455);
            x.LineTo(W * 0.51, H * 0.275);
            x.LineTo(W * 0.63, H * 0.275);
            x.LineTo(W * 0.725, H * 0.455);
            x.ClosePath();
            x.Fill();
            // Door panels in the door colour, with the door lettering squeezed in.
            x.fillStyle = Css(l.Door);
            x.FillRect(W * 0.2, H * 0.5, W * 0.36, H * 0.16);
            x.FillRect(W * 0.58, H * 0.5, W * 0.2, H * 0.16);
            var door = new Page();
            door.width = 512;
            door.height = 256;
            DrawDoorFront(door.GetContext(), l);
            x.DrawImage(door, W * 0.2, H * 0.5, W * 0.36, H * 0.16);
            // Light bar, wheels, lamps.
            x.fillStyle = "#ff2a2a";
            x.FillRect(W * 0.43, H * 0.2, W * 0.07, H * 0.045);
            x.fillStyle = "#2a5aff";
            x.FillRect(W * 0.5, H * 0.2, W * 0.07, H * 0.045);
            foreach (var wx in new[] { 0.24, 0.76 })
            {
                x.fillStyle = "#07080a";
                x.BeginPath();
                x.Arc(W * wx, @base, H * 0.095, 0, Math.PI * 2);
                x.Fill();
                x.fillStyle = "#9ca2ac";
                x.BeginPath();
                x.Arc(W * wx, @base, H * 0.045, 0, Math.PI * 2);
                x.Fill();
            }
            x.fillStyle = "#fff2d8";
            x.FillRect(W * 0.905, H * 0.52, W * 0.03, H * 0.05);
            x.fillStyle = "#ff2a1a";
            x.FillRect(W * 0.065, H * 0.52, W * 0.025, H * 0.05);
        }

        /// The badges, dials, vents and wheel spokes share one small sheet for the whole fleet.
        public static CanvasTexture TrimSheet() => CanvasTex(512, 512, x =>
        {
            var ink = "#101821";
            var metal = "#bac6cd";
            var white = "#edf6ff";
            void Circle(double cx, double cy, double r, string color)
            {
                x.fillStyle = color;
                x.BeginPath();
                x.Arc(cx, cy, r, 0, Math.PI * 2);
                x.Fill();
            }
            x.fillStyle = ink;
            x.FillRect(0, 0, 512, 512);
            for (var j = 0; j < 3; j++)
            {
                x.Save();
                x.Translate(84 + 170 * j, 85);
                Circle(0, 0, 81, metal);
                Circle(0, 0, 75, ink);
                Circle(0, 0, 61, "#495056");
                Circle(0, 0, 56, "#30383f");
                x.fillStyle = "#ac4325";
                x.FillRect(38, -24, 21, 48);
                var n = new[] { 5, 8, 6 }[j];
                for (var i = 0; i < n; i++)
                {
                    x.Rotate((2 * Math.PI) / n);
                    x.fillStyle = j == 2 ? "#89959d" : metal;
                    x.FillRect(-7, -78, j == 2 ? 22 : 14, 74);
                    x.fillStyle = "#62717a";
                    x.FillRect(-7, -74, 4, 62);
                }
                Circle(0, 0, 24, metal);
                Circle(0, 0, 10, ink);
                for (var i = 0; i < 5; i++)
                {
                    x.Rotate((2 * Math.PI) / 5);
                    Circle(0, 16, 3, ink);
                }
                x.Restore();
            }
            foreach (var cx in new[] { 64, 192 })
            {
                Circle(cx, 235, 59, metal);
                Circle(cx, 235, 54, ink);
                x.Save();
                x.Translate(cx, 235);
                x.Rotate(-2.2);
                for (var i = 0; i <= 20; i++)
                {
                    x.fillStyle = i > 16 ? "#f66" : white;
                    x.FillRect(-1, -50, 2, i % 5 != 0 ? 5 : 12);
                    x.Rotate(0.22);
                }
                x.Restore();
                x.Save();
                x.Translate(cx, 235);
                x.Rotate(cx == 64 ? -0.85 : 0.4);
                x.fillStyle = "#ff6039";
                x.FillRect(-2, -39, 4, 43);
                x.Restore();
                Circle(cx, 235, 6, metal);
            }
            x.fillStyle = "#91dfee";
            x.font = "bold 16px monospace";
            x.FillText("FM 1", 276, 201);
            x.FillText("STEREO", 432, 201);
            x.fillStyle = white;
            x.font = "bold 45px monospace";
            x.FillText("98.7", 329, 248);
            for (var i = 0; i < 33; i++)
                x.FillRect(275 + i * 6.8, 262, 2, i % 4 != 0 ? 6 : 14);
            x.fillStyle = metal;
            for (var i = 0; i < 5; i++)
                x.FillRect(12, 318 + i * 14, 230, 4);
            for (var i = 0; i < 3; i++)
            {
                int cx = 304 + i * 80;
                Circle(cx, 350, 33, metal);
                Circle(cx, 350, 27, ink);
                x.fillStyle = white;
                x.FillRect(cx - 2, 325, 4, 13);
            }
            for (var i = 0; i < 2; i++)
            {
                x.fillStyle = metal;
                if (i != 0)
                    for (var j = 0; j < 9; j++)
                        x.FillRect(i * 256 + 12 + j * 27, 416, 10, 78);
                if (i == 0)
                {
                    x.fillStyle = ink;
                    x.FillRect(0, 403, 256, 109);
                    x.fillStyle = metal;
                    for (var j = 0; j < 4; j++)
                        x.FillRect(8, 415 + 23 * j, 240, 5);
                }
                Circle(128 + i * 256, 453, 29, ink);
                x.Save();
                x.Translate(128 + i * 256, 453);
                x.Rotate(Math.PI / 4);
                x.fillStyle = metal;
                x.FillRect(-13, -13, 26, 26);
                x.Restore();
            }
        }, 1);

        /// Speedometer and rev counter: two dials with ticks and needles, lit blue-white.
        public static CanvasTexture GaugeTex()
        {
            return CanvasTex(256, 64, x =>
            {
                x.fillStyle = "#050608";
                x.FillRect(0, 0, 256, 64);
                foreach (var (cx, needle) in new (double, double)[] { (70, 0.3), (186, -0.6) })
                {
                    x.strokeStyle = "#7fc0ff";
                    x.lineWidth = 2;
                    x.BeginPath();
                    x.Arc(cx, 34, 26, Math.PI * 0.8, Math.PI * 2.2);
                    x.Stroke();
                    for (var i = 0; i <= 8; i++)
                    {
                        double a = Math.PI * 0.8 + (i / 8.0) * Math.PI * 1.4;
                        x.BeginPath();
                        x.MoveTo(cx + Math.Cos(a) * 20, 34 + Math.Sin(a) * 20);
                        x.LineTo(cx + Math.Cos(a) * 25, 34 + Math.Sin(a) * 25);
                        x.Stroke();
                    }
                    x.strokeStyle = "#ff6a3a";
                    x.lineWidth = 3;
                    x.BeginPath();
                    x.MoveTo(cx, 34);
                    x.LineTo(cx + Math.Cos(-Math.PI / 2 + needle) * 22, 34 + Math.Sin(-Math.PI / 2 + needle) * 22);
                    x.Stroke();
                }
                x.fillStyle = "#7fc0ff";
                x.font = "bold 12px monospace";
                x.textAlign = "center";
                x.FillText("P R N D", 128, 40);
            }, 1);
        }

        /// The patrol car's laptop: the department's mobile data terminal.
        public static CanvasTexture MdtTex()
        {
            return CanvasTex(256, 160, x =>
            {
                x.fillStyle = "#0d1b2a";
                x.FillRect(0, 0, 256, 160);
                x.fillStyle = "#1f4fb4";
                x.FillRect(0, 0, 256, 22);
                x.fillStyle = "#ffffff";
                x.font = "bold 12px monospace";
                x.FillText("PAID LEAVE PD  MDT v2.1", 8, 15);
                x.font = "11px monospace";
                var rows = new (string, string)[] { ("#9fd2ff", "UNIT 12   STATUS: ON SCENE"), ("#ffffff", "CALLS PENDING ........ 7"), ("#ffffff", "BODYCAM .............. ON"), ("#ffd166", "COMPLAINTS (OPEN) .... 3"), ("#ffffff", "OVERTIME BANKED ... 412h"), ("#ff6a6a", "REMINDER: SMILE") };
                for (var i = 0; i < rows.Length; i++)
                {
                    var (c, t) = rows[i];
                    x.fillStyle = c;
                    x.FillText(t, 8, 42 + i * 19);
                }
            }, 1);
        }


        /// A soft dark oval for under a car: the contact shadow that plants it on the road.
        internal static CanvasTexture GroundShadow() => CanvasTex(64, 128, x =>
        {
            var g = x.CreateRadialGradient(32, 64, 4, 32, 64, 62);
            g.AddColorStop(0, "rgba(0,0,0,0.95)");
            g.AddColorStop(0.6, "rgba(0,0,0,0.8)");
            g.AddColorStop(1, "rgba(0,0,0,0)");
            x.fillStyle = g;
            x.FillRect(0, 0, 64, 128);
        }, 1, false);
        /// The same under the ambulance and the fire engine: a square one, blurred.
        internal static CanvasTexture VanShadow() => CanvasTex(128, 128, x =>
        {
            x.filter = "blur(10px)";
            x.fillStyle = "#000";
            x.FillRect(26, 16, 76, 96);
        }, 1, false);

        /// A sign whose blank parts are cut out.
        static MeshToonMaterial Sign(double w, double h, Action<Pen, double, double> draw) =>
            Style.ToonUnique(new ToonOpts { map = CanvasTex(w, h, x => draw(x, w, h)), transparent = true, alphaTest = 0.3 });

        static void Words(Pen x, string t, double cx, double cy, double size)
        {
            x.font = $"900 {Js.Str(size)}px sans-serif";
            x.textAlign = "center";
            x.textBaseline = "middle";
            x.FillText(t, cx, cy);
        }
        /// The fire engine's: with an edge round each letter.
        static void Edged(Pen x, string t, double cx, double cy, double size)
        {
            x.font = $"900 {Js.Str(size)}px sans-serif";
            x.textAlign = "center";
            x.textBaseline = "middle";
            x.lineWidth = size * 0.12;
            x.StrokeText(t, cx, cy);
            x.FillText(t, cx, cy);
        }

        /// Six arms: they help everybody, eventually.
        public static void Star(Pen x, double cx, double cy, double r)
        {
            x.Save();
            x.Translate(cx, cy);
            foreach (var (fill, k) in new (string, double)[] { ("#ffffff", 1.12), (BLUE, 1) })
            {
                x.fillStyle = fill;
                for (var i = 0; i < 3; i++)
                {
                    x.Rotate(Math.PI / 3);
                    x.FillRect(-r * 0.27 * k, -r * k, r * 0.54 * k, r * 2 * k);
                }
            }
            x.Restore();
        }

        /// Yellow and red stripes, rising to the middle of the van, with a plate of words on them.
        public static Action<Pen, double, double> Chevrons(string text, int up) => (x, w, h) =>
        {
            x.fillStyle = "#e7c21f";
            x.FillRect(0, 0, w, h);
            x.strokeStyle = RED;
            x.lineWidth = 38;
            for (var i = -6; i < 9; i++)
            {
                x.BeginPath();
                x.MoveTo(-30, i * 92 + (up > 0 ? w : 0));
                x.LineTo(w + 30, i * 92 + (up > 0 ? 0 : w));
                x.Stroke();
            }
            x.fillStyle = "#f4f2ea";
            x.FillRect(28, h * 0.36, w - 56, h * 0.3);
            x.strokeStyle = "#17181b";
            x.lineWidth = 6;
            x.StrokeRect(28, h * 0.36, w - 56, h * 0.3);
            x.fillStyle = "#17181b";
            Words(x, text, w / 2, h * 0.52, text.Length > 6 ? 56 : 70);
        };

        /// `plain`: only what a real one says, for a real call that is played straight.
        internal static Table<Material> AmbulanceSigns(bool plain)
        {
            return new Table<Material> { ["side"] = Sign(1024, 400, (x, w, _) =>
            {
                x.fillStyle = RED;
                x.FillRect(0, 246, w, 62);
                x.fillStyle = BLUE;
                x.FillRect(0, 316, w, 16);
                Star(x, 150, 124, 104);
                x.fillStyle = RED;
                Words(x, plain ? "EMERGENCY" : "PAID LEAVE EMS", 640, 76, 88);
                x.fillStyle = BLUE;
                Words(x, plain ? "MEDICAL SERVICES" : "YOU CALLED. WE WERE AT LUNCH.", 640, 146, 37);
                Words(x, "MEDIC 7", 640, 204, 52);
                x.fillStyle = "#ffffff";
                Words(x, plain ? "AMBULANCE" : "EMERGENCY  ·  AMBULANCE  ·  $4,800 PER MILE", w / 2, 279, 36);
            }), ["nose"] = Sign(512, 96, (x, w, h) =>
            {
                x.Translate(w, 0);
                x.Scale(-1, 1);
                x.fillStyle = RED;
                x.FillRect(0, 0, w, h);
                x.fillStyle = "#ffffff";
                Words(x, "AMBULANCE", w / 2, h / 2 + 4, 74);
            }), ["over"] = Sign(768, 110, (x, w, h) =>
            {
                x.fillStyle = RED;
                x.FillRect(0, 0, w, h);
                x.fillStyle = "#ffffff";
                Words(x, "AMBULANCE", w / 2, h / 2 + 5, 92);
            }), ["cab"] = Sign(256, 256, (x, w, _) =>
            {
                Star(x, w / 2, 96, 78);
                x.fillStyle = RED;
                Words(x, "MEDIC 7", w / 2, 220, 52);
            }), ["left"] = Sign(384, 344, Chevrons(plain ? "KEEP" : "OUT OF", 1)), ["right"] = Sign(384, 344, Chevrons(plain ? "BACK" : "NETWORK", -1)), ["inside"] = Sign(512, 128, (x, w, h) =>
            {
                x.fillStyle = "#e7c21f";
                x.FillRect(0, 0, w, h);
                x.strokeStyle = x.fillStyle = "#17181b";
                x.lineWidth = 8;
                x.StrokeRect(8, 8, w - 16, h - 16);
                Words(x, plain ? "SEAT BELTS ON" : "TIPS APPRECIATED", w / 2, h / 2 + 3, 46);
            }) };
        }

        internal static Table<Material> EngineSigns()
        {
            const string paint = "#b81f18";
            return new Table<Material>
            {
                ["band"] = Sign(1024, 72, (x, w, h) =>
                {
                    x.fillStyle = "#f1efe6";
                    x.FillRect(0, 0, w, h);
                    x.fillStyle = paint;
                    x.strokeStyle = "#f1efe6";
                    Edged(x, "PAID LEAVE FIRE DEPARTMENT", w / 2, h / 2 + 2, 56);
                }),
                // A gold badge with the number in it, and what they promise.
                ["door"] = Sign(256, 256, (x, w, _) =>
                {
                    x.Translate(w / 2, 104);
                    x.fillStyle = "#e2ad35";
                    for (var i = 0; i < 4; i++)
                    {
                        x.Rotate(Math.PI / 2);
                        x.BeginPath();
                        x.MoveTo(-16, -20);
                        x.LineTo(-46, -88);
                        x.QuadraticCurveTo(0, -72, 46, -88);
                        x.LineTo(16, -20);
                        x.Fill();
                    }
                    x.BeginPath();
                    x.Arc(0, 0, 44, 0, 7);
                    x.Fill();
                    x.fillStyle = "#f1efe6";
                    x.BeginPath();
                    x.Arc(0, 0, 35, 0, 7);
                    x.Fill();
                    x.fillStyle = paint;
                    x.strokeStyle = "#f1efe6";
                    Edged(x, "1", 0, 3, 60);
                    x.SetTransform(1, 0, 0, 1, 0, 0);
                    x.fillStyle = "#e2ad35";
                    x.strokeStyle = "#5a0f0b";
                    Edged(x, "ENGINE 1", w / 2, 220, 40);
                }),
                // The back: chevrons, and the only sign on it anybody reads.
                ["back"] = Sign(512, 384, (x, w, h) =>
                {
                    x.fillStyle = "#e7c21f";
                    x.FillRect(0, 0, w, h);
                    x.strokeStyle = "#c4231a";
                    x.lineWidth = 34;
                    for (var i = -1; i < 9; i++)
                    {
                        var y = i * 84;
                        x.BeginPath();
                        x.MoveTo(-20, y + w / 2 + 20);
                        x.LineTo(w / 2, y);
                        x.LineTo(w + 20, y + w / 2 + 20);
                        x.Stroke();
                    }
                    x.fillStyle = "#f1efe6";
                    x.FillRect(96, 108, 320, 150);
                    x.strokeStyle = "#17181b";
                    x.lineWidth = 6;
                    x.StrokeRect(96, 108, 320, 150);
                    x.fillStyle = "#17181b";
                    x.strokeStyle = "#f1efe6";
                    Edged(x, "KEEP BACK", 256, 150, 46);
                    Edged(x, "WE ROLL", 256, 210, 56);
                }),
                ["nose"] = Sign(512, 64, (x, w, h) =>
                {
                    x.fillStyle = "#e2ad35";
                    x.strokeStyle = "#5a0f0b";
                    Edged(x, "PAID LEAVE", w / 2, h / 2 + 2, 48);
                }),
            };
        }
    }
}
