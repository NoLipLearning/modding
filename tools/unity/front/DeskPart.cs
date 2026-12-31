using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// What hangs on the career (parts/desk.mjs).
static class DeskPart
{
    public static string Run(string text)
    {
        var p = new UiPlay(text);
        var secrets = p.Data["secrets"].Items;
        SaveData save = null;
        var mutators = new List<string>();
        Json memory = null;
        Action showAll = null, sync = null;
        DevToolsUi dev = null;
        SecretsUi.Watcher watch = null;
        var world = 0;
        var voice = false;
        List<string> Texts(Json l) => l.Items.Select(x => x.Text).ToList();
        Json L(IEnumerable<string> l) => Json.List(l.Select(x => (Json)x));
        void Wrote(SaveData s)
        {
            save = s;
            s.Write();
            showAll();
        }
        void Own(string name, Action<IReadOnlyList<Json>> f) => p.Own[name] = a =>
        {
            f(a);
            return null;
        };
        Own("fresh", a =>
        {
            var more = a[1];
            save = SaveData.Parse(Json.Parse(a[0].Text));
            mutators = Texts(more["mods"]);
            memory = Json.List(new Json[] { 120, 40, 9 });
            voice = more["voice"].IsTrue;
            foreach (var k in more["disk"].Names) Kept.Set(k, more["disk"][k].Text);
            var panel = DailyUi.BindPanel(Doc.ById("dailyPanel"), () => p.Hear("daily"));
            var strip = DailyUi.BindStrip(Doc.ById("dailyStrip"), () => p.Hear("daily"));
            sync = DailyUi.BindMutators(Doc.ById("mutatorList"), () => mutators, m =>
            {
                p.Hear("mods", L(m));
                mutators = m;
            }, Mod.All);
            CareerUi career = null;
            showAll = () =>
            {
                career?.Refresh();
                panel(save);
                strip(save);
            };
            career = CareerUi.Bind(() => save, (kind, id) =>
            {
                p.Hear("wear", kind, id);
                var (uniform, livery) = save.Cosmetics;
                Wrote(save.WithCosmetics(kind == "uniform" ? id : uniform, kind == "livery" ? id : livery));
            }, secrets, (c, l) =>
            {
                c.Pen.FillStyle = l.Ground;
                c.Pen.FillText(l.Id, c.Width, c.Height);
            });
            showAll();
            sync();
            SaveToolsUi.Bind(() => save, s =>
            {
                p.Hear("set");
                save = s;
                showAll();
            });
            CreditsUi.Fill(Doc.ById("creditsBody"));
            dev = DevToolsUi.Bind(new DevToolsUi.Deps
            {
                TrafficStop = more["stop"].IsTrue ? p.Data["stop"] : null, Personalities = p.Data["who"].Items,
                StartShift = (mods, first, time) => p.Hear("begin", L(mods), first, time),
                Xp = () => save.Xp + more["part"].Number,
                SetXp = xp =>
                {
                    p.Hear("xp", xp);
                    var raw = save.Raw.Copy();
                    raw["career"]["xp"] = xp;
                    Wrote(SaveData.Parse(raw));
                },
                ResetRideAlong = () =>
                {
                    p.Hear("rode");
                    Wrote(save.WithTutorial("rideAlong", false));
                },
                AllCases = () => save.CasesUnlockedByDev,
                SetAllCases = on =>
                {
                    p.Hear("all", on);
                    Wrote(save.WithDevCases(on));
                },
                Memory = () => (memory.Items[0].Number, memory.Items[1].Number, memory.Items[2].Number), Voices = () => $"Voices this call: {Js.Str(memory.Items[1].Number)} real",
                BrowserVoiceOn = () => voice, SetBrowserVoice = on =>
                {
                    p.Hear("voice", on);
                    voice = on;
                },
            });
            watch = new SecretsUi.Watcher(secrets, () => save.FoundSecrets, s =>
            {
                p.Hear("found", s["id"].Text);
                Wrote(save.WithSecret(s["id"].Text));
            });
            var calls = p.Data["checked"].Items[world++];
            CommunityUi.Bind(Doc.ById("communityCalls"), calls.IsList ? calls.Items : null, id => p.Hear("play", id), () => p.Hear("folder"));
        });
        p.State = () => Json.List(new Json[] { save.Xp, L(mutators), Kept.Get(SaveData.BeforeKey) });
        Own("save", a =>
        {
            save = SaveData.Parse(Json.Parse(a[0].Text));
            showAll();
        });
        Own("refresh", a =>
        {
            showAll();
            dev.Refresh();
        });
        Own("mods", a =>
        {
            mutators = Texts(a[0]);
            sync();
        });
        Own("memory", a =>
        {
            memory = a[0];
            dev.Refresh();
        });
        p.Own["stop"] = a =>
        {
            var (who, why, record) = dev.Stop();
            return Json.List(new Json[] { who, why, record });
        };
        Own("look", a => watch.Update(a[0].Number, a[1].Number, a[2].Number, a[3].Number, a[4].Number));
        Own("toast", a => SecretsUi.ShowToast(secrets, secrets.First(s => s["id"].Text == a[0].Text), save.FoundSecrets));
        Own("card", a => DailyUi.ShowShiftCard(a[0].Text, a[1].Text, a[2].Text, Texts(a[3]), a[4].IsTrue));
        Own("noCard", a => DailyUi.HideShiftCard());
        Own("share", a => Doc.Body.Append(DailyUi.ShareBlock(a[0], a[1].IsTrue, a[2].IsObject ? (a[2]["prev"] is { IsObject: true } b ? b : null, a[2]["newBest"].IsTrue) : ((Json, bool)?)null)));
        return p.Run();
    }
}
