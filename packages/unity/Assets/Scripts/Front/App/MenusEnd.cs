using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// A call or a shift is over: what goes into the save, the review or the report, and the video of it.
    public sealed partial class Menus
    {
        ReviewUi.BestNote bestNote;
        /// The XP the call or shift just finished paid (none for the ride-along).
        SaveData.Gain lastGain;
        /// The share line's facts for the shift just finished, when it was a Daily Shift.
        ShiftReportUi.DailyNote lastDaily;
        IReadOnlyList<string> lastTomorrow;
        /// Test pages go straight to the report, unless asked.
        static bool BestOn => !AddressUi.Has("test") || AddressUi.Has("best");

        // ---- A call ----
        partial void CallFinished(Json call)
        {
            if (call["act"].Yes())
            {
                EndScene(call["act"]);
                return;
            }
            if (call["horde"].Yes())
            {
                // No review, career or XP: a results line, then back to the title screen.
                var me = Now.Me;
                StopPlay();
                if (HotAirFacts.Read(call["horde"]) is { } march)
                {
                    ToMenu();
                    hotAirHud.Finish(march, me, d.Room.HasWorld ? (Action)null : () => Start(FreshSeed(lastRun)));
                    return;
                }
                var text = hordeHud.Finish(HordeFacts.Read(call["horde"]), me);
                ToMenu();
                HordeToast(text);
                return;
            }
            StopPlay();
            (lastCall, lastShift, lastReview) = (call, null, call["review"]);
            var id = call["id"].Text;
            var tutorial = call["tutorial"].Yes();
            if (tutorial || id.StartsWith(Community, StringComparison.Ordinal))
            {
                // The ride-along is practice, and community calls don't count either: no career, rank or bests.
                if (tutorial) MarkRideAlong();
                (bestNote, lastGain) = (null, null);
                Reading();
                ReviewUi.Show(lastReview, OnReview(), bestNote);
                LabelAgain();
                SchedulePrep();
                return;
            }
            var grade = lastReview["grade"].Text;
            var prev = save.Best(id);
            var rec = save.RecordRun(Json.Object(("incidentId", id), ("score", lastReview["score"]), ("grade", grade), ("outcome", lastReview["outcome"]), ("at", Clock.Date())), lastReview);
            Keep(rec.save);
            ShowCareer();
            bestNote = new ReviewUi.BestNote { PrevGrade = prev?["grade"].Text, PrevScore = prev?["score"].Number ?? 0, NewBest = rec.newBest };
            lastGain = rec.gain;
            Track(Json.Object(("type", "callDone"), ("grade", grade)));
            EndSting(lastGain, grade == "F" || lastReview["officerDown"].Yes(), grade == "S" || grade == "A" || grade == "B");
            // A story call from the case board: find the ending, stamp the case, show it on the review. Everyday calls have named
            // endings too: same note, "Call closed".
            ReviewUi.CaseNote note = null;
            if (call["ending"].Yes() && call["endings"].Yes())
            {
                var (ending, story) = (call["ending"], call["caseTitle"].Yes());
                var before = save.CaseStamp(id);
                var stamp = Stamp(before, lastReview, ending["id"].Text);
                Keep(save.WithCaseStamp(id, stamp));
                ShowCareer();
                note = new ReviewUi.CaseNote
                {
                    Title = (story ? call["caseTitle"] : call["title"]).Text, Eyebrow = story ? null : "Call closed", EndingName = ending["name"].Text, EndingText = ending["text"].Text,
                    IsNew = !HasEnding(before, ending["id"].Text), Found = CasesUi.EndingsFound(call["endings"], stamp),
                };
            }
            Reading();
            ReviewUi.Show(lastReview, OnReview(), bestNote, lastGain, note);
            LabelAgain();
            if (Shares) QuestionsUi.Add(false, save.Count("shifts"), Track);
            if (lastRun["rate"].Yes()) AskScore(call);
            else SchedulePrep();
        }
        static void HordeToast(string text)
        {
            var t = Doc.Create("div");
            t.TextContent = text;
            t.Style.CssText = "position:fixed;bottom:40px;left:50%;transform:translateX(-50%);z-index:50;background:#111d;color:#ffd23f;" +
                "padding:10px 18px;border-radius:8px;font:600 16px sans-serif";
            Doc.Body.Append(t);
            Clock.SetTimeout(t.Remove, 6000);
        }
        static bool HasEnding(Json stamp, string id) => stamp != null && stamp["endings"].Items.Any(e => e.Text == id);
        /// sim/cases.ts `stampCase`: a case after one more run.
        static Json Stamp(Json prev, Json review, string ending)
        {
            var better = prev == null || review["score"].Number > prev["score"].Number;
            var endings = prev?["endings"].Items ?? Array.Empty<Json>();
            return Json.Object(("grade", (better ? review : prev)["grade"]), ("score", (better ? review : prev)["score"]),
                ("endings", Json.List(HasEnding(prev, ending) ? endings : endings.Concat(new Json[] { ending }))), ("plays", (prev?["plays"].Number ?? 0) + 1));
        }
        /// The sting under a review: a promotion beats everything, then a disaster, else a clean finish.
        void EndSting(SaveData.Gain gain, bool bad, bool good)
        {
            if (gain != null && gain.To > gain.From) sounds.Sting("rankUp");
            else if (bad) sounds.Sting("disaster");
            else if (good) sounds.Sting("clean");
        }

        ReviewUi.Handlers OnReview() => new ReviewUi.Handlers
        {
            Watch = () => WatchCall(), Again = CallAgain, SameSeed = d.Room.HasWorld ? (Action)null : () => Start(lastRun), Menu = ToMenu, Share = () => ShareClip(null),
            Moments = () => lastCall != null && lastShift == null ? lastCall["moments"].Each() : Array.Empty<Json>(),
            ClipMoment = m => ShareClip((m["start"].Number, m["end"].Number)),
            CopyHeadline = () => { if (lastReview != null) ClipUi.CopyText(HeadlineText(lastReview), _ => { }); },
        };
        /// After a co-op call the host runs it again for everyone; the others wait for that.
        void CallAgain()
        {
            if (!d.Room.HasWorld) Start(FreshSeed(lastRun));
            else if (d.Room.IsHost && d.Room.Status != "closed") d.Room.Start(CoopPick());
            else ToCoop();
        }

        // ---- A shift ----
        partial void ShiftFinished(Json shift)
        {
            // The ride-along ends on its one call's review, like a single call (it doesn't count).
            if (shift["tutorial"].Yes())
            {
                if (shift["lastCall"].Yes())
                {
                    CallFinished(shift["lastCall"]);
                    return;
                }
                MarkRideAlong();
                // The old one only leaves the play standing behind the menu; here it would go on telling that the shift is over.
                StopPlay();
                ToMenu();
                return;
            }
            StopPlay();
            DailyUi.HideShiftCard();
            var before = save.Xp;
            var run = shift["opts"]["daily"].Yes() ? dailyRun : null;
            Keep(save.RecordShift(shift, Clock.Date(), run));
            ShowCareer();
            lastShift = shift;
            var xp = save.Xp - before;
            var bonuses = SaveData.ShiftBonuses(shift, run);
            var rec = save.Shifts[0];
            var rookie = rec["rookie"].Num();
            var parts = new List<(string label, double xp)> { ("Calls", xp - (bonuses.Sum(b => b.xp) + rookie)) };
            parts.AddRange(bonuses);
            if (rookie != 0) parts.Add(("Rookie bonus", rookie));
            lastGain = new SaveData.Gain { Xp = xp, Parts = parts, From = Rank.Index(before), To = Rank.Index(save.Xp), Total = save.Xp };
            var endings = StampShift(shift);
            foreach (var grade in rec["grades"].Items) Track(Json.Object(("type", "callDone"), ("grade", grade)));
            Track(Json.Object(("type", "shiftDone"), ("n", Math.Min(99, save.Count("shifts")))));
            lastDaily = run == null ? null : new ShiftReportUi.DailyNote
            {
                Rec = Json.Object(("date", run.Date), ("mods", shift["opts"]["mods"] ?? Json.List()), ("grades", rec["grades"]), ("score", rec["score"])),
                Practice = !run.Official, Best = run.Official ? save.DailyVsBest(run.Date) : ((Json, bool)?)null,
            };
            lastTomorrow = d.Room.HasShift ? null : TomorrowUi.Lines(save.Xp, all.Cases);
            void Report()
            {
                Reading();
                var bad = rec["grades"].Items.Any(g => g.Text == "F");
                EndSting(lastGain, bad, !bad);
                ShiftReportUi.Show(shift, OnShift(), lastGain, lastDaily, lastTomorrow, endings);
                LabelAgain();
                if (Demo.On && save.Count("shifts") >= Demo.Shifts) DemoUi.ShowEnd(all.FullCalls, all.FullCases);
                if (Shares) QuestionsUi.Add(true, save.Count("shifts"), Track);
            }
            // The shift ends in a clip: your three best moments, then the report.
            var best = BestOn ? shift["best"].Each() : Array.Empty<Json>();
            if (best.Count == 0) Report();
            else ShowBest(best, Report);
        }
        /// Stamps the named ending of every call run in a shift: call number to its note.
        Dictionary<int, ShiftReportUi.EndingNote> StampShift(Json shift)
        {
            var notes = new Dictionary<int, ShiftReportUi.EndingNote>();
            var stamped = save;
            foreach (var c in shift["calls"].Items)
            {
                if (!c["recording"].Yes() || !c["ending"].Yes()) continue;
                var id = c["incidentId"].Text;
                if (!(Find(all.Calls, id)?["endings"] is { } named) || !named.Yes()) continue;
                var (before, ending) = (stamped.CaseStamp(id), c["ending"]["id"].Text);
                var stamp = Stamp(before, c["review"], ending);
                stamped = stamped.WithCaseStamp(id, stamp);
                notes[(int)c["n"].Number] = new ShiftReportUi.EndingNote { Name = c["ending"]["name"].Text, IsNew = !HasEnding(before, ending), Found = CasesUi.EndingsFound(named, stamp) };
            }
            if (notes.Count > 0) Keep(stamped);
            return notes;
        }
        void ShowBest(IReadOnlyList<Json> parts, Action done)
        {
            sounds.Wake();
            ReviewUi.Hide();
            Mode = "video";
            sounds.Scene("world");
            d.Videos.PlayBest(parts, Officer, done);
        }
        void ShiftReportAgain(Json shift)
        {
            ShiftReportUi.Show(shift, OnShift(), lastGain, lastDaily, lastTomorrow);
            LabelAgain();
        }
        ShiftReportUi.Handlers OnShift() => new ShiftReportUi.Handlers
        {
            Watch = n => WatchShift(n), Again = ShiftAgain,
            // The Daily has only the day's seed (its "again" is the practice run), and a co-op shift is the host's.
            SameSeed = d.Room.HasShift || lastRun["daily"].Yes() ? (Action)null : () => StartShift(lastRun),
            Menu = ToMenu, Reel = () => ShareReel(),
            Best = () =>
            {
                if (!(lastShift is { } shift)) return;
                ShowBest(BestParts(shift), () =>
                {
                    Reading();
                    ShiftReportAgain(shift);
                });
            },
        };
        /// After a co-op shift the host starts another for everyone; the others wait for that.
        void ShiftAgain()
        {
            if (!d.Room.HasShift) StartShift(FreshSeed(lastRun));
            else if (d.Room.IsHost && d.Room.Status != "closed") d.Room.Start(d.Room.Mission);
            else ToCoop();
        }

        // ---- The video ----
        /// Whose eyes. The call is stopped by now, so `Now.Me` has forgotten; the old play still knows the room's.
        int Officer => Math.Max(0, d.Room.Me);
        partial void WatchShift(double n)
        {
            var c = lastShift?["calls"].Items.FirstOrDefault(x => x["n"].Number == n);
            if (c == null || !c["recording"].Yes()) return;
            ShowVideo(c["recording"], c["review"]);
            watchN = n;
        }
        partial void WatchCall() { if (lastCall != null && lastReview != null) ShowVideo(lastCall["recording"], lastReview); }
        void ShowVideo(Json rec, Json review)
        {
            watchN = null;
            sentWatch = null;
            sounds.Wake();
            ReviewUi.Hide();
            Mode = "video";
            sounds.Scene("world");
            d.Videos.Start(rec, review, Officer);
        }
        partial void VideoClosed()
        {
            if (HostingWatch) d.Room.Watch(Json.Object(("on", false), ("t", 0), ("paused", false)));
            // A guest who closes the shared video stays out of it until the host's next one.
            if (Following) declined = true;
            Following = false;
            Reading();
            if (lastShift != null) ShiftReportUi.Show(lastShift, OnShift(), lastGain, lastDaily, lastTomorrow);
            else if (lastReview != null)
            {
                ReviewUi.Show(lastReview, OnReview(), bestNote, lastGain);
                SchedulePrep();
            }
            LabelAgain();
        }

        // ---- Keys on the review ----
        partial void BindReview()
        {
            void On(string code, Action<Happening> then) => Doc.On("keydown", e =>
            {
                if (e.Code != code || e.Repeat || e.CtrlKey || e.MetaKey || e.AltKey) return;
                if (Mode != "review" || Doc.ById("review").Hidden) return;
                // R and C reload and crouch in play: a press still meant for that does nothing here.
                if (Clock.Now - readingAt < 1500) return;
                if (e.Target?.Closest("input, textarea, select") != null) return;
                e.PreventDefault();
                then(e);
            });
            // R on the review or shift report: run it again (Shift+R: the same seed).
            On("KeyR", e =>
            {
                if (!e.ShiftKey) (lastShift != null ? (Action)ShiftAgain : CallAgain)();
                else (lastShift != null ? OnShift().SameSeed : OnReview().SameSeed)?.Invoke();
            });
            On("KeyC", _ => ShareClip(null));
        }
    }
}
