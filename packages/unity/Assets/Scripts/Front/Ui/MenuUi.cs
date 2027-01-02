using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// The menu over the game (ui/menu.ts): its screens, the settings, the list of calls, and the developer's page. Everything is in
    /// index.html already; this ties it to the settings.
    public sealed class MenuUi
    {
        /// The case board's part of the co-op call list.
        public sealed class CoopCases
        {
            /// The story calls, as incidents.
            public IReadOnlyList<Json> Cases = Array.Empty<Json>();
            /// Everything else a room can play that is not on the call list, by kind: `{ label, calls: [{ id, title }] }`.
            public IReadOnlyList<Json> Others = Array.Empty<Json>();
            /// Which one the host picked, or null.
            public Func<string> Get;
            public Action<string> Set;
            public Func<string, bool> Open;
        }
        public sealed class Hooks
        {
            /// Something in the settings changed: keep them and use them.
            public Action OnChange;
            public Action OnStart, OnRideAlong, OnShift;
            public Action<string> OnQuickStart;
            /// The graphics in force: a preset's values, what Auto picked, or the player's own mix.
            public Func<QualityPreset> Graphics;
            /// Unity draws the window at most once over: no finer choice is offered, and High and Ultra read 100%. Off: as the browser has it.
            public bool OnceOver;
            /// `sfx.hoverTick` and `sfx.click`.
            public Action HoverTick, Click;
            public MicUi.Hooks Mic;
            /// May be null.
            public CoopCases Coop;
        }

        /// One `<section data-screen>` each.
        public static readonly string[] Screens =
        {
            "home", "calls", "coop", "settings", "controls", "dev", "personnel", "locker", "shift", "cases", "real", "training", "credits", "rate",
        };
        /// The tabs across the top of Pick a call, each a screen of its own.
        static readonly (string to, string name)[] PickTabs =
        {
            ("real", "Real Calls"), ("cases", "Case Board"), ("calls", "Everyday"), ("training", "Training & chase"),
        };
        /// The settings on the Quick tab.
        static readonly string[] QuickSettings = { "textScaleSel", "volumeRange", "sensRange", "qualitySel", "goreLbl", "blurLbl" };

        readonly Settings settings;
        readonly IReadOnlyList<Json> incidents;
        readonly Hooks on;
        readonly El menu, playBtn, longBox, coopCall, caseGroup;
        readonly El[] sections;
        readonly Action syncDriver, syncLive, syncComfort, syncGraphics;
        bool rideDone, firstOne;

        /// The screen it is on.
        public string Screen { get; private set; } = "home";
        public bool Visible => !menu.Hidden;

        public static MenuUi Bind(Settings settings, IReadOnlyList<Json> incidents, Hooks on) => new MenuUi(settings, incidents, on);

        static string Pad2(double n) => Js.Str(n).PadLeft(2, '0');
        static string Id(Json inc) => inc["id"].Text;
        static El Button(string text = null)
        {
            var b = Doc.El("button", null, text);
            b.Type = "button";
            return b;
        }

        MenuUi(Settings settings, IReadOnlyList<Json> incidents, Hooks on)
        {
            (this.settings, this.incidents, this.on) = (settings, incidents, on);
            menu = Doc.ById("menu");
            var pickMission = BindMissions();
            sections = Screens.Select(n => menu.QuerySelector($"section[data-screen={n}]")).ToArray();
            BindSettingsTabs(menu.QuerySelector("section[data-screen=settings]"));
            foreach (var nav in menu.QuerySelectorAll(".pickTabs"))
            {
                var here = nav.Closest("section").Data["screen"];
                foreach (var (to, name) in PickTabs)
                {
                    var b = Button();
                    b.Data["go"] = to;
                    b.TextContent = name;
                    if (to == here) b.SetAttribute("aria-current", "page");
                    nav.Append(b);
                }
            }
            var devFromUrl = AddressUi.Has("dev");
            var devNav = Doc.ById("devNavBtn");
            void ShowDevNav() => devNav.Hidden = !(settings.DevButton || devFromUrl);
            ShowDevNav();

            // A quiet tick on hover and a click on press, for every button.
            const string btn = "button, .btn, .btn2, .navBtn";
            menu.On("mouseover", e =>
            {
                var b = e.Target.Closest(btn);
                if (b != null && !b.Contains(e.RelatedTarget)) on.HoverTick();
            });
            menu.On("click", e => { if (e.Target.Closest(btn) != null) on.Click(); });
            menu.On("click", e => { if (e.Target.Closest("[data-go]") is { } b) Go(b.Data["go"]); });
            Doc.On("keydown", e =>
            {
                if (menu.Hidden || Typing(e)) return;
                if (e.Code == "Backquote" || e.Code == "KeyD" && e.CtrlKey && e.ShiftKey)
                {
                    e.PreventDefault();
                    Go(Screen == "dev" ? "home" : "dev");
                }
                else if (e.Key == "Escape" && Screen != "home")
                {
                    e.PreventDefault();
                    // Back one level (Controls to Settings, Locker to Career).
                    Go(Section(Screen).QuerySelector(".back")?.Data["go"] ?? "home");
                }
            });
            syncDriver = BindDriver();

            // Quick starts: one button for each call, straight into it with the developer's suspect behavior.
            Doc.ById("devCalls").ReplaceChildren(incidents.Select(inc =>
            {
                var b = Button();
                b.ClassName = "devCall";
                b.Data["mission"] = Id(inc);
                b.TextContent = $"{Pad2(inc["mission"].Number)}  {inc["title"].Text}";
                b.On("click", () => on.OnQuickStart(Id(inc)));
                return (Node)b;
            }).ToArray());
            Radios("devBtn", r => r.Value == "on" == settings.DevButton, r =>
            {
                settings.DevButton = r.Value == "on";
                ShowDevNav();
            });

            // The co-op lobby's call list follows the Play screen's pick.
            coopCall = Doc.ById("coopCallSel");
            coopCall.ReplaceChildren(incidents.Select(inc => (Node)Doc.Option($"{Pad2(inc["mission"].Number)} — {inc["title"].Text}", Id(inc))).ToArray());
            caseGroup = Doc.El("optgroup");
            caseGroup.Label = "Case board (story calls)";
            foreach (var inc in on.Coop?.Cases ?? Array.Empty<Json>())
            {
                var title = (inc["case"]?["title"] ?? inc["title"]).Text;
                var o = Doc.Option(title, Id(inc));
                o.Data["title"] = title;
                caseGroup.Append(o);
            }
            if (caseGroup.ChildElementCount > 0) coopCall.Append(caseGroup);
            foreach (var kind in on.Coop?.Others ?? Array.Empty<Json>())
            {
                if (kind["calls"].Items.Count == 0) continue;
                var group = Doc.El("optgroup");
                group.Label = kind["label"].Text;
                group.Append(kind["calls"].Items.Select(c => (Node)Doc.Option(c["title"].Text, Id(c))).ToArray());
                coopCall.Append(group);
            }
            SyncCoopCall();
            coopCall.On("change", () =>
            {
                var onList = incidents.Any(i => Id(i) == coopCall.Value);
                on.Coop?.Set(onList ? null : coopCall.Value);
                if (onList) pickMission(coopCall.Value);
            });
            void ClearCase()
            {
                on.Coop?.Set(null);
                SyncCoopCall();
            }
            Doc.ById("missionList").On("click", ClearCase);
            Doc.ById("missionList").On("keydown", ClearCase);

            OnOff("keyHints", () => settings.Hints, v => settings.Hints = v);
            OnOff("useOutlines", () => settings.UseOutlines, v => settings.UseOutlines = v);
            OnOff("waypoints", () => settings.Waypoints, v => settings.Waypoints = v);
            OnOff("voiceCommands", () => settings.VoiceCommands, v => settings.VoiceCommands = v);
            OnOff("micMode", () => settings.MicMode, v => settings.MicMode = v);
            if (Doc.ById("micListenerSel") is { } micSel)
            {
                micSel.Value = settings.MicListener;
                micSel.On("change", () =>
                {
                    settings.MicListener = micSel.Value == "browser" ? "browser" : "offline";
                    on.OnChange();
                });
            }
            MicUi.Bind(on.Mic);
            OnOff("shareNumbers", () => settings.ShareNumbers, v => settings.ShareNumbers = v);
            OnOff("bugClips", () => settings.BugClips, v => settings.BugClips = v);
            Radios("gore", r => r.Value == settings.Gore, r => settings.Gore = r.Value);
            OnOff("faceBlur", () => settings.FaceBlur, v => settings.FaceBlur = v);
            OnOff("bodyHints", () => settings.BodyLanguageHints, v => settings.BodyLanguageHints = v);
            void Choice(string id, string now, Action<string> set)
            {
                var e = Doc.ById(id);
                e.Value = now;
                e.On("change", () =>
                {
                    set(e.Value);
                    on.OnChange();
                });
            }
            Choice("ragdollSel", settings.Ragdoll, v => settings.Ragdoll = v);
            syncLive = BindLiveSettings("qualitySel", "volumeRange", "voiceRange", "sensRange", settings, on.OnChange);
            syncComfort = BindComfort();
            syncGraphics = BindGraphics(() =>
            {
                on.OnChange();
                syncLive();
            });
            Doc.ById("qualitySel").On("change", syncGraphics);
            KeysUi.Bind(settings, on.OnChange);
            Doc.ById("startBtn").On("click", on.OnStart);
            Doc.ById("rideBtn").On("click", on.OnRideAlong);
            // New players: Start shift goes on the ride-along first; after that it starts a Patrol Shift.
            playBtn = Doc.ById("playBtn");
            playBtn.On("click", () => (rideDone ? on.OnShift : on.OnRideAlong)());
            SetRideAlongDone(false);
            longBox = Doc.ById("longShift");
            longBox.Checked = settings.LongShift;
            longBox.On("change", () =>
            {
                settings.LongShift = longBox.Checked;
                on.OnChange();
                SetFirstShift(firstOne);
            });
            SetFirstShift(false);
            // An invite (?room=CODE) opens straight on the co-op screen.
            if (!string.IsNullOrEmpty(AddressUi.Get("room"))) Go("coop");
        }

        // ---- For the rest of the game ----
        /// Opens the menu on a screen: by default the last one.
        public void Show(string screen = null)
        {
            menu.Hidden = false;
            syncDriver();
            SyncCoopCall();
            syncLive();
            syncComfort();
            syncGraphics();
            Go(screen ?? Screen);
        }
        public void Hide() => menu.Hidden = true;
        /// A page of the menu opens.
        public event Action<string> Shown;
        public void Go(string next)
        {
            var from = Screen;
            Screen = next;
            menu.Data["screen"] = next;
            for (var i = 0; i < sections.Length; i++) sections[i].Hidden = Screens[i] != next;
            Shown?.Invoke(next);
            UiScaleUi.Fit();
            // The new screen fades in; asking how wide it is makes the style sheet see it without the class first.
            var sec = Section(next);
            sec.ClassList.Remove("enter");
            _ = sec.OffsetWidth;
            sec.ClassList.Add("enter");
            menu.ScrollTop = 0;
            // Whoever plays by the keyboard lands on something to press.
            var target = next == "home"
                ? sec.QuerySelector($"[data-go={(Tabbed(from) ? "real" : from)}]") ?? sec.QuerySelector(".navBtn")
                : Tabbed(next) && Tabbed(from) ? sec.QuerySelector(".pickTabs [aria-current]") : sec.QuerySelector(".back");
            // A bug report being written over the menu keeps the keyboard (a call can end under it).
            var writing = Doc.ActiveElement.Closest("#pause:not([hidden])") != null;
            if (!menu.Hidden && !writing) target?.Focus();
        }
        /// Whether the ride-along has been done: new players see it first, with a NEW tag.
        public void SetRideAlongDone(bool done)
        {
            rideDone = done;
            playBtn.QuerySelector(".newTag").Hidden = done;
            playBtn.QuerySelector("#playNote").LastChild.TextContent = !done ? " Starts with a ride-along"
                : firstOne ? "Fifteen minutes, to start" : $"{(settings.LongShift ? "Thirty" : "Fifteen")} minutes on patrol";
        }
        /// Whether the next Patrol Shift is the player's first, a shorter one.
        public void SetFirstShift(bool first)
        {
            firstOne = first;
            longBox.Closest("label").Hidden = first;
            SetRideAlongDone(rideDone);
            Doc.ById("shiftNote").TextContent = first
                ? "Your first shift is a short one: fifteen minutes on the open map, and dispatch has an easy call for you almost at once. After that, calls come when they come and you decide how bad the night gets."
                : $"{(settings.LongShift ? "Thirty" : "Fifteen")} minutes on the open map. It starts easy and ends with a big one.";
        }

        static bool Tabbed(string s) => PickTabs.Any(t => t.to == s);
        El Section(string screen) => sections[Array.IndexOf(Screens, screen)];
        /// Somebody types in a text box, so the key is for that.
        static bool Typing(Happening e) => e.Target is { } t && (t.Tag == "input" || t.Tag == "textarea") && t.Type == "text";

        // ---- The parts of it ----
        /// The briefing card for one call.
        static void ShowBriefing(Json inc)
        {
            Doc.ById("missionSub").TextContent = $"Mission {Pad2(inc["mission"].Number)} — {inc["title"].Text}";
            Doc.ById("briefRows").ReplaceChildren(inc["briefing"]["rows"].Items.Select(r =>
            {
                var row = Doc.El("div", "row");
                row.Append(Doc.El("div", "k", r["k"].Text), Doc.El("div", "v", r["v"].Text));
                return (Node)row;
            }).ToArray());
        }
        /// One round button for each call; picking one shows its briefing and goes in the settings.
        Action<string> BindMissions()
        {
            var list = Doc.ById("missionList");
            var buttons = new List<El>();
            void Select(string id, bool changed)
            {
                var inc = incidents.FirstOrDefault(i => Id(i) == id) ?? incidents[0];
                foreach (var b in buttons)
                {
                    var here = b.Data["mission"] == Id(inc);
                    b.SetAttribute("aria-checked", Js.Str(here));
                    b.TabIndex = here ? 0 : -1;
                }
                ShowBriefing(inc);
                if (!changed || settings.Mission == Id(inc)) return;
                settings.Mission = Id(inc);
                on.OnChange();
            }
            foreach (var inc in incidents)
            {
                var b = Button();
                b.ClassName = "mission";
                b.SetAttribute("role", "radio");
                b.Data["mission"] = Id(inc);
                b.Append(Doc.El("span", "num", Pad2(inc["mission"].Number)), Doc.El("span", "t", inc["title"].Text));
                b.On("click", () => Select(Id(inc), true));
                buttons.Add(b);
            }
            list.ReplaceChildren(buttons.ToArray<Node>());
            list.On("keydown", e =>
            {
                var d = e.Key == "ArrowDown" || e.Key == "ArrowRight" ? 1 : e.Key == "ArrowUp" || e.Key == "ArrowLeft" ? -1 : 0;
                if (d == 0) return;
                e.PreventDefault();
                var i = buttons.FindIndex(b => b.Data["mission"] == settings.Mission);
                var next = (Math.Max(0, i) + d + buttons.Count) % buttons.Count;
                Select(Id(incidents[next]), true);
                buttons[next].Focus();
            });
            Select(settings.Mission, false);
            return id => Select(id, true);
        }

        /// The four settings that make sense in the middle of a call. The menu and the pause screen each have their own fields for them.
        /// What comes back sets the fields to the settings again.
        public static Action BindLiveSettings(string quality, string volume, string voice, string sens, Settings settings, Action onChange)
        {
            var q = Doc.ById(quality);
            q.On("change", () =>
            {
                settings.Quality = q.Value;
                onChange();
            });
            Action Range(string id, Func<double> get, Action<double> set)
            {
                var e = Doc.ById(id);
                e.On("input", () =>
                {
                    set(Js.ParseFloat(e.Value));
                    onChange();
                });
                return () => e.Value = Js.Str(get());
            }
            var sync = (Action)(() => q.Value = settings.Quality);
            sync += Range(volume, () => settings.Volume, v => settings.Volume = v);
            sync += Range(voice, () => settings.VoiceVolume, v => settings.VoiceVolume = v);
            sync += Range(sens, () => settings.Sens, v => settings.Sens = v);
            sync();
            return sync;
        }

        /// The graphics one by one. Changing one while a preset is on starts a mix from that preset, so nothing else moves.
        Action BindGraphics(Action onChange)
        {
            var (scale, shadows, bloom, bodies, note) = (Doc.ById("gfxScale"), Doc.ById("gfxShadows"), Doc.ById("gfxBloom"), Doc.ById("gfxBodies"), Doc.ById("gfxNote"));
            if (on.OnceOver) foreach (var o in scale.Options) if (Js.ParseFloat(o.Value) > 1) o.Remove();
            void Sync()
            {
                var p = on.Graphics();
                scale.Value = Js.Str(on.OnceOver ? p.Part : p.RenderScale);
                shadows.Value = Js.Str(p.Shadows ? p.ShadowMap : 0);
                bloom.Value = p.Bloom ? "on" : "off";
                bodies.Value = p.Sculpt;
                var same = QualityPreset.Names.FirstOrDefault(k => (on.OnceOver && settings.Quality == "auto" ? QualityPreset.Auto(k) : QualityPreset.Of(k)).ToJson().ToString() == p.ToJson().ToString());
                var name = same == null ? "a mix" : char.ToUpperInvariant(same[0]) + same.Substring(1);
                note.TextContent = settings.Quality == "auto"
                    ? $"Auto: {name} for now. It checks your computer when you open the menu and steps down if a call stutters."
                    : settings.Quality == "custom" ? "Custom: your own mix below." : "";
                note.Hidden = note.TextContent == "";
            }
            void Edit(El e, Action<QualityPreset> change) => e.On("change", () =>
            {
                var mix = on.Graphics().Copy();
                change(mix);
                (settings.Custom, settings.Quality) = (mix, "custom");
                onChange();
                Sync();
            });
            Edit(scale, p => p.RenderScale = Js.ParseFloat(scale.Value));
            Edit(shadows, p =>
            {
                var v = Js.ParseFloat(shadows.Value);
                p.Shadows = v > 0;
                if (v > 0) p.ShadowMap = v;
            });
            Edit(bloom, p => p.Bloom = bloom.Value == "on");
            Edit(bodies, p => p.Sculpt = bodies.Value == "low" ? "low" : "high");
            Sync();
            return Sync;
        }

        /// The other volumes and what is easier on the eyes and hands.
        Action BindComfort()
        {
            var sync = (Action)(() => { });
            var fov = Doc.ById("fovVal");
            void ShowFov() { if (fov != null) fov.TextContent = $"{Js.Str(settings.Fov)}°"; }
            void Field(string id, string type, Action<El> read, Action<El> write)
            {
                if (!(Doc.ById(id) is { } e)) return;
                e.On(type, () =>
                {
                    read(e);
                    if (type == "input") ShowFov();
                    on.OnChange();
                });
                sync += () => write(e);
            }
            void Range(string id, Func<double> get, Action<double> set) => Field(id, "input", e => set(Js.ParseFloat(e.Value)), e => e.Value = Js.Str(get()));
            Range("sfxRange", () => settings.SfxVolume, v => settings.SfxVolume = v);
            Range("radioRange", () => settings.RadioVolume, v => settings.RadioVolume = v);
            Range("musicRange", () => settings.MusicVolume, v => settings.MusicVolume = v);
            Range("camFxRange", () => settings.CamFx, v => settings.CamFx = v);
            Range("fovRange", () => settings.Fov, v => settings.Fov = v);
            Field("invertChk", "change", e => settings.InvertY = e.Checked, e => e.Checked = settings.InvertY);
            Field("aimToggleChk", "change", e => settings.AimToggle = e.Checked, e => e.Checked = settings.AimToggle);
            Field("captionSel", "change", e => settings.CaptionSize = e.Value, e => e.Value = settings.CaptionSize);
            Field("textScaleSel", "change", e =>
            {
                settings.TextAuto = e.Value == "auto";
                settings.TextScale = settings.TextAuto ? 1 : Js.Num(e.Value);
            }, e => e.Value = settings.TextAuto ? "auto" : Js.Str(settings.TextScale));
            sync += ShowFov;
            sync();
            return sync;
        }

        /// Settings opens on Quick; All settings shows the rest. The arrow keys go from one tab to the other.
        static void BindSettingsTabs(El section)
        {
            foreach (var id in QuickSettings)
                if (Doc.ById(id)?.Closest(".field") is { } field) field.Data["quick"] = "";
            var tabs = section.QuerySelectorAll(".setTab");
            void Pick(string tab)
            {
                section.Data["tab"] = tab;
                foreach (var t in tabs)
                {
                    var here = t.Data["tab"] == tab;
                    t.SetAttribute("aria-selected", Js.Str(here));
                    t.TabIndex = here ? 0 : -1;
                }
            }
            for (var k = 0; k < tabs.Count; k++)
            {
                var (i, t) = (k, tabs[k]);
                t.On("click", () => Pick(t.Data["tab"]));
                t.On("keydown", e =>
                {
                    if (e.Key != "ArrowRight" && e.Key != "ArrowLeft") return;
                    var next = tabs[(i + (e.Key == "ArrowRight" ? 1 : tabs.Count - 1)) % tabs.Count];
                    Pick(next.Data["tab"]);
                    next.Focus();
                });
            }
            Pick("quick");
        }

        /// "How the suspect acts" has two choices for the player and five for the developer. One of the developer's own shows in the
        /// player's list as well, so that it is never empty.
        Action BindDriver()
        {
            var (player, dev, extra) = (Doc.ById("driverSel"), Doc.ById("devDriverSel"), Doc.El("option"));
            void Sync()
            {
                var d = settings.Driver;
                if (d == "asHappened" || d == "random") extra.Remove();
                else
                {
                    extra.Value = d;
                    extra.TextContent = d switch
                    {
                        "fight" => "Always armed (set in Developer menu)",
                        "comply" => "Always compliant (set in Developer menu)",
                        "flee" => "Always runs (set in Developer menu)",
                        _ => d,
                    };
                    player.Append(extra);
                }
                (player.Value, dev.Value) = (d, d);
            }
            foreach (var e in new[] { player, dev })
                e.On("change", () =>
                {
                    settings.Driver = e.Value;
                    Sync();
                    on.OnChange();
                });
            Sync();
            return Sync;
        }

        void Radios(string name, Func<El, bool> isOn, Action<El> set)
        {
            foreach (var r in Doc.QueryAll($"input[name={name}]"))
            {
                r.Checked = isOn(r);
                r.On("change", () =>
                {
                    set(r);
                    on.OnChange();
                });
            }
        }
        void OnOff(string name, Func<bool> get, Action<bool> set) => Radios(name, r => r.Value == "on" == get(), r => set(r.Value == "on"));

        void SyncCoopCall()
        {
            foreach (var o in caseGroup.QuerySelectorAll("option"))
            {
                var open = on.Coop != null && on.Coop.Open(o.Value);
                o.Disabled = !open;
                o.TextContent = (open ? "" : "(locked) ") + o.Data["title"];
            }
            var picked = on.Coop?.Get();
            coopCall.Value = !string.IsNullOrEmpty(picked) && coopCall.QuerySelector($"option[value=\"{picked}\"]") != null ? picked
                : incidents.Any(i => Id(i) == settings.Mission) ? settings.Mission : Id(incidents[0]);
        }
    }
}
