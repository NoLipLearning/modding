using System;
using System.Linq;

namespace PaidLeave.Front
{
    /// How the march in inflatable suits stands ("Hot Air", Rules/Sim/Protest.cs). Comes with the horde's own numbers: Core/CallDesk.cs `Horde`.
    public sealed class HotAirFacts
    {
        public int World, Waves;
        public double Wave, Last, Popped, Home, Sick, Street, Litter;
        public bool LastCleared, Ended, Clear;
        /// gear or march; then what this part of it is: march, guards, pairs, conga, riot, parade.
        public string Phase, Kind;
        /// The next piece to put on (null: dressed), and how many of how many are on.
        public string Next;
        public double On, Of;
        /// Others who still have to dress.
        public double Waiting;
        /// What would help right now: front, covered, fogged, empty, or null.
        public string Hint;
        public string[] Officers;
        public double[] By;

        public static HotAirFacts Read(Json f)
        {
            if (!(f?["march"] is { IsObject: true } m)) return null;
            return new HotAirFacts
            {
                World = (int)f["world"].Number, Waves = (int)f["waves"].Number, Wave = f["wave"].Number, LastCleared = f["last"]?["cleared"].IsTrue ?? false,
                Last = m["last"].Number, Popped = f["downed"].Number, Home = m["home"].Number, Sick = m["sick"].Number, Street = m["street"].Number, Litter = m["litter"].Number,
                Ended = m["ended"].IsTrue, Clear = m["clear"].IsTrue, Phase = m["phase"].Text, Kind = m["kind"]?.Text, Next = m["next"]?.Text, On = m["on"].Number, Of = m["of"].Number,
                Waiting = m["waiting"].Number, Hint = m["hint"]?.Text,
                Officers = f["officers"].Items.Select(o => o.Text).ToArray(), By = f["downedBy"]?.Items.Select(n => n.Number).ToArray(),
            };
        }
        double Mine(int i) => By != null && i >= 0 && i < By.Length ? By[i] : 0;
        /// Co-op: who popped how many. Empty when alone.
        public string Tally(int me)
        {
            if (Officers.Length < 2 || By == null) return "";
            var rows = Officers.Select((o, i) => (name: i == me ? "You" : o, n: Mine(i))).OrderByDescending(r => r.n).ToList();
            var top = rows[0].n > rows[1].n ? rows[0].name == "You" ? " You get the mask with the good strap." : $" {rows[0].name} gets the mask with the good strap." : " A tie. Share the mask.";
            return string.Join(", ", rows.Select(r => $"{r.name} {Js.Str(r.n)}")) + "." + top;
        }
    }

    /// The display of "Hot Air", and the card when the street is empty. Nothing of it touches the career.
    public sealed class HotAirHud
    {
        const double LOW = 0.62;
        const string BestKey = "ci.hotAirBest";
        /// In the menus for everybody (Eric's yes, Jan 1).
        public static bool Offered => true;

        static string Piece(string name) => name switch
        {
            "riotLegs" => "shin guards", "riotArmor" => "body armor", "riotArms" => "arm guards", "riotMask" => "gas mask", "riotHelmet" => "helmet", "riotShield" => "shield", _ => "next piece",
        };
        static string Part(string kind) => kind switch
        {
            "march" => "THE MARCH", "guards" => "THEY'RE ONTO YOU", "pairs" => "BUTT TO BUTT", "conga" => "CONGA LINE", "riot" => "IT'S A RIOT NOW", "parade" => "THE PARADE BALLOON", _ => "MORE OF THEM",
        };
        static string Said(HotAirFacts f) => f.Hint switch
        {
            "covered" => "Somebody's covering that fan. Shove them apart",
            "front" => "Nothing gets in from the front. The fan's on the butt",
            "fogged" => "They can't see a thing. Get behind them",
            "leaving" => "That one's going home. Let them go, or don't",
            "flanked" => "Belly sandwich! Get out of the middle",
            "stolen" => "They've got your spray can! Run into them",
            "holster" => "3 gets the pepper spray out",
            _ => null,
        };

        readonly El el = Doc.Create("div");
        string previous = "", banner = "", place;
        double bannerUntil;
        int seen;
        int? last;
        El card;

        public HotAirHud()
        {
            el.Id = "hotAirHud";
            el.Style.CssText = "position:fixed;top:18px;left:50%;transform:translateX(-50%);z-index:30;font:600 16px/1.3 sans-serif;" +
                "color:#ffd23f;text-shadow:0 2px 4px #000;text-align:center;pointer-events:none;display:none";
            Doc.Body.Append(el);
        }
        void Reset()
        {
            (last, seen, banner, previous, bannerUntil) = (null, 0, "", "", 0);
            el.Style["display"] = "none";
        }
        /// `down`: how far down the window. What you put on is put on before your face: that card stays off it.
        /// `under`: how far a radio line has pushed all of it down already. A card with a place of its own stays where it is.
        static string Big(string text, string small = null, double down = 0, double under = 0) =>
            $"<br><span style=\"display:block;margin-top:{Js.Str(Math.Max(14, Js.Round(14 + down * PageWindow.Top.H - under)))}px;padding:8px 22px;border-radius:6px;background:rgba(0,0,0,.72);font-size:26px\">{text}" +
            (small == null ? "" : $"<br><span style=\"font-size:16px;color:#fff\">{small}</span>") + "</span>";

