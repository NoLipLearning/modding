using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading;
using PaidLeave.Front;

namespace PaidLeave.Talk
{
    /// What the screen shows of mic mode.
    public sealed class MicHud
    {
        /// Why mic mode can't work right now: `denied`, `none`, `unsupported`, or null.
        public string problem;
        /// The offline listener is still getting ready (0..100); talking waits for it.
        public double? loading;
        /// The offline listener is turning what you said into words.
        public bool thinking;
        public bool holding;
        /// 0..1 loudness for the level meter.
        public double level;
        /// What was heard (live while talking).
        public string text;
        /// The suspect's answer when nothing was understood.
        public bool what;
        /// The best-guess menu, or null.
        public List<string> labels;
        public int sel;
        /// The order that was understood, shown for a moment before the reply.
        public string chip;
        /// Too quiet to hear.
        public bool quiet;
        /// Wrong-order report was just sent.
        public bool reported;
    }

    /// A listener of somebody else's. `done` gets the words, or null when it failed: once, on the game's thread.
    public delegate void LocalRecognizer(Clip clip, CancellationToken signal, Action<string> done);

    /// What mic mode needs of the game. Those that say so may stay null.
    public sealed class MicDeps
    {
        /// May be null. What the words mean at this point of the talk (Conversation.cs).
        public Func<string, string> context;
        /// May be null. The call that is on: words said in an earlier one do nothing.
        public Func<object> session;
        public Func<bool> enabled;
        public Func<string> key;
        /// Orders that make sense right now.
        public Func<string, bool> allowed;
        /// The words an order is said with, for the chip and the menu.
        public Func<string, string> label;
        /// An order was understood: say it (with the player's voice if there is a clip).
        public Action<string, Clip, string> act;
        /// True while the game is paused or the officer is down.
        public Func<bool> blocked;
        /// May be null. Which listener the player chose (Settings), `offline` or `browser`. Default: offline, on this computer.
        public Func<string> listener;
        public IListener offline;
        /// May be null: nothing here turns speech into text by itself.
        public Func<IRecognition> recognition;
        public ITimers timers;
        /// Where reports of wrong orders are kept (`localStorage.getItem` and `setItem`).
        public Func<string, string> getItem;
        public Action<string, string> setItem;
    }

    /// Mic mode: hold the mic key, say it, let go (mic/mic.ts). See docs/mic-mode.md.
    public sealed class Mic
    {
        /// A recognised phrase must arrive within this long after you let go, or the suspect says "...what?".
        const double DeadlineMs = 900;
        /// The offline listener thinks on this computer; a slow laptop's first phrase can take a moment.
        const double OfflineDeadlineMs = 2500;
        /// An unconfirmed suggestion expires without taking action.
        const double MenuS = 4;
        /// A press shorter than this is a tap (it confirms the menu) rather than a talk.
        const double TapMs = 220;
        const string Reports = "ci.micReports";

        sealed class Menu
        {
            public List<string> opts;
            public int sel;
            public double left;
            public Clip clip;
            public string heard;
        }

        readonly MicDeps d;
        readonly Capture cap;
        /// How the talk that is on is heard.
        string route = "browser";
        bool thinking, externalInput;
        double down, t, what, quiet, reported;
        int epoch, misses;
        LocalRecognizer local;
        CancellationTokenSource request;
        object session;
        IRecognition rec;
        string text = "";
        List<string> alts = new List<string>();
        Action finish;
        (string label, double until)? chip;
        Menu menu;
        (string heard, string action, double at)? last;

        public Mic(MicDeps deps, Capture capture) => (d, cap) = (deps, capture);

        object Session => d.session?.Invoke();
        /// The call is over, the game paused, or mic mode went off.
        bool Gone => !Equals(session, Session) || d.blocked() || !d.enabled();
        string Wanted => d.listener?.Invoke() ?? "offline";

        /// How a talk would be heard right now: `offline` (on this computer), `browser` (by a listener of the system),
        /// `wait` (for the listener to get ready) or `none`.
        public string Route
        {
            get
            {
                if (local != null || externalInput) return "offline";
                var want = Wanted;
                if (want == "offline" && d.offline.State == "ready") return "offline";
                if (d.recognition != null) return "browser";
                return want == "offline" && d.offline.State != "failed" ? "wait" : "none";
            }
        }

        void Cancel()
        {
            thinking = false;
            request?.Cancel();
            request = null;
            epoch++;
            down = 0;
            finish = null;
            var r = rec;
            rec = null;
            r?.Abort();
            if (cap.Holding) cap.End();
            text = "";
            alts = new List<string>();
            menu = null;
            misses = 0;
            chip = null;
            last = null;
            what = 0;
        }

