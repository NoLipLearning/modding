using System;
using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Front
{
    /// The world as the display shows it (bridge/front/hud.ts), once a picture.
    public sealed class HudFacts
    {
        public sealed class LongGun { public string Id; public bool Loading; public double Mag, Spare; }
        /// Something that was refused: when, and why.
        public sealed class No { public double T; public string Why; }
        /// On the ground, still in it. `Soon`: tased or winded, up again by themselves.
        public sealed class Fallen { public double Until, Prog; public bool Soon; }

        public double T;
        public string Clock, Later;
        /// The officer.
        public string Name;
        public bool Alive, Seated, Taser, HandsFull;
        public double Hp, DeathT, Ammo, MagSize, Mags, TaserSpares, Pepper, ReloadUntil, CuffProg, Bleed, Bandage, BandageS, Yaw;
        public int Weapon;
        public Vec3 Pos;
        public LongGun Gun;
        public Fallen Down;
        /// The officer's, and the call's (Code 4).
        public No Refused, MissionRefused;
        public bool Ended, Patrol;
        /// A scene waits for a choice; people are talking; somebody is in front of the officer.
        public bool Choosing, Talking, InView;
        /// What the use key does now, with the rules' own keys in it.
        public string Use;
        /// At a patrol car's trunk: the long guns in it. Null: at none.
        public List<string> Trunk;
        /// Seconds until whoever could be helped has bled out, or 0; null when there is nobody to help.
        public double? Aid;
        public bool CanBandage, CanClear;
        /// The body language that can be seen, when it was asked for.
        public List<string> Cues;
        /// The two shoplifters of the drone call, and its title.
        public string One, Two, FpvTitle, FpvSub;
        public CrosshairFacts Aim;
        public ObjectivesFacts Objectives;
        public TutorialFacts Tutorial;
        public NotebookFacts Notebook;
        /// Null: no Patrol Shift.
        public ShiftFacts Shift;

        public static HudFacts Read(Json j)
        {
            var (gun, down) = (j["gun"], j["down"]);
            No Why(string name) => HudRead.Has(j[name]) ? new No { T = j[name].Num("t"), Why = j[name].Str("why") } : null;
            return new HudFacts
            {
                T = j.Num("t"), Clock = j.Str("clock"), Later = j.Str("later"), Name = j.Str("name"), Alive = j.Flag("alive"), Seated = j.Flag("seated"),
                Taser = j.Flag("taser"), HandsFull = j.Flag("handsFull"), Hp = j.Num("hp"), DeathT = j.Num("deathT"), Ammo = j.Num("ammo"), MagSize = j.Num("magSize"),
                Mags = j.Num("mags"), TaserSpares = j.Num("taserSpares"), Pepper = j.Num("pepper"), ReloadUntil = j.Num("reloadUntil"), CuffProg = j.Num("cuffProg"),
                Bleed = j.Num("bleed"), Bandage = j.Num("bandage"), BandageS = j.Num("bandageS"), Yaw = j.Num("yaw"), Weapon = (int)j.Num("weapon"), Pos = j.Place("pos"),
                Gun = !HudRead.Has(gun) ? null : new LongGun { Id = gun.Str("id"), Loading = gun.Flag("loading"), Mag = gun.Num("mag"), Spare = gun.Num("spare") },
                Down = !HudRead.Has(down) ? null : new Fallen { Until = down.Num("until"), Prog = down.Num("prog"), Soon = down.Flag("soon") },
                Refused = Why("refused"), MissionRefused = Why("missionRefused"), Ended = j.Flag("ended"), Patrol = j.Flag("patrol"), Choosing = j.Flag("choosing"),
                Talking = j.Flag("talking"), InView = j.Flag("inView"), Use = j.Str("use"), Trunk = HudRead.Has(j["trunk"]) ? j["trunk"].Items.Select(g => g.Text).ToList() : null,
                Aid = j.Maybe("aid"), CanBandage = j.Flag("canBandage"), CanClear = j.Flag("canClear"), Cues = j["cues"].Items.Select(c => c.Text).ToList(),
                One = j.Str("one"), Two = j.Str("two"), FpvTitle = j.Str("fpvTitle"), FpvSub = j.Str("fpvSub"), Aim = CrosshairFacts.Read(j["aim"]),
                Objectives = ObjectivesFacts.Read(j["objectives"]), Tutorial = TutorialFacts.Read(j["tutorial"]), Notebook = NotebookFacts.Read(j["notebook"]), Shift = ShiftFacts.Read(j["shift"]),
            };
        }
    }

    /// Mic mode (hold the mic key to talk), as it shows.
    public sealed class MicHud
    {
        /// Why it can't work right now: denied, none or unsupported.
        public string Problem;
        /// The listener is not ready yet.
        public bool Loading;
        public bool Thinking, Holding, What, Quiet, Reported;
        public double Level;
        public string Text = "", Chip;
        /// The best-guess menu, and which line of it is picked.
        public IReadOnlyList<string> Menu;
        public int Sel;
    }

    /// What of the display is up, beside the world itself.
    public sealed class HudState
    {
        public sealed class Off { public bool Black, Glitch, Rec; }
        public sealed class Drone
        {
            public FpvFacts F;
            /// Seconds of the player's own flight.
            public double Since;
            public IReadOnlyList<FpvMark> Marks = Array.Empty<FpvMark>();
            public IReadOnlyList<FpvMate> Mates = Array.Empty<FpvMate>();
        }
        public sealed class Voices { public bool Listening, Blocked, Ok; public string Heard; }
        public sealed class Way { public Waypoint Wp; public WaypointSpot Spot; public double Side, Dist; }

        /// Recent hits on this officer.
        public IReadOnlyList<HitMark> Hits = Array.Empty<HitMark>();
        public IReadOnlyList<Caption> Captions = Array.Empty<Caption>();
        /// The controls list (Tab), the notebook (J).
        public bool ShowHelp, ShowNotes, Paused;
        /// Settings: the yellow body-language words under the crosshair.
        public bool CueHints;
        /// There are a wheel and quick lines at all; the order wheel or the gear wheel is open.
        public bool Wheel, WheelOpen, GearOpen;
        /// While the officer switches the bodycam off at the end of a call.
        public Off CamOff;
        /// The bodycam is switched off in the middle of a call: black, but what is said is still captioned.
        public bool Dark;
        public Drone Fpv;
        public Lens Lens;
        /// Drones after a building.
        public bool Swarm;
        /// The camera is flying in: only what is said is on the picture.
        public bool FlyIn;
        /// Out for the call and watching this partner's bodycam.
        public string Watching;
        /// The captions' size, the text size already in it.
        public double CaptionPx = 22;
        public IReadOnlyDictionary<string, string> Keys = Front.Keys.Defaults;
        /// A key hint under the crosshair.
        public bool Hint;
        /// What you are looking at that you can use.
        public Box Outline;
        /// The faces of the people close by: the talk list stays off them.
        public IReadOnlyList<Box> Faces = Array.Empty<Box>();
        public Voices Voice;
        public MicHud Mic;
        public Way Waypoint;

        internal static Dictionary<string, string> KeyMap(Json j) => Front.Keys.Actions.ToDictionary(a => a.action, a => j[a.action].Text);
        static Box Frame(Json j) => HudRead.Has(j) ? new Box(j.Num("x0"), j.Num("y0"), j.Num("x1"), j.Num("y1")) : null;
        /// As play.ts has it for the old display. The parts that other files draw are only said to be there: PlayDisplay.cs has them.
        public static HudState Read(Json s)
        {
            var (off, fpv, lens, mic, voice, way) = (s["camOff"], s["fpv"], s["lens"], s["mic"], s["voice"], s["waypoint"]);
            bool Up(string name) => s[name] is { } v && (v.IsObject || v.IsTrue);
            var state = new HudState
            {
                Captions = s["captions"].Items.Select(c => new Caption(c.Str("who"), c.Str("text"), c.Num("until"), c.Maybe("from"), c.Maybe("spoken"))).ToList(),
                ShowHelp = s.Flag("showHelp"), ShowNotes = s.Flag("showNotes"), Paused = s.Flag("paused"), CueHints = s.Flag("cueHints"), Dark = s.Flag("dark"), FlyIn = s.Flag("flyIn"),
                Wheel = Up("wheel"), WheelOpen = s.Flag("wheelOpen"), GearOpen = s.Flag("gearOpen"), Swarm = Up("swarm"), Hint = Up("hint"),
                Watching = s.Str("watching"), Outline = Frame(s["outline"]),
            };
            if (s["hits"] is { } hits) state.Hits = hits.Items.Select(m => new HitMark { X = m.Num("x"), Z = m.Num("z"), Age = m.Num("age") }).ToList();
            if (s.Maybe("captionPx") is { } px) state.CaptionPx = px;
            if (s["keys"] is { } keys) state.Keys = KeyMap(keys);
            if (s["faces"] is { } faces) state.Faces = faces.Items.Select(Frame).ToList();
            if (HudRead.Has(off)) state.CamOff = new Off { Black = off.Flag("black"), Glitch = off.Flag("glitch"), Rec = off.Flag("rec") };
            if (HudRead.Has(lens)) state.Lens = new Lens(lens.Num("fov"), lens.Num("fx"));
            if (HudRead.Has(way))
            {
                var (wp, spot) = (way["wp"], way["spot"]);
                state.Waypoint = new Way
                {
                    Wp = new Waypoint(wp.Place("pos"), wp.Str("label")), Spot = new WaypointSpot(spot.Num("x"), spot.Num("y"), spot.Flag("edge")),
                    Side = way.Num("side"), Dist = way.Num("dist"),
                };
            }
            if (HudRead.Has(fpv))
                state.Fpv = new Drone
                {
                    F = FpvFacts.Read(fpv["f"]), Since = fpv.Num("since"),
                    Marks = fpv["marks"].Items.Select(m => new FpvMark
                    {
                        Name = m.Str("name"), Bag = m.Num("bag"), Dist = m.Num("dist"), X = m.Num("x"), Y = m.Num("y"), Edge = (int)m.Num("edge"), Netted = m.Flag("netted"),
                    }).ToList(),
                    Mates = fpv["mates"].Items.Select(m => new FpvMate { Name = m.Str("name"), X = m.Num("x"), Y = m.Num("y") }).ToList(),
                };
            if (HudRead.Has(voice))
            {
                var heard = voice["heard"];
                state.Voice = new Voices { Listening = voice.Flag("listening"), Blocked = voice.Flag("blocked"), Heard = heard?.Str("text"), Ok = heard != null && heard.Flag("ok") };
            }
            if (HudRead.Has(mic))
            {
                var menu = HudRead.Has(mic["menu"]) ? mic["menu"] : null;
                state.Mic = new MicHud
                {
                    Problem = mic.Str("problem"), Loading = HudRead.Has(mic["loading"]), Thinking = mic.Flag("thinking"), Holding = mic.Flag("holding"), Level = mic.Num("level"),
                    Text = mic.Str("text"), What = mic.Flag("what"), Quiet = mic.Flag("quiet"), Reported = mic.Flag("reported"), Chip = mic.Str("chip"),
                    Menu = menu?["labels"].Items.Select(l => l.Text).ToList(), Sel = menu == null ? 0 : (int)menu.Num("sel"),
                };
            }
            return state;
        }
    }

    /// The whole display of a call, tied together (packages/client/src/hud/hud.ts).
    public static class Hud
    {
        const double W = Draw.W, H = Draw.H;

        // What other files draw into this one. Whoever starts the game sets them.
        public delegate void QuickDraw(Pen pen, double bottom, string talkKey, bool up, IReadOnlyList<Box> faces, bool leftTaken);
        public static Action<Pen> DrawSwarmHud, DrawWheel;
        /// `y`
        public static Action<Pen, double> DrawHint;
        public static QuickDraw DrawQuick;
        /// The talk key, and where the captions begin.
        public static Action<Pen, string, double> DrawWheelTip;
        /// The long gun's key.
        public static Action<Pen, string> DrawGear;
        /// The gear key, and where the captions begin.
        public static Action<Pen, string, double> DrawGearTip;

        static readonly string[] LongGuns = { "beanbag", "shotgun", "rifle" };
        static string GunName(string id) => id == "beanbag" ? "beanbag shotgun" : id;

        /// At a patrol car's trunk: what the long-gun key would do now (take, swap or put back), if anything.
        static string LongGunHint(HudFacts w)
        {
            if (w.Trunk == null) return null;
            var held = w.Gun?.Id;
            var next = LongGuns.FirstOrDefault(id => Locker.LongGunUnlocked(id) && w.Trunk.Contains(id) && (held == null || Array.IndexOf(LongGuns, id) > Array.IndexOf(LongGuns, held)));
            // What each of them does: the first one out of the trunk looks like a shotgun and only knocks people down.
            if (next != null) return $"{(held != null ? "Swap for" : "Take")} the {GunName(next)} ({(next == "beanbag" ? "knocks down, no wounds" : next == "shotgun" ? "blows holes, best up close" : "goes right through")})";
            if (held != null)
            {
                var later = Locker.Gears.Where(u => LongGuns.Contains(u.Id) && u.Ready && !Locker.LongGunUnlocked(u.Id)).OrderBy(u => u.Rank).FirstOrDefault();
                return $"Put the {GunName(held)} back{(later != null ? $" ({later.Id} from {Locker.RankLabel(later.Rank)})" : "")}";
            }
            // Nothing to take: say why instead of staying silent.
            var first = Locker.Gears.Where(u => u.Id != "pepper" && u.Ready && !Locker.LongGunUnlocked(u.Id)).OrderBy(u => u.Rank).FirstOrDefault();
            return first != null ? $"Long guns locked until {Locker.RankLabel(first.Rank)}" : null;
        }

        /// The controls list with the player's own keys: what a new player needs, then everything else. `shorter`: only the first, for big text.
        public static List<string> HelpLines(IReadOnlyDictionary<string, string> k, bool shorter = false)
        {
            string L(string a) => Keys.Label(k[a]);
            var need = new List<string>
            {
                "YOU NEED THESE",
                $"  {L("forward")} {L("left")} {L("back")} {L("right")}  move · mouse to look",
                $"  {L("use")}  doors, get in and out of the car · hold {L("use")} to cuff",
                $"  {L("talk")}  talk · hold {L("talk")} for the full list, more ammo or a car repair",
                $"  {L("answer")}  answer the radio",
                $"  {L("light")}  flashlight · in the car: lights, hold for siren",
                "  Left mouse  fire · Right mouse  draw and raise",
                $"  {L("codeFour")}  Code 4, the call is done",
            };
            need.AddRange(shorter ? new[]
            {
                "  Esc  pause, and all the keys",
                "  Tab  show or hide this list",
            } : new[]
            {
                "  Esc  pause · Tab  show or hide this list",
                "LATER",
                $"  {L("sprint")} sprint · {L("crouch")} crouch · {L("leanLeft")} / {L("leanRight")} lean · {L("peek")} peek door · {L("kick")} kick door",
                $"  {L("reload")} reload · 1 pistol · 2 taser · 3 holster · 4 pepper · hold {L("gear")} gear wheel",
                $"  {L("notes")} notebook: what they said vs what you found · scroll to pick another line",
                "  Space jump / climb, skip a radio line · driving: handbrake",
            });
            return need;
        }

        static readonly Regex RuleKeys = new Regex(@"\b([FGV])\b(?= {2}|\s+to\s)");
        /// The rules' prompts name the default keys (F, G, V); show the player's own instead.
        public static string WithKeys(string hint, IReadOnlyDictionary<string, string> k) =>
            hint.IndexOf("F", System.StringComparison.Ordinal) < 0 && hint.IndexOf("G", System.StringComparison.Ordinal) < 0 && hint.IndexOf("V", System.StringComparison.Ordinal) < 0 ? hint :
            RuleKeys.Replace(hint, m => Keys.Label(k[m.Value == "F" ? "use" : m.Value == "G" ? "peek" : "kick"]));

        static readonly Regex Three = new Regex(@" \(1, 2 or 3\)\z"), Columns = new Regex(@"^ {2}(.+?) {2}(.+)\z");

        public static void DrawPlayHud(Pen ctx, HudFacts w, HudState s)
        {
            if (s.CamOff != null && s.CamOff.Black) return;
            if (s.CamOff != null && s.CamOff.Glitch)
            {
                Draw.DrawStatic(ctx);
                return;
            }
            void Captions() => Draw.DrawCaptions(ctx, s.Captions, w.T, px: s.CaptionPx, radioTop: true);
            if (s.Dark) Draw.DrawCameraOff(ctx, w.Later);
            if (s.Dark || s.FlyIn)
            {
                Captions();
                return;
            }
            if (s.Swarm) DrawSwarmHud(ctx);
            var k = s.Keys;
            string L(string action) => Keys.Label(k[action]);
            if (s.Fpv != null)
            {
                var help = new FpvHelp { One = (w.One ?? "ONE").ToUpperInvariant(), Two = (w.Two ?? "TWO").ToUpperInvariant(), Up = "SPACE", Go = L("forward"), Title = w.FpvTitle, Sub = w.FpvSub };
                if (!s.Paused) (help.Marks, help.Mates) = (s.Fpv.Marks, s.Fpv.Mates);
                FpvHud.DrawFpvHud(ctx, s.Fpv.F, w.T, true, help);
                if (!s.Paused) FpvHud.DrawFpvKeys(ctx, s.Fpv.Since, string.Join(" ", L("forward"), L("left"), L("back"), L("right")), "SPACE");
                Captions();
                return;
            }
            // Every part of the display, in the order it is painted. `rank`: who keeps their size when big text runs out of room
            // (see Fit.cs); at 100 percent each is simply drawn.
            var parts = new List<Fit.Part>();
            void Part(string name, double rank, Action<Pen> draw) => parts.Add(new Fit.Part { Name = name, Rank = rank, Ways = new[] { draw }, Must = true });
            // May stay away when there is no room at any size.
            void Extra(string name, double rank, Action<Pen> draw) => parts.Add(new Fit.Part { Name = name, Rank = rank, Ways = new[] { draw } });
            void Art(Action<Pen> draw) => parts.Add(new Fit.Part { Name = "art", Rank = 99, Ways = new[] { draw }, Art = true });
            var big = Scale.TextScale();
            Part("stamp", 0, pen => Draw.DrawBodycamOverlay(pen, w.T, w.Clock, w.Name?.ToUpperInvariant(), s.CamOff?.Rec ?? true));
            if (s.Outline != null && w.Alive && !s.Paused) Art(pen => Outline.DrawOutline(pen, s.Outline, w.T));
            if (s.Waypoint is { } way && w.Alive && !s.Paused && !Waypoint.InTheWay(way.Spot, w.Aim?.Weapon ?? 0)) Part("waypoint", 9, pen => Waypoint.DrawWaypoint(pen, way.Wp, way.Spot, way.Side, way.Dist));
            // The captions have a size setting of their own, which grew with the text size: it shrinks with it too.
            var capTop = H - 40;
            Part("captions", 1, pen => capTop = Draw.DrawCaptions(pen, s.Captions, w.T, px: Js.Round(s.CaptionPx * (Scale.TextScale() / big)), radioTop: true, skipKey: "Space", right: w.Shift?.Seated == true ? ShiftHud.MdtLeft : W));
            double BarY() => Math.Min(H - 150, capTop - 34);
            // Lines and cues show only while someone is in front of you (never on patrol between calls). In a real call the buttons are
            // away while people are talking. A choice in a scene always shows, wherever the player looks: the talk waits for it.
            var near = !w.Patrol && !(w.Talking && !w.Choosing) && (w.Choosing || w.InView);
            var all = new List<string>();
            if (!string.IsNullOrEmpty(w.Use)) all.Add(WithKeys(w.Use, k));
            if (LongGunHint(w) is { } lg) all.Add($"{L("longGun")}  {lg}");
            if (w.Aid is { } seconds && !w.HandsFull)
            {
                var left = Math.Ceiling(seconds);
                all.Add($"{L("bandage")}  Render aid{(left > 0 ? $" (bleeding out: {Js.Str(left)} s)" : "")}");
            }
            if (w.CanBandage && w.Bandage == 0) all.Add($"{L("bandage")}  Hold: bandage yourself (bleeding)");
            if (w.CanClear) all.Add($"{L("codeFour")}  Code 4, scene clear");
            var pr = string.Join("     ", all);
            var wheelOpen = s.WheelOpen || s.GearOpen;
            if (s.CueHints && near && w.Alive && !wheelOpen && w.Cues.Count > 0)
                Extra("cues", 7, pen => Draw.Txt(pen, string.Join("  ·  ", w.Cues), W / 2, BarY() - 28, 15, "#ffd34d", "center", Draw.Display, "600"));
            // Not under the controls list, which used to print over it. A scene's choice stays to its right.
            var saidNo = new[] { w.MissionRefused, w.Refused }.Any(r => r != null && w.T - r.T < 3);
            // (Between calls the list is about somebody stopped on the street, and empty without one.)
            if (s.Wheel && (near || w.Patrol) && w.Alive && !wheelOpen && !s.Paused && (!s.ShowHelp || w.Choosing))
                Part("quick", 5, pen => DrawQuick(pen, BarY() - 50, L("talk"), saidNo, s.Faces, s.ShowHelp || s.ShowNotes));
            if (pr != "" && !wheelOpen) Part("prompt", 3, pen => Prompt.DrawPrompt(pen, Prompt.ParsePrompt(pr), W / 2, BarY() - 6, 19));
            if (s.Hint && !wheelOpen && !s.Paused) Extra("hint", 7, pen => DrawHint(pen, BarY() - 6 - (pr != "" ? Scale.Fs(46) : 0)));
            if (s.Voice != null && !s.Paused) Extra("voice", 8, pen => DrawVoice(pen, s.Voice));
            if (s.Mic != null && !s.Paused) Part("mic", 6, pen => DrawMic(pen, s.Mic, L("mic")));
            if (!s.Paused) Part("tutorial", 3, pen => Tutorial.DrawTutorial(pen, w.Tutorial, k, wheelOpen, s.ShowHelp));
            if (w.Alive && !w.Seated && !s.Paused && !wheelOpen && w.CuffProg <= 0) Art(pen => Crosshair.DrawCrosshair(pen, w.Aim, s.Lens));
            if (s.Hits.Count > 0 && !s.Paused) Art(pen => HitDir.DrawHitDir(pen, w.Pos, w.Yaw, s.Hits));
            if (!string.IsNullOrEmpty(s.Watching) && !s.Paused)
                Part("watching", 4, pen =>
                {
                    // Under a radio line, which has the top of the screen.
                    var y = Math.Max(86, (Draw.RadioStrip()?.Bottom ?? 0) + Scale.Fs(20) + 8);
                    Draw.Txt(pen, $"WATCHING {s.Watching.ToUpperInvariant()}", W / 2, y, 20, "#ffffff", "center", Draw.Display, "700");
                    Draw.Txt(pen, "You are out for this call  ·  Click: next partner", W / 2, y + Scale.Fs(26), 15, "#d0d0d0", "center", Draw.Display, "500");
                });
            if (w.Bleed != 0 && w.Alive && !s.Paused) Art(pen => DrawBleedEdge(pen, w.Bleed, w.T));
            if (w.Bandage != 0)
                Part("bandaging", 2, pen =>
                {
                    RunsRound(pen, "rgba(255,90,90,.9)", w.Bandage / w.BandageS);
                    Draw.Txt(pen, "BANDAGING", W / 2, H / 2 + 48, 14, "#ffb0b0", "center", Draw.Display, "600");
                });
            if (w.CuffProg > 0) Art(pen => RunsRound(pen, "rgba(255,255,255,.9)", w.CuffProg));
            Part("tool", 2, pen =>
            {
                Draw.Txt(pen, Tool(w), 34, H - 34, 17, "rgba(255,255,255,.9)", "left", Draw.Display, "600");
                if (w.Hp < 100 && w.Alive) Draw.Txt(pen, "INJURED", 34, H - 34 - Scale.Fs(24), 17, "#ff8a84", "left", Draw.Display, "700");
            });
            if (s.ShowHelp && !wheelOpen) Part("help", 10, pen => DrawHelp(pen, HelpLines(k, big > 1)));
            else if (!wheelOpen && !s.Paused) Extra("tab", 10, pen => Prompt.DrawPrompt(pen, "Tab", "Controls", 24, 44, 16, "left"));
            if (!wheelOpen && !w.Patrol) Part("objectives", 4, pen => Objectives.DrawObjectives(pen, w.Objectives, s.ShowHelp));
            // Code 4 refused: say exactly why.
            if (w.MissionRefused is { } no && !wheelOpen && w.T - no.T < 3 && !w.Ended && w.Alive)
                Part("refused", 3, pen => Prompt.DrawPrompt(pen, L("codeFour"), no.Why, W / 2, H / 2 + 120, 18));
            // A two-handed job refused with a long gun in hand: say why, and which keys sling it.
            if (w.Refused is { } nope && !wheelOpen && w.T - nope.T < 3 && w.Alive)
                Part("nope", 3, pen => Prompt.DrawPrompt(pen, "1 2 3", Three.Replace(nope.Why, ""), W / 2, H / 2 + 150, 18));
            if (!wheelOpen && !s.ShowHelp && !w.Patrol && w.Alive) Extra("notebook", s.ShowNotes ? 6 : 9, pen => Notebook.DrawNotebook(pen, w.Notebook, s.ShowNotes, L("notes")));
            if (w.Shift != null && !s.Paused) Part("shift", 3, pen => ShiftHud.DrawShiftHud(pen, w.Shift, L("answer")));
            if (s.WheelOpen && w.Alive)
            {
                Part("wheel", 0, pen => DrawWheel(pen));
                Extra("wheelTip", 2, pen => DrawWheelTip(pen, L("talk"), capTop));
            }
            if (s.GearOpen && w.Alive)
            {
                Part("gear", 0, pen => DrawGear(pen, L("longGun")));
                Extra("gearTip", 2, pen => DrawGearTip(pen, L("gear"), capTop));
            }
            if (w.Down != null) Part("down", 2, pen => DrawDown(pen, w, L("talk"), L("codeFour")));
            else if (!w.Alive)
                Part("dead", 2, pen =>
                {
                    pen.FillStyle = $"rgba(0,0,0,{Js.Str(Math.Min(0.8, w.DeathT / 4))})";
                    pen.FillRect(0, 0, W, H);
                    if (w.DeathT > 1.5) Draw.Txt(pen, "OFFICER DOWN", W / 2, H / 2, 46, "#ff6a60", "center", Draw.Display, "700");
                });
            Fit.LayOut(ctx, parts, w.T, (s.Captions.LastOrDefault(c => c.Until > w.T && c.Who != "DISPATCH") ?? s.Captions.LastOrDefault(c => c.Until > w.T))?.Text);
        }

        /// A ring round the middle that fills up.
        static void RunsRound(Pen pen, string color, double share)
        {
            pen.StrokeStyle = color;
            pen.LineWidth = 4;
            pen.BeginPath();
            pen.Arc(W / 2, H / 2, 26, -Math.PI / 2, -Math.PI / 2 + share * Math.PI * 2);
            pen.Stroke();
        }

        /// What is in the officer's hand, and what is in that.
        static string Tool(HudFacts w)
        {
            var reloading = w.T < w.ReloadUntil;
            if (w.Weapon == 1) return $"PISTOL  {(reloading ? "RELOADING" : $"{Js.Str(w.Ammo)} / {Js.Str(w.MagSize)}")}  ·  {Js.Str(w.Mags)} MAGS";
            if (w.Weapon == 2) return $"TASER  {(w.Taser ? "READY" : reloading ? "RELOADING" : w.TaserSpares != 0 ? "EMPTY · R" : "EMPTY")}  ·  {Js.Str(w.TaserSpares)} SPARE";
            if (w.Weapon == 3) return $"PEPPER SPRAY  {(w.Pepper != 0 ? $"{Js.Str(w.Pepper)} BURSTS" : "EMPTY")}";
            if (w.Weapon == 4 && w.Gun != null) return $"{GunName(w.Gun.Id).ToUpperInvariant()}  {(w.Gun.Loading ? "LOADING" : $"{Js.Str(w.Gun.Mag)} IN")}  ·  {Js.Str(w.Gun.Spare)} SPARE";
            return "HOLSTERED";
        }

        static void DrawHelp(Pen pen, List<string> help)
        {
            // Below the dispatch strip while a radio line is up, so neither covers the other.
            var radio = Draw.RadioStrip();
            var top = radio != null ? Math.Max(150, radio.Bottom + 12) : 24;
            // A line that is "key  what it does" is set in two columns.
            var rows = help.Select(l =>
            {
                var m = Columns.Match(l);
                return m.Success ? (key: m.Groups[1].Value, text: m.Groups[2].Value, head: false) : (key: "", text: l.Trim(), head: !l.StartsWith(" ", StringComparison.Ordinal));
            }).ToList();
            pen.Font = $"700 {Js.Str(Scale.Fs(17))}px {Draw.Display}";
            var keyW = rows.Max(r => pen.MeasureText(r.key)) + 16;
            pen.Font = $"500 {Js.Str(Scale.Fs(17))}px {Draw.Display}";
            var boxW = rows.Max(r => (r.key != "" ? keyW : 0) + pen.MeasureText(r.text)) + 44;
            var lh = Scale.Fs(24);
            // Big text: never so wide that it covers the prompts in the middle, nor taller than the room it has.
            var fit = Math.Min(1, Math.Min(Draw.HelpW / boxW, (H - 60 - top) / (help.Count * lh + 18)));
            pen.Save();
            pen.Translate(24, top);
            pen.Scale(fit, fit);
            pen.Translate(-24, -top);
            pen.FillStyle = "rgba(0,0,0,.72)";
            pen.BeginPath();
            pen.RoundRect(24, top, boxW, help.Count * lh + 18, 6);
            pen.Fill();
            for (var i = 0; i < rows.Count; i++)
            {
                var (key, text, head) = rows[i];
                var y = top + Scale.Fs(24) + i * lh;
                if (head)
                {
                    Draw.Txt(pen, text, 36, y, 15, "#ffd34d", "left", Draw.Display, "700");
                    continue;
                }
                if (key != "") Draw.Txt(pen, key, 48, y, 17, "#ffffff", "left", Draw.Display, "700");
                Draw.Txt(pen, text, 48 + (key != "" ? keyW : 0), y, 17, "#e6e6e6", "left", Draw.Display, "500");
            }
            pen.Restore();
        }

        /// On the ground, still in it: the clock, what you can do, and a partner's progress.
        static void DrawDown(Pen pen, HudFacts w, string talkKey, string codeKey)
        {
            var down = w.Down;
            var left = Js.Str(Math.Max(0, Math.Ceiling(down.Until - w.T)));
            Draw.Txt(pen, "YOU'RE DOWN", W / 2, H / 2 - 30, 42, "#ff6a60", "center", Draw.Display, "700");
            if (down.Prog > 0)
            {
                Draw.Txt(pen, "Someone is getting you up…", W / 2, H / 2 + 14, 20, "#e8f1ea", "center");
                pen.FillStyle = "rgba(0,0,0,0.5)";
                pen.FillRect(W / 2 - 120, H / 2 + 30, 240, 8);
                pen.FillStyle = "#7fd08a";
                pen.FillRect(W / 2 - 120, H / 2 + 30, 240 * Math.Min(1, down.Prog), 8);
            }
            else Draw.Txt(pen, down.Soon ? $"Back on your feet in {left}" : $"Help has {left} seconds to reach you", W / 2, H / 2 + 14, 20, "#e8f1ea", "center");
            // Tased or winded: nobody has to come, and there is nothing to give up.
            if (down.Soon) return;
            Prompt.DrawPrompt(pen, new[] { new PromptItem(talkKey, "Call for backup"), new PromptItem(codeKey, "Give up") }, W / 2, H / 2 + 78, 16);
        }

        /// No more of what was said than fits the corner.
        static string Short(string text) => text.Length > 48 ? Js.Head(text, 47) + "…" : text;

        /// Mic mode: a level meter while you hold the key, what it heard, "...what?", and the pick-a-line menu.
        static void DrawMic(Pen pen, MicHud m, string key)
        {
            const double x = 34, y = H - 72;
            const string yellow = "#ffd34d";
            if (m.Problem != null)
            {
                var why = m.Problem == "denied" ? "MIC BLOCKED: allow it in the settings of this computer, or use T / the wheel"
                    : m.Problem == "none" ? "NO MIC FOUND: use T / the wheel" : "THE LISTENER DOES NOT WORK HERE: use T / the wheel";
                Draw.Txt(pen, why, x, y, 16, "#ff6a5a", "left", Draw.Display, "700");
                return;
            }
            if (m.Loading)
            {
                Draw.Txt(pen, "MIC: getting the listener ready (T / the wheel work meanwhile)", x, y, 16, yellow, "left", Draw.Display, "700");
                return;
            }
            Draw.Txt(pen, $"{key}  hold to talk", x, y, 16, m.Holding ? "#7ee08a" : "#9aa0a6", "left", Draw.Display, "700");
            if (m.Holding)
            {
                pen.FillStyle = "rgba(0,0,0,.5)";
                pen.FillRect(x, y + 8, Scale.Fs(140), Scale.Fs(8));
                pen.FillStyle = "#7ee08a";
                pen.FillRect(x, y + 8, Scale.Fs(140) * Math.Min(1, m.Level), Scale.Fs(8));
            }
            var line = m.Quiet ? "Too quiet, I can't hear you" : m.Thinking ? "..." : m.What ? "...what?" : !string.IsNullOrEmpty(m.Chip) ? $"→ {m.Chip}" : !string.IsNullOrEmpty(m.Text) ? $"\"{Short(m.Text)}\"" : "";
            if (line != "") Draw.Txt(pen, line, x + Scale.Fs(190), y, 18, m.What || m.Quiet ? yellow : "#c8f5cf", "left", Draw.Display, "700");
            if (m.Menu != null)
            {
                var y0 = H / 2 + Scale.Fs(30);
                Draw.Txt(pen, $"Did you mean...  (scroll, then tap {key})", W / 2 + 104, y0 - Scale.Fs(26), 16, yellow, "left", Draw.Display, "700");
                for (var i = 0; i < m.Menu.Count; i++)
                    Draw.Txt(pen, m.Menu[i], W / 2 + 104, y0 + i * Scale.Fs(24), i == m.Sel ? 18 : 16, i == m.Sel ? "#fff" : "rgba(255,255,255,.7)", "left", Draw.Display, "700");
            }
            else if (m.Reported) Draw.Txt(pen, "Thanks, noted", x + Scale.Fs(190), y - Scale.Fs(24), 14, "#c9c9c9", "left", Draw.Display, "600");
        }

        /// Voice control's corner line: a mic mark, then what it heard (green if it became an order).
        static void DrawVoice(Pen pen, HudState.Voices v)
        {
            const double x = 34, y = H - 72;
            Draw.Txt(pen, v.Blocked ? "MIC BLOCKED" : v.Listening ? "MIC ●" : "MIC ○", x, y, 16, v.Blocked ? "#ff6a5a" : v.Listening ? "#7ee08a" : "#9aa0a6", "left", Draw.Display, "700");
            if (v.Heard == null) return;
            Draw.Txt(pen, $"\"{Short(v.Heard)}\"{(v.Ok ? "" : "  (not an order)")}", x + Scale.Fs(110), y, 16, v.Ok ? "#c8f5cf" : "#c9c9c9", "left", Draw.Display, "600");
        }

        /// A red pulse at the screen's edges while the officer bleeds: stronger the faster.
        static void DrawBleedEdge(Pen pen, double bleed, double t)
        {
            var a = Math.Min(0.55, 0.18 + bleed * 0.3) * (0.75 + 0.25 * Math.Sin(t * 4));
            var g = pen.CreateRadialGradient(W / 2, H / 2, H * 0.35, W / 2, H / 2, W * 0.7);
            g.AddColorStop(0, "rgba(160,0,0,0)");
            g.AddColorStop(1, $"rgba(160,0,0,{Js.Fixed(a, 3)})");
            pen.FillStyle = g;
            pen.FillRect(0, 0, W, H);
        }
    }
}
