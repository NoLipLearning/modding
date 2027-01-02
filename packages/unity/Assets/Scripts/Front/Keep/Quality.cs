using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// A graphics preset (packages/client/src/quality.ts). `RenderScale`: how big the scene is drawn, in the browser as a part of 1280x720, in Unity as a part of the window (`Part`).
    public sealed class QualityPreset
    {
        public double RenderScale, ShadowMap;
        public bool Shadows, Bloom;
        /// `low` or `high`: the mesh of the sculpted bodies.
        public string Sculpt;
        public QualityPreset(double renderScale, bool shadows, double shadowMap, bool bloom, string sculpt) =>
            (RenderScale, Shadows, ShadowMap, Bloom, Sculpt) = (renderScale, shadows, shadowMap, bloom, sculpt);
        public QualityPreset Copy() => (QualityPreset)MemberwiseClone();
        /// Unity's window is as sharp as the screen and its edges are smoothed, so more than the whole of it would only cost time.
        public double Part => Math.Min(1, RenderScale);
        /// What Auto draws with on this step: never less sharp than High, as it always was in Unity. Only what can stutter goes.
        public static QualityPreset Auto(string step)
        {
            var (q, high) = (Of(step), Of("high"));
            (q.RenderScale, q.ShadowMap) = (Math.Max(q.RenderScale, high.RenderScale), Math.Max(q.ShadowMap, high.ShadowMap));
            return q;
        }
        /// A short key for what is in it, to tell whether it changed.
        public string Key => $"{Js.Str(RenderScale)}|{Js.Str(Shadows ? ShadowMap : 0)}|{Js.Str(Bloom)}|{Sculpt}";
        public Json ToJson() => Json.Object(("renderScale", RenderScale), ("shadows", Shadows), ("shadowMap", ShadowMap), ("bloom", Bloom), ("sculpt", Sculpt));

        /// `low`, `medium`, `high`, `ultra`. A setting can also say `auto` or `custom`.
        public static readonly string[] Names = { "low", "medium", "high", "ultra" };
        static readonly Dictionary<string, QualityPreset> all = new Dictionary<string, QualityPreset>
        {
            ["low"] = new QualityPreset(0.6, false, 512, false, "low"),
            ["medium"] = new QualityPreset(0.85, true, 1024, true, "high"),
            ["high"] = new QualityPreset(1.8, true, 2048, true, "high"),
            ["ultra"] = new QualityPreset(2.25, true, 4096, true, "high"),
        };
        /// A copy of a preset, by its name.
        public static QualityPreset Of(string name) => all[name].Copy();

        public static readonly double[] RenderScales = { 0.6, 0.75, 0.85, 1, 1.5, 1.8, 2.25 };
        public static readonly double[] ShadowSizes = { 0, 1024, 2048, 4096 };
        static double Snap(double v, IEnumerable<double> list) => list.Aggregate((a, b) => Math.Abs(b - v) < Math.Abs(a - v) ? b : a);
        /// A mix somebody saved, made safe; what it lacks comes from High.
        public static QualityPreset Clean(Json raw)
        {
            var q = Of("high");
            if (raw == null || !raw.IsObject) return q;
            if (raw["renderScale"] is { IsNumber: true } r) q.RenderScale = Snap(r.Number, RenderScales);
            if (raw["shadows"] is { } s && (s.IsTrue || s.IsFalse)) q.Shadows = s.IsTrue;
            if (raw["shadowMap"] is { IsNumber: true } m) q.ShadowMap = Snap(m.Number, ShadowSizes.Skip(1));
            if (raw["bloom"] is { } b && (b.IsTrue || b.IsFalse)) q.Bloom = b.IsTrue;
            if (raw["sculpt"]?.Text is { } d && (d == "low" || d == "high")) q.Sculpt = d;
            return q;
        }

        const double Supersample = 1.5;
        /// Dots of the canvas for each unit of 1280x720, from the shorter side of the screen in real dots.
        public static double OutputScale(double screenPx) => screenPx >= 1400 ? 2 : screenPx >= 1000 ? 1.5 : 1;
        /// What one picture is drawn at, as multiples of 1280x720: the finished one, and the 3D under it.
        public static (double post, double scene) DrawScales(double renderScale, double output) =>
            (Math.Min(output, Math.Max(1, renderScale)), Math.Min(renderScale, output * Supersample));
    }
}
