using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;

namespace PaidLeave.Front
{
    using FilmFile = PaidLeave.Core.FilmFile;
    /// Acting out a scene (the clock over the picture, and the card that sends the film), and what comes up in the corner during a
    /// call: what was found, duels, Code 4 and the town's secrets.
    public sealed partial class Menus
    {
        /// How long a scene lasts, in seconds (`ACT_S`).
        const double ActSeconds = 180;

        ActHudUi actHud;
        ActCardUi actCard;
        /// The film of the scene just acted, until it is sent or thrown away.
        ActSceneUi.Film acted;
        SecretsUi.Watcher secretWatch;
        /// Pat-down results are told from the second picture of a world on.
        int searchWorld;
        int code4Shift, code4Seen;

        partial void BindScene()
        {
            actHud = new ActHudUi();
            actCard = new ActCardUi(Doc.ById("actAsk"), SendScene, SaveScene, () => acted = null);
        }

        void SendScene(string text, Action<(bool ok, string message)?> then)
        {
            var words = text.Length > 0 ? text : "(no comment)";
            var a = acted;
            var about = Json.Object(("build", d.Reports.Build), ("spot", Or(a?.Spot)), ("role", Or(a?.Role)));
            ActSceneUi.Send(a,
                (c, sent) =>
                {
                    var f = (FilmFile)c.What;
                    d.Reports.SendFilm($"Acted scene, {a.Spot}: {words}", f, FilmName(f.Ext, "scene"), about, null, null, FilmWaitMs, sent);
                },
                (film, why) =>
                {
                    var context = about.Copy();
                    context["film"] = film;
                    d.Reports.Send("scene", words, context, r => why(r["ok"].Yes() ? null : r["reason"].Text));
                },
                answer =>
                {
                    if (answer is { ok: true }) acted = null;
                    then(answer);
                });
        }

        void SaveScene(Action<string> then)
        {
            void Put(IReadOnlyList<ActSceneUi.Clip> clips)
            {
                var saved = true;
                foreach (var c in clips)
                {
                    var f = (FilmFile)c.What;
                    saved &= Download(f, FilmName(f.Ext, "scene"));
                }
                then(clips.Count == 0 ? "There is no film to save." : saved ? "Saved in your Downloads." : "The file could not be saved to your Downloads.");
            }
            if (acted == null) Put(Array.Empty<ActSceneUi.Clip>());
            else acted.Clips(Put);
        }

        /// The film goes to the card, never anywhere by itself.
        partial void EndScene(Json act)
        {
            var mine = Now.Me == 0;
            var seconds = ActSeconds - (act["left"] is { IsNumber: true } left ? left.Number : ActSeconds);
            Later<IReadOnlyList<ActSceneUi.Clip>> film = null;
            if (mine && seconds > 5)
                film = new Later<IReadOnlyList<ActSceneUi.Clip>>(give => d.Films.CallTake(files =>
                    give(files.Select(f => new ActSceneUi.Clip { Seconds = f.Seconds, What = f }).ToList())));
            d.Films.CallStop();
            StopPlay();
            ToCoop();
            if (film != null)
            {
                var spot = ActSceneUi.Spots.FirstOrDefault(s => s.id == act["spot"]?.Text).name ?? ActSceneUi.Spots[0].name;
                acted = new ActSceneUi.Film { Clips = film.Then, Spot = spot, Role = ActSceneUi.RoleOf(act, 1)?.Name ?? "" };
                actCard.Ask(seconds);
            }
            else if (!mine && seconds > 5) actCard.Done();
        }

        partial void HideSceneCard()
        {
            if (acted == null) actCard.Hide();
        }

        partial void TurnScene(PlayState now)
        {
            var act = Mode == "play" ? now.Act : null;
            var mic = d.Voice.MicState;
            actHud.Update(act, now.Me, act == null ? null : KeyName("use"), mic == "denied" || mic == "unsupported");
        }

        partial void BindActs()
        {
            ActSceneUi.BindPicks((spot, role) => d.Room.Start(Json.Object(("incidentId", "traffic-stop"), ("act", Json.Object(("spot", spot), ("role", role))))));
            secretWatch = new SecretsUi.Watcher(all.Secrets, () => save.FoundSecrets, MarkSecret);
        }

        void MarkSecret(Json found)
        {
            var id = found["id"].Text;
            if (save.FoundSecrets.Contains(id)) return;
            Keep(save.WithSecret(id));
            SecretsUi.ShowToast(all.Secrets, found, save.FoundSecrets);
            ShowCareer();
        }

        partial void TurnToasts(PlayState now)
        {
            if (now.World != 0) SearchToasts(now);
            if (now.Shift != 0) Code4(now);
            // Town secrets: what the bodycam looks at on the patrol map (this player's own list only).
            if (now.OnPatrolMap && !now.Paused) secretWatch.Update(now.Dt, now.X, now.Z, now.Dx, now.Dz);
            if (now.OnPatrolMap) SecretEvents(now);
        }

        static double By(Json e) => e["oi"]?.Number ?? 0;

        void SearchToasts(PlayState now)
        {
            // A new world brings everything that already happened: none of that gets a card.
            if (now.World != searchWorld)
            {
                searchWorld = now.World;
                return;
            }
            foreach (var e in now.Events)
            {
                var type = e["type"].Text;
                // Only your own pat-down gets a card (a partner's is theirs).
                if (type == "search" && By(e) == now.Me) ToastUi.Search(e["finds"]?.Items ?? Array.Empty<Json>());
                if (type == "found")
                {
                    var by = (int)By(e);
                    ToastUi.Found(e["text"].Text, by == now.Me || by >= now.Officers.Count ? null : now.Officers[by]);
                }
                if (type == "duel")
                    ToastUi.Duel(e["shown"].Items.Select(n => (int)n.Number).ToList(), e["still"].Items.Select(n => (int)n.Number).ToList(),
                        e["loser"] is { IsNumber: true } loser ? (int)loser.Number : (int?)null, now.Me, now.Officers.Select(n => n ?? "Partner").ToList());
            }
        }

        /// The moment a shift's call ends, the department covers for you.
        void Code4(PlayState now)
        {
            if (now.Shift != code4Shift)
            {
                (code4Shift, code4Seen) = (now.Shift, now.CallsDone);
                return;
            }
            if (now.CallsDone <= code4Seen) return;
            code4Seen = now.CallsDone;
            var ia = now.LastResult?["ia"];
            // The ride-along teaches; its calls get no stamp.
            if (!ia.Yes() || now.ShiftTutorial) return;
            var card = ia.Copy();
            card["outcome"] = now.LastResult["outcome"];
            ToastUi.Code4(card);
        }

        /// The do-something secrets come from the rules as events; only this player's own count.
        void SecretEvents(PlayState now)
        {
            foreach (var e in now.Events)
            {
                if (e["type"].Text != "secret" || By(e) != now.Me) continue;
                if (Find(all.Secrets, e["id"].Text) is { } s) MarkSecret(s);
            }
        }
    }
}
