using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.Planner;

namespace PaidLeave.Front
{
    /// A call or a shift begins: everything about it that the save and the settings decide. And the level editor's way in.
    public sealed partial class Menus
    {
        EditorMount editing;

        partial void BindStarts()
        {
            // The Spike Strip mission: just the pursuit, the crash, and the driver (Eric, Dec 12).
            Press("spikeBtn", () => Start(Json.Object(("shift", Json.Object(("pursuitRun", true))))));
            Press("swarmBtn", () => Start(Json.Object(("mission", "data-center"))));
        }

        partial void BindShifts()
        {
            Press("shiftBtn", () => StartShift(Json.Object()));
            Press("roamBtn", () => StartShift(Json.Object(("shift", Json.Object(("freeRoam", true))))));
            editing = EditorPage.Mount(new ForEditor(this), all.Levels, all.Catalog, d.FreeMouse);
        }

        partial void BackToEditor(ref bool back) => back = editing.BackFromCall();

        /// What the level editor asks of the game around it.
        sealed class ForEditor : IEditorGame
        {
            readonly Menus m;
            public ForEditor(Menus m) => this.m = m;
            public void Menu(bool on)
            {
                if (on) m.menu.Show();
                else m.menu.Hide();
            }
            public void SetTryOut(Json level) => m.calls.SetTryOut(level);
            public void Start(string mission, string levelId) => m.Start(mission != null ? Json.Object(("mission", mission)) : Json.Object(("levelId", levelId)));
        }

        static Json WithSeed(Json o)
        {
            var with = o.Copy();
            if (!(with["seed"] is { IsNumber: true })) with["seed"] = Math.Floor(Clock.Random() * 2147483648);
            return with;
        }
        /// What the world of one call takes over from `StartOpts` as it is.
        static readonly string[] AsGiven = { "levelId", "suspectAt", "site", "car", "traffic", "civilians", "horde", "protest", "temper", "officers", "time" };

        partial void Start(Json o)
        {
            LeaveRoom();
            sounds.Wake();
            ReviewUi.Hide();
            o = WithSeed(o);
            lastRun = o;
            d.Films.CallStop();
            HideScores();
            sounds.MarkCall();
            if (o["shift"].Yes() || o["daily"].Yes() || o["rideAlong"].Yes())
            {
                StartShift(o);
                return;
            }
            var picked = o["mission"].Yes() ? o["mission"].Text : null;
            Track(Json.Object(("type", "start"), ("what", picked != null && Find(all.Cases, CallId(picked)) != null ? "case" : "quick")));
            var driver = o["driverMode"]?.Text ?? Settings.Driver;
            // Plan 13: the horde runs on the bar fight's corner of town, whatever was picked.
            var mission = o["horde"].Yes() ? CallId("bar-fight") : CallId(picked ?? Settings.Mission);
            var world = Json.Object(("mission", mission), ("seed", o["seed"]), ("driverMode", driver),
                ("twists", o["twists"]?.Text ?? (driver == "asHappened" ? "asHappened" : "random")), ("ragdoll", Settings.Ragdoll));
            foreach (var n in AsGiven) if (o[n].Yes()) world[n] = o[n];
            if (o["horde"].Yes()) world["bigJump"] = AddressUi.Has("bigjump");
            if (AddressUi.Has("k9")) world["k9"] = true;
            // ?boom on the page's address: every ambulance that leaves with somebody blows up.
            if (AddressUi.Has("boom")) world["boom"] = 1;
            foreach (var n in new[] { "personality", "record", "reason" }) if (o["stop"]?[n] is { } v && v.Yes()) world[n] = v;
            calls.Start(world);
            Playing();
        }

