using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

/// Keys and mouse, and the wheels they open (parts/hands.mjs).
static class HandsPart
{
    public static string Run(string text)
    {
        var q = Json.Parse(text);
        Clock.Fault = e => throw new Exception("in an ear", e);
        T[] Facts<T>(string name, Func<Json, T> read) where T : class => q["facts"][name].Items.Select(f => f.IsObject ? read(f) : null).ToArray();
        var (wheels, quicks, worlds) = (Facts("wheel", WheelFacts.Read), Facts("quick", QuickFacts.Read), Facts("hands", HandsFacts.Read));
        return Json.List(q["series"].Items.Select(s =>
        {
            Doc.Open();
            var field = Doc.Body.AppendChild(Doc.Create("textarea"));
            Locker.RankNow = (int)s["rank"].Number;
            var prefs = new HandsPrefs { Keys = s["keys"].Names.ToDictionary(k => k, k => s["keys"][k].Text), InvertY = s["invertY"].IsTrue, AimToggle = s["aimToggle"].IsTrue };
            WheelFacts w = null;
            QuickFacts quick = null;
            HandsFacts world = null;
            var skip = 0;
            var wheel = new Wheel();
            if (s["hook"].IsTrue) wheel.Quick.OnScrollHook = dir => dir > 0;
            var hands = new Hands(() => s["sens"].Number,
                new HandsHooks { Wheel = wheel, World = () => world, Orders = () => w, Quick = () => quick, Skip = () => s["skips"].Items[skip++].IsTrue }, () => prefs);
            var (all, answers) = (Json.List(), Json.List());
            Json made = null;
            var horn = false;
            void Seen()
            {
                if (made == null) return;
                Json At(int? i) => i is { } n ? n : Json.Null;
                all.Add(Json.Object(("made", made), ("horn", horn), ("paused", hands.Paused), ("help", hands.ShowHelp), ("notes", hands.ShowNotes), ("held", hands.Held),
                    ("open", wheel.Open), ("page", wheel.Page), ("hover", At(wheel.Hover)), ("gear", wheel.Gear.Open), ("touched", wheel.Touched), ("pointed", At(wheel.Gear.Hover)),
                    ("quick", Json.Object(("lines", Json.List(wheel.Quick.Lines.Select(l => (Json)l))), ("sel", wheel.Quick.Sel)))));
                made = null;
            }
            // A picture ends with the facts that come after its ticks, and perhaps the horn.
            var ends = false;
            foreach (var step in s["steps"].Items)
            {
                var a = step.Items;
                double N(int i) => a[i].Number;
                var what = a[0].Text;
                if (ends && what != "horn") Seen();
                ends = false;
                switch (what)
                {
                    case "facts":
                        (w, quick, world) = (wheels[(int)N(1)], quicks[(int)N(2)], worlds[(int)N(3)]);
                        ends = made != null;
                        break;
                    case "key":
                        answers.Add((a[4].IsTrue ? field : Doc.Body).Tell(a[2].IsTrue ? "keydown" : "keyup", new Happening { Code = a[1].Text, Repeat = a[3].IsTrue }));
                        break;
                    case "button": hands.Button((int)N(1), a[2].IsTrue); break;
                    case "move": hands.Move(N(1), N(2)); break;
                    case "scroll": hands.Scroll(N(1)); break;
                    case "away": hands.Away(); break;
                    case "loose": hands.Loose(); break;
                    case "pause": hands.Pause(); break;
                    case "resume": hands.Resume(); break;
                    case "begin": hands.Begin(N(1)); break;
                    case "end": hands.End(); break;
                    case "kick": hands.Kick(N(1), N(2)); break;
                    case "face": if (a[2].IsNumber) hands.Face(N(1), N(2)); else hands.Face(N(1)); break;
                    case "say": hands.Say(a[1].Text, a[2].IsTrue); break;
                    case "radio": hands.AnswerRadio(); break;
                    case "help": hands.ShowHelp = a[1].IsTrue; break;
                    case "picture":
                        // As the old clock counts: from seconds.
                        Clock.Ring(N(1) * 1000);
                        if (!hands.Paused) hands.Tick(N(2));
                        (made, horn) = (Json.List(), false);
                        break;
                    case "tick": made.Add(hands.Build().ToJson()); break;
                    case "horn": horn = hands.TakeHorn(); Seen(); break;
                    default: throw new ArgumentException(what);
                }
            }
            Seen();
            return Json.Object(("all", all), ("answers", answers), ("left", s["skips"].Items.Count - skip));
        })).ToString();
    }
}
