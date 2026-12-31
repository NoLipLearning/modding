namespace PaidLeave.Front
{
    /// The co-op connection box on the pause screen. `s`: what net/lag.ts `LagMeter.summary` gives.
    public static class LagPanelUi
    {
        static El Row(string k, string v)
        {
            var d = Doc.El("div", "lagRow");
            d.Append(Doc.El("span", "", k), Doc.El("b", "", v));
            return d;
        }
        public static void Render(El root, Json s)
        {
            root.Data["grade"] = s["grade"].Text;
            var (at, p) = (s["server"], s["ping"]);
            root.ReplaceChildren(
                Doc.El("div", "eyebrow", "Co-op connection"),
                Doc.El("p", "lagVerdict", s["verdict"].Text),
                Row("Ping", p["samples"].Yes() ? $"{p["avg"].Say()} ms ({p["min"].Say()}–{p["max"].Say()}), jitter {p["jitter"].Say()} ms" : "measuring…"),
                Row("Server", at.Yes() ? $"{at["tickMs"].Say()} ms a tick · {Js.Str(Js.Round(at["busy"].Number * 100))}% busy{(at["skipped"].Yes() ? $" · {at["skipped"].Say()} skipped" : "")}" : "no numbers yet"),
                Row("Resyncs", s["resyncs"].Say()));
        }
    }
}
