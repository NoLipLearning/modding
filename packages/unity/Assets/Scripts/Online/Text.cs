using System;
using System.Globalization;
using System.Text;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// The few habits of JavaScript with texts and JSON that a room code, a name or a message depends on.
    public static class Text
    {
        /// `s.trim()`. C# also cuts U+0085 and leaves U+FEFF.
        public static string Trim(string s)
        {
            int a = 0, b = s.Length;
            while (a < b && Blank(s[a])) a++;
            while (b > a && Blank(s[b - 1])) b--;
            return s.Substring(a, b - a);
        }
        static bool Blank(char c) => c == '\uFEFF' || c != '\u0085' && char.IsWhiteSpace(c);

        /// `s.toUpperCase()`, also for the letters that become two or that C# leaves alone.
        public static string Upper(string s)
        {
            var b = new StringBuilder(s.Length);
            foreach (var c in s)
                switch (c)
                {
                    case 'ß': b.Append("SS"); break;
                    case 'ı': b.Append('I'); break;
                    case 'ſ': b.Append('S'); break;
                    case 'ŉ': b.Append("ʼN"); break;
                    case 'ǰ': b.Append("J\u030C"); break;
                    case 'ẖ': b.Append("H\u0331"); break;
                    case 'ẗ': b.Append("T\u0308"); break;
                    case 'ẘ': b.Append("W\u030A"); break;
                    case 'ẙ': b.Append("Y\u030A"); break;
                    case 'ẚ': b.Append("Aʾ"); break;
                    case 'ﬀ': b.Append("FF"); break;
                    case 'ﬁ': b.Append("FI"); break;
                    case 'ﬂ': b.Append("FL"); break;
                    case 'ﬃ': b.Append("FFI"); break;
                    case 'ﬄ': b.Append("FFL"); break;
                    case 'ﬅ': case 'ﬆ': b.Append("ST"); break;
                    default: b.Append(c); break;
                }
            return b.ToString().ToUpperInvariant();
        }

        /// `date.toISOString()` for milliseconds since 1970.
        public static string Iso(double ms) =>
            DateTimeOffset.FromUnixTimeMilliseconds((long)Math.Floor(ms)).UtcDateTime.ToString("yyyy-MM-dd'T'HH:mm:ss.fff'Z'", CultureInfo.InvariantCulture);

        /// A field that is there and not null, else C# null.
        public static Json Field(this Json j, string name) => j?[name] is { } v && v.Is != Json.Kind.Null ? v : null;
        /// A text that is there and not empty, else null.
        public static string Said(this Json j, string name) => j.Field(name)?.Text is { Length: > 0 } s ? s : null;
        /// A number, or NaN when there is none, as a sum in JavaScript has it.
        public static double Sum(this Json j, string name) => j.Field(name) is { IsNumber: true } v ? v.Number : double.NaN;
    }
}
