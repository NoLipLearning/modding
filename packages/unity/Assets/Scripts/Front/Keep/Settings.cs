using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What the player picked (packages/client/src/settings.ts). Words where the old one has words: `Gore` is `full`, `reduced` or
    /// `off`. Written under the same name in the same order, so either version of the game reads the other's.
    public sealed class Settings
    {
        /// The call picked on the menu, by its id.
        public string Mission = "traffic-stop";
        public string Gore = "full";
        /// asHappened, random, fight, comply, flee
        public string Driver = "asHappened";
        public double Sens = 1;
        /// low, medium, high, ultra, auto or custom (then `Custom` counts).
        public string Quality = "auto";
        public QualityPreset Custom = QualityPreset.Of("high");
        /// 0 to 1: everything, and voices on top of that.
        public double Volume = 0.8, VoiceVolume = 1;
        /// realistic, floppy, ridiculous
        public string Ragdoll = "floppy";
        public bool FaceBlur, BodyLanguageHints, Hints = true, UseOutlines = true, Waypoints = true;
        public bool VoiceCommands, MicMode;
        /// offline or browser
        public string MicListener = "offline";
        public bool ShareNumbers = true, BugClips = true;
        /// models or boxes
        public string Bodies = "models";
        /// Your name on co-op calls.
        public string Name = "";
        public bool DevButton;
        /// 0 to 1: how strong the lens, the wobble and the shake are.
        public double CamFx = 1;
        public double Fov = 74;
        /// small, medium, large
        public string CaptionSize = "medium";
        /// 1, 1.25 or 1.5
        public double TextScale = 1;
        /// The menus pick their own size from the screen, until the player picks one.
        public bool TextAuto = true;
        public double SfxVolume = 1, RadioVolume = 1, MusicVolume = 0.7;
        public bool InvertY, AimToggle;
        /// The player's own keys: action to code. What is missing is as in Keys.cs.
        public Dictionary<string, string> Keys = new Dictionary<string, string>();
        /// Twists switched on for an ordinary shift.
        public List<string> Mutators = new List<string>();
        public bool LongShift;

        public const string Key = "ci-settings-v1";
        public static readonly double[] TextScales = { 1, 1.25, 1.5 };
        public const double FovMin = 60, FovMax = 90;
        /// The next picture after a change; whoever draws or sounds something asks here.
        public Settings Copy()
        {
            var s = (Settings)MemberwiseClone();
            (s.Custom, s.Keys, s.Mutators) = (Custom.Copy(), new Dictionary<string, string>(Keys), new List<string>(Mutators));
            return s;
        }
        public static double CaptionPx(string size) => size == "small" ? 18 : size == "large" ? 30 : 22;
        public static double GoreAmount(string gore) => gore == "full" ? 1 : gore == "reduced" ? 0.35 : 0;

        static string One(Json v, string d, params string[] of) => v?.Text is { } s && of.Contains(s) ? s : d;
        static double Unit(Json v, double d) => v is { IsNumber: true } n && n.Number >= 0 && n.Number <= 1 ? n.Number : d;
        static bool On(Json v) => v != null && v.IsTrue;
        static bool NotOff(Json v) => v == null || !v.IsFalse;

        /// As it was kept, every piece made safe.
        public static Settings Read(Json raw)
        {
            var s = new Settings();
            // `null`, nothing, 0 and an empty text are no settings; of anything else each piece is looked at.
            if (raw == null || raw.Is == Json.Kind.Null || raw.IsFalse || raw.IsNumber && raw.Number == 0 || raw.Text == "") return s;
            if (!string.IsNullOrEmpty(raw["mission"]?.Text)) s.Mission = raw["mission"].Text;
            s.Gore = One(raw["gore"], s.Gore, "full", "reduced", "off");
            s.Driver = One(raw["driver"], s.Driver, "asHappened", "random", "fight", "comply", "flee");
            if (raw["sens"] is { IsNumber: true } sens && sens.Number > 0 && sens.Number < 5) s.Sens = sens.Number;
            s.Quality = One(raw["quality"], s.Quality, "low", "medium", "high", "ultra", "auto", "custom");
            s.Custom = QualityPreset.Clean(raw["custom"]);
            s.Volume = Unit(raw["volume"], s.Volume);
            s.VoiceVolume = Unit(raw["voiceVolume"], s.VoiceVolume);
            s.Ragdoll = One(raw["ragdoll"], s.Ragdoll, "realistic", "floppy", "ridiculous");
            s.FaceBlur = On(raw["faceBlur"]);
            s.BodyLanguageHints = On(raw["bodyLanguageHints"]);
            s.Hints = NotOff(raw["hints"]);
            s.UseOutlines = NotOff(raw["useOutlines"]);
            s.Waypoints = NotOff(raw["waypoints"]);
            // A browser's speech service does those; build/said.mjs turns them off for Unity too.
            s.VoiceCommands = false;
            s.MicMode = On(raw["micMode"]);
            // A browser's listener is nowhere but in a browser: a save brought over from one listens on this computer from here on.
            s.MicListener = "offline";
            s.ShareNumbers = NotOff(raw["shareNumbers"]);
            s.BugClips = NotOff(raw["bugClips"]);
            s.Bodies = One(raw["bodies"], "models", "boxes");
            s.Name = Js.Head(raw["name"]?.Text ?? "", 16);
            s.DevButton = On(raw["devButton"]);
            s.CamFx = Unit(raw["camFx"], s.CamFx);
            if (raw["fov"] is { IsNumber: true } fov && fov.Number >= FovMin && fov.Number <= FovMax) s.Fov = fov.Number;
            s.CaptionSize = One(raw["captionSize"], s.CaptionSize, "small", "medium", "large");
            var scale = raw["textScale"];
            var known = scale != null && scale.IsNumber && TextScales.Contains(scale.Number);
            if (known) s.TextScale = scale.Number;
            // Saved before there was an automatic size: 100 percent was just the default, more was a choice.
            s.TextAuto = raw["textAuto"] is { } auto && (auto.IsTrue || auto.IsFalse) ? auto.IsTrue : !known || scale.Number == 1;
            s.SfxVolume = Unit(raw["sfxVolume"], s.SfxVolume);
            s.RadioVolume = Unit(raw["radioVolume"], s.RadioVolume);
            s.MusicVolume = Unit(raw["musicVolume"], s.MusicVolume);
            s.InvertY = On(raw["invertY"]);
            s.AimToggle = On(raw["aimToggle"]);
            if (raw["keys"] is { IsObject: true } keys)
                foreach (var k in keys.Names) if (keys[k].Text is { } code && code.Length < 32) s.Keys[k] = code;
            // A list has names too, its numbers. No game ever wrote one, but the old one reads it so.
            if (raw["keys"] is { IsList: true } list)
                for (var i = 0; i < list.Items.Count; i++) if (list.Items[i].Text is { } code && code.Length < 32) s.Keys[i.ToString()] = code;
            s.Mutators = Mod.Clean(raw["mutators"]);
            s.LongShift = On(raw["longShift"]);
            return s;
        }
        public Json ToJson() => Json.Object(
            ("mission", Mission), ("gore", Gore), ("driver", Driver), ("sens", Sens), ("quality", Quality), ("custom", Custom.ToJson()),
            ("volume", Volume), ("voiceVolume", VoiceVolume), ("ragdoll", Ragdoll), ("faceBlur", FaceBlur), ("bodyLanguageHints", BodyLanguageHints),
            ("hints", Hints), ("useOutlines", UseOutlines), ("waypoints", Waypoints), ("voiceCommands", VoiceCommands), ("micMode", MicMode),
            ("micListener", MicListener), ("shareNumbers", ShareNumbers), ("bugClips", BugClips), ("bodies", Bodies), ("name", Name),
            ("devButton", DevButton), ("camFx", CamFx), ("fov", Fov), ("captionSize", CaptionSize), ("textScale", TextScale), ("textAuto", TextAuto),
            ("sfxVolume", SfxVolume), ("radioVolume", RadioVolume), ("musicVolume", MusicVolume), ("invertY", InvertY), ("aimToggle", AimToggle),
            ("keys", Json.Object(Keys.Select(k => (k.Key, (Json)k.Value)).ToArray())), ("mutators", Json.List(Mutators.Select(m => (Json)m))), ("longShift", LongShift));

        public static Settings Load() => Read(Kept.Get(Key) is { } text ? Json.Parse(text) : null);
        public void Save() => Kept.Set(Key, ToJson().ToString());
    }
}
