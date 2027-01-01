using System;
using System.IO;
using System.Linq;
using System.Reflection;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;

/// What a start and a call in progress write over the save (Front/App/MenusStart.cs, MenusScene.cs), on a real disk (parts/starts.mjs).
static class StartsPart
{
    public static string Run(string text)
    {
        var q = Json.Parse(text);
        var folder = Path.Combine(Path.GetTempPath(), "front-starts-" + Guid.NewGuid());
        Clock.Fault = e => throw e;
        var said = Json.Object();
        void Game(string name, Action<Menus> play)
        {
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                Kept.Set(SaveData.Key, q["mine"].Text);
                Doc.Open(q["page"]);
                play(new Menus(AppDoors.Quiet(new Contents { Calls = q["calls"].Items, Secrets = q["secrets"].Items })));
            }
            using (var store = new Store(folder))
            {
                Kept.Use(store);
                said[name] = SaveData.Load().Raw;
            }
            Directory.Delete(folder, true);
        }
        // The Daily's buttons are another group's, so the start itself is asked.
        void Daily(Menus m) => typeof(Menus).GetMethod("StartShift", BindingFlags.NonPublic | BindingFlags.Instance)
            .Invoke(m, new object[] { Json.Object(("daily", q["date"].Text)) });
        // One picture on the patrol map with these secrets found: by this player, again, and by a partner.
        void Find(Menus m)
        {
            Json Found(string id, double by) => Json.Object(("type", "secret"), ("id", id), ("oi", by));
            var (own, other) = (q["own"].Text, q["partners"].Text);
            m.Turn(new PlayState { Now = 16, World = 1, OnPatrolMap = true, Events = new[] { Found(own, 0), Found(own, 0), Found(other, 1) } });
        }

        Game("daily", Daily);
        Game("daily twice", m =>
        {
            Daily(m);
            Daily(m);
        });
        Game("secret", m =>
        {
            Doc.ById("shiftBtn").Press();
            Find(m);
        });
        Game("daily and secret", m =>
        {
            Daily(m);
            Find(m);
        });
        return said.ToString();
    }
}