        void Listen()
        {
            var token = epoch;
            text = "";
            alts = new List<string>();
            if (local != null || d.recognition == null) return;
            var r = d.recognition();
            r.Lang = "en-US";
            r.Continuous = false;
            r.InterimResults = true;
            r.MaxAlternatives = 3;
            r.OnResult = (from, results) =>
            {
                if (token != epoch || rec != r) return;
                for (var i = from; i < results.Count; i++)
                {
                    var res = results[i].transcripts;
                    if (res.Count > 0) text = JsText.Trim(res[0]);
                    alts = res.ToList();
                }
            };
            r.OnError = _ => { };
            r.OnEnd = () =>
            {
                if (token != epoch || rec != r) return;
                rec = null;
                finish?.Invoke();
            };
            rec = r;
            try { r.Start(); }
            catch { rec = null; }
        }

        Verdict Match(string words)
        {
            var contextual = d.context?.Invoke(words);
            return !string.IsNullOrEmpty(contextual) && d.allowed(contextual)
                ? new Verdict { kind = "match", action = contextual }
                : Intent.Interpret(words, d.allowed, misses);
        }

        void Resolve(Clip clip)
        {
            var heard = text;
            if (heard == "")
            {
                // Heard nothing at all: too quiet (mic OK but no level) or just a miss.
                if (clip == null || clip.seconds < 0.25) return;
                misses++;
                what = t + 1.6;
                return;
            }
            // The best of the recogniser's alternatives that means something.
            var verdict = Match(heard);
            foreach (var alt in alts)
            {
                if (verdict.kind == "match") break;
                var v = Match(alt);
                if (v.kind == "match") verdict = v;
            }
            if (verdict.kind == "match") Do(verdict.action, clip, heard);
            else
            {
                last = (heard, null, t);
                if (verdict.kind == "menu") menu = new Menu { opts = verdict.options, left = MenuS, clip = clip, heard = heard };
                else
                {
                    misses++;
                    what = t + 1.6;
                }
            }
        }

        void Do(string action, Clip clip, string heard)
        {
            misses = 0;
            last = (heard, action, t);
            chip = (d.label(action), t + 1.5);
            d.act(action, clip, heard);
        }

        void Press()
        {
            if (!d.enabled() || d.blocked()) return;
            thinking = false;
            request?.Cancel();
            request = null;
            var token = ++epoch;
            var old = rec;
            rec = null;
            old?.Abort();
            finish = null;
            session = Session;
            down = d.timers.Now;
            cap.Open(ok =>
            {
                if (!ok || token != epoch || down == 0 || d.blocked() || !d.enabled()) return;
                cap.Begin();
                route = Route == "none" ? "browser" : Route;
                text = "";
                alts = new List<string>();
                if (Route == "browser") Listen();
            });
        }

        void Release()
        {
            if (Gone)
            {
                Cancel();
                return;
            }
            var held = down != 0 ? d.timers.Now - down : 0;
            down = 0;
            if (!cap.Holding) return;
            if (held < TapMs)
            {
                cap.End();
                ++epoch;
                rec?.Abort();
                rec = null;
                if (menu != null) Confirm();
                return;
            }
            menu = null;
            var clip = cap.End();
            var token = epoch;
            // Still getting the listener ready and no other one to borrow: the screen says so, nothing is judged.
            if (route == "wait") return;
            var tooQuiet = clip != null && Capture.Rms(clip.samples) < 0.01;
            if (tooQuiet) quiet = t + 2.5;
            if (local == null && route == "offline" && Route == "offline")
            {
                // Silence makes small models invent words, so a near-silent or tiny clip is never sent.
                if (clip == null || tooQuiet || clip.seconds < 0.25)
                {
                    Resolve(clip);
                    return;
                }
                thinking = true;
                var settled = false;
                void Settle(string heard)
                {
                    if (settled || token != epoch) return;
                    settled = true;
                    thinking = false;
                    if (Gone) return;
                    text = heard ?? "";
                    alts = text != "" ? new List<string> { text } : new List<string>();
                    Resolve(clip);
                }
                d.timers.SetTimeout(() => Settle(null), OfflineDeadlineMs);
                d.offline.Hear(clip, Settle);
                return;
            }
            var done = false;
            void Go()
            {
                if (done || token != epoch || Gone) return;
                done = true;
                finish = null;
                ++epoch;
                rec = null;
                Resolve(clip);
            }
            finish = Go;
            if (local != null)
            {
                if (clip == null || tooQuiet)
                {
                    finish = null;
                    return;
                }
                Recognize(clip, token, Go);
            }
            else if (rec == null) Go();
            else
            {
                try { rec.Stop(); }
                catch { Go(); }
                d.timers.SetTimeout(Go, DeadlineMs);
            }
        }

