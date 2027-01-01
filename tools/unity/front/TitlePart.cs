using System;
using System.IO;
using System.Linq;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;

/// What the title screen (Front/App/MenusTitle.cs) writes over the save or the settings, pressed in the page, on a real disk
/// (parts/title.mjs).
static class TitlePart
{
    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var mine = q["mine"].Text;
        var folder = Path.Combine(Path.GetTempPath(), "front-title-" + Guid.NewGuid());
        Clock.Fault = e => throw e;
        var said = Json.Object();
        // One start of the game with this career on the disk, something done, and then what a next start finds there.
        void Game(string name, Action play)
        {
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                Kept.Set(SaveData.Key, mine);
                Doc.Open(q["page"]);
                new Menus(AppDoors.Quiet(new Contents { Calls = q["calls"].Items }));
                play();
            }
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                said[name] = Json.Object(("save", SaveData.Load().Raw), ("settings", Kept.Get(Settings.Key) ?? ""), ("notice", Kept.Get("ci-beta-notice") ?? ""));
            }
            Directory.Delete(folder, true);
        }
        void Wear(string kind) => Doc.QueryAll(".lockCard").First(e => e.Data["kind"] == kind && e.Data["id"] == q[kind].Text).Press();

        Game("uniform", () => Wear("uniform"));
        Game("livery", () => Wear("livery"));
        Game("xp", () =>
        {
            Doc.ById("devXp").Value = "5000.7";
            Doc.ById("devXpApply").Press();
        });
        Game("all cases", () =>
        {
            var all = Doc.ById("devAllCases");
            all.Checked = true;
            all.Tell("change");
        });
        Game("ride-along again", () => Doc.ById("devRideReset").Press());
        Game("notice off", () => Doc.ById("betaNoticeOff").Press());
        return said.ToString();
    }
}
