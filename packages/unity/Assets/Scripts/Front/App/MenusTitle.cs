using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The title screen (app.ts): the Daily's panel and strip, the twists, the career and the locker, the credits, the horde's two
    /// ways in, the calls folder, the developer menu's tools and the notes for who is new.
    public sealed partial class Menus
    {
        /// `NOTICE_KEY` of beta.ts.
        const string NoticeKey = "ci-beta-notice";

        Action syncMutators;
        DevToolsUi devTools;

        partial void BindCareer()
        {
            void Today() => StartShift(Json.Object(("daily", Daily.Today)));
            var panel = DailyUi.BindPanel(Doc.ById("dailyPanel"), Today);
            var strip = DailyUi.BindStrip(Doc.ById("dailyStrip"), Today);
            syncMutators = DailyUi.BindMutators(Doc.ById("mutatorList"), () => Settings.Mutators, mods =>
            {
                Settings.Mutators = mods;
                Settings.Save();
            }, Mod.All);
            var careerUi = CareerUi.Bind(() => save, (kind, id) =>
            {
                var (uniform, livery) = save.Cosmetics;
                Keep(kind == "uniform" ? save.WithCosmetics(id, livery) : save.WithCosmetics(uniform, id));
                ShowCareer();
            }, all.Secrets, d.DrawLivery);
            WhenSaveShows(() =>
            {
                careerUi.Refresh();
                panel(save);
                strip(save);
            });
        }

        partial void ShowMutators() => syncMutators();

        partial void BindTitle()
        {
            CreditsUi.Fill(Doc.ById("creditsBody"));
            BindHorde();
            // Call files from the calls folder (plan D6).
            CommunityUi.Bind(Doc.ById("communityCalls"), all.Community, id =>
            {
                menu.Hide();
                Start(Json.Object(("mission", id), ("driverMode", "random"), ("twists", "random")));
            }, d.OpenCallsFolder);
        }

        // ---- "Mandatory Overtime" (plan 13): five clicks on the title's badge within 3 s, or the developer menu ----
        void BindHorde()
        {
            var clicks = new List<double>();
            Doc.Query("section.home .eyebrow")?.On("click", () =>
            {
                var now = Clock.Now;
                clicks = clicks.Where(t => now - t < 3000).Append(now).ToList();
                if (clicks.Count < 5) return;
                clicks.Clear();
                StartHordeRun();
            });
            var b = Doc.El("button", "devCall", "Mandatory Overtime (horde)");
            b.Type = "button";
            b.On("click", StartHordeRun);
            Doc.ById("devCalls")?.Prepend(b);
            if (!HotAirHud.Offered || !(Doc.ById("pickBtn") is { } pick)) return;
            var march = Doc.El("button", "navBtn");
            (march.Id, march.Type) = ("hotAirBtn", "button");
            march.Append(Doc.El("span", "nt", "Hot Air"));
            march.Append(Doc.El("span", "nd", "A protest in inflatable suits. You have pepper spray"));
            march.On("click", StartMarch);
            pick.After(march);
        }
        /// Hosting a co-op room still in the lobby: the whole room goes into the arena together.
        void StartHordeRun()
        {
            if (d.Room.IsHost && (d.Room.Status == "lobby" || d.Room.Status == "ended")) d.Room.Start(HordePick());
            else Start(Json.Object(("horde", true), ("driverMode", "comply")));
        }

        void StartMarch()
        {
            if (d.Room.IsHost && (d.Room.Status == "lobby" || d.Room.Status == "ended")) d.Room.Start(MarchPick());
            else Start(Json.Object(("horde", true), ("protest", true), ("driverMode", "comply")));
        }

        // ---- The developer menu's tools for the newer systems (traffic stop overrides, shift quick start, career) ----
        partial void BindDev()
        {
            devTools = DevToolsUi.Bind(new DevToolsUi.Deps
            {
                TrafficStop = Find(all.Calls, "traffic-stop"), Personalities = all.Personalities,
                StartShift = (mods, first, time) => Start(Json.Object(("shift", Json.Object()), ("mods", Texts(mods)), ("firstShift", first), ("time", time))),
                Xp = () => save.Xp,
                SetXp = xp =>
                {
                    Keep(save.WithXp(xp));
                    ShowCareer();
                },
                AllCases = () => save.CasesUnlockedByDev,
                SetAllCases = on =>
                {
                    Keep(save.WithDevCases(on));
                    ShowCareer();
                },
                ResetRideAlong = () =>
                {
                    Keep(save.WithTutorial("rideAlong", false));
                    menu.SetRideAlongDone(false);
                },
                Memory = () => calls.Memory, Voices = sounds.VoicesLine,
                BrowserVoiceOn = () => sounds.BrowserVoice, SetBrowserVoice = on => sounds.BrowserVoice = on,
            });
            WhenSaveShows(devTools.Refresh);
            menu.Shown += page => { if (page == "dev") devTools.Refresh(); };
        }

        partial void PinStop(ref Json stop)
        {
            var (personality, reason, record) = devTools.Stop();
            stop = Json.Object(("personality", Or(personality)), ("reason", Or(reason)), ("record", Or(record)));
        }

        // ---- Getting in ----
        partial void BindWelcome()
        {
            // The note about the anonymous numbers, until it was answered once.
            var notice = Doc.ById("betaNotice");
            void NoticeDone()
            {
                Kept.Set(NoticeKey, "1");
                if (notice != null) notice.Hidden = true;
            }
            // One card at a time: with both, the second ended below the edge of a small window.
            void Notice() { if (notice != null && Shares && string.IsNullOrEmpty(Kept.Get(NoticeKey))) notice.Hidden = false; }
            if (Doc.ById("bringSave") is { Hidden: false }) BrowserSaveUi.Closed = Notice;
            else Notice();
            Press("betaNoticeOk", NoticeDone);
            // Beta stamp, and what's new for returning players (plan B4).
            WelcomeUi.Bind(d.Reports.Build, save.Count("calls") + save.Count("shifts") > 0);
            Press("betaNoticeOff", () =>
            {
                Settings.ShareNumbers = false;
                Settings.Save();
                if (Doc.ById("shareNumbersOff") is { } off) off.Checked = true;
                NoticeDone();
            });
        }
    }
}