        void Recognize(Clip clip, int token, Action go)
        {
            var controller = request = new CancellationTokenSource();
            var expire = d.timers.SetTimeout(() =>
            {
                controller.Cancel();
                go();
            }, DeadlineMs);
            var told = false;
            void Done(string words)
            {
                if (told) return;
                told = true;
                // A local failure never sends the sound to another listener.
                if (words != null && token == epoch && !controller.IsCancellationRequested) text = JsText.Trim(words);
                d.timers.ClearTimeout(expire);
                if (request == controller) request = null;
                go();
            }
            try { local(clip, controller.Token, Done); }
            catch { Done(null); }
        }

        void Confirm()
        {
            if (menu == null) return;
            var m = menu;
            menu = null;
            if (Gone) return;
            var a = m.opts[m.sel];
            if (d.allowed(a)) Do(a, m.clip, m.heard);
        }

        void Report()
        {
            if (!(last is { } l) || t - l.at > 8) return;
            try
            {
                var all = Json.Parse(d.getItem(Reports) ?? "[]");
                if (all != null && all.IsList)
                {
                    all.Add(Json.Object(("heard", l.heard), ("action", (Json)l.action), ("at", d.timers.Date)));
                    d.setItem(Reports, Json.List(all.Items.Skip(Math.Max(0, all.Items.Count - 50))).ToString());
                }
            }
            catch
            {
                // Nowhere to keep it: the report is lost.
            }
            reported = t + 1.5;
            last = null;
        }

        // ---- Keys ----

        /// `code`: as a browser names keys (`KeyN`). `typing`: it goes into a text field.
        public void KeyDown(string code, bool repeat = false, bool typing = false)
        {
            if (typing) return;
            if (code == d.key() && !repeat)
            {
                if (!externalInput) Press();
                else if (menu != null) Confirm();
            }
            else if (code == "Backspace" && d.enabled()) Report();
        }
        public void KeyUp(string code)
        {
            if (!externalInput && code == d.key()) Release();
        }
        /// The game's window is not the one in front any more.
        public void Blur() => Cancel();

        // ---- For the game ----

        /// Per frame.
        public void Update(double dt)
        {
            t += dt;
            cap.Decay(dt);
            if ((menu != null || down != 0 || finish != null || thinking) && Gone) Cancel();
            if (local == null && !externalInput && d.enabled() && Wanted == "offline") d.offline.Warm();
            if (menu != null)
            {
                menu.left -= dt;
                if (menu.left <= 0) menu = null;
            }
            if (!d.enabled() && cap.State == "ready" && !cap.Holding) cap.Close();
        }

        /// Mouse wheel while the menu is open: true if it was used here.
        public bool Scroll(double dir)
        {
            if (menu == null || dir == 0 || double.IsNaN(dir)) return false;
            menu.sel = (menu.sel + (dir > 0 ? 1 : -1) + menu.opts.Count) % menu.opts.Count;
            menu.left = MenuS;
            return true;
        }
        public bool MenuOpen => menu != null;
        /// Opens the mic ahead of time (the test screen asks after a click).
        public void Open(Action<bool> done = null) => cap.Open(done);
        public string CaptureState => cap.State;
        public double Level => cap.Level;
        public bool Supported => Route != "none";

        public MicHud Hud()
        {
            var r = Route;
            return new MicHud
            {
                problem = externalInput ? null : cap.State == "denied" || cap.State == "none" ? cap.State : r == "none" ? "unsupported" : null,
                loading = r == "wait" ? d.offline.Progress : (double?)null,
                thinking = thinking,
                holding = cap.Holding,
                level = cap.Level,
                text = text,
                what = what > t,
                labels = menu?.opts.Select(d.label).ToList(),
                sel = menu?.sel ?? 0,
                chip = chip is { } c && c.until > t ? c.label : null,
                quiet = quiet > t,
                reported = reported > t,
            };
        }

        public void SetLocalRecognizer(LocalRecognizer recognize)
        {
            Cancel();
            externalInput = false;
            local = recognize;
        }

        public void SetExternalInput(bool active)
        {
            Cancel();
            externalInput = active;
            if (active) cap.Close();
        }

        /// Entry for a local recognizer that already owns push-to-talk. Final results only.
        public void AcceptTranscript(string heard, Clip clip = null)
        {
            var said = JsText.Trim(heard);
            if (!d.enabled() || d.blocked() || said == "") return;
            var same = Equals(session, Session);
            var previous = misses;
            Cancel();
            if (same) misses = previous;
            session = Session;
            text = said;
            alts = new List<string> { text };
            Resolve(clip);
        }

        /// Checks: feeds a finished phrase as if it had been heard.
        public void Hear(string heard, Clip clip = null)
        {
            session = Session;
            text = heard;
            alts = new List<string> { heard };
            Resolve(clip);
        }

        public void Close()
        {
            Cancel();
            cap.Close();
        }
    }
}
