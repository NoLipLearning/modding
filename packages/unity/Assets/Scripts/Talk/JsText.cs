namespace PaidLeave.Talk
{
    /// What JavaScript calls blank at the ends of a text. C#'s own Trim has a slightly different list, and another one per version.
    static class JsText
    {
        static bool Blank(char c) =>
            c == ' ' || c >= '\t' && c <= '\r' || c == '\u00a0' || c == '\u1680' || c >= '\u2000' && c <= '\u200a' ||
            c == '\u2028' || c == '\u2029' || c == '\u202f' || c == '\u205f' || c == '\u3000' || c == '\ufeff';

        /// `s.trim()`
        public static string Trim(string s)
        {
            int a = 0, b = s.Length;
            while (a < b && Blank(s[a])) a++;
            while (b > a && Blank(s[b - 1])) b--;
            return s.Substring(a, b - a);
        }
    }
}
