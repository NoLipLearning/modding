using System;
using System.Collections.Generic;
using System.Linq;
using Newtonsoft.Json.Linq;
using PaidLeave.Front;
using static PaidLeave.Front.Draw;
using static PaidLeave.Front.Scale;
using static PaidLeave.Replay.FromHud;

namespace PaidLeave.Replay
{
    using Pen = PaidLeave.Front.Pen;

    /// Everything the words and marks over the video know of this moment (`OverlayState` in video/overlay.ts).
    public sealed class OverlayState
    {
        /// The bodycam being switched off by hand at the end of the call; null when it is not.
        public CamOffLook camOff;
        /// The bodycam is switched off mid-call (a scene script).
        public bool dark;
        /// And when and where it picks up, if the call skips ahead.
        public string later;
        /// intro, dispatch, play or outro.
        public string phase;
        /// Seconds into the current phase (drives the dispatch transcript).
        public double phaseT, t, speed = 1;
        public bool paused;
        /// Seconds of quiet footage just cut out (shown for a moment after the jump).
        public double jumped;
        public Freeze frozen;
        public double frozenEl;
        public BulletLook bullet;
        public bool orbit;
        /// Which camera the picture is from: body, dash, sec or dog.
        public string angle = "body";
        /// The security camera's tag, on a security shot ("QUIK FUEL").
        public string secTag;
        public List<Caption> captions = new List<Caption>();
        /// The player's "Caption size".
        public double captionPx = 22;
        /// The footage is the drone's right now.
        public JToken fpv;
        public Plan plan;
        /// Whose bodycam this is, on a co-op recording (else the default unit).
        public string unit;
        /// `review.outcome`
        public string outcome;
        public bool recording;
        public Lens camera;
        /// Where that part of a suspect is (hand, chest or head), or null when a wall, a shut door or a car hides it.
        public Func<string, int?, V3?> spot;
        public bool faceBlur;
        /// One line under the title card: call type, place and time.
        public string caption;
        /// Rendering a share clip: bodycam overlay and captions only, no player chrome.
        public bool clip;
        /// Where the player's buttons begin: captions and the radio's words end above it.
        public double floor = Draw.H;

        /// `ctx.getImageData`: x, y, wide and high in dots of the canvas; red, green, blue and see-through of every dot.
        /// Null (or giving null) when the picture is not on the page, as in Unity: then the lens makes the squares, from `face`.
        public Func<int, int, int, int, byte[]> dots;
        /// Given back: where the driver's face is hidden this time, or null.
        public FaceSquares face;

        /// What this file reads of `CamOffLook` (render/camOff.ts).
        public sealed class CamOffLook { public bool glitch, black, rec; }
        /// What this file reads of `BulletPose` (video/bulletCam.ts).
        public sealed class BulletLook { public double flight, distance; public bool pellet; }
        /// On the 1280x720 page, and how large one square is: what Lens.shader takes as `_PdFace` and `_PdSquare`.
        public sealed class FaceSquares { public double x, y, w, h, square; }

        /// The camera of three.js: where it is, how wide it sees, and its two matrices, column after column.
        public sealed class Lens
        {
            public V3 position;
            /// Upright, in degrees.
            public double fov;
            public double[] matrixWorldInverse, projectionMatrix;

            /// A camera at a place, turned by a quaternion (x, y, z, w).
            public static Lens At(V3 p, double[] turn, double fov, double aspect = W / H, double near = 0.03, double far = 400)
            {
                double x = turn[0], y = turn[1], z = turn[2], w = turn[3];
                var right = new V3(1 - 2 * (y * y + z * z), 2 * (x * y + w * z), 2 * (x * z - w * y));
                var up = new V3(2 * (x * y - w * z), 1 - 2 * (x * x + z * z), 2 * (y * z + w * x));
                var back = new V3(2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y));
                var tan = Math.Tan(Math.PI / 180 * 0.5 * fov);
                return new Lens
                {
                    position = p, fov = fov,
                    matrixWorldInverse = new[]
                    {
                        right.x, up.x, back.x, 0, right.y, up.y, back.y, 0, right.z, up.z, back.z, 0,
                        -V3.Dot(right, p), -V3.Dot(up, p), -V3.Dot(back, p), 1,
                    },
                    projectionMatrix = new[]
                    {
                        1 / (aspect * tan), 0, 0, 0, 0, 1 / tan, 0, 0,
                        0, 0, -(far + near) / (far - near), -1, 0, 0, -2 * far * near / (far - near), 0,
                    },
                };
            }

