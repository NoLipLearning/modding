using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Text;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>A search pattern. `everywhere`: a replacement changes every place it fits, not just the first.</summary>
    public sealed class Pattern : Regex
    {
        public readonly bool everywhere;

        internal Pattern(string pattern, RegexOptions how, bool everywhere) : base(pattern, how) =>
            this.everywhere = everywhere;
    }

    /// <summary>What a pattern found: the whole of it, then each part in brackets (null when that part was not there).</summary>
    public sealed class Found : List<string>
    {
        public readonly double index;

        internal Found(Match m)
        {
            index = m.Index;
            for (var i = 0; i < m.Groups.Count; i++) Add(m.Groups[i].Success ? m.Groups[i].Value : null);
        }
    }

    /// <summary>What the rules do with text. All of it goes by the plain letters, never by the player's language.</summary>
    public static class Texts
    {
        static int From(double at, int count) =>
            double.IsNaN(at) ? 0 : at < 0 ? (int)Math.Max(0, count + Math.Truncate(at)) : (int)Math.Min(count, at);

        public static bool Starts(this string s, string with, double at = 0) =>
            s.Length - (int)at >= with.Length && string.CompareOrdinal(s, (int)at, with, 0, with.Length) == 0;

        public static bool Ends(this string s, string with) => s.EndsWith(with, StringComparison.Ordinal);

        public static double IndexIn(this string s, string what, double at = 0) =>
            s.IndexOf(what, From(Math.Max(0, at), s.Length), StringComparison.Ordinal);

        public static double LastIndexIn(this string s, string what) => s.LastIndexOf(what, StringComparison.Ordinal);

        public static string Slice(this string s, double from, double to = double.PositiveInfinity)
        {
            int a = From(from, s.Length), b = From(to, s.Length);
            return a < b ? s.Substring(a, b - a) : "";
        }

        public static string Cut(this string s, double from, double to = double.PositiveInfinity)
        {
            int a = From(Math.Max(0, from), s.Length), b = From(Math.Max(0, to), s.Length);
            return s.Substring(Math.Min(a, b), Math.Abs(b - a));
        }

        public static string CharAt(this string s, double at) =>
            at >= 0 && at < s.Length && Math.Floor(at) == at ? s[(int)at].ToString() : null;

        public static string CharOr(this string s, double at) => s.CharAt(Math.Truncate(at)) ?? "";

        public static double CodeAt(this string s, double at) => at >= 0 && at < s.Length ? s[(int)at] : double.NaN;

        public static double? PointAt(this string s, double at)
        {
            if (!(at >= 0 && at < s.Length)) return null;
            var i = (int)at;
            return char.IsHighSurrogate(s[i]) && i + 1 < s.Length && char.IsLowSurrogate(s[i + 1])
                ? char.ConvertToUtf32(s[i], s[i + 1])
                : s[i];
        }

        public static string Repeat(this string s, double times)
        {
            var b = new StringBuilder();
            for (var i = 0; i < (int)times; i++) b.Append(s);
            return b.ToString();
        }

        public static List<string> SplitBy(this string s, string by, double most = double.PositiveInfinity)
        {
            if (by.Length == 0)
            {
                var one = new List<string>();
                foreach (var c in s) one.Add(c.ToString());
                return one.Slice(0, most);
            }
            return new List<string>(s.Split(new[] { by }, StringSplitOptions.None)).Slice(0, most);
        }

        public static List<string> SplitBy(this string s, Regex by, double most = double.PositiveInfinity)
        {
            var parts = new List<string>();
            var from = 0;
            foreach (Match m in by.Matches(s))
            {
                if (m.Length == 0 && (m.Index == 0 || m.Index == s.Length || m.Index == from)) continue;
                parts.Add(s.Substring(from, m.Index - from));
                for (var i = 1; i < m.Groups.Count; i++) parts.Add(m.Groups[i].Success ? m.Groups[i].Value : null);
                from = m.Index + m.Length;
            }
            parts.Add(s.Substring(from));
            return parts.Slice(0, most);
        }

        public static string Replace1(this string s, string what, string with)
        {
            var i = s.IndexOf(what, StringComparison.Ordinal);
            return i < 0 ? s : s.Substring(0, i) + with.Replace("$&", what).Replace("$$", "$") + s.Substring(i + what.Length);
        }

        public static string ReplaceAll(this string s, string what, string with) =>
            s.Replace(what, with.Replace("$&", what).Replace("$$", "$"));

        static string Swap(string s, Regex what, MatchEvaluator with) =>
            what is Pattern p && p.everywhere ? what.Replace(s, with) : what.Replace(s, with, 1);

        static string Part(Match m, int i) => i < m.Groups.Count && m.Groups[i].Success ? m.Groups[i].Value : null;

        public static string Replace1(this string s, Regex what, string with) => Swap(s, what, m => m.Result(with));
        public static string Replace1(this string s, Regex what, Func<string> with) => Swap(s, what, m => with());
        public static string Replace1(this string s, Regex what, Func<string, string> with) => Swap(s, what, m => with(m.Value));

        public static string Replace1(this string s, Regex what, Func<string, string, string> with) =>
            Swap(s, what, m => with(m.Value, Part(m, 1)));

        public static string Replace1(this string s, Regex what, Func<string, string, string, string> with) =>
            Swap(s, what, m => with(m.Value, Part(m, 1), Part(m, 2)));

        public static string Replace1(this string s, Regex what, Func<string, string, string, double, string> with) =>
            Swap(s, what, m => with(m.Value, Part(m, 1), Part(m, 2), m.Index));

        public static string ReplaceAll(this string s, Regex what, string with) => s.Replace1(what, with);
    }

    public static partial class Js
    {
        static readonly ConcurrentDictionary<(string, string), Pattern> patterns =
            new ConcurrentDictionary<(string, string), Pattern>();

        const string Word = "A-Za-z0-9_";

        /// <summary>A JavaScript pattern. The C# ones differ in what a word, a digit and the end of the text are.</summary>
        public static Pattern Re(string pattern, string flags) =>
            patterns.GetOrAdd((pattern, flags), _ => new Pattern(Translate(pattern, flags), How(flags), flags.Contains("g")));

        static RegexOptions How(string flags)
        {
            var how = RegexOptions.CultureInvariant;
            if (flags.Contains("i")) how |= RegexOptions.IgnoreCase;
            if (flags.Contains("m")) how |= RegexOptions.Multiline;
            if (flags.Contains("s")) how |= RegexOptions.Singleline;
            return how;
        }

        static string Translate(string p, string flags)
        {
            var b = new StringBuilder();
            var inside = false;
            for (var i = 0; i < p.Length; i++)
            {
                var c = p[i];
                if (c == '\\' && i + 1 < p.Length)
                {
                    var n = p[++i];
                    if (n == 'd') b.Append(inside ? "0-9" : "[0-9]");
                    else if (n == 'D' && !inside) b.Append("[^0-9]");
                    else if (n == 'w') b.Append(inside ? Word : "[" + Word + "]");
                    else if (n == 'W' && !inside) b.Append("[^" + Word + "]");
                    else if (n == 'b' && !inside)
                        b.Append($"(?:(?<=[{Word}])(?![{Word}])|(?<![{Word}])(?=[{Word}]))");
                    else if (n == 'u' && i + 1 < p.Length && p[i + 1] == '{')
                    {
                        var end = p.IndexOf('}', i);
                        b.Append(Regex.Escape(char.ConvertFromUtf32(Convert.ToInt32(p.Substring(i + 2, end - i - 2), 16))));
                        i = end;
                    }
                    else b.Append('\\').Append(n);
                }
                else if (c == '[' && !inside)
                {
                    inside = true;
                    b.Append(c);
                }
                else if (c == '[') b.Append("\\[");
                else if (c == ']' && inside)
                {
                    inside = false;
                    b.Append(c);
                }
                else if (c == '$' && !inside && !flags.Contains("m")) b.Append("\\z");
                else b.Append(c);
            }
            return b.ToString();
        }

        /// <summary>The first place `re` fits in `s`, or null.</summary>
        public static List<string> Exec(Regex re, string s)
        {
            var m = re.Match(s);
            return m.Success ? new Found(m) : null;
        }

        public static List<string> Match(string s, Regex re)
        {
            if (!(re is Pattern p && p.everywhere)) return Exec(re, s);
            var all = new List<string>();
            foreach (Match m in re.Matches(s)) all.Add(m.Value);
            return all.Count > 0 ? all : null;
        }

        public static List<List<string>> MatchAll(string s, Regex re)
        {
            var all = new List<List<string>>();
            foreach (Match m in re.Matches(s)) all.Add(new Found(m));
            return all;
        }

        public static double MatchIndex(List<string> found) => ((Found)found).index;

        /// <summary>The letters of a text, one by one (a face counts as one).</summary>
        public static List<string> Chars(string s)
        {
            var all = new List<string>(s.Length);
            for (var i = 0; i < s.Length; i++)
                if (char.IsHighSurrogate(s[i]) && i + 1 < s.Length && char.IsLowSurrogate(s[i + 1])) all.Add(s.Substring(i++, 2));
                else all.Add(s[i].ToString());
            return all;
        }

        public static double Compare(string a, string b) =>
            System.Globalization.CultureInfo.InvariantCulture.CompareInfo.Compare(a, b);

        public static string FromCode(double c) => ((char)(int)c).ToString();
    }
}
