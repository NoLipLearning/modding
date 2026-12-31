using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    /// A stretch of time with a look on the face (`ExpressionBeat` in sim/src/dialogue/expressions.ts).
    public class ExpressionBeat
    {
        public string name;
        public double from, until;
        public double? release, level;
        public string finish;
        /// Asked for by the script: shows whatever else is going on.
        public bool held;
    }
    public sealed class ExpressionCue : ExpressionBeat { public ExpressionBeat previous; }

    /// One moment of an expression.
    public sealed class Performance
    {
        public string name;
        /// `full`: the strength without its slow start: the live face winds up and arrives in its own time.
        public double strength, turn, pulse, phase, rapid, twitch, pitch, yaw, roll, full;
        /// Lids, brows, their slants, then the mouth: width, curve and slant.
        public readonly double[] values = new double[9];
        public string gesture;
        public bool held;

        internal string cueName, finish, before;
        internal double? level;
        internal double beforePhase, beforeStrength, inside, leading, leadingPhase, leadingTwitch;
        /// The same words, the same picture. Only a stamped face asks for it.
        public string key => string.Join("/", cueName, finish, level is { } l ? Text(l) : "", before, before == null ? "" : Text(beforePhase), before == null ? "" : Text(beforeStrength),
            Text(inside), Text(strength), Text(leading), Text(leadingPhase), Text(leadingTwitch));

        internal void Take(Performance o)
        {
            (name, strength, turn, pulse, phase, rapid, twitch, pitch, yaw, roll, gesture) = (o.name, o.strength, o.turn, o.pulse, o.phase, o.rapid, o.twitch, o.pitch, o.yaw, o.roll, o.gesture);
            o.values.CopyTo(values, 0);
        }
    }

    /// The looks people pull while they talk (expression.ts).
    public static class Expressions
    {
        static double Smooth(double v)
        {
            var x = Max(0, Min(1, v));
            return x * x * (3 - 2 * x);
        }
        static double Unit(double x) => Math.Floor(x * 16 + 0.5) / 16;
        static double Lerp(double x, double y, double k) => x + (y - x) * k;
        static readonly Performance one = new Performance(), other = new Performance();

        static Performance Sample(Performance to, ExpressionBeat cue, double t, bool carry = false)
        {
            string name = cue.name, finish = cue.finish;
            double from = cue.from, until = cue.until;
            double d = Max(0.001, until - from), a = t - from;
            var rollOff = cue.release == null ? Smooth((until - t) / Min(0.25, d * 0.24)) : Smooth((cue.release.Value - t) / 0.85);
            var strength = (carry ? Smooth(a / Min(ExpressionStyles.Motion[name][3], d * 0.36)) : 1) * rollOff * (cue.level == null ? 1 : 0.45 + 0.11 * cue.level.Value);
            var turn = Smooth((a / d - 0.36) * 4.6);
            var change = !string.IsNullOrEmpty(finish) && ExpressionStyles.Shape.ContainsKey(finish) ? turn : 0;
            var next = change != 0 ? finish : name;
            double[] m = ExpressionStyles.Motion[name], n = ExpressionStyles.Motion[next];
            var effective = change > 0.5 ? next : name;
            double pitch = Lerp(m[0], n[0], change), yaw = Lerp(m[1], n[1], change), roll = Lerp(m[2], n[2], change);
            var beat = Sin(Math.PI * turn);
            var angle = Lerp(m[4], n[4], change);
            var extra = effective switch
            {
                "panicked" => 0.035 * Sin(a * 12),
                "trembling" => 0.022 * Sin(a * 25),
                "laughing" => 0.089 * Sin(a * 18),
                "amused" => 0.055 * Sin(a * 17) * turn,
                "pleading" => 0.065 * Sin(a * 8),
                "alarmed" => 0.14 * Sin(a * 11) * Exp(-a * 2),
                _ => 0,
            };
            var shake = effective == "disbelief" ? Sin(a * 8) * 0.105 * turn : effective == "panicked" ? 0.11 * Sin(a * 12) : 0;
            to.gesture = ExpressionStyles.Accents.TryGetValue(effective, out var accent) ? accent : null;
            var phase = to.phase = Unit(Min(1, Max(0, a / d)));
            to.pulse = Unit(Sin(phase * Math.PI));
            to.rapid = to.gesture == "rapidBlink" ? Max(0, 1 - Min(Abs(phase - 0.25), Abs(phase - 0.5)) * 14) : 0;
            to.twitch = to.gesture == "tremble" ? Math.Floor(Sin(a * 28) * 3 + 0.5) : 0;
            double[] here = ExpressionStyles.Shape[name], there = ExpressionStyles.Shape[next];
            for (var i = 0; i < here.Length; i++) to.values[i] = Lerp(here[i], there[i], change);
            to.name = effective;
            to.strength = strength;
            to.turn = turn;
            to.pitch = strength * (pitch + extra + angle * (effective == "sheepish" || effective == "relieved" ? turn : beat));
            to.yaw = strength * (yaw * (1 - 0.66 * turn) + shake);
            to.roll = strength * (roll + (effective == "confused" ? angle * turn : 0));
            return to;
        }

        /// The expression at a moment, or nothing. `into`: written over instead of making a new one.
        public static Performance PerformanceAt(ExpressionCue cue, double t, string face = null, Performance into = null)
        {
            if (cue == null || face == "pain" || face == "out" || !ExpressionStyles.Motion.ContainsKey(cue.name) || t < cue.from || t >= (cue.release ?? cue.until)) return null;
            var k = Smooth((t - cue.from) / Min(ExpressionStyles.Motion[cue.name][3], Max(0.001, cue.until - cue.from) * 0.36));
            var a = Sample(one, cue, t);
            var b = cue.previous != null && k < 1 && ExpressionStyles.Motion.ContainsKey(cue.previous.name) ? Sample(other, cue.previous, t, true) : null;
            double Blend(double x, double y = 0) => k * x + (1 - k) * y;
            var strength = Blend(a.strength, b?.strength ?? 0);
            var style = b != null && k < 0.5 ? b : a;
            var to = into ?? new Performance();
            to.Take(style);
            // Interpolate the features, not whole pictures. Mouth motion stays tied to the current audio.
            for (var i = 0; i < to.values.Length; i++)
                to.values[i] = b != null ? Blend(a.values[i] * a.strength, b.values[i] * b.strength) / Max(0.0001, strength) : a.values[i];
            to.held = cue.held;
            to.full = style.strength;
            to.strength = Unit(strength);
            to.turn = Unit(style.turn);
            to.pitch = Blend(a.pitch, b?.pitch ?? 0);
            to.yaw = Blend(a.yaw, b?.yaw ?? 0);
            to.roll = Blend(a.roll, b?.roll ?? 0);
            (to.cueName, to.finish, to.level, to.before) = (cue.name, cue.finish, cue.level, b?.name);
            (to.beforePhase, to.beforeStrength) = (b?.phase ?? 0, b?.strength ?? 0);
            (to.inside, to.leading, to.leadingPhase, to.leadingTwitch) = (Unit(k), Unit(a.turn), a.phase, a.twitch);
            return to;
        }

        public static void Act(Object3D neck, Performance p)
        {
            if (neck == null || p == null) return;
            neck.rotation.x += p.pitch;
            neck.rotation.y += p.yaw;
            neck.rotation.z += p.roll;
        }

        const double Pi = Math.PI;
        const string Ink = "#211415";
        /// `opening`: how far the mouth is open and the shape of the lips in one number (`mouthShape`). `eyes`: -1 and 1 to the sides, 2 half shut, 3 shut.
        /// `old`: thinner, paler brows and lids that have come down over the eyes.
        public static void DrawPerformance(Pen g, Performance p, int opening, int eyes, bool dark, bool old = false)
        {
            string name = p.name, move = p.gesture;
            double k = p.strength, turn = p.turn, pulse = p.pulse, phase = p.phase;
            var q = p.values;
            double l = q[0], r = q[1], bl = q[2], br = q[3], sl = q[4], sr = q[5], w = q[6], curve = q[7], slant = q[8];
            double At(double a, double b) => a + (b - a) * k;
            g.Save();
            g.ClearRect(0, 0, 320, 384);
            g.lineCap = "round";
            g.lineJoin = "round";
            if (dark)
            {
                g.shadowColor = "rgba(255,226,195,.62)";
                g.shadowOffsetY = 3;
            }
            void Oval(double x, double y, double rx, double ry, string color)
            {
                g.fillStyle = color;
                g.BeginPath();
                g.Ellipse(x, y, rx, ry, 0, 0, 7);
                g.Fill();
            }
            void Arc(double x, double y, double cx, double cy, double u, double v, double width, string color = Ink)
            {
                g.strokeStyle = color;
                g.lineWidth = width;
                g.BeginPath();
                g.MoveTo(x, y);
                g.QuadraticCurveTo(cx, cy, u, v);
                g.Stroke();
            }
            double grin = name == "amused" ? 0.2 + 0.8 * turn : 1;
            bool wide = (name is "alarmed" or "terrified" or "panicked" or "frozen" or "innocent" or "impressed" or "forcedSmile" or "eyeRoll" or "goofy");
            bool sweet = (name is "pleading" or "tearful" or "innocent");
            bool happy =
                name == "laughing" || (name == "amused" && turn > 0.26) || (name == "relieved" && turn < 0.56);
            bool red = (name is "sheepish" or "embarrassed" or "flirty" or "furious" or "amused" or "relieved" or "laughing");
            for (var side = -1; side <= 1; side += 2)
            {
                double x = 160 + side * 97;
                if (red || move == "puff")
                {
                    const double cheek = 226;
                    g.globalAlpha = k * (name == "embarrassed" ? 0.92 : name == "sheepish" ? 0.75 : 0.4) * grin;
                    var blush = g.CreateRadialGradient(x, cheek, 1, x, cheek, 52);
                    blush.AddColorStop(0, "#ef5146");
                    blush.AddColorStop(1, "rgba(222,71,48,0)");
                    g.fillStyle = blush;
                    g.FillRect(x - 52, cheek - 52, 104, 104);
                    if (name == "sheepish" || name == "embarrassed")
                        for (double j = -1; j <= 1; j++)
                            Arc(x + j * 14 - 3, cheek + 9, x + j * 14, cheek, x + j * 14 + 4, cheek - 7, 5, "#a03c36");
                    g.globalAlpha = 1;
                }
                double lift = k * ((side < 0 ? bl : br) + (move == "brow" ? 9 * pulse : 0)),
                    slope = k * (side < 0 ? sl : sr);
                double by = 92 - lift * (lift > 0 ? 0.55 : 1);
                bool flat = name == "deadpan" || name == "sideeye" || name == "judgmental";
                Arc(
                    x - side * 38,
                    by - slope,
                    x,
                    by - (flat ? 0 : 17),
                    x + side * 35,
                    by + slope,
                    (flat ? 12 : name == "furious" ? 19 : 14) * (old ? 0.75 : 1),
                    old ? "#6d5f57" : Ink
                );
                double gaze =
                    name == "sideeye"
                        ? 19 * (1 - 1.6 * turn) * k
                        : name == "sheepish"
                            ? -12 * k * (1 - turn)
                            : name == "confused"
                                ? 10 * k * (1 - 2 * turn)
                                : move == "dart"
                                    ? 17 * k * (phase < 0.3 ? -1 : phase < 0.66 ? 1 : -0.6)
                                    : move == "roll"
                                        ? 14 * Sin(phase * 6.28)
                                        : eyes < 2
                                            ? eyes * 9
                                            : 0;
                double ex = x + gaze,
                    ey =
                        149 +
                        ((name is "sheepish" or "ashamed" or "guilty" or "embarrassed")
                            ? 14 * k * (1 - turn)
                            : name == "exhausted"
                                ? 8 * k
                                : 0);
                double op =
                    At(0.88, side < 0 ? l : r) *
                    (old && !wide ? 0.72 : 1) *
                    (eyes == 3 ? 0 : eyes == 2 ? 0.45 : 1) *
                    (1 - p.rapid) *
                    (move == "squint" ? 1 - 0.55 * pulse : 1);
                if ((happy && k > 0.45) || op < 0.13 || (name == "flirty" && side > 0 && phase > 0.31 && phase < 0.63))
                    Arc(ex - 28, ey + 6, ex, ey + (happy || name == "flirty" ? -29 : 11), ex + 28, ey + 6, 11);
                else
                {
                    double radius =
                        name == "sideeye"
                            ? At(26, 17)
                            : sweet
                                ? At(26, 35)
                                : wide
                                    ? At(26, name == "frozen" ? 10 : name == "goofy" && side < 0 ? 31 : 18)
                                    : old
                                        ? 21
                                        : 26;
                    g.globalAlpha = k;
                    if (wide) Oval(x, ey, 40, Min(49, 46 * op), "#fff6dd");
                    if (name == "sideeye") Oval(x, ey, 41, op * 44, "#fff6dd");
                    g.globalAlpha = 1;
                    double cy = ey - (move == "roll" ? pulse * 23 : 0);
                    Oval(
                        ex,
                        cy,
                        radius,
                        op * (name == "frozen" ? 10 : move == "roll" ? 18 : wide && !sweet ? 21 : 35),
                        Ink
                    );
                    if (op > 0.41 && name != "frozen")
                        Oval(ex - 7, cy - 10 * op, sweet ? 11 : 6, sweet ? 11 : 6, "#fffaf3");
                    if (sweet) Oval(ex + 12, cy + 12, 5, 5, "#fff");
                    if (old && !wide && name != "sideeye")
                        Arc(ex - 31 * side, ey - op * 29, ex, ey - op * 41, ex + 38 * side, ey - op * 12, 6);
                    if (name == "sideeye") Arc(x - 42, ey - op * 28, x, ey - op * 32, x + 42, ey - op * 28, 9);
                    else if (flat || name == "exhausted" || name == "irritated")
                        Arc(ex - 31, ey - op * 24, ex, ey - op * 24, ex + 31, ey - op * 24, 8);
                }
                if ((name is "exhausted" or "alarmed" or "pleading" or "disgusted" or "devastated" or "terrified"))
                {
                    g.globalAlpha = k * 0.72;
                    double bag = name == "exhausted" || name == "devastated" ? 29 : name == "disgusted" ? 25 : 55;
                    Arc(x - 23, ey + bag, x, ey + bag + (name == "disgusted" ? -15 : 12), x + 22, ey + bag, 5, "#743734");
                    if (name == "exhausted")
                        Arc(x - 14, ey + bag + 14, x, ey + bag + 20, x + 14, ey + bag + 13, 4, "#743734");
                    g.globalAlpha = 1;
                }
                g.globalAlpha = k;
                if (name == "tearful" || (name == "laughing" && side > 0) || (name == "devastated" && side < 0))
                {
                    double tear = name == "tearful" ? 184 : 165;
                    Arc(x - 23, tear, x, tear + 9, x + 23, tear, 9, "#83cff4");
                    Arc(x + side * 21, tear + 3, x + side * 26, tear + 17, x + side * 20, tear + 24 + phase * 44, 8, "#83cff4");
                    Oval(x + side * 20, tear + 24 + phase * 44, 8, 10, "#bdeaff");
                }
                if (
                    (name == "panicked" || name == "terrified" || name == "guilty" || name == "trembling") &&
                    side > 0
                )
                {
                    double cy = 106 + phase * 83;
                    Oval(300, cy, 9, 17, "#86cdee");
                    Oval(298, cy - 6, 3, 6, "#ffffff");
                }
                if (move == "puff" || move == "suppress")
                    Arc(x + side * 12, 252, x + side * (29 + pulse * 17), 272, x + side * 12, 292, 5, "#9b513b");
                g.globalAlpha = 1;
            }
            if (name == "disgusted" || move == "nose" || name == "furious")
            {
                g.globalAlpha = k;
                Arc(139, 207, 160, 198 - 6 * pulse, 181, 207, 6, "#743734");
                Arc(144, 221, 160, 213, 176, 221, 5, "#743734");
                g.globalAlpha = 1;
            }
            if (move == "swallow") Arc(144, 364 - 9 * pulse, 160, 371 - 9 * pulse, 176, 364 - 9 * pulse, 4, "#854932");
            double mid = 160 + (name == "sideeye" ? -16 * k : name == "disgusted" ? 10 * k : 0);
            int step = opening & 3, lips = opening >> 2;
            double half = At(49, w) * FaceMouth.Wide(lips) * (move == "suppress" && phase < 0.4 ? 0.72 : 1),
                smile = curve * k * grin,
                skew = (slant + (move == "smirk" ? -9 * pulse : 0)) * k,
                y = 328 - smile * 0.34 + p.twitch;
            double gap =
                step * 12 * FaceMouth.Tall(lips) +
                k *
                    (name == "alarmed" || name == "terrified"
                        ? 30
                        : name == "yelling"
                            ? 34
                            : name == "frozen"
                                ? 12
                                : move == "clench"
                                    ? 21
                                    : name == "disgusted"
                                        ? 15
                                        : name == "amused"
                                            ? 20 * turn
                                            : name == "laughing"
                                                ? 40
                                                : name == "goofy" || name == "panicked" || name == "impressed"
                                                    ? 24
                                                    : 0);
            double high = y + smile - gap * 0.72,
                low = Min(396, y + smile + gap * 1.06);
            if (gap < 1)
            {
                if (move == "tremble")
                {
                    g.strokeStyle = Ink;
                    g.lineWidth = 8;
                    g.BeginPath();
                    g.MoveTo(mid - half, y);
                    for (double j = 1; j <= 6; j++) g.LineTo(mid - half + (j * half) / 3, y + (j % 2 != 0 ? 4 : -5) + p.twitch);
                    g.Stroke();
                }
                else Arc(mid - half, y - skew, mid, y + smile, mid + half, y + skew, 9);
                if (move == "bite") Arc(mid - 15, y - 4, mid, y + 13 + pulse * 6, mid + 15, y - 4, 9, "#fff4df");
            }
            else
            {
                g.Save();
                g.BeginPath();
                g.MoveTo(mid - half, y - skew);
                g.BezierCurveTo(mid - half * 0.74, high, mid + half * 0.74, high, mid + half, y + skew);
                g.BezierCurveTo(mid + half * 0.74, low, mid - half * 0.74, low, mid - half, y - skew);
                g.ClosePath();
                g.fillStyle = move == "clench" && opening == 0 ? "#fff4de" : "#431722";
                g.Fill();
                g.strokeStyle = Ink;
                g.lineWidth = 7;
                g.Stroke();
                g.Clip();
                g.shadowColor = "transparent";
                if (move == "clench" && opening == 0)
                {
                    for (double x = mid - 45; x < mid + 55; x += 19) Arc(x, 277, x, 328, x, 383, 2, "#946f5c");
                    Arc(mid - half, y - skew, mid, y + smile, mid + half, y + skew, 3);
                }
                else
                {
                    if (!(name is "alarmed" or "confused" or "pleading" or "terrified" or "frozen" or "panicked" or "impressed"))
                        Arc(
                            mid - half,
                            y - skew + 3,
                            mid,
                            high * 1.48 - y * 0.48 + 6,
                            mid + half,
                            y + skew + 3,
                            name == "disgusted" ? 17 : 10,
                            "#fff3d8"
                        );
                    if (gap > 21) Oval(mid + 3, y + (low - y) * 0.73 + 5, half * 0.64, gap * 0.28, "#e26977");
                }
                g.Restore();
                if (name == "goofy")
                {
                    Oval(mid + 23, 352, 18, 19, Ink);
                    Oval(mid + 23, 351, 15, 16, "#f2798d");
                }
            }
            g.Restore();
        }
    }
}
