using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The developer menu's tools (ui/devTools.ts): who sits in the traffic stop, a Patrol Shift with chosen twists, XP and rank, and what
    /// the graphics card holds.
    public sealed class DevToolsUi
    {
        /// What a driver can have on record (the cast ids of content/incidents/traffic-stop.json).
        public static readonly string[] StopRecords = { "clean", "suspended", "expired", "dui", "warrant", "stolen" };

        public sealed class Deps
        {
            /// The traffic stop as an incident, for its list of reasons; may be null.
            public Json TrafficStop;
            /// `PERSONALITIES` of the rules: id and name.
            public IReadOnlyList<Json> Personalities;
            /// Starts a Patrol Shift: its twists, whether it is a first shift, and night, dusk or day.
            public Action<List<string>, bool, string> StartShift;
            public Func<double> Xp;
            public Action<double> SetXp;
            /// Marks the ride-along as not done.
            public Action ResetRideAlong;
            /// Every case on the board open whatever the rank.
            public Func<bool> AllCases;
            public Action<bool> SetAllCases;
            /// How many shapes, pictures and shaders the graphics card holds now.
            public Func<(double geometries, double textures, double programs)> Memory;
            /// "Voices this call: 41 real, 3 murmur", with the murmured lines.
            public Func<string> Voices;
            /// The computer's own voice for a line with no recording (`browserVoiceOn` and `setBrowserVoice` of audio/speech.ts).
            public Func<bool> BrowserVoiceOn;
            public Action<bool> SetBrowserVoice;
        }

        readonly Deps d;
        readonly El pers, reason, record, rank, xp, all;
        (double geometries, double textures, double programs) first;

        public static DevToolsUi Bind(Deps d) => new DevToolsUi(d);

        static El Fill(string id, IEnumerable<(string value, string text)> of)
        {
            var sel = Doc.ById(id);
            sel.ReplaceChildren(of.Select(o => (Node)Doc.Option(o.text, o.value)).ToArray());
            return sel;
        }
        static El Rolled(string id, IEnumerable<(string, string)> of) => Fill(id, new[] { ("random", "Random (by seed)") }.Concat(of));
        /// The number in the XP field: whole, and not below 0.
        double Typed => Js.Num(xp.Value) is var v && !double.IsNaN(v) ? Math.Max(0, Math.Floor(v)) : 0;

        DevToolsUi(Deps d)
        {
            this.d = d;
            pers = Rolled("devPersonality", d.Personalities.Select(p => (p["id"].Text, p["name"].Text)));
            var reasons = d.TrafficStop?["story"]?["vars"]?["reason"]?.Items ?? Array.Empty<Json>();
            reason = Rolled("devReason", reasons.Select(r => (r.Text, r.Text)));
            record = Rolled("devRecord", StopRecords.Select(r => (r, r)));

            var mods = new List<string>();
            DailyUi.BindMutators(Doc.ById("devModList"), () => mods, m => mods = m, Mod.All)();
            var (early, time) = (Doc.ById("devFirstShift"), Doc.ById("devTime"));
            Doc.ById("devShiftBtn").On("click", () => d.StartShift(mods.ToList(), early.Checked, time.Value));

            rank = Fill("devRank", Rank.All.Select((r, i) => (Js.Str(i), $"{i + 1}. {r.Title} ({Js.Str(r.Xp)} XP)")));
            xp = Doc.ById("devXp");
            all = Doc.ById("devAllCases");
            first = d.Memory();
            // Picking a rank fills in the XP it takes; Apply goes by the number.
            rank.On("change", () => xp.Value = Js.Str(Rank.All[(int)Js.Num(rank.Value)].Xp));
            xp.On("input", () => rank.Value = Js.Str(Rank.Index(Typed)));
            Doc.ById("devXpApply").On("click", () =>
            {
                d.SetXp(Typed);
                Refresh();
            });
            Doc.ById("devRideReset").On("click", () =>
            {
                d.ResetRideAlong();
                Refresh();
            });
            all.On("change", () =>
            {
                d.SetAllCases(all.Checked);
                Refresh();
            });
            // A line without a recording: static as on the radio, or the computer's own voice.
            var tts = Doc.ById("devBrowserVoice");
            tts.Checked = d.BrowserVoiceOn();
            tts.On("change", () => d.SetBrowserVoice(tts.Checked));
            Refresh();
        }

        /// After the save changed, and when the menu comes up.
        public void Refresh()
        {
            // A count that keeps climbing call after call means something is never let go.
            var m = d.Memory();
            // When the menus are made nothing has been drawn yet.
            if (first.geometries == 0) first = m;
            Doc.ById("devMemory").TextContent =
                $"Now: {Js.Str(m.geometries)} shapes, {Js.Str(m.textures)} pictures, {Js.Str(m.programs)} paints. " +
                $"When the game opened: {Js.Str(first.geometries)}, {Js.Str(first.textures)}, {Js.Str(first.programs)}. " +
                "If these keep growing after every call, tell Claude.";
            Doc.ById("devVoices").TextContent = d.Voices();
            var p = Rank.Progress(d.Xp());
            var now = Js.Str(Math.Floor(d.Xp()));
            Doc.ById("devCareerNow").TextContent = $"Now: {p.Title}, {now} XP.";
            rank.Value = Js.Str(p.Rank);
            xp.Value = now;
            all.Checked = d.AllCases();
        }

        /// What the developer pinned for the traffic stop. Null: it stays with the roll of the seed.
        public (string personality, string reason, string record) Stop()
        {
            string Pick(El sel) => sel.Value == "random" || sel.Value == "" ? null : sel.Value;
            return (Pick(pers), Pick(reason), Pick(record));
        }
    }
}
