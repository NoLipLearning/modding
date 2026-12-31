using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The rank on the title screen, the personnel file and the locker (ui/career.ts).
    public sealed class CareerUi
    {
        readonly Func<SaveData> get;
        readonly Action<string, string> pick;
        readonly IReadOnlyList<Json> secrets;
        readonly Action<Art, Livery> drawLivery;

        /// `pick`: the player puts on something, `uniform` or `livery` and its id. `secrets`: `TOWN_SECRETS`. `drawLivery`: `drawLiveryPreview`
        /// of render/carLivery.ts, a car from the side on a canvas of 240 by 135.
        public static CareerUi Bind(Func<SaveData> get, Action<string, string> pick, IReadOnlyList<Json> secrets, Action<Art, Livery> drawLivery)
        {
            var c = new CareerUi(get, pick, secrets, drawLivery);
            c.Refresh();
            return c;
        }
        CareerUi(Func<SaveData> get, Action<string, string> pick, IReadOnlyList<Json> secrets, Action<Art, Livery> drawLivery) =>
            (this.get, this.pick, this.secrets, this.drawLivery) = (get, pick, secrets, drawLivery);

        /// After the save changed.
        public void Refresh()
        {
            var save = get();
            var p = Rank.Progress(save.Xp);
            var xp = Js.Str(save.Xp) + " XP";
            if (Doc.ById("rankTitle") is { } t) t.TextContent = p.Title;
            // Days on the job: just a count, and nothing lost for days away.
            var days = save.Count("days");
            if (Doc.ById("rankXp") is { } x) x.TextContent = days != 0 ? $"Day {Js.Str(days)} on the job · {xp}" : xp;
            if (Doc.ById("rankBar") is { } b) b.Style["width"] = Percent(p.Frac);
            Doc.ById("persBody")?.ReplaceChildren(PersonnelBody(save));
            Doc.ById("lockBody")?.ReplaceChildren(LockerBody(save));
        }
        static string Percent(double part) => $"{Js.Str(Js.Round(part * 100))}%";

        // ---- The locker ----
        /// Somebody from the chest up in a uniform.
        static void DrawUniform(Art c, Uniform u)
        {
            var x = c.Pen;
            var (w, h) = (c.Width, c.Height);
            var g = x.CreateLinearGradient(0, 0, 0, h);
            g.AddColorStop(0, "#202733");
            g.AddColorStop(1, "#10141b");
            x.FillStyle = g;
            x.FillRect(0, 0, w, h);
            var cx = w / 2;
            // Shoulders and shirt.
            x.FillStyle = u.Shirt;
            x.BeginPath();
            x.MoveTo(cx - w * 0.3, h);
            x.QuadraticCurveTo(cx - w * 0.3, h * 0.62, cx - w * 0.1, h * 0.58);
            x.LineTo(cx + w * 0.1, h * 0.58);
            x.QuadraticCurveTo(cx + w * 0.3, h * 0.62, cx + w * 0.3, h);
            x.ClosePath();
            x.Fill();
            // Collar, tie, vest edge.
            x.FillStyle = "rgba(0,0,0,.3)";
            x.FillRect(cx - w * 0.012, h * 0.62, w * 0.024, h * 0.3);
            x.StrokeStyle = u.Trim;
            x.LineWidth = 2;
            x.BeginPath();
            x.MoveTo(cx - w * 0.1, h * 0.58);
            x.LineTo(cx, h * 0.7);
            x.LineTo(cx + w * 0.1, h * 0.58);
            x.Stroke();
            // Neck and head.
            x.FillStyle = "#c59374";
            x.FillRect(cx - w * 0.04, h * 0.5, w * 0.08, h * 0.1);
            x.BeginPath();
            x.Ellipse(cx, h * 0.36, w * 0.085, h * 0.16, 0, 0, Math.PI * 2);
            x.Fill();
            // Cap with a gold band.
            x.FillStyle = u.Shirt;
            x.BeginPath();
            x.Ellipse(cx, h * 0.24, w * 0.1, h * 0.085, 0, Math.PI, 0);
            x.Fill();
            x.FillRect(cx - w * 0.1, h * 0.24, w * 0.2, h * 0.03);
            x.FillStyle = u.Trim;
            x.FillRect(cx - w * 0.1, h * 0.265, w * 0.2, h * 0.012);
            // Badge and shoulder patches.
            x.FillStyle = "#f2b61c";
            x.BeginPath();
            x.Arc(cx + w * 0.14, h * 0.76, w * 0.032, 0, Math.PI * 2);
            x.Fill();
            foreach (var s in new[] { -1, 1 })
            {
                x.FillStyle = u.Trim;
                x.BeginPath();
                x.Arc(cx + s * w * 0.27, h * 0.8, w * 0.03, 0, Math.PI * 2);
                x.Fill();
            }
        }

        El Card(string kind, string id, string name, string blurb, int rank, int mine, bool worn, Action<Art> draw)
        {
            var state = rank > mine ? "locked" : worn ? "on" : "open";
            var b = Doc.El("button", "lockCard");
            b.Type = "button";
            (b.Data["kind"], b.Data["id"], b.Data["state"]) = (kind, id, state);
            b.Disabled = state == "locked";
            var cv = new Art { Width = 240, Height = 135 };
            draw(cv);
            b.Append(cv, Doc.El("b", "", name), Doc.El("span", "lc-blurb", blurb),
                Doc.El("span", "lc-state", state == "on" ? "Equipped" : state == "locked" ? $"Locked · {Locker.RankLabel(rank)}" : "Wear it"));
            if (state != "locked") b.On("click", () => pick(kind, id));
            return b;
        }
        El LockerBody(SaveData save)
        {
            var rank = Rank.Index(save.Xp);
            var (uniform, livery) = Locker.Wearable(save.Cosmetics, rank);
            var root = Doc.El("div", "locker");
            El Head(string title, string note)
            {
                var h = Doc.El("div", "lockHead");
                h.Append(Doc.El("h3", "", title), Doc.El("span", "", note));
                return h;
            }
            El Grid(IEnumerable<El> cards)
            {
                var g = Doc.El("div", "lockGrid");
                g.Append(cards.ToArray<Node>());
                return g;
            }
            var gear = Doc.El("ul", "gearList");
            foreach (var x in Locker.Gears)
            {
                var open = x.Ready && x.Rank <= rank;
                var li = Doc.El("li");
                li.Data["state"] = open ? "open" : x.Ready ? "locked" : "soon";
                li.Data["id"] = x.Id;
                li.Append(Doc.El("b", "", x.Name), Doc.El("span", "", x.Blurb),
                    Doc.El("em", "", open ? "Issued" : $"{(x.Ready ? "Locked" : "Coming soon")} · {Locker.RankLabel(x.Rank)}"));
                gear.Append(li);
            }
            root.Append(
                Head("Uniform", "Seen in your incident videos and on your sleeves. Only you see it."),
                Grid(Locker.Uniforms.Select(u => Card("uniform", u.Id, u.Name, u.Blurb, u.Rank, rank, uniform == u.Id, c => DrawUniform(c, u)))),
                Head("Patrol car", "Livery on every patrol car you drive. Only you see it."),
                Grid(Locker.Liveries.Select(l => Card("livery", l.Id, l.Name, l.Blurb, l.Rank, rank, livery == l.Id, c => drawLivery(c, l)))),
                Head("Gear", "Ranks open the cabinet."), gear);
            return root;
        }

        // ---- The personnel file ----
        static string Standing(double good, double bad)
        {
            if (good + bad == 0) return "No entries yet. HR has not noticed you. Enjoy it.";
            if (bad == 0) return "Spotless. Suspiciously spotless.";
            if (good >= bad * 2) return "Model employee. A folder exists, but a small one.";
            if (good >= bad) return "Satisfactory. Mostly in the \"satisfactory\" sense.";
            if (bad >= good * 3) return "HR has set aside a whole drawer for you.";
            return "Under review. The review is under review.";
        }
        El PersonnelBody(SaveData save)
        {
            var p = Rank.Progress(save.Xp);
            var (good, bad) = (save.Personnel["commendations"].Number, save.Personnel["complaints"].Number);
            El Number(double v, string k, string cls = null, string id = null)
            {
                var d = Doc.El("div", cls);
                if (id != null) d.Id = id;
                d.Append(Doc.El("b", "", Js.Str(v)), Doc.El("span", "", k));
                return d;
            }
            var rank = Doc.El("div", "persRank");
            var bar = Doc.El("div", "xpBar");
            var fill = Doc.El("i");
            fill.Style["width"] = Percent(p.Frac);
            bar.Append(fill);
            rank.Append(Doc.El("div", "eyebrow", $"Rank {p.Rank + 1} of {Rank.All.Length}"), Doc.El("h1", "", p.Title), Doc.El("div", "sub", Rank.All[p.Rank].Blurb), bar,
                Doc.El("div", "xp-next", $"{Js.Str(save.Xp)} XP · {(p.Span != 0 ? $"{Js.Str(p.ToNext)} to {Rank.All[p.Rank + 1].Title}" : "Nowhere left to climb")}"));
            var tally = Doc.El("div", "tally");
            tally.Append(Number(good, "Commendations", "good", "tallyGood"), Number(bad, "Complaints", "bad", "tallyBad"));
            var stats = Doc.El("div", "stats persStats");
            foreach (var (name, k) in new[]
            {
                ("calls", "Calls run"), ("shifts", "Shifts"), ("arrests", "Arrests"), ("shotsFired", "Rounds fired"), ("hits", "On target"),
                ("unjustifiedShots", "Outside policy"), ("suspectsKilled", "Suspects killed"), ("officersDown", "Officers down"),
            }) stats.Append(Number(save.Count(name), k));
            var ul = Doc.El("ul", "items persLog");
            ul.Id = "persLog";
            var entries = save.Personnel["log"].Items;
            if (entries.Count == 0) ul.Append(Doc.El("li", "", "Nothing on file. Go do something."));
            foreach (var r in entries.Take(6))
            {
                var praise = r["kind"].Text == "commendation";
                var li = Doc.El("li");
                li.Data["kind"] = r["kind"].Text;
                li.Append(Doc.El("span", "", r["text"].Text), Doc.El("span", praise ? "pts pos" : "pts neg", praise ? "Commendation" : "Complaint"));
                ul.Append(li);
            }
            var log = Doc.El("div");
            log.Append(Doc.El("h2", "", "Latest entries"), ul);
            var root = Doc.El("div", "personnel");
            root.Append(rank, tally, Doc.El("p", "note", Standing(good, bad)), stats, log, SecretsUi.Block(secrets, save.FoundSecrets));
            return root;
        }
    }
}
