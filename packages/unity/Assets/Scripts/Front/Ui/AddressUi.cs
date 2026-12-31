namespace PaidLeave.Front
{
    /// What stands behind the `?` in the browser game's address (`location.search`). The game itself has none; whoever starts it can
    /// put something here: `?dev`, `?room=ABCD`, `?test=1`.
    public static class AddressUi
    {
        public static string Search = "";
        /// `new URLSearchParams(location.search).get(name)`: null when it is not there.
        public static string Get(string name)
        {
            foreach (var p in Search.TrimStart('?').Split('&'))
            {
                if (p == "") continue;
                var at = p.IndexOf('=');
                if (Plain(at < 0 ? p : p.Substring(0, at)) == name) return at < 0 ? "" : Plain(p.Substring(at + 1));
            }
            return null;
        }
        public static bool Has(string name) => Get(name) != null;
        static string Plain(string s) => System.Uri.UnescapeDataString(s.Replace('+', ' '));
        /// A test page holds things open for minutes, where a check on a slow machine would race the real time.
        public static bool Test => Get("test") == "1";
    }
}
