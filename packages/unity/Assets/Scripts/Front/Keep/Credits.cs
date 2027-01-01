namespace PaidLeave.Front
{
    /// Who made what the game uses (packages/client/src/credits.ts).
    public sealed class Credit
    {
        public readonly string What, Who, Licence, Url;
        public Credit(string what, string who, string licence, string url) => (What, Who, Licence, Url) = (what, who, licence, url);
        public static readonly Credit[] All =
        {
            new Credit("Impact, footstep and door sounds", "Kenney", "CC0", "https://kenney.nl/assets/impact-sounds"),
            new Credit("Latch, click and door sounds", "Kenney", "CC0", "https://kenney.nl/assets/rpg-audio"),
            new Credit("Gunshots", "The Free Firearm Sound Library", "CC0", "https://opengameart.org/content/the-free-firearm-sound-library"),
            new Credit("Handgun reload", "OpenGameArt", "CC0", "https://opengameart.org/content/handgun-reload-sound-effect"),
            new Credit("Locked door", "OpenGameArt", "CC0", "https://opengameart.org/content/door-lock-sounds"),
            new Credit("Falls onto things", "rubberduck", "CC0", "https://opengameart.org/content/75-cc0-breaking-falling-hit-sfx"),
            new Credit("Punches and falls", "rubberduck", "CC0", "https://opengameart.org/content/100-cc0-sfx"),
            new Credit("Splashes", "rubberduck", "CC0", "https://opengameart.org/content/40-cc0-water-splash-slime-sfx"),
            new Credit("Swinging fists", "artisticdude", "CC0", "https://opengameart.org/content/swishes-sound-pack"),
            new Credit("Car crash", "qubodup", "CC0", "https://opengameart.org/content/crash-collision"),
            new Credit("Iron gate", "OpenGameArt", "CC0", "https://opengameart.org/content/iron-door"),
            new Credit("Gravel footsteps", "Corsica_S, extracted by Iwan Gabovitch", "CC0", "https://opengameart.org/content/42-snow-and-gravel-footsteps"),
            new Credit("Crickets", "OpenGameArt", "CC0", "https://opengameart.org/content/crickets-ambient-noise-loopable"),
            new Credit("Car engine", "OpenGameArt", "CC0", "https://opengameart.org/content/car-sound-effects-pack-low-quality"),
            new Credit("Radio static", "OpenGameArt", "CC0", "https://opengameart.org/content/radio-noise-1"),
            new Credit("Voices (Kokoro-82M)", "hexgrad", "Apache-2.0", "https://huggingface.co/hexgrad/Kokoro-82M"),
            new Credit("Voice program (Kokoro)", "hexgrad", "Apache-2.0", "https://github.com/hexgrad/kokoro"),
            new Credit("Lip sync word list (CMU Pronouncing Dictionary)", "Carnegie Mellon University", "BSD-style", "https://github.com/cmusphinx/pocketsphinx"),
            new Credit("Fonts: Barlow, Barlow Condensed, IBM Plex Mono", "Jeremy Tribby; IBM", "SIL Open Font License 1.1", "https://openfontlicense.org"),
            new Credit("City, characters and animations", "Quaternius", "CC0", "https://quaternius.com"),
            new Credit("Game engine", "Unity Technologies", "Unity licence", "https://unity.com"),
            new Credit("Scene and maths methods", "three.js authors", "MIT", "https://threejs.org"),
            new Credit("Data checks", "Zod authors", "MIT", "https://zod.dev"),
            new Credit("Drawing of menus and words (SkiaSharp, HarfBuzz)", "Microsoft, Google and the HarfBuzz authors", "MIT and BSD 3-Clause", "https://github.com/mono/SkiaSharp"),
            new Credit("Script engine (ClearScript, V8)", "Microsoft; the V8 authors", "MIT and BSD 3-Clause", "https://github.com/microsoft/ClearScript"),
            new Credit("Data files (Json.NET)", "James Newton-King", "MIT", "https://www.newtonsoft.com/json"),
            new Credit("Sound methods (desktop)", "The Chromium Authors", "BSD 3-Clause", "https://www.chromium.org"),
            new Credit("Sound directions (desktop)", "Bill Gardner and Keith Martin, MIT Media Lab", "Free to use with credit", "https://sound.media.mit.edu/resources/KEMAR.html"),
            new Credit("Sound file reader (desktop)", "NVorbis authors", "MIT", "https://github.com/NVorbis/NVorbis"),
            new Credit("Speech to words (Moonshine Tiny)", "Useful Sensors", "MIT", "https://huggingface.co/onnx-community/moonshine-tiny-ONNX"),
            new Credit("Speech to words program (desktop)", "ONNX Runtime, Microsoft", "MIT", "https://onnxruntime.ai"),
            new Credit("Cutting shapes into triangles (desktop)", "earcut, Mapbox", "ISC", "https://github.com/mapbox/earcut"),
        };
        public const string Ours =
            "Menu music, stings and the KPLD radio songs are synthesised by the game's own scripts. Calls, jokes and dialogue are original.";
        public static readonly string[] Legal =
        {
            "Paid Leave PD is satire. The department, its town and everyone in it are made up. It is not affiliated with, or endorsed by, any real police department or agency.",
            "Privacy: the beta counts a few anonymous numbers (games opened, shifts played, where people stop, your answers to the quick questions). No name, email, voice or anything you type is sent. Turn it off in Settings > Share anonymous numbers. Bug reports send only what you write plus the game's state.",
        };
    }
}