            /// `p.project(camera)`
            public V3 Project(V3 p) => Through(projectionMatrix, Through(matrixWorldInverse, p));
            static V3 Through(double[] e, V3 p)
            {
                var w = 1 / (e[3] * p.x + e[7] * p.y + e[11] * p.z + e[15]);
                return new V3((e[0] * p.x + e[4] * p.y + e[8] * p.z + e[12]) * w, (e[1] * p.x + e[5] * p.y + e[9] * p.z + e[13]) * w,
                    (e[2] * p.x + e[6] * p.y + e[10] * p.z + e[14]) * w);
            }
        }
    }

    /// The words, cards, rings and labels of the incident video (video/overlay.ts).
    public static class Overlay
    {
        public const string SealGold = "#c9a85a";
        const string Barlow = "\"Barlow\",sans-serif";
        /// Said and shown only when the player has opted in to face blur.
        public const string FaceObscured = "The driver's face has been obscured.";

        /// The drone's own display (`drawFpvHud` in hud/fpvHud.ts): the pen, the flight, the time, and where the player's buttons begin.
        public static Action<Pen, JToken, double, double> DrawFpvHud = (ctx, f, t, floor) => FpvHud.DrawFpvHud(ctx, FpvFacts.Read(PaidLeave.Front.Json.Parse(f.ToString(Newtonsoft.Json.Formatting.None))), t, false, null, floor);

        static (double x, double y)? Project(OverlayState.Lens cam, V3 p)
        {
            var v = cam.Project(p);
            if (v.z > 1) return null;
            return ((v.x * 0.5 + 0.5) * W, (-v.y * 0.5 + 0.5) * H);
        }

        /// Inverse of the shader's barrel lens, so circles land on the distorted image.
        static (double x, double y) ThroughLens((double x, double y) pt, double k)
        {
            const double a = W / H;
            double x = (pt.x / W - 0.5) * a, y = 0.5 - pt.y / H, dx = x, dy = y;
            for (var i = 0; i < 6; i++)
            {
                var s = (1 + k * (dx * dx + dy * dy)) / (1 + k * 0.5);
                dx = x / s;
                dy = y / s;
            }
            return ((dx / a + 0.5) * W, (0.5 - dy) * H);
        }

        public static void DrawSeal(Pen ctx, double x, double y, double r)
        {
            ctx.Save();
            ctx.Translate(x, y);
            ctx.StrokeStyle = SealGold;
            ctx.FillStyle = "#0d1424";
            ctx.LineWidth = 3;
            Star(ctx, 14, r, r * 0.86);
            ctx.Fill();
            ctx.Stroke();
            ctx.BeginPath();
            ctx.Arc(0, 0, r * 0.62, 0, 7);
            ctx.Stroke();
            ctx.FillStyle = SealGold;
            Star(ctx, 10, r * 0.46, r * 0.2);
            ctx.Fill();
            ctx.Restore();
        }
        static void Star(Pen ctx, int points, double far, double near)
        {
            ctx.BeginPath();
            for (var i = 0; i < points; i++)
            {
                var a = (double)i / points * Math.PI * 2 - Math.PI / 2;
                var rr = i % 2 != 0 ? near : far;
                ctx.LineTo(Math.Cos(a) * rr, Math.Sin(a) * rr);
            }
            ctx.ClosePath();
        }

        static void DrawWatermark(Pen ctx) => Txt(ctx, "GAME FOOTAGE — PAID LEAVE PD", 28, 40, 15, "rgba(255,255,255,.85)");

        /// Pixelates the driver's head; true when there really is a block over it.
        static bool PixelateHead(Pen ctx, OverlayState s)
        {
            if (!(s.spot("head", null) is V3 head) || !(Project(s.camera, head) is (double, double) pp)) return false;
            var p = ThroughLens(pp, BodycamPass.LensK);
            var dist = (s.camera.position - head).Length();
            if (dist < 0.3) return false;
            var size = Math.Min(260, Math.Max(12, 0.34 / dist * (H / 2) / Math.Tan(s.camera.fov / 2 * (Math.PI / 180))));
            var x0 = Js.Round(p.x - size / 2);
            var y0 = Js.Round(p.y - size / 2);
            var sz = Js.Round(size);
            if (x0 + sz < 0 || y0 + sz < 0 || x0 > W || y0 > H) return false;
            var cx = Math.Min(W - 1, Math.Max(0, x0));
            var cy = Math.Min(H - 1, Math.Max(0, y0));
            var cw = Math.Min(sz, W - cx);
            var ch = Math.Min(sz, H - cy);
            if (cw < 1 || ch < 1) return false;
            var b = Math.Max(4, Js.Round(sz / 6));
            s.face = new OverlayState.FaceSquares { x = cx, y = cy, w = Math.Ceiling(cw / b) * b, h = Math.Ceiling(ch / b) * b, square = b };
            // The canvas holds `Out` dots for each step of the page.
            var iw = (int)Math.Max(1, Js.Round(cw * Out));
            var ih = (int)Math.Max(1, Js.Round(ch * Out));
            var data = s.dots?.Invoke((int)Js.Round(cx * Out), (int)Js.Round(cy * Out), iw, ih);
            if (data == null) return true;
            var half = Math.Floor(b / 2);
            for (double by = 0; by < ch; by += b)
                for (double bx = 0; bx < cw; bx += b)
                {
                    var sx = (int)Math.Min(iw - 1, Js.Round((bx + Math.Min(half, cw - bx - 1)) * Out));
                    var sy = (int)Math.Min(ih - 1, Js.Round((by + Math.Min(half, ch - by - 1)) * Out));
                    var i = (sy * iw + sx) * 4;
                    ctx.FillStyle = $"rgb({data[i]},{data[i + 1]},{data[i + 2]})";
                    ctx.FillRect(cx + bx, cy + by, b, b);
                }
            return true;
        }

        static void TitleCard(Pen ctx, bool faceBlur, string caption, double floor)
        {
            ctx.FillStyle = "#04060b";
            ctx.FillRect(0, 0, W, H);
            DrawSeal(ctx, W / 2, 190, 70);
            Txt(ctx, "PAID LEAVE POLICE DEPARTMENT", W / 2, 315, 34, "#f2f2f2", "center", Display, "700");
            Txt(ctx, "CRITICAL INCIDENT BRIEFING", W / 2, 352, 22, SealGold, "center", Display);
            Txt(ctx, caption, W / 2, 400, 18, "#cfd3da", "center", Barlow, "500");
            ctx.StrokeStyle = "#ff5a4f";
            ctx.LineWidth = 2;
            ctx.StrokeRect(W / 2 - 300, 440, 600, faceBlur ? 96 : 64);
            Txt(ctx, "WARNING: THIS VIDEO CONTAINS GRAPHIC CONTENT", W / 2, 478, 20, "#ff7a70", "center", Display, "700");
            if (faceBlur) Txt(ctx, FaceObscured, W / 2, 510, 16, "#d8d8d8", "center", Barlow, "500");
            Txt(ctx, "Fictional agency. Footage generated from a game session.", W / 2, Math.Min(H - 120, floor - 14), 14, "rgba(255,255,255,.55)", "center");
        }

        /// What the camera's clock counts from now: a scene can move the time of day on.
        static string Now(OverlayState s) => FromRules.CallClock(s.plan.clockJumps ?? new List<Plan.Jump>(), s.t, s.plan.clock);
        /// Pseudo-random 0..1 that only depends on its inputs, so the waveform replays identically.
        static double Hash01(double a, double b)
        {
            var x = Math.Sin(a * 12.9898 + b * 78.233) * 43758.5453;
            return x - Math.Floor(x);
        }

        /// The dispatch call on black: radio waveform, with the transcript typing on as each line is spoken.
        static void DispatchCard(Pen ctx, OverlayState s)
        {
            ctx.FillStyle = "#000";
            ctx.FillRect(0, 0, W, H);
            var lines = s.plan.dispatch?.lines ?? new List<Plan.Said>();
            Txt(ctx, "PAID LEAVE DISPATCH", W / 2, 120, 26, "#f2f2f2", "center", Display, "700");
            Txt(ctx, $"RADIO TRAFFIC · CH 2 · {FromRules.ClockStr(0, false, s.plan.clock)}", W / 2, 150, 15, SealGold, "center", Display);
            var speaking = lines.Any(l => s.phaseT >= l.at && s.phaseT < l.at + FromRules.SpeechSeconds(l.text));
            const int bars = 56, bw = 12, gap = 8;
            const double x0 = W / 2 - bars * (bw + gap) / 2.0;
            var step = Math.Floor(s.phaseT * 14);
            ctx.FillStyle = speaking ? "#ffd34d" : "rgba(255,211,77,.35)";
            for (var i = 0; i < bars; i++)
            {
                var env = Math.Pow(Math.Sin((double)i / (bars - 1) * Math.PI), 0.7);
                var amp = speaking ? 0.12 + 0.88 * Hash01(i, step) : 0.04;
                var h = Math.Max(4, 150 * amp * env);
                ctx.FillRect(x0 + i * (bw + gap), 300 - h / 2, bw, h);
            }
            // All of it ends above the player's buttons: a long call starts higher, and then its first lines make room.
            var said = lines.Where(l => s.phaseT >= l.at).ToList();
            double High(Plan.Said l) => WrapLines(ctx, l.text, 980, 24).Count * 34 + 40;
            var room = s.floor - 16 + 34 + 40;
            var y = Math.Max(415, Math.Min(440, room - lines.Sum(High)));
            while (said.Count > 1 && y + said.Sum(High) > room) said.RemoveAt(0);
            foreach (var l in said)
            {
                var shown = Math.Min(1, (s.phaseT - l.at) / (FromRules.SpeechSeconds(l.text) * 0.85));
                var text = Js.Head(l.text, (int)Math.Ceiling(l.text.Length * shown));
                Txt(ctx, "DISPATCH", 150, y - 30, 14, SealGold, "left", Display, "700");
                foreach (var row in WrapLines(ctx, text, 980, 24))
                {
                    ctx.Font = "500 24px \"Barlow\",sans-serif";
                    ctx.FillStyle = "#e6e8ec";
                    ctx.TextAlign = "left";
                    ctx.FillText(row, 150, y);
                    y += 34;
                }
                y += 40;
            }
        }

        /// Where on the picture a ring goes, or null when what it is round is out of the frame or behind something.
        public static (V3 at, double x, double y)? InPicture(OverlayState s, string part, int? si = null)
        {
            if (!(s.spot(part, si) is V3 at) || !(Project(s.camera, at) is (double, double) pp)) return null;
            var p = ThroughLens(pp, BodycamPass.LensK);
            return p.x < 0 || p.y < 0 || p.x > W || p.y > H ? ((V3, double, double)?)null : (at, p.x, p.y);
        }
        static double RingSize(OverlayState s, V3 target) => Math.Min(140, Math.Max(26, 120 / (s.camera.position - target).Length()));
        static void Ring(Pen ctx, double x, double y, double r, string color, double width)
        {
            ctx.StrokeStyle = color;
            ctx.LineWidth = width;
            ctx.BeginPath();
            ctx.Arc(x, y, r, 0, 7);
            ctx.Stroke();
        }

        /// Department-style rings on the live footage: a white outer and a coloured inner ring, with a label.
        static void DrawHighlights(Pen ctx, OverlayState s, double words)
        {
            foreach (var h in s.plan.highlights)
            {
                var el = s.t - h.t;
                if (el < 0 || el > h.dur) continue;
                if (!(InPicture(s, h.target, h.si) is (V3, double, double) seen)) continue;
                var (target, x, y) = seen;
                var grow = 1 + 0.7 * Math.Max(0, 1 - el / 0.25);
                var fade = Math.Min(1, (h.dur - el) / 0.3);
                var r = RingSize(s, target) * grow;
                ctx.Save();
                ctx.GlobalAlpha = fade;
                Ring(ctx, x, y, r + 6, "#ffffff", 2);
                Ring(ctx, x, y, r, h.color, 4);
                var lx = Math.Min(W - 40, Math.Max(40, x));
                // Never on the subtitles, which end above the player's buttons.
                var ly = Math.Min(words - 18, y - r - 22 < 150 ? y + r + 30 : y - r - 22);
                ctx.Font = "700 18px \"Barlow Condensed\",sans-serif";
                var w = ctx.MeasureText(h.label) + 20;
                ctx.FillStyle = "rgba(0,0,0,.65)";
                ctx.FillRect(Math.Min(W - w - 8, Math.Max(8, lx - w / 2)), ly - 18, w, 28);
                Txt(ctx, h.label, Math.Min(W - w / 2 - 8, Math.Max(w / 2 + 8, lx)), ly + 2, 18, h.color, "center", Display, "700");
                ctx.Restore();
            }
        }

        static void SummaryCard(Pen ctx, OverlayState s)
        {
            ctx.FillStyle = "#04060b";
            ctx.FillRect(0, 0, W, H);
            DrawSeal(ctx, 120, 120, 46);
            Txt(ctx, "INCIDENT SUMMARY", 190, 112, 34, "#f2f2f2", "left", Display, "700");
            Txt(ctx, Upper(s.outcome), 190, 142, 18, SealGold, "left", Display);
            double y = 220;
            // With a press statement the summary takes the left column and the statement the right.
            var press = s.plan.press ?? new List<string>();
            if (press.Count > 0) PressPanel(ctx, press);
            var lines = s.plan.summary.Select(l => WrapLines(ctx, l, press.Count > 0 ? 560 : 980, 22)).ToList();
            // A long summary draws closer together, so that it ends above the newspaper.
            var room = (NewsTop(ctx, s) - 14 - y) / (lines.Sum(ls => ls.Count * 32 + 10) + 20);
            var tight = Math.Min(1, room);
            var size = Math.Min(22, Math.Floor(32 * tight * 0.8));
            foreach (var ls in lines)
            {
                foreach (var l in ls)
                {
                    ctx.Font = $"500 {(int)size}px \"Barlow\",sans-serif";
                    ctx.FillStyle = "#e6e8ec";
                    ctx.TextAlign = "left";
                    ctx.FillText(l, 150, y);
                    y += 32 * tight;
                }
                y += 10 * tight;
            }
            var o = s.plan.shots.Count(x => x.by == "officer");
            var d = s.plan.shots.Count(x => x.by == "driver");
            Txt(ctx, $"ROUNDS FIRED — OFFICER: {o}   DRIVER: {d}", 150, y + 20 * tight, 16, "#aab2c0");
            NewsClip(ctx, s);
        }

        /// The department's press statement, typed up on the right of the end card.
        static void PressPanel(Pen ctx, List<string> lines)
        {
            const double x = 760, w = 380, y = 70;
            ctx.Font = "500 17px \"Barlow\",sans-serif";
            var wrapped = lines.Select(l => WrapLines(ctx, l, w - 40, 17)).ToList();
            var h = 86.0 + wrapped.Sum(ls => ls.Count * 23 + 10);
            ctx.FillStyle = "#f4f1ea";
            ctx.FillRect(x, y, w, h);
            // Plain ink: the dark edge that `Txt` gives words over the footage made these unreadable on paper.
            ctx.TextAlign = "left";
            ctx.Font = $"700 19px {Display}";
            ctx.FillStyle = "#8a1c1c";
            ctx.FillText("FOR IMMEDIATE RELEASE", x + 20, y + 32);
            ctx.Font = $"500 16px {Display}";
            ctx.FillStyle = "#4a4a4a";
            ctx.FillText("Paid Leave PD · Office of Public Affairs", x + 20, y + 54);
            var ty = y + 84;
            ctx.FillStyle = "#1c1c1c";
            ctx.TextAlign = "left";
            foreach (var ls in wrapped)
            {
                foreach (var l in ls)
                {
                    ctx.Font = "500 17px \"Barlow\",sans-serif";
                    ctx.FillStyle = "#1c1c1c";
                    ctx.FillText(l, x + 20, ty);
                    ty += 23;
                }
                ty += 10;
            }
        }

        /// The fake local-news clipping along the bottom of the end card.
        /// Above the buttons, which covered its last line.
        static double NewsTop(Pen ctx, OverlayState s) =>
            Math.Min(H - 70, s.floor - 8) - (s.plan.news == null ? 0 : 84 + WrapLines(ctx, s.plan.news.headline, W - 340, 28).Count * 32);
        static void NewsClip(Pen ctx, OverlayState s)
        {
            var n = s.plan.news;
            if (n == null) return;
            const double x = 150, w = W - 300;
            var head = WrapLines(ctx, n.headline, w - 40, 28);
            var h = 84 + head.Count * 32;
            var y = NewsTop(ctx, s);
            ctx.FillStyle = "#ece6d6";
            ctx.FillRect(x, y, w, h);
            ctx.FillStyle = "#1a1812";
            ctx.FillRect(x + 20, y + 40, w - 40, 2);
            ctx.TextAlign = "left";
            ctx.Font = "italic 700 22px Georgia,serif";
            ctx.FillText(n.paper, x + 20, y + 30);
            ctx.Font = "700 26px Georgia,serif";
            for (var i = 0; i < head.Count; i++) ctx.FillText(head[i], x + 20, y + 74 + i * 32);
            ctx.Font = "italic 18px Georgia,serif";
            ctx.FillStyle = "#3d3a30";
            ctx.FillText(n.sub, x + 20, y + 74 + head.Count * 32 - 4);
        }

        static void Timeline(Pen ctx, OverlayState s)
        {
            const double x0 = 160, x1 = W - 160, y = 110;
            ctx.FillStyle = "rgba(0,0,0,.55)";
            ctx.FillRect(x0 - 8, y - 12, x1 - x0 + 16, 20);
            ctx.FillStyle = "rgba(255,255,255,.25)";
            ctx.FillRect(x0, y - 2, x1 - x0, 3);
            double Tx(double t) => x0 + (x1 - x0) * Math.Min(1, Math.Max(0, t / Math.Max(s.plan.duration, 1)));
            foreach (var sh in s.plan.shots)
            {
                ctx.FillStyle = sh.by == "officer" ? "#ffffff" : "#ff3b30";
                ctx.FillRect(Tx(sh.t) - 1.5, y - 9, 3, 16);
            }
            ctx.FillStyle = "#ffd34d";
            ctx.FillRect(Tx(s.t) - 2, y - 11, 4, 20);
            Txt(ctx, "SHOTS", x0 - 14, y + 5, 12, "#ddd", "right");
        }

        /// Draws the overlay; gives whether a face was pixelated this frame (where it is: `s.face`).
        public static bool DrawVideoOverlay(Pen ctx, OverlayState s)
        {
            var blurred = false;
            s.face = null;
            if (s.phase == "intro") TitleCard(ctx, s.faceBlur, s.caption, s.floor);
            else if (s.phase == "dispatch") DispatchCard(ctx, s);
            else if (s.phase == "outro") SummaryCard(ctx, s);
            else
            {
                blurred = Camera(ctx, s);
                var words = DrawCaptions(ctx, s.captions, s.t, Math.Min(H - 90, Math.Max(H / 2, s.floor - 18)), s.captionPx);
                var f = s.frozen;
                var black = s.camOff?.black == true;
                if (f == null && !s.orbit && !black && !s.dark) DrawHighlights(ctx, s, words);
                if (f != null && !s.orbit) FreezeFrame(ctx, s, f);
                if (s.bullet != null)
                {
                    var b = s.bullet;
                    var label = b.flight == 1 ? "IMPACT" : b.pellet ? "PRIMARY PELLET" : "BULLET CAM";
                    Txt(ctx, label + "   /   " + Js.Str(FromRules.Feet(b.distance)) + " FT", W / 2, 83, 22, "#ffd575", "center", Display, "700");
                }
                else if (s.orbit && f?.orbit != null) ShotPath(ctx, s, f);
                if (f == null && s.speed > 1 && !s.paused) Txt(ctx, $"▶▶ {Js.Str(s.speed)}×", 28, 70, 16, "#ffffff");
                if (f == null && s.speed < 1 && !s.paused) Txt(ctx, $"◀ SLOW MOTION {Js.Str(s.speed)}×", 28, 70, 16, "#ffd34d");
                if (s.paused) Txt(ctx, "❚❚ PAUSED", 28, 70, 16, "#ffffff");
                if (s.jumped != 0 && f == null)
                {
                    var all = Js.Round(s.jumped);
                    var m = Js.Str(Math.Floor(all / 60));
                    var sec = Js.Str(all % 60).PadLeft(2, '0');
                    Txt(ctx, $"▶▶ {m}:{sec} LATER", s.fpv != null ? 48 : 28, s.fpv != null ? 138 : 96, 16, "#ffffff", "left", Display, "700");
                }
                if (!s.clip) Timeline(ctx, s);
                // The bodycam, dash and other cameras print the time themselves.
                if (!s.clip && (s.orbit || s.dark || black))
                    Txt(ctx, FromRules.ClockStr(s.t, false, Now(s)), W - 34, 120, 13, "rgba(255,255,255,.6)", "right");
            }
            DrawWatermark(ctx);
            if (s.recording) Txt(ctx, "● REC", W - 34, H - 34, 16, "#ff5a4f", "right");
            return blurred;
        }

        /// What the camera that is on prints into its own picture. True: a face was pixelated.
        static bool Camera(Pen ctx, OverlayState s)
        {
            if (s.fpv == null && s.orbit) return false;
            if (s.fpv == null && (s.angle == "dash" || s.angle == "sec")) FromHud.LowRes(ctx);
            var blurred = s.faceBlur && PixelateHead(ctx, s);
            if (s.fpv != null) DrawFpvHud(ctx, s.fpv, s.t, s.floor);
            else if (s.angle == "dash") DrawDashcamOverlay(ctx, s.t, Now(s));
            else if (s.angle == "sec") DrawSecurityOverlay(ctx, s.t, Now(s), s.secTag ?? "CAM 2");
            else if (s.angle == "dog") DrawDogcamOverlay(ctx, s.t, Now(s));
            else if (s.camOff?.glitch == true) DrawStatic(ctx);
            else if (s.dark) DrawCameraOff(ctx, s.later);
            else if (s.camOff?.black != true) DrawBodycamOverlay(ctx, s.t, Now(s), s.unit, s.camOff?.rec ?? true);
            return blurred;
        }

        static void FreezeFrame(Pen ctx, OverlayState s, Freeze f)
        {
            Txt(ctx, "■ FREEZE FRAME", 28, 70, 15, "#ffd34d");
            if (!string.IsNullOrEmpty(f.target) && InPicture(s, f.target, f.si) is (V3, double, double) seen)
            {
                var (target, x, y) = seen;
                var r = RingSize(s, target) * (1 + 0.06 * Math.Sin(s.frozenEl * 6));
                Ring(ctx, x, y, r, f.color, 4);
                Txt(ctx, f.label, x, y - r - 14, 20, f.color, "center", Display, "700");
            }
            else Txt(ctx, f.label, W / 2, 160, 26, f.color, "center", Display, "700");
        }

        /// The reconstruction: the way the round went, drawn on as the camera goes round.
        static void ShotPath(Pen ctx, OverlayState s, Freeze f)
        {
            Txt(ctx, f.label, W / 2, 64, 20, "#9fd0ff", "center", Display, "700");
            var shot = f.orbit.shot;
            // A miss has no recorded endpoint. Never substitute a line to the driver's chest.
            if (!(shot?.Other("hit") is JObject hit) || !hit.ContainsKey("p")) return;
            V3 start = shot.Other("from").ToObject<V3>(), end = hit["p"].ToObject<V3>();
            var distance = (start - end).Length();
            // Eye-level hitscan: clip the portion inside the officer's head and hands.
            var skip = Math.Min(0.45, 1.1 / Math.Max(0.01, distance));
            var u = Math.Min(1, Math.Max(0, (s.frozenEl - 1.95) / 1.25));
            if (!(Project(s.camera, V3.Lerp(start, end, skip)) is (double, double) a)) return;
            if (!(Project(s.camera, V3.Lerp(start, end, skip + (1 - skip) * u)) is (double, double) b)) return;
            if (!(u > 0 && distance > 0.01)) return;
            ctx.Save();
            ctx.StrokeStyle = "#ffca55";
            ctx.LineWidth = 3;
            ctx.BeginPath();
            ctx.MoveTo(a.Item1, a.Item2);
            ctx.LineTo(b.Item1, b.Item2);
            ctx.Stroke();
            ctx.BeginPath();
            ctx.Arc(b.Item1, b.Item2, u == 1 ? 11 : 4, 0, 2 * Math.PI);
            ctx.Stroke();
            ctx.Restore();
            if (u == 1)
                Txt(ctx, (shot.OtherText("gun") == "shotgun" ? "PRIMARY PELLET" : "SHOT PATH") + "  /  " + Js.Str(FromRules.Feet(distance)) + " FT",
                    W / 2, 148, 19, "#ffca55", "center", Display, "700");
        }
    }
}