        /// A Patrol Shift on the patrol map: every call that fits one of its sites can come in.
        partial void StartShift(Json o)
        {
            sounds.Wake();
            ReviewUi.Hide();
            // The Daily Shift: today's seed and today's two modifiers, the same for everyone. The first start of the UTC day is the
            // official attempt (marked in the save now, so quitting does not buy a second go); any later one is practice.
            var (ride, daily) = (o["rideAlong"].Yes(), o["daily"].Yes() ? o["daily"].Text : null);
            var mods = ride ? new List<string>() : o["mods"] is { IsList: true } own ? own.Items.Select(m => m.Text).ToList() : Settings.Mutators.ToList();
            var run = o.Copy();
            dailyRun = null;
            if (daily != null)
            {
                run["seed"] = Mod.DailySeed(daily);
                mods = Mod.Daily(daily);
                var (began, official) = save.BeginDaily(daily, mods, Clock.Date());
                if (began != save)
                {
                    Keep(began);
                    ShowCareer();
                }
                dailyRun = new SaveData.DailyRun { Date = daily, Official = official };
            }
            lastRun = WithSeed(run);
            var how = o["shift"].Yes() ? o["shift"] : Json.Object();
            (lastRun["shift"], lastRun["mods"]) = (how, Texts(mods));
            Track(Json.Object(("type", "start"), ("what", ride ? "ride" : daily != null ? "daily" : "shift")));
            var (chase, roam) = (how["pursuitRun"].Yes(), how["freeRoam"].Yes());
            // A new player's first shift is short and starts with an easy call; never on the Daily.
            var first = daily == null && !ride && !chase && !roam && (o["firstShift"] is { } f ? f.Yes() : save.IsFirstShift);
            var shift = Json.Object(("seed", lastRun["seed"]), ("driverMode", o["driverMode"]?.Text ?? Settings.Driver), ("twists", o["twists"]?.Text ?? "random"), ("ragdoll", Settings.Ragdoll));
            if (ride) shift["tutorial"] = all.RideAlong;
            // The Daily is the same length for everyone.
            if (how["length"].Yes()) shift["length"] = how["length"];
            else if (Settings.LongShift && daily == null && !ride && !first && !chase && !roam) shift["length"] = LongShift;
            if (how["spike"].Yes()) shift["spike"] = how["spike"];
            if (chase) shift["pursuitRun"] = true;
            if (roam) shift["freeRoam"] = true;
            if (first) shift["firstShift"] = true;
            // A new player's first three shifts have shorter gaps between calls.
            if (daily == null && !ride && save.Count("shifts") < 3) shift["early"] = true;
            if (mods.Count > 0) shift["mods"] = Texts(mods);
            if (daily != null) shift["daily"] = daily;
            // The demo keeps the town at dusk (plan D10), and the ride-along is there too.
            if (o["time"].Yes()) shift["time"] = o["time"];
            else if (ride || Demo.On) shift["time"] = "dusk";
            var time = calls.StartShift(shift);
            Playing();
            Announce(time, daily, ride, roam, mods);
        }

        /// The card a shift starts with.
        void Announce(string time, string daily, bool ride, bool roam, List<string> mods)
        {
            var when = time == "day" ? "Day shift" : time == "dusk" ? "Swing shift" : "Graveyard";
            if (daily != null)
                DailyUi.ShowShiftCard($"{when} · Daily · {daily} · {(dailyRun.Official ? "official run" : "practice run")}", "Two modifiers. No refunds.",
                    dailyRun.Official ? "One official run a day. Make it count, or at least make it look like you tried." : "Practice run: it never replaces today's official result.", mods);
            else if (roam)
                DailyUi.ShowShiftCard("Free roam", "Nobody is timing you.",
                    $"{KeyName("use")} stops anyone on the street, and holding it puts the cuffs on. Take the calls or don't. Press {KeyName("answer")} twice to sign off.", mods, true);
            else if (mods.Count > 0)
                DailyUi.ShowShiftCard($"{when} · Mutators on", "Your rules. Your fault.", "Switched on in the Patrol Shift menu. Not part of the Daily.", mods);
            // The night is what everyone expects; a day or swing shift gets named so it isn't a surprise.
            else if (time != "night" && !ride)
                DailyUi.ShowShiftCard(when, time == "day" ? "Broad daylight. Everyone can see you. Everyone is filming." : "Swing shift. The sun is going down, and so is morale.", "", mods, true);
        }
    }
}
