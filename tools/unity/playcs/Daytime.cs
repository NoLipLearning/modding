using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using PaidLeave.Front;
using PaidLeave.GameSound;
using Sim = PaidLeave.Sim;

/// What the PC saw go wrong in traffic stops by day (Jan 2).
static partial class Sweep
{
    static void Daytime(Kit k)
    {
        // "What time is it?" "I don't know. Late." at two in the afternoon.
        var recorded = new HashSet<string>(File.ReadAllLines(k.Made + "/recordings.txt"));
        foreach (var (_, by) in Sim.Hours.BY_DAY.Entries())
            k.Want(recorded.Contains("officer/" + Sim.SharedVoice.LineKey(by)), $"the officer has a recording of \"{by}\"");
        var night = new Regex(@"\b(tonight|night|evening|dark|late)\b", RegexOptions.IgnoreCase);
        // By day too: who is on duty later, three nights at the lake, a house with a light on, and what drunk and stoned drivers make of the hour.
        var kept = new Regex("Dunmore|Is he working tonight|three nights|^Three nights|get dark|it's dark\\.$|Is it that pedal|I'm late|already|later");
        Sim.World Stop(string time, string type, Sim.Level level = null)
        {
            var inc = k.App.Files.ShiftCalls.Find(c => c.id == "traffic-stop");
            return Sim.WorldRules.CreateWorld(k.App.Files.Book.LevelOf(inc.level), inc, new Sim.WorldOpts { seed = 3, time = time, driverMode = "random", twists = "random", personality = type, inShift = true, storyVars = new Sim.Table<string> { ["stop"] = "patrol" } });
        }
        List<string> Texts(Sim.World w) => w.incident.scenes.SelectMany(s => s.nodes).SelectMany(n => (n.steps ?? new()).Select(x => x.say as string).Concat((n.fork?.choices ?? new()).SelectMany(c => new[] { c.say, c.label }))).Where(t => t != null).ToList();
        var day = Stop("day", "wanted");
        foreach (var t in Texts(day).Concat(day.incident.story.vars["from"]).Distinct())
            if (night.IsMatch(t) && !kept.IsMatch(t)) k.Want(false, $"by day somebody can say \"{t}\"");
        k.Want(Texts(day).Count > 1000 && Texts(Stop("night", "wanted")).Contains("I don't know. Late."), "by night they say what they always said");
        k.Want(Sim.Hours.Fits("dusk", "How's your night going?") && !Sim.Hours.Fits("dusk", "It's two in the morning, man. Come on."), "dusk is late enough for \"night\", not for two in the morning");
        var heard = new List<string>();
        for (var i = 0; i < 60; i++)
        {
            day.floor = Stop("day", "over").floor;
            day.events.Clear();
            (day.t, day.mission.cmdReadyAt) = (i * 20, 0);
            var id = new[] { "chat:small", "chat:sorry", "from", "drinking" }[i % 4];
            Sim.DialogueTalk.TalkInput(day, id);
            heard.AddRange(day.events.Where(e => e.text != null).Select(e => e.text));
        }
        k.Want(heard.Count > 20 && !heard.Any(night.IsMatch), $"nor do the questions of every call say it ({heard.Count} lines{string.Concat(heard.Where(h => night.IsMatch(h)).Distinct().Select(h => ", " + h))})");

        // Live at 14:05, and 14:15 in the video and on its title card.
        foreach (var time in new[] { "day", "dusk", "night" })
        {
            var s = Sim.ShiftRules.CreateShift(k.App.Files.Book.LevelOf("neighborhood"), new Sim.ShiftOpts { seed = 12, time = time, driverMode = "random", twists = "random", length = 600, names = new List<string> { "Unit 12" }, incidents = k.App.Files.ShiftCalls.FindAll(c => c.id == "traffic-stop") });
            void Go(int ticks) { for (var i = 0; i < ticks; i++) Sim.ShiftRules.StepShift(s, new List<Sim.PlayerInput> { Sim.WorldRules.EmptyInput(Sim.ShiftRules.ShiftWorld(s)) }); }
            s.nextCallAt = 1e9;
            Go(30 * 75);
            s.patrol.cars.Find(c => c.ai?.mode == "drive").ai.mode = "stopped";
            Go(30 * 20);
            var w = s.call;
            k.Want(w != null && w.t > 10, $"a stop runs in a shift by {time}");
            if (w == null) continue;
            var rec = Sim.Recorder.ToRecording(w);
            double Seconds(string c) { var p = c.Split(':').Select(x => double.Parse(x, System.Globalization.CultureInfo.InvariantCulture)).ToArray(); return p[0] * 3600 + p[1] * 60 + p[2]; }
            var live = Seconds(PaidLeave.Core.PlayFacts.Stamp(w, s));
            var card = Sim.SharedTimeOfDay.CaptionAt(w.incident.briefing.caption, rec.clock, w.incident.clock);
            if (time == "night") k.Want(rec.clock == w.incident.clock && card == w.incident.briefing.caption, $"by night the video keeps the hour the narrator reads out ({rec.clock})");
            else k.Want(Math.Abs(Seconds(rec.clock) - live) <= 1 && card.EndsWith(rec.clock.Substring(0, 5)), $"by {time} the video's clock is the one the player saw ({rec.clock}, live {TimeSpan.FromSeconds(live):hh\\:mm\\:ss}; card \"{card}\")");
        }

        // Dispatch read the plate out twice, because the driver had talked over half of it.
        (int plays, int cuts, int told) Radio(double over, Func<bool> gone = null)
        {
            double now = 1;
            var later = new List<(double at, Action go)>();
            var q = new SpeechQueue(() => now, (s, go) => later.Add((now + s, go)), go => go());
            void To(double t)
            {
                while (later.Where(l => l.at <= t).OrderBy(l => l.at).FirstOrDefault() is { go: not null } l) { later.Remove(l); now = Math.Max(now, l.at); l.go(); }
                now = t;
            }
            int plays = 0, cuts = 0, told = 0;
            if (gone != null) q.Reserve(3);
            q.Add(new SpeechQueue.Job { Radio = true, Who = "dispatch", Text = "plate", Quiet = 1, Gone = gone, Play = () => { plays++; return new Spoken { Seconds = 7 }; }, Again = s => { if (s == null) cuts++; }, Then = s => told++ });
            To(1 + over);
            q.Reserve(3);
            To(60);
            return (plays, cuts, told);
        }
        k.Want(Radio(3.5).plays == 1, "half heard, a radio line is not read out again");
        k.Want(Radio(0.8) is (2, 1, 1), $"cut off as it begins, it goes with its caption and comes back once ({Radio(0.8)})");
        k.Want(Radio(0.8, () => true) is (0, 0, 1), $"and one that is no longer true isn't said ({Radio(0.8, () => true)})");

        // An answer from dispatch in a talk without a pause: after the line it came in on, whole, and the talk doesn't cut it off.
        foreach (var every in new[] { 3.5, 7 })
        {
            double now = 1;
            var later = new List<(double at, Action go)>();
            var q = new SpeechQueue(() => now, (s, go) => later.Add((now + s, go)), go => go());
            var (began, cut, other) = (0.0, false, 0.0);
            for (var i = 0; i < 600; i++, now += 0.1)
            {
                foreach (var l in later.Where(l => l.at <= now + 1e-6).OrderBy(l => l.at).ToList()) { later.Remove(l); l.go(); }
                if (i < 300 && i % (int)(every * 10) == 0) q.Reserve(every);
                if (i == 5) q.Add(new SpeechQueue.Job { Radio = true, Who = "dispatch", Text = "news", Quiet = 1, Play = () => { other = now; return new Spoken { Seconds = 2 }; } });
                if (i == 90) q.Add(new SpeechQueue.Job { Radio = true, Answer = true, Who = "dispatch", Text = "answer", Quiet = 1, Play = () => { began = now; return new Spoken { Seconds = 6 }; }, Stop = () => cut = true });
            }
            k.Want(began > 10 && began <= 10 + every + 0.2 && !cut, $"talk every {every} s: the answer comes {began - 10:0.0} s later and is {(cut ? "cut off" : "heard whole")}");
            k.Want(other < 3 || other > 30, $"and other news still waits for a quiet moment ({other:0.0})");
        }

        // "Unit 14 is en route, E.T.A. four minutes", 17 s after Unit 14 came.
        const string coming = "Unit 14 is en route to back you. E.T.A. four minutes.", plate = "Registered to Marcus Hale.";
        foreach (var here in new[] { false, true })
        {
            var w = Begin(k, "traffic-stop", Seed);
            k.Turn(3, null);
            if (here) { Backup(k, w); for (var i = 0; i < 300 && !w.officers.Exists(o => o.ai?.onSceneAt >= 0); i++) k.App.Play.Advance(1 / 30.0); }
            foreach (var text in new[] { coming, plate })
                w.floor.waiting.Add(new Sim.Waiting { e = new Sim.SimEvent { t = w.t, type = "radio", text = text }, asked = w.t, keepUntil = 1e9, lane = "radio" });
            var from = w.events.Count;
            for (var i = 0; i < 900 && !w.events.Skip(from).Any(e => e.text == plate); i++) k.App.Play.Advance(1 / 30.0);
            var said = w.events.Skip(from).Where(e => e.type == "radio").Select(e => e.text).ToList();
            k.Want(said.Contains(plate) && said.Contains(coming) == !here, here ? "with Unit 14 here, nobody says it is on its way" : "on its way, it is said");
        }

        // "Nothing happened. Internal Affairs is suspicious.", with the officer shot.
        string Card(params Sim.SimEvent[] more)
        {
            var w = Begin(k, "traffic-stop", Seed);
            k.Turn(1, null);
            w.events.AddRange(more);
            Sim.MissionRules.EndMission(w, 1, "test");
            var rec = Sim.Recorder.ToRecording(w);
            var r = Sim.ReviewRules.ComputeReview(rec);
            return r.ia.cover;
        }
        bool Clean(string s) => new[] { "Nothing happened.", "No force was used.", "The call ended without incident." }.Any(s.StartsWith);
        var shot = new Sim.SimEvent { t = 0.5, type = "shot", by = "driver" };
        var none = Card();
        k.Want(Clean(none), $"a call where nothing happened keeps its joke: \"{none}\"");
        foreach (var (what, events) in new[] { ("the officer shot", new[] { shot, new Sim.SimEvent { t = 0.5, type = "officerHit", hp = 40 } }), ("the officer punched", new[] { new Sim.SimEvent { t = 0.5, type = "officerHit", hp = 90, by = "fist" } }), ("shots that hit nobody", new[] { shot }) })
        {
            var card = Card(events);
            k.Want(!Clean(card) && !card.Contains("{"), $"{what}: \"{card}\"");
        }

        // The car's small screen lay over the end of Dozer's longer lines.
        k.App.Menus.ToMenu();
        k.Turn(0.3, null);
        Doc.ById("rideBtn").Click();
        k.Turn(1, null);
        k.App.Desk.Mode = "play";
        var play = k.App.Play;
        var captions = (List<Caption>)play.GetType().GetField("captions", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance).GetValue(play);
        foreach (var scale in new[] { 1, 1.5 })
        {
            k.App.Menus.Settings.TextScale = scale;
            foreach (var n in new[] { 1, 3 })
            {
                play.World.officer.seated = true;
                captions.Clear();
                for (var i = 0; i < n; i++) captions.Add(new Caption("SGT. DOZER", "Car's right there. F to get in. Take your time, I'm not in a rush.", play.World.t + 30));
                k.Turn(0.04, null);
                var (said, mdt) = (Draw.CaptionPanel(), ShiftHud.Mdt);
                k.Want(said != null && mdt != null && (said.X1 <= mdt.X0 || said.Y0 >= mdt.Y1), $"text {scale}x, {n} lines of Dozer: his caption ends at {said?.X1:0} and begins at {said?.Y0:0} down, the car's screen is from {mdt?.X0:0}, down to {mdt?.Y1:0}");
                if (Environment.GetEnvironmentVariable("SHOTS") != null) k.Shot($"mdt-{scale}-{n}");
            }
        }
        // An older caption above Dozer's line went away, and the screen dropped in the middle of it.
        {
            var facts = new ShiftFacts { Seated = true, Length = 600, Pos = new Vec3(), Station = new Vec3(), Mods = new List<string>() };
            var said = new List<Caption> { new Caption("YOU", "Unit 12, copy.", 1), new Caption("SGT. DOZER", "Car's right there. F to get in. Take your time, I'm not in a rush.", 3) };
            var feet = new List<double>();
            Scale.SetTextScale(1.5);
            foreach (var t in new[] { 0.5, 0.9, 1.1, 2.9, 3.1 })
            {
                Fit.LayOut(new Sheet().Pen, new List<Fit.Part>
                {
                    new Fit.Part { Name = "captions", Rank = 1, Ways = new Action<Pen>[] { p => Draw.DrawCaptions(p, said, t, px: 33, right: ShiftHud.MdtLeft) } },
                    new Fit.Part { Name = "shift", Rank = 3, Ways = new Action<Pen>[] { p => ShiftHud.DrawShiftHud(p, facts) } },
                }, t, said.LastOrDefault(c => c.Until > t)?.Text);
                feet.Add(Math.Round(ShiftHud.Mdt.Y1));
            }
            Scale.SetTextScale(1);
            k.Want(feet.Take(4).Distinct().Count() == 1 && feet[4] > feet[0] + 20, $"the car's screen keeps its place while an older caption goes, and comes down after the line ({string.Join(", ", feet)})");
        }
        // With the biggest text the car's screen went up and down in the middle of a line: the line had shrunk beside something, which went away.
        {
            void Words(Pen p, double y) { p.Font = $"700 {Scale.Fs(40)}px \"Barlow\",sans-serif"; p.TextAlign = "left"; p.FillText("Follow the marker. Forward, back.", 100, y); }
            var drawn = new List<double>();
            Scale.SetTextScale(1.5);
            void Lay(double t, bool other, string line)
            {
                var parts = new List<Fit.Part> { new Fit.Part { Name = "first", Rank = 0, Must = true, Ways = new Action<Pen>[] { p => Words(p, 200) } } };
                if (other) parts.Insert(0, new Fit.Part { Name = "other", Rank = -1, Must = true, Ways = new Action<Pen>[] { p => { p.FillStyle = "#000"; p.FillRect(780, 100, 400, 200); } } });
                parts.Add(new Fit.Part { Name = "told", Rank = 99, Art = true, Ways = new Action<Pen>[] { p => { } } });
                var seen = 1.0;
                parts[other ? 1 : 0].Ways[0] = p => { seen = Scale.TextScale(); Words(p, 200); };
                Fit.LayOut(new Sheet().Pen, parts, t, line);
                drawn.Add(seen);
            }
            Lay(5000, true, "a");
            Lay(5003, false, "a");
            Lay(5006, false, "a");
            Lay(5006.1, false, "b");
            Scale.SetTextScale(1);
            k.Want(drawn[0] < 1.5 && drawn[1] == drawn[0] && drawn[2] == drawn[0] && drawn[3] == 1.5, $"big text that had to shrink keeps its size until the line is over ({string.Join(", ", drawn)})");
        }
        k.App.Menus.Settings.TextScale = 1;
        k.App.Menus.ToMenu();

        // Backup was called and nobody answered: the talk went on, and the answer waited until Unit 14 was there.
        foreach (var pace in new[] { 0, 3.5, 7 })
        {
            Sim.World w = null;
            for (var seed = 1; seed < 12 && !(w?.scene?.on >= 0); seed++)
            {
                w = Begin(k, "traffic-stop", seed);
                k.Turn(1, null);
                for (var i = 0; i < 300 && !(w.scene?.on >= 0); i++)
                {
                    (w.officer.weapon, w.officer.pos) = (0, new Sim.Vec3 { x = w.driver.pos.x - Math.Cos(w.driver.yaw) * 1.8, y = 0, z = w.driver.pos.z + Math.Sin(w.driver.yaw) * 1.8 });
                    k.App.Play.Advance(1 / 30.0);
                }
            }
            bool Midst() => w.scene?.on >= 0 && Sim.SceneRules.SceneSilences(w, new Sim.SceneSilencesLine { type = "radio" }, "wait") == "wait";
            for (var i = 0; i < 900 && !Midst(); i++) k.App.Play.Advance(1 / 30.0);
            k.Want(Midst(), $"the talk at the car runs ({w.scene?.on}, {w.t:0.0} s)");
            if (pace == 0) w.floor.waiting.Clear();
            if (pace == 0) w.floor.now["radio"] = null;
            var (from, at, here, asked) = (w.events.Count, w.t, 0.0, -9.0);
            Sim.Backup.RequestBackup(w, 5);
            bool Said() => w.events.Skip(from).Any(e => e.type == "radio" && e.text.StartsWith("Copy, Unit 12. Unit 14 is "));
            // What counts is what the player hears: the caption comes with the voice.
            var heardAt = 0.0;
            captions = (List<Caption>)k.App.Play.GetType().GetField("captions", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance).GetValue(k.App.Play);
            for (var i = 0; i < 900 && here == 0 && heardAt == 0; i++)
            {
                k.Turn(1 / 30.0, null);
                if (captions.Exists(c => c.Who == "DISPATCH" && c.Text.StartsWith("Copy, Unit 12. Unit 14 is "))) heardAt = w.t;
                // The player answers every so often; at 0 no choice comes to rest.
                if (pace == 0 && w.scene?.forkAt >= 0) w.scene.forkAt = w.t;
                if (pace > 0 && w.t - asked >= pace && Sim.SceneRules.SceneChoices(w).FirstOrDefault() is { } open) { Sim.SceneRules.SceneKeys(w, new Sim.SceneRulesShape { ask = open.id }); asked = w.t; }
                if (w.officers.Exists(o => o.ai?.onSceneAt >= 0)) here = w.t;
            }
            k.Want(Said() && w.t - at < 16, $"a call for backup is answered in the middle of a talk (pace {pace}, {(Said() ? $"after {w.t - at:0.0} s" : "never")})");
            var saidAt = w.events.Skip(from).FirstOrDefault(e => e.type == "radio" && e.text.StartsWith("Copy, Unit 12."))?.t ?? 0;
            // (At 0 the driver's plate is still being read out, and that it waits for.)
            k.Want(heardAt > 0 && heardAt - saidAt < (pace == 0 ? 7 : 3), $"and the player hears it at once, before Unit 14 is there (pace {pace}, {(heardAt > 0 ? $"{heardAt - saidAt:0.0} s after the rules said it" : "never")})");
            var words = captions.Find(c => c.Who == "DISPATCH" && c.Text.StartsWith("Copy, Unit 12. Unit 14 is "))?.Text ?? "";
            var (named, left) = (words.Contains("twenty") ? 20 : Sim.Js.ParseFloat(Regex.Match(words, @"\d+(?= seconds)").Value), w.backup.dueAt - w.t);
            k.Want(Math.Abs(named - Math.Max(5, left)) <= 2.6, $"and it names the time that is left ({left:0.0} s: \"{words}\")");
            k.Want(recorded.Contains("dispatch/" + Sim.SharedVoice.LineKey(words)), "in words that are recorded");

            // Quick talk at the scene pushed dispatch's strip out after 3 s.
            var show = k.App.Play.GetType().GetMethod("AddCaption", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Instance);
            for (var n = 0; n < 5; n++) show.Invoke(k.App.Play, new object[] { new Caption("DRIVER", $"Line {n}.", w.t + 2) });
            k.Want(captions.Exists(c => c.Text == words) && captions.Count(c => c.Who != "DISPATCH") == 3, "five quick lines at the car leave dispatch's strip where it is");
        }

        // The stop's own "Unit 14 is en route to back you. E.T.A. four minutes." had the radio when the officer called, and the answer waited behind it.
        foreach (var late in new[] { false, true })
        {
            var w = Begin(k, "traffic-stop", Seed);
            w.floor.waiting.Clear();
            w.floor.now["radio"] = w.floor.now["talk"] = null;
            (w.floor.freeAt["radio"], w.floor.endedAt["radio"], w.floor.convUntil) = (w.t, w.t, 0);
            if (late) Sim.MissionRules.Radio(w, "Hold on.");
            Sim.MissionRules.Radio(w, "Unit 14 is en route to back you. E.T.A. four minutes.");
            var (from, at) = (w.events.Count, w.t);
            Sim.Backup.RequestBackup(w, 5);
            for (var i = 0; i < 300 && !w.events.Skip(from).Any(e => e.type == "radio" && e.text.StartsWith("Copy, Unit 12.")); i++) { w.t += 1 / 30.0; Sim.DialogueFloor.UpdateFloor(w); }
            k.Want(w.t - at < 2.5 && !w.events.Skip(from).Any(e => e.text?.Contains("four minutes") == true), $"the answer doesn't wait behind the planned line {(late ? "that waits itself" : "that has just begun")} ({w.t - at:0.0} s), and that isn't said any more");
            k.Want(Sim.DialogueFloor.Arrived(w, "Unit 14 is en route to back you. E.T.A. four minutes."), "nor does the sound still say it");
        }

        // "Okay, we are coming in." And then: "Medic 7 is staging nearby."
        {
            var w = Begin(k, "traffic-stop", Seed);
            const string staging = "Unit 12, Medic 7 is staging nearby. Advise when the scene is secure.";
            w.ems = new Sim.EmsCall { staged = true };
            k.Want(!Sim.DialogueFloor.Arrived(w, staging), "while the medics wait down the street, dispatch says so");
            w.ems.staged = false;
            k.Want(Sim.DialogueFloor.Arrived(w, staging), "once they are coming in, not any more");
        }

        // The video's title card: nothing under the chapter buttons, at any size of theirs.
        {
            var pen = new Sheet().Pen;
            foreach (var floor in new[] { 720.0, 590 })
            {
                pen.Sheet.Orders.Clear();
                typeof(PaidLeave.Replay.Overlay).GetMethod("TitleCard", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Static).Invoke(null, new object[] { pen, true, "x", floor });
                var o = pen.Sheet.Orders;
                var low = 0.0;
                for (var a = 0; a + 1 < o.Count; a += 2 + (int)o[a + 1]) if ((Order)(int)o[a] == Order.fillText) low = Math.Max(low, o[a + 4]);
                k.Want(low < floor - 8 && low > 540, $"the last words of the title card stand above the buttons ({low:0} of {floor:0})");
            }
        }
    }
}