        /// `use`: the key that puts things on, as this player has it.
        public void Update(HotAirFacts f, double now, int me, string use)
        {
            if (f == null)
            {
                if (last != null) Reset();
                return;
            }
            if (f.World != last)
            {
                Reset();
                CloseCard();
                last = f.World;
                el.Style["display"] = "block";
            }
            if (f.Waves > seen)
            {
                seen = f.Waves;
                banner = f.Clear ? Big("STREET'S CLEAR") : f.LastCleared ? Big("THAT LOT'S DONE", "There's more coming. Breathe through the mask.") : Big(Part(f.Kind), $"Part {Js.Str(f.Wave)} of {Js.Str(f.Last)}");
                bannerUntil = now + 3.5;
            }
            // Under a radio line, which has the top of the screen.
            var at = Draw.RadioStrip() is { } radio ? Js.Round((radio.Bottom + 8) / Draw.H * PageWindow.Top.H) : 18;
            string html;
            if (f.Phase == "gear")
            {
                html = $"HOT AIR · Riot gear {Js.Str(f.On)} of {Js.Str(f.Of)}" + (f.Next != null
                    ? Big($"Put on the {Piece(f.Next)}: press {use}", f.On == 0 ? "They're coming down Mill Road." : f.Next == "riotHelmet" ? "You smell like a garden hose now." : null, LOW, at - 18)
                    : f.Waiting > 0 ? Big("You're dressed", "Your partner's still looking for the other shin.", LOW, at - 18) : Big("You're dressed", "Here they come.", LOW, at - 18));
            }
            else
            {
                var mine = f.Officers.Length > 1 && f.By != null && me < f.By.Length ? $" (yours {Js.Str(f.By[me])})" : "";
                html = $"HOT AIR · Part {Js.Str(Math.Max(1, f.Wave))} of {Js.Str(f.Last)} · Popped {Js.Str(f.Popped)}{mine} · On the street {Js.Str(f.Street)}";
                if (now < bannerUntil) html += banner;
                else if (f.Next != null) html += Hint($"You still need the {Piece(f.Next)}: press {use}");
                else if (!f.Ended && Said(f) is { } hint) html += Hint(hint);
            }
            var top = $"{Js.Str(at)}px";
            if (top != place) el.Style["top"] = place = top;
            if (html == previous) return;
            el.InnerHTML = html;
            previous = html;
        }
        static string Hint(string text) => $"<br><span style=\"font-size:15px;color:#fff\">{text}</span>";

        // ---- The card at the end ----

        void CloseCard()
        {
            card?.Remove();
            card = null;
        }
        static El Row(string text, string style)
        {
            var d = Doc.Create("div");
            d.Style.CssText = style;
            d.TextContent = text;
            return d;
        }
        /// It is over: how it went. `again`: null in a room, where the host starts the next one.
        public void Finish(HotAirFacts f, int me, Action again)
        {
            Reset();
            CloseCard();
            var j = Json.Parse(Kept.Get(BestKey));
            var best = j?["popped"] is { IsNumber: true } b ? b.Number : 0;
            var better = f.Popped > best;
            if (better) Kept.Set(BestKey, Json.Object(("popped", f.Popped)).ToString());
            card = Doc.Create("div");
            card.Id = "hotAirCard";
            card.Style.CssText = "position:fixed;top:50%;left:50%;transform:translate(-50%,-50%);width:440px;z-index:60;background:#10141d;border:2px solid #ffd23f;" +
                "border-radius:10px;padding:22px 26px;text-align:center;color:#fff;font:500 16px/1.4 sans-serif";
            card.Append(Row(f.Clear ? "STREET'S CLEAR" : "THEY BOUNCED YOU", "font:700 28px/1.2 sans-serif;color:#ffd23f"));
            card.Append(Row(f.Clear ? "The rental place wants to know who's paying for the suits." : $"You got to part {Js.Str(Math.Max(1, f.Wave))} of {Js.Str(f.Last)}. Take the day. It's unpaid.", "margin-top:6px;color:#c8d0dc"));
            foreach (var (n, what) in new[] { (f.Popped, "popped"), (f.Home, "went home on their own"), (f.Sick, "threw up in the suit") })
                card.Append(Row($"{Js.Str(n)} {what}", "margin-top:10px;font:600 18px/1.3 sans-serif"));
            if (f.Tally(me) is { Length: > 0 } tally) card.Append(Row(tally, "margin-top:12px;color:#c8d0dc"));
            card.Append(Row(better ? "Your best so far." : $"Your best: {Js.Str(best)} popped.", "margin-top:12px;color:#ffd23f"));
            var row = Doc.Create("div");
            row.Style.CssText = "margin-top:16px";
            void Add(string text, Action then)
            {
                var bt = Doc.El("button", "btn2", text);
                bt.Type = "button";
                bt.Style.CssText = "margin:0 6px";
                bt.On("click", () =>
                {
                    CloseCard();
                    then?.Invoke();
                });
                row.Append(bt);
            }
            if (again != null) Add("March again", again);
            Add("Done", null);
            card.Append(row);
            Doc.Body.Append(card);
        }
    }
}
