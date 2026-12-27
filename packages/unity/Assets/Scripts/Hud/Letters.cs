using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using HarfBuzzSharp;
using SkiaSharp;
using SkiaSharp.HarfBuzz;

namespace PaidLeave
{
    /// The fonts the canvas may ask for, by name and weight, and how wide a line of them is. A browser moves some
    /// pairs of letters closer together ("Ta", "AV"), so the words go through the same tool a browser uses (HarfBuzz).
    public sealed class Letters
    {
        sealed class Face { public SKTypeface face; public SKShaper shaper; public float up = 0.8f; }
        
        static readonly ConcurrentDictionary<(string, int), Face> faces = new();
        static readonly ConcurrentDictionary<string, Letters> read = new();
        static readonly ConcurrentDictionary<(string, int), Face> strangers = new();

        /// "*" is the font for every name nobody brought along.
        public static void Add(string name, int weight, byte[] ttf)
        {
            faces[(name.ToLowerInvariant(), weight)] = Open(SKTypeface.FromStream(new MemoryStream(ttf)));
            read.Clear();
        }

        static Face Open(SKTypeface t)
        {
            var f = new Face { face = t, shaper = new SKShaper(t) };
            // How much of the letter height is above the line; "middle" is measured from it.
            if (t.TryGetTableData(0x4F532F32, out var os2) && os2.Length > 72)
            {
                float N(int at) => (short)(os2[at] << 8 | os2[at + 1]);
                float up = N(68), down = -N(70);
                if (up + down > 0) f.up = up / (up + down);
            }
            return f;
        }

        public readonly float size;
        readonly Face face;
        readonly SKFont font;
        readonly List<string> later = new();
        readonly int bold;
        /// Lines already measured. Clocks and counters keep making new ones, so it is emptied now and then.
        readonly Dictionary<string, (float wide, SKPath shape)> known = new();

        public float Middle => (face.up - 0.5f) * size;
        public float Top => face.up * size;

        /// `font` as a web page writes it: `700 18px "Barlow Condensed",Arial,sans-serif`.
        public static Letters Read(string font) => read.GetOrAdd(font, s => new Letters(s));

        Letters(string s)
        {
            var at = s.IndexOf("px", StringComparison.Ordinal);
            var from = at;
            while (from > 0 && (char.IsDigit(s[from - 1]) || s[from - 1] == '.')) from--;
            size = at > 0 ? float.Parse(s[from..at], CultureInfo.InvariantCulture) : 10;
            var weight = 400;
            foreach (var w in s[..Math.Max(0, from)].Split(' ')) if (w == "bold") weight = 700; else if (int.TryParse(w, out var n)) weight = n;
            foreach (var one in (at > 0 ? s[(at + 2)..] : "").Split(','))
            {
                var name = one.Trim().Trim('"', '\'');
                if (face == null && (face = Near(name.ToLowerInvariant(), weight)) != null) continue;
                // The names after it are for the signs it lacks: Arial, which Windows and Mac both have, brings the boxes and dots.
                if (name.Length > 0 && !name.EndsWith("serif") && name != "monospace") later.Add(name);
            }
            bold = weight;
            // The newspaper and the letters: Georgia or Times, which Windows and Mac both have.
            if (face == null && s.TrimEnd().EndsWith("serif") && !s.TrimEnd().EndsWith("sans-serif"))
            {
                later.AddRange(new[] { "Times New Roman", "Liberation Serif", "serif" });
                foreach (var name in later) face ??= Named(name, weight, s.StartsWith("italic"));
            }
            // The drone and the data center's screen: letters of one width. Menlo is on every Mac and Consolas on every Windows.
            if (face == null && s.TrimEnd().EndsWith("monospace"))
                foreach (var name in new[] { "Menlo", "Consolas", "DejaVu Sans Mono" }) face ??= Named(name, weight);
            if (face == null && s.Contains("monospace")) face = Near("ibm plex mono", weight);
            face ??= Near("*", weight) ?? strangers.GetOrAdd(("", 0), _ => Open(SKTypeface.Default));
            font = Set(face);
        }

        SKFont Set(Face f) => new(f.face, size) { Subpixel = true, Edging = SKFontEdging.Antialias, Hinting = SKFontHinting.None };

        /// A font of the computer, if it has one by that name.
        static Face Named(string name, int weight, bool leans = false) => strangers.GetOrAdd((leans ? name + "/" : name, weight), _ =>
            SKFontManager.Default.MatchFamily(name, new SKFontStyle(weight, 5, leans ? SKFontStyleSlant.Italic : SKFontStyleSlant.Upright)) is { } t ? Open(t) : null);

        /// The weight that is there and closest to the one asked for; of two as close, the heavier for bold and the lighter for thin.
        static Face Near(string name, int weight)
        {
            Face best = null;
            var least = int.MaxValue;
            foreach (var ((n, w), f) in faces)
            {
                if (n != name) continue;
                var far = Math.Abs(w - weight) * 2 + (w > weight == weight > 500 ? 0 : 1);
                if (far < least) (best, least) = (f, far);
            }
            return best;
        }

        /// How wide it is, and its letters ready to paint. One caller at a time per font.
        public float Shape(string s, out SKPath shape)
        {
            lock (known)
            {
                if (known.TryGetValue(s, out var k)) { shape = k.shape; return k.wide; }
                if (known.Count > 2000) known.Clear();
                // As shapes, not as letters: Skia thickens letters a little by itself, which a browser does not.
                shape = new SKPath();
                float x = 0;
                for (var i = 0; i < s.Length;)
                {
                    // A sign the font does not have (an arrow, a dot, a tick) comes from a font of the computer that has it.
                    var f = Has(s, i);
                    var to = i;
                    while (to < s.Length && Has(s, to) == f) to += char.IsSurrogatePair(s, to) ? 2 : 1;
                    var part = s[i..to];
                    var with = f == face ? font : Set(f);
                    using var text = new HarfBuzzSharp.Buffer();
                    text.AddUtf16(part);
                    text.GuessSegmentProperties();
                    SKShaper.Result line;
                    lock (f.shaper) line = f.shaper.Shape(text, with);
                    for (var g = 0; g < line.Codepoints.Length; g++)
                    {
                        using var one = with.GetGlyphPath((ushort)line.Codepoints[g]);
                        if (one != null) shape.AddPath(one, x + line.Points[g].X, line.Points[g].Y);
                    }
                    x += line.Width;
                    i = to;
                }
                known[s] = (x, shape);
                return x;
            }
        }

        Face Has(string s, int i)
        {
            var c = char.ConvertToUtf32(s, i);
            if (c < 127 || face.face.GetGlyph(c) != 0) return face;
            foreach (var name in later)
            {
                var named = Named(name, bold);
                if (named != null && named.face.GetGlyph(c) != 0) return named;
            }
            var other = strangers.GetOrAdd(("", c), k => SKFontManager.Default.MatchCharacter(k.Item2) is { } t ? Open(t) : null);
            return other ?? face;
        }
    }
}
