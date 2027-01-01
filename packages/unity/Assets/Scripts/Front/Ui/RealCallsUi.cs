using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The Real Calls screen (ui/realCalls.ts): a card with a bit of film for each call of content/real, which come in as JSON.
    public sealed class RealCallsUi
    {
        readonly El root;
        readonly CasesUi.Deps d;
        readonly List<Action> watched = new List<Action>();

        /// `d.Cases`: `REAL_CALLS`.
        public static RealCallsUi Bind(El root, CasesUi.Deps d) => new RealCallsUi(root, d);
        RealCallsUi(El root, CasesUi.Deps d) => (this.root, this.d) = (root, d);

        /// A picture, and over it a short silent film. A call without a film, or with one that will not play, keeps the picture.
        static El Footage(string id)
        {
            var box = Doc.El("div", "realShot");
            var still = Doc.Create("img");
            still.Src = $"./menu/calls/{id}.webp";
            still.On("error", box.Remove);
            var film = new Film { Muted = true, Loop = true, PlaysInline = true, Preload = "none", Src = $"./menu/calls/{id}.webm" };
            film.SetAttribute("aria-hidden", "true");
            film.On("playing", () => film.ClassList.Add("on"));
            film.On("error", film.Remove);
            box.Append(still, film);
            return box;
        }
        El Card(Json inc)
        {
            var (id, real) = (inc["id"].Text, inc["real"]);
            var stamp = d.Save().CaseStamp(id);
            var card = Doc.El("article", "realCard");
            card.Data["real"] = id;
            var tape = Doc.El("div", "realTape");
            tape.Append(Doc.El("i", "realRec"), Doc.El("span", "", real["practice"] is { IsTrue: true } ? "Practice scene" : inc["briefing"]["caption"].Text));
            var body = Doc.El("div", "realBody");
            body.Append(Doc.El("h3", "realTitle", inc["title"].Text.Split(':')[0]), Doc.El("p", "realBlurb", real["blurb"].Text), Doc.El("p", "realBasis", real["basis"].Text));
            if (inc["endings"] is { } ends)
                body.Append(CasesUi.Endings("realEnds", "", ends, stamp, false), Doc.El("div", "realCount", CasesUi.EndingsFound(ends, stamp)));
            body.Append(CasesUi.Actions(stamp != null ? "Play it again" : "Play", () => d.Play(id), () => d.HostCoop(id)));
            card.Append(tape, Footage(id), body);
            return card;
        }

        public void Refresh()
        {
            foreach (var stop in watched) stop();
            watched.Clear();
            root.ReplaceChildren(d.Cases.Select(c => (Node)Card(c)).ToArray());
            // Films run only while their card is on show, so they cost nothing during a call.
            foreach (var film in root.QuerySelectorAll("video").Cast<Film>())
                watched.Add(Watch.Seen(film, seen =>
                {
                    if (seen) film.Play();
                    else film.Pause();
                }));
        }
    }
}
