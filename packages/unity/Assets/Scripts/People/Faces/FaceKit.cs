using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using Mesh = PaidLeave.Three.Mesh;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    using Filter = PaidLeave.Three.Filter;
    /// The drawings of the stamped faces, one for each mood (the first half of faceKit.ts).
    static class FaceStamps
    {
        internal const int W = 320, H = 384;
        /// The picture's size and centre on the head.
        internal const double SizeX = 0.2, SizeY = 0.24, CentreY = 0.16;
        const string Ink = "#17100d";
        /// Dots per rig unit.
        const double U = W / SizeX, Pi = Math.PI;
        const double EyeX = 0.057, EyeY = 0.186, BrowY = 0.226, MouthY = 0.072;
        static double Px(double x) => (0.5 + x / SizeX) * W;
        static double Py(double y) => (0.5 - (y - CentreY) / SizeY) * H;
        static readonly (double x, double y, double r)[] Drops = { (0.084, 0.236, 0.008), (-0.088, 0.21, 0.006) };
        static readonly (double x, double y, double r, double a)[] Warm = { (0, 0.124, 0.036, 0.75), (0.07, 0.125, 0.03, 0.4), (-0.07, 0.125, 0.03, 0.4) };

        static void Line(Pen g, double w, string color = Ink)
        {
            g.strokeStyle = color;
            g.lineWidth = w * U;
        }
        /// A dot eye with a glint. "open" below 1 squashes it.
        static void Eye(Pen g, double s, double open = 1, double size = 1)
        {
            // Bigger eyes set wider and a touch uneven, the cheap kind of funny.
            double k = (aged ? 1.02 : 1.3) * size;
            if (aged) open *= 0.8;
            double ex = Px(s * (EyeX + 0.006));
            double ey = Py(EyeY + (s > 0 ? 0.004 : 0));
            g.fillStyle = Ink;
            g.BeginPath();
            g.Ellipse(ex, ey, 0.0135 * U * k, 0.019 * U * open * k, 0, 0, 7);
            g.Fill();
            g.fillStyle = "#fff";
            g.BeginPath();
            g.Arc(ex - 0.004 * U, ey - 0.007 * U * open, 0.0042 * U, 0, 7);
            g.Fill();
        }
        /// Drawing an old face: thin grey brows, smaller eyes under heavy lids.
        static bool aged;
        /// A brow: "tilt" > 0 lifts the inner end (worried), < 0 drops it (angry).
        static void Brow(Pen g, double s, double tilt = 0, double lift = 0, double thick = 0.0085)
        {
            double by = Py(BrowY + lift);
            Line(g, thick * (aged ? 0.75 : 1), aged ? "#6d5f57" : Ink);
            g.BeginPath();
            g.MoveTo(Px(s * 0.034), by + (0.002 - tilt) * U);
            g.QuadraticCurveTo(Px(s * 0.058), by - 0.007 * U, Px(s * 0.08), by + (0.002 + tilt) * U);
            g.Stroke();
        }
        /// A mouth line: "curve" > 0 smiles, < 0 frowns.
        static void Mouth(Pen g, double curve, double half = 0.032, double slant = 0)
        {
            double my = Py(MouthY);
            Line(g, 0.0055);
            g.BeginPath();
            g.MoveTo(Px(-half), my - (curve * 0.4 + slant) * U);
            g.QuadraticCurveTo(Px(0), my + curve * U, Px(half), my - (curve * 0.4 - slant) * U);
            g.Stroke();
        }

        /// Four dumb resting faces, one per person.
        static void Goofy(Pen g, int quirk)
        {
            double my = Py(MouthY);
            if (quirk == 0)
            {
                // a lopsided grin with one buck tooth
                for (var s = 1; s >= -1; s -= 2)
                {
                    Eye(g, s);
                    Brow(g, s, 0, 0.004);
                }
                Mouth(g, 0.024, 0.052, 0.008);
                g.fillStyle = "#fffbe8";
                g.strokeStyle = Ink;
                g.lineWidth = 0.003 * U;
                g.BeginPath();
                g.Rect(Px(-0.012), my + 0.017 * U, 0.02 * U, 0.024 * U);
                g.Fill();
                g.Stroke();
            }
            else if (quirk == 1)
            {
                // one big eye, one small, tongue out
                Eye(g, 1, 1, 1.35);
                Eye(g, -1, 1, 0.7);
                Brow(g, 1, 0, 0.016);
                Brow(g, -1, -0.004, -0.004);
                Mouth(g, 0.012, 0.04, -0.006);
                g.fillStyle = "#e8748a";
                g.strokeStyle = Ink;
                g.lineWidth = 0.003 * U;
                g.BeginPath();
                g.Ellipse(Px(0.014), my + 0.022 * U, 0.015 * U, 0.02 * U, 0, 0, 7);
                g.Fill();
                g.Stroke();
            }
            else if (quirk == 2)
            {
                // half asleep: heavy lids, flat brows, a mouth that gave up
                for (var s = 1; s >= -1; s -= 2)
                {
                    Eye(g, s, 0.5, 1.1);
                    Line(g, 0.008);
                    g.BeginPath();
                    g.MoveTo(Px(s * 0.036), Py(EyeY + 0.022));
                    g.LineTo(Px(s * 0.094), Py(EyeY + 0.022));
                    g.Stroke();
                }
                Mouth(g, -0.002, 0.03, 0.007);
            }
            else
            {
                // a huge open laugh full of teeth
                for (var s = 1; s >= -1; s -= 2)
                {
                    Eye(g, s, 1, 1.1);
                    Brow(g, s, 0.004, 0.012);
                }
                g.fillStyle = "#3a1418";
                g.strokeStyle = Ink;
                g.lineWidth = 0.004 * U;
                g.BeginPath();
                g.MoveTo(Px(-0.058), my - 0.012 * U);
                g.QuadraticCurveTo(Px(0), my + 0.07 * U, Px(0.058), my - 0.012 * U);
                g.ClosePath();
                g.Fill();
                g.Stroke();
                g.fillStyle = "#fffbe8";
                g.FillRect(Px(-0.044), my - 0.009 * U, 0.088 * U, 0.013 * U);
            }
        }

        static void Draw(Pen g, string face, string skin, bool dark, int quirk = 0)
        {
            g.lineCap = "round";
            g.lineJoin = "round";
            if (dark)
            {
                // Ink alone sinks into dark skin: a pale edge under every stroke keeps the face readable.
                g.shadowColor = "rgba(255,214,180,0.5)";
                g.shadowOffsetY = 0.0022 * U;
            }
            switch (face)
            {
                case "calm":
                    Goofy(g, quirk);
                    break;
                case "nervous":
                    for (var s = 1; s >= -1; s -= 2)
                    {
                        Eye(g, s, 0.85);
                        Brow(g, s, 0.009, 0.006);
                    }
                    // a wobbly line of a mouth
                    Line(g, 0.0055);
                    g.BeginPath();
                    g.MoveTo(Px(-0.026), Py(MouthY));
                    g.BezierCurveTo(
                        Px(-0.012),
                        Py(MouthY + 0.008),
                        Px(0.012),
                        Py(MouthY - 0.008),
                        Px(0.026),
                        Py(MouthY)
                    );
                    g.Stroke();
                    // sweat on the brow
                    g.fillStyle = "#9ad8ff";
                    foreach (var (x, y, r) in Drops)
                    {
                        g.BeginPath();
                        g.MoveTo(Px(x), Py(y + r * 2.2));
                        g.QuadraticCurveTo(Px(x + r * 1.5), Py(y - r * 0.4), Px(x), Py(y - r));
                        g.QuadraticCurveTo(Px(x - r * 1.5), Py(y - r * 0.4), Px(x), Py(y + r * 2.2));
                        g.Fill();
                    }
                    break;
                case "drunk":
                {
                    // a red nose and warm cheeks, under everything else
                    foreach (var (x, y, r, a) in Warm)
                    {
                        var gr = g.CreateRadialGradient(Px(x), Py(y), 0, Px(x), Py(y), r * U);
                        gr.AddColorStop(0, "rgba(214,58,58," + Text(a) + ")");
                        gr.AddColorStop(1, "rgba(214,58,58,0)");
                        g.fillStyle = gr;
                        g.FillRect(0, 0, W, H);
                    }
                    for (var s = 1; s >= -1; s -= 2)
                    {
                        Eye(g, s);
                        // heavy lids: skin over the top half, with a lid line
                        g.fillStyle = skin;
                        g.FillRect(Px(s * EyeX) - 0.02 * U, Py(EyeY) - 0.024 * U, 0.04 * U, 0.024 * U);
                        Line(g, 0.005);
                        g.BeginPath();
                        g.MoveTo(Px(s * EyeX) - 0.017 * U, Py(EyeY));
                        g.LineTo(Px(s * EyeX) + 0.017 * U, Py(EyeY));
                        g.Stroke();
                        Brow(g, s, s * 0.004, s > 0 ? 0.006 : -0.002);
                    }
                    Mouth(g, 0.012, 0.034, 0.006); // a crooked grin
                    break;
                }
                case "hostile":
                    for (var s = 1; s >= -1; s -= 2)
                    {
                        Eye(g, s, 0.8);
                        Brow(g, s, -0.012, -0.012, 0.012);
                    }
                    Mouth(g, -0.01, 0.03);
                    break;
                case "pain":
                    for (var s = 1; s >= -1; s -= 2)
                    {
                        // eyes screwed shut
                        Line(g, 0.0065);
                        g.BeginPath();
                        g.MoveTo(Px(s * (EyeX + 0.015)), Py(EyeY + 0.012));
                        g.LineTo(Px(s * (EyeX - 0.013)), Py(EyeY));
                        g.LineTo(Px(s * (EyeX + 0.015)), Py(EyeY - 0.012));
                        g.Stroke();
                        Brow(g, s, 0.012, 0.004, 0.011);
                    }
                    // gritted teeth
                    g.fillStyle = "#f1ece2";
                    Line(g, 0.005);
                    g.BeginPath();
                    g.RoundRect(Px(-0.03), Py(MouthY + 0.012), 0.06 * U, 0.024 * U, 0.008 * U);
                    g.Fill();
                    g.Stroke();
                    Line(g, 0.003);
                    g.BeginPath();
                    g.MoveTo(Px(-0.03), Py(MouthY));
                    g.LineTo(Px(0.03), Py(MouthY));
                    for (var i = -1; i <= 1; i++)
                    {
                        var x = i * 0.015;
                        g.MoveTo(Px(x), Py(MouthY + 0.012));
                        g.LineTo(Px(x), Py(MouthY - 0.012));
                    }
                    g.Stroke();
                    break;
                case "out":
                    for (var s = 1; s >= -1; s -= 2)
                    {
                        Line(g, 0.0065);
                        g.BeginPath();
                        for (var d = 1; d >= -1; d -= 2)
                        {
                            g.MoveTo(Px(s * EyeX - 0.013), Py(EyeY + d * 0.013));
                            g.LineTo(Px(s * EyeX + 0.013), Py(EyeY - d * 0.013));
                        }
                        g.Stroke();
                        Brow(g, s, 0.004, -0.004);
                    }
                    g.fillStyle = Ink;
                    g.BeginPath();
                    g.Ellipse(Px(0.003), Py(MouthY), 0.012 * U, 0.01 * U, 0, 0, 7);
                    g.Fill();
                    break;
            }
        }

        // Keep the brows, eyes and cheeks of the original mood. Replace only the mouth area.
        static void Speak(Pen g, int amount, string face)
        {
            int step = amount & 3, lips = amount >> 2;
            double y = Py(MouthY - 0.005);
            double radius = (step == 0 ? 0 : step == 1 ? 0.005 : step == 2 ? 0.011 : 0.017) * FaceMouth.Tall(lips) * U;
            double width = (face == "nervous" ? 0.024 : face == "hostile" ? 0.039 : 0.033) * FaceMouth.Wide(lips) * U;
            g.Save();
            g.shadowColor = "transparent";
            g.ClearRect(0, Py(0.093), W, H - Py(0.093));
            g.BeginPath();
            g.Ellipse(Px(0), y, width, radius, 0, 0, Pi * 2);
            g.fillStyle = "#38151a";
            g.Fill();
            Line(g, 0.003);
            g.Stroke();
            g.Clip();
            g.fillStyle = "#fff2d7";
            g.FillRect(Px(0) - width, y - radius, width * 2, Min(0.006 * U, radius * 0.45));
            if (step > 1)
            {
                g.BeginPath();
                g.fillStyle = "#d46b70";
                g.Ellipse(Px(0.003), y + radius, width * 0.72, radius * 0.48, 0, 0, Pi * 2);
                g.Fill();
            }
            g.Restore();
        }

        /// Lashes flicked up over each eye and two rosy cheeks: reads as a woman's face from across the street.
        internal static void Lashes(Pen g, string face)
        {
            if (face != "out")
            {
                Line(g, 0.0042);
                g.lineCap = "round";
                for (var s = 1; s >= -1; s -= 2)
                {
                    double ex = s * (EyeX + 0.006);
                    double top = EyeY + (s > 0 ? 0.004 : 0) + 0.024;
                    for (var k = -1; k <= 1; k++)
                    {
                        g.BeginPath();
                        g.MoveTo(Px(ex + s * k * 0.009), Py(top - Abs(k) * 0.004));
                        g.LineTo(Px(ex + s * (k * 0.014 + 0.006)), Py(top + 0.013 - Abs(k) * 0.004));
                        g.Stroke();
                    }
                }
            }
            g.fillStyle = "rgba(214, 70, 90, 0.35)";
            for (var s = 1; s >= -1; s -= 2)
            {
                g.BeginPath();
                g.Ellipse(Px(s * 0.075), Py(0.128), 0.017 * U, 0.011 * U, 0, 0, 7);
                g.Fill();
            }
        }

        /// Red lips under whatever mouth the mood draws on top.
        internal static void Lipstick(Pen g, string face, bool old = false)
        {
            if (face == "out") return;
            // An older woman's has mostly worn off since breakfast.
            g.fillStyle = old ? "rgba(176, 72, 80, 0.55)" : "rgba(196, 38, 62, 0.9)";
            g.BeginPath();
            g.Ellipse(Px(0), Py(MouthY + 0.002), 0.03 * U, 0.012 * U, 0, 0, 7);
            g.Fill();
        }

        /// The years: soft lines in the skin's own darker shade, under whatever the face is doing.
        internal static void Age(Pen g, bool dark)
        {
            g.Save();
            g.shadowColor = "transparent";
            g.lineCap = "round";
            var ink = dark ? "rgba(20,8,4,0.45)" : "rgba(120,52,34,0.5)";
            void Stroke(double w, double ax, double ay, double bx, double by, double cx, double cy)
            {
                Line(g, w, ink);
                g.BeginPath();
                g.MoveTo(Px(ax), Py(ay));
                g.QuadraticCurveTo(Px(bx), Py(by), Px(cx), Py(cy));
                g.Stroke();
            }
            for (var s = 1; s >= -1; s -= 2)
            {
                Stroke(0.0032, s * 0.036, 0.118, s * 0.056, 0.103, s * 0.055, 0.08); // beside the mouth
                Stroke(0.003, s * 0.045, 0.156, s * 0.063, 0.147, s * 0.08, 0.157); // under the eyes
                for (var k = -1; k <= 1; k++)
                    Stroke(0.0026, s * 0.09, 0.186 + k * 0.006, s * 0.094, 0.186 + k * 0.01, s * 0.099, 0.186 + k * 0.016);
            }
            Stroke(0.0026, -0.04, 0.258, 0, 0.258 + 0.005, 0.04, 0.258);
            Stroke(0.0026, -0.04, 0.268, 0, 0.268 + 0.005, 0.04, 0.268);
            for (var s = 1; s >= -1; s -= 2)
            {
                Stroke(0.0034, s * 0.044, 0.064, s * 0.05, 0.052, s * 0.042, 0.043); // the jowl
                Stroke(0.0026, s * 0.042, 0.149, s * 0.06, 0.137, s * 0.078, 0.149); // a second bag
            }
            for (var x = -0.014; x < 0.02; x += 0.014) Stroke(0.0018, x, 0.094, x * 1.1, 0.09, x * 1.15, 0.085); // over the lip
            g.fillStyle = dark ? "rgba(150,50,40,0.18)" : "rgba(196,84,70,0.2)";
            for (var i = 0; i < 3; i++)
            {
                var x = i == 0 ? 0.074 : i == 1 ? -0.074 : 0;
                g.BeginPath();
                g.Ellipse(Px(x), Py(x != 0 ? 0.124 : 0.12), (x != 0 ? 0.021 : 0.013) * U, (x != 0 ? 0.014 : 0.01) * U, 0, 0, 7);
                g.Fill();
            }
            g.Restore();
        }
        /// A heavy lid, down at the outer corner.
        static void Lid(Pen g, double s)
        {
            Line(g, 0.004);
            g.BeginPath();
            g.MoveTo(Px(s * 0.044), Py(EyeY + 0.018));
            g.QuadraticCurveTo(Px(s * 0.064), Py(EyeY + 0.028), Px(s * 0.09), Py(EyeY + 0.008));
            g.Stroke();
        }

        /// A whole stamped face.
        internal static void Stamp(Pen g, string face, int skin, bool dark, int quirk, int opening, bool fem, bool old)
        {
            if (old) Age(g, dark);
            if (fem) Lipstick(g, face, old);
            aged = old;
            if (old && face == "calm")
            {
                // Unimpressed, on the whole.
                for (var s = 1; s >= -1; s -= 2)
                {
                    Eye(g, s, 0.95);
                    Brow(g, s, 0.002, s > 0 ? 0.003 : 0);
                    Lid(g, s);
                }
                Mouth(g, -0.004, 0.03, 0.002);
            }
            else Draw(g, face, "#" + skin.ToString("x").PadLeft(6, '0'), dark, quirk);
            aged = false;
            if (fem && !old) Lashes(g, face);
            if (opening != 0) Speak(g, opening, face);
        }
    }

    /// The head the face sits on, and the material slots of its corners as they stand (three to a corner).
    public sealed class FaceHead
    {
        public Mesh mesh;
        public float[] slots;
        /// The same head before anything was shot out of it.
        public BufferGeometry whole;
        public float[] wholeSlots;
    }

    /// Faces by mood: a flat picture wrapped onto the skin of the sculpted head, so it stays crisp at any distance (faceKit.ts).
    public sealed class FaceKit
    {
        /// What wounds have taken out of a face (`tornFace` in faceTorn.ts): the head's shape as it is now, and its slots. Nobody set it: nothing.
        public static Func<BufferGeometry, float[], ITorn> TornFace;

        static readonly Dictionary<string, PersonPaint> paints = new Dictionary<string, PersonPaint>();
        static bool Dark(int skin) => new Color(skin).GetHSL().l < 0.3;
        /// One material per picture, shared by everyone wearing that face (the drunk face is per skin colour).
        static PersonPaint Paint(string face, int skin, int quirk = 0, int opening = 0, bool fem = false, bool old = false)
        {
            var dark = Dark(skin);
            var q = face == "calm" ? quirk : 0;
            var key = (face == "drunk" ? face + "|" + skin : face + "|" + (dark ? "true" : "false")) + "|" + q + "|" + opening + (fem ? "|f" : "") + (old ? "|o" : "");
            if (paints.TryGetValue(key, out var m)) return m;
            var canvas = new Page();
            var g = canvas.GetContext();
            canvas.width = FaceStamps.W;
            canvas.height = FaceStamps.H;
            FaceStamps.Stamp(g, face, skin, dark, q, opening, fem, old);
            return paints[key] = new PersonPaint
            {
                map = new CanvasTexture(canvas) { srgb = true, anisotropy = 8 },
                gradientMap = BodyPaints.Gradient,
                transparent = true,
                opacity = 1,
                depthWrite = false,
                polygonOffset = true,
                polygonOffsetFactor = -4,
                polygonOffsetUnits = -4,
            };
        }

        /// Share the existing picture: only where it is read from near each dot eye moves. A few of these per material, however many people share it.
        static readonly ConditionalWeakTable<PersonPaint, Dictionary<int, PersonPaint>> variants = new ConditionalWeakTable<PersonPaint, Dictionary<int, PersonPaint>>();
        static PersonPaint EyesOn(PersonPaint m, int eyes)
        {
            var set = variants.GetOrCreateValue(m);
            if (set.TryGetValue(eyes, out var had)) return had;
            var to = eyes != 0 ? (PersonPaint)m.Clone() : m;
            to.eyes = new Vector2(eyes < 2 ? eyes * 0.033 : 0, eyes == 3 ? 7 : eyes == 2 ? 2.2 : 1);
            return set[eyes] = to;
        }

        /// Slots the face may be drawn on: bare skin and the features sculpted into it.
        static bool OnFace(double s) => s == Slot.Skin || s == Slot.EyeWhite || s == Slot.Iris || s == Slot.Pupil || s == Slot.Lid || s == Slot.Lip || s == Slot.LipLine || s == Slot.Brow || s == Slot.Mouth;
        static readonly ConditionalWeakTable<BufferAttribute, BufferGeometry> wraps = new ConditionalWeakTable<BufferAttribute, BufferGeometry>();
        static readonly Vector3 centre = new Vector3(0, FaceStamps.CentreY, 0.13), size = new Vector3(FaceStamps.SizeX, FaceStamps.SizeY, 0.17);

        /// The patch of the head's skin the picture lands on (hats and open wounds are left out).
        static BufferGeometry Wrap(BufferGeometry src, float[] slots)
        {
            var position = src.GetAttribute("position");
            if (wraps.TryGetValue(position, out var had)) return had;
            var index = src.GetIndex();
            var kept = new List<int>();
            // Over a beard and the low edge of a fringe too, or the hair cuts pieces out of the mouth, brows and eyes. Not higher: forehead lines
            // don't belong on hair.
            bool SkinAt(int v)
            {
                double s = slots[v * 3];
                return OnFace(s) || ((s == Slot.Hair || s == Slot.HairDim) && position.GetY(v) < 0.25);
            }
            for (var i = 0; i < index.count; i += 3)
            {
                int a = index.array[i], b = index.array[i + 1], c = index.array[i + 2];
                // Front of the head only, and only skin.
                if (position.GetZ(a) < 0.04 || !SkinAt(a) || !SkinAt(b) || !SkinAt(c)) continue;
                kept.Add(a);
                kept.Add(b);
                kept.Add(c);
            }
            // The head sits unturned in the neck pivot: its space is the picture's.
            var g = Decal.Make(position, src.GetAttribute("normal"), kept, centre, size);
            wraps.Add(position, g);
            return g;
        }

        readonly Func<FaceHead> head;
        readonly int quirk;
        readonly bool living;
        bool fem, old;
        /// A single picture used over and over, only for bodies with a speaking part.
        PersonPaint live;
        string last = "", shown = "calm";
        int opening, eyes, skin;
        Mesh on;
        BufferGeometry geometryOf;
        readonly BufferGeometry pristine;
        /// Every mesh, for hiding with the body.
        public readonly Mesh[] meshes;
        readonly Mesh mesh;
        /// What wounds have taken out of the face (none: null). A new one after every shot.
        public ITorn torn { get; private set; }

        /// `living`: a living face keeps its whole picture and rubs the holes out of it; a stamped one loses its skin.
        public FaceKit(Func<FaceHead> head, int skin, int quirk = 0, bool fem = false, bool old = false, bool living = false)
        {
            (this.head, this.skin, this.quirk, this.fem, this.old, this.living) = (head, skin, quirk, fem, old, living);
            mesh = new Mesh(new BufferGeometry(), Paint(shown, skin, quirk, 0, fem, old)) { castShadow = false, receiveShadow = true };
            meshes = new[] { mesh };
            Sync();
            pristine = mesh.geometry;
        }

        /// Re-wraps the face when the head was rebuilt or carved. Cheap when nothing changed.
        public void Sync()
        {
            var h = head();
            if (h.mesh == on && h.mesh.geometry == geometryOf) return;
            if (h.mesh != on) h.mesh.Add(mesh);
            on = h.mesh;
            geometryOf = h.mesh.geometry;
            if (living)
            {
                mesh.geometry = Wrap(h.whole, h.wholeSlots);
                torn = geometryOf == h.whole ? null : TornFace?.Invoke(geometryOf, h.slots);
                return;
            }
            var was = mesh.geometry;
            mesh.geometry = Wrap(geometryOf, h.slots);
            // A wounded head's face belongs to this body alone: free it once the head has moved on (the shared unhurt one is kept).
            if (was != mesh.geometry && was != pristine) was.Dispose();
        }

        public void DisposePerformance()
        {
            live?.map?.Dispose();
            live?.Dispose();
            live = null;
            last = "";
        }

        void Wear() => mesh.material = EyesOn(Paint(shown, skin, quirk, opening, fem, old), eyes);

        /// `amount`: how far the mouth is open and the shape of the lips in one number. `motion`: where the eyes are (-1 to 3).
        public void Set(string wanted, int amount = 0, int motion = 0, Performance performance = null)
        {
            var face = wanted ?? "calm";
            var next = face == "out" ? 0 : Math.Max(0, amount);
            var gaze = face == "calm" || face == "nervous" || face == "hostile" ? motion : 0;
            if (performance != null)
            {
                var key = performance.key + "/" + next + "/" + gaze + "/" + skin;
                if (last == key) return;
                if (live == null)
                {
                    var canvas = new Page { width = FaceStamps.W, height = FaceStamps.H };
                    live = (PersonPaint)Paint("calm", skin).Clone();
                    // three.js leaves what is done to a shader out of a copy.
                    live.eyes = null;
                    live.map = new CanvasTexture(canvas) { srgb = true, generateMipmaps = false, minFilter = Filter.Linear };
                }
                var g = live.map.source.canvas.GetContext();
                Expressions.DrawPerformance(g, performance, next, gaze, Dark(skin), old);
                if (performance.held || old)
                {
                    // Behind the ink, so the drawn features stay on top.
                    g.globalCompositeOperation = "destination-over";
                    if (fem && !old) FaceStamps.Lashes(g, face);
                    if (fem && old) FaceStamps.Lipstick(g, face, true);
                    if (old) FaceStamps.Age(g, Dark(skin));
                    g.globalCompositeOperation = "source-over";
                }
                live.map.needsUpdate = true;
                mesh.material = live;
                last = key;
                return;
            }
            if (last == "" && face == shown && opening == next && eyes == gaze) return;
            last = "";
            eyes = gaze;
            opening = next;
            shown = face;
            Wear();
        }
        public void SetSkin(int hex)
        {
            if (hex == skin) return;
            skin = hex;
            last = "";
            Wear();
        }
        /// Lines round the eyes, across the forehead and beside the mouth.
        public void SetOld(bool now)
        {
            if (now == old) return;
            old = now;
            last = "";
            Wear();
        }
        /// A woman's face: lashes and rosy cheeks on every mood.
        public void SetFem(bool now)
        {
            if (now == fem) return;
            fem = now;
            last = "";
            Wear();
        }
    }
}
