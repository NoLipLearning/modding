using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The top of the Co-op screen: whether the co-op server is up. A free hosted server sleeps when nobody plays and takes about a
    /// minute to wake, so this can keep checking for a while before it says the server can't be found.
    public sealed class CoopOnlineUi
    {
        /// The online game's address, where this build has one: pages that can't reach a co-op server point players there.
        public static string OnlineGame = "";
        static readonly Regex Address = new Regex(@"^([a-z]+:)//([^/?#]*)([^?#]*)", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);

        /// The health check next to a co-op address: ws(s)://host/ws -> http(s)://host/health.
        public static string HealthUrl(string ws)
        {
            var m = Address.Match(ws);
            var path = !m.Success ? ws : m.Groups[3].Value != "" ? m.Groups[3].Value : "/";
            return $"{(m.Groups[1].Value == "wss:" ? "https:" : "http:")}//{m.Groups[2].Value}{Regex.Replace(path, @"/ws/?\z", "")}/health";
        }

        readonly El el;
        readonly Func<string> url;
        readonly Action<string, Action<bool>> get;
        readonly double every;
        readonly int? most;
        int run, timer, tick;
        double wakeAt;
        /// checking, waking, ready or missing
        public string State { get; private set; } = "checking";

        /// `url`: the server's address. `get`: asks this address and says once whether it answered well; no answer in 8 seconds is no.
        public CoopOnlineUi(El el, Func<string> url, Action<string, Action<bool>> get, double every = 5000, int? tries = null)
        {
            (this.el, this.url, this.get, this.every) = (el, url, get, every);
            most = tries;
            Check();
        }

        /// A hosted server may be asleep: keep trying for about 90 s, longer than one takes to wake. That is the one this page came from, and
        /// for the installed game the online game's (the only one with a safe line, wss). Elsewhere one try is enough.
        int Tries => most ?? (Doc.Query("meta[name=\"coop-server\"]")?.GetAttribute("content") == "same-origin" || url().StartsWith("wss:", StringComparison.OrdinalIgnoreCase) ? 18 : 1);

        void Draw()
        {
            el.Hidden = false;
            el.Data["state"] = State;
            var missing = State == "missing";
            var says = State == "checking" ? "Looking for the co-op server…"
                : State == "waking" ? $"Waking the co-op server up ({Js.Str(Js.Round((Clock.Date() - wakeAt) / 1000))} s). It naps when nobody plays and usually needs under a minute."
                : State == "ready" ? "Co-op server online. Host a room and send your friends the invite link."
                : OnlineGame != "" ? "Co-op isn’t available on this page. Play co-op on the online game:"
                : "No co-op server found. Co-op needs the online game, or the server running on this computer.";
            var parts = new List<Node> { Doc.El("span", "dot"), Doc.El("span", "txt", says) };
            if (missing && OnlineGame != "")
            {
                var a = Doc.Create("a");
                a.Href = OnlineGame;
                a.Target = "_blank";
                a.Rel = "noopener";
                a.TextContent = Regex.Replace(Regex.Replace(OnlineGame, "^https?://", ""), @"/\z", "");
                parts.Add(a);
            }
            if (missing)
            {
                var retry = Doc.Create("button");
                retry.Type = "button";
                retry.ClassName = "btn2";
                retry.TextContent = "Try again";
                retry.On("click", Check);
                parts.Add(retry);
            }
            el.ReplaceChildren(parts.ToArray());
        }
        public void Check()
        {
            Clock.Clear(timer);
            var mine = ++run;
            var (n, tries) = (0, Tries);
            wakeAt = Clock.Date();
            State = "checking";
            Draw();
            void Step()
            {
                var said = false;
                void Answer(bool ok)
                {
                    if (said) return;
                    said = true;
                    if (mine != run) return;
                    n++;
                    State = ok ? "ready" : n >= tries ? "missing" : "waking";
                    if (State == "waking" && tick == 0) tick = Clock.SetInterval(() => { if (State == "waking") Draw(); }, 1000);
                    if (State != "waking" && tick != 0)
                    {
                        Clock.Clear(tick);
                        tick = 0;
                    }
                    Draw();
                    if (State == "waking") timer = Clock.SetTimeout(Step, every);
                }
                var late = Clock.SetTimeout(() => Answer(false), 8000);
                try { get(HealthUrl(url()), ok => { Clock.Clear(late); Answer(ok); }); }
                catch (Exception)
                {
                    Clock.Clear(late);
                    Clock.Soon(() => Answer(false));
                }
            }
            Step();
        }
    }
}
