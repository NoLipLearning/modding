using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;

namespace PaidLeave.Front
{
    using FilmFile = PaidLeave.Core.FilmFile;
    /// Rate the calls: the film of the call being scored, the score card, and what goes to the developers.
    public sealed partial class Menus
    {
        RateCallsUi rateUi;
        /// The call being scored: its film, and it as `CallFinished` got it.
        (Later<IReadOnlyList<FilmFile>> film, Json call)? rated;

        partial void BindScores()
        {
            var every = all.Real.Concat(all.Calls).Concat(all.Cases).Select(c => (c["id"].Text, c["title"].Text)).ToList();
            rateUi = new RateCallsUi(Doc.ById("rateGrid"), Doc.ById("rateAsk"), every, id =>
            {
                var how = Find(all.Real, id) != null ? "asHappened" : "random";
                Start(Json.Object(("mission", id), ("driverMode", how), ("twists", how), ("rate", true)));
            }, SendRating, () =>
            {
                rated = null;
                ToMenu();
                menu.Go("rate");
            });
        }
        partial void HideScores() => rateUi.Hide();

        /// The film ends with the call, and the score card comes up over the review.
        void AskScore(Json call)
        {
            rated = (new Later<IReadOnlyList<FilmFile>>(d.Films.CallTake), call);
            rateUi.Ask(call["id"].Text);
        }

        /// Sends the score with the film of the call just played, and says how that went.
        void SendRating(RateCallsUi.Played p, Action<(bool ok, string message)?> done)
        {
            void Filmed(IReadOnlyList<FilmFile> clips)
            {
                // Read only now, as the old one does: "Skip" pressed while the film was on its way has forgotten the call.
                var w = rated?.call;
                var title = TitleOf(p.Id);
                var words = string.IsNullOrEmpty(p.Text) ? "(no comment)" : p.Text;
                var about = Json.Object(
                    ("build", d.Reports.Build), ("call", p.Id), ("title", title), ("score", p.Score), ("favorite", p.Fav), ("seed", w?["seed"]),
                    ("driver", lastRun["driverMode"]), ("seconds", w != null ? (Json)Js.Round(w["t"].Num()) : null),
                    ("ending", lastReview?["outcome"]), ("grade", lastReview?["grade"]));
                // What everybody did, so the call can be watched again from any side.
                var replay = w?["recording"];
                var sent = new List<string>();
                var saved = false;
                var lost = false;
                void Report()
                {
                    var film = clips.Count > 0
                        ? string.Join(" + ", clips.Select(c => $"{Js.Str(c.Seconds)} s, {Mb(c)} MB")) + (sent.Count > 0 ? ", Sentry feedback " + string.Join(", ", sent) : ", not uploaded")
                        : "none";
                    var context = about.Copy();
                    context["film"] = film;
                    d.Reports.Send("rating", words, context, r =>
                    {
                        var inDownloads = (saved ? " The video is in your Downloads." : "") + (lost ? " The file could not be saved to your Downloads." : "");
                        done(r["ok"].Yes() ? (true, "Sent." + inDownloads) : (false, $"{r["reason"].Say()} Your score is kept on this computer.{inDownloads}"));
                    });
                }
                void One(int i)
                {
                    if (i >= clips.Count)
                    {
                        Report();
                        return;
                    }
                    var c = clips[i];
                    var name = FilmName(c.Ext, p.Id + (clips.Count > 1 ? "-part" + Js.Str(i + 1) : ""));
                    var with = i == 0 ? replay : null;
                    d.Reports.SendFilm($"{title}: {Js.Str(p.Score)} of 10. {words}", c, name, about, with, with != null ? p.Id + "-replay.json.gz" : null, FilmWaitMs, id =>
                    {
                        if (!string.IsNullOrEmpty(id)) sent.Add(id);
                        if (p.Copy || string.IsNullOrEmpty(id))
                        {
                            if (Download(c, name)) saved = true;
                            else lost = true;
                        }
                        One(i + 1);
                    });
                }
                One(0);
            }
            if (rated is { } now) now.film.Then(Filmed);
            else Clock.Soon(() => Filmed(Array.Empty<FilmFile>()));
        }
    }
}
