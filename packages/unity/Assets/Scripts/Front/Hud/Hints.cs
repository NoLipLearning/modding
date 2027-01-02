using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// What the key hints look at (packages/unity/bridge/front/hints.ts).
    public sealed class HintsFacts
    {
        /// Another number for every call.
        public int World;
        public double T;
        /// How often the player has done a thing on this call so far, by the hint it makes needless.
        public Dictionary<string, int> Done;
        public bool Alive, Ended, Patrol;
        /// What the clock says at the start ("02:14:07"), or null.
        public string Clock;
        public bool Crouch, Light, Strip;
        public double Pace, Ammo, Mags, Taser, TaserSpares, ReloadUntil;
        public int Weapon;
        /// Where he sits, or null: on foot.
        public int? Seat;
        public double Speed;
        public bool Lights;
        /// His car needs the workshop; there is a workshop, and it is at work.
        public bool Broken, Fleet, FleetBusy, CanRepair, CanAmmo, LowAmmo;
        /// How far a pursuit is, or null; a spike strip lies somewhere.
        public string Pursuit;
        public bool Strips;
        /// The one he deals with, and how far away he is.
        public string State;
        public double Hp, Near;
        /// He just shot; he was patted down; something was written in the notebook.
        public bool Shot, Searched, Noted, CanClear;
        /// A scene plays, and there is nothing to choose yet.
        public bool Watching;
        /// A bystander would hear it; somebody is in sight.
        public bool Bystander, InView;

        public static HintsFacts Read(Json f) => new HintsFacts
        {
            World = (int)f["world"].Number, T = f["t"].Number, Done = f["done"].Names.ToDictionary(n => n, n => (int)f["done"][n].Number),
            Alive = f["alive"].IsTrue, Ended = f["ended"].IsTrue, Patrol = f["patrol"].IsTrue, Clock = f["clock"]?.Text,
            Crouch = f["crouch"].IsTrue, Light = f["light"].IsTrue, Pace = f["pace"].Number, Weapon = (int)f["weapon"].Number, Ammo = f["ammo"].Number,
            Mags = f["mags"].Number, Taser = f["taser"].Number, TaserSpares = f["taserSpares"].Number, ReloadUntil = f["reloadUntil"].Number, Strip = f["strip"].IsTrue,
            Seat = f["seat"] is { } s ? (int)s.Number : (int?)null, Speed = f["speed"]?.Number ?? 0, Lights = f["lights"]?.IsTrue ?? false,
            Broken = f["broken"].IsTrue, Fleet = f["fleet"].IsTrue, FleetBusy = f["fleetBusy"].IsTrue, CanRepair = f["canRepair"].IsTrue, CanAmmo = f["canAmmo"].IsTrue,
            LowAmmo = f["lowAmmo"].IsTrue, Pursuit = f["pursuit"]?.Text, Strips = f["strips"].IsTrue, State = f["state"].Text, Hp = f["hp"].Number, Near = f["near"].Number,
            Shot = f["shot"].IsTrue, Searched = f["searched"].IsTrue, Noted = f["noted"].IsTrue, CanClear = f["canClear"].IsTrue, Watching = f["watching"].IsTrue,
            Bystander = f["bystander"].IsTrue, InView = f["inView"].IsTrue,
        };
    }

    /// Where the hints read and write what the player has learned already.
    public interface IHintStore
    {
        bool Enabled { get; }
        int Uses(string id);
        void Use(string id);
    }
    /// A key and what it does.
    public sealed class Hint
    {
        public string Id, Key, Text;
    }

    /// Key hints (packages/client/src/hud/hints.ts). Each shows only while it matters, and for a few seconds of each call, with the
    /// player's own key, and goes away for good once the thing has been done `HintUses` times.
    public sealed class Hints
    {
        public const int HintUses = 3;
        /// What it is about must hold this long before the hint shows, so nothing flickers.
        const double SettleS = 0.8;
        /// One hint shows at most this long on one call.
        const double ShowS = 12;

        /// Each hint, what it says, and the action whose key it shows.
        static readonly (string id, string text, string action)[] All =
        {
            ("ammo", "Hold: Radio for more ammo", "talk"),
            ("repair", "Hold: Radio to get your car fixed", "talk"),
            ("talk", "Talk", "talk"),
            ("light", "Flashlight", "light"),
            ("reload", "Reload", "reload"),
            ("notes", "Notebook", "notes"),
            ("lights", "Lights (hold: siren)", "light"),
            ("crouch", "Get down", "crouch"),
            ("sprint", "Sprint after them", "sprint"),
            ("search", "Hold: Pat down", "talk"),
            ("codeFour", "Code 4, call done", "codeFour"),
            ("trunk", "Spike strip: back of your car", "use"),
        };

        /// Dark is between 7pm and 6am on the call's clock.
        public static bool IsDark(HintsFacts w)
        {
            var h = Js.Num((w.Clock ?? "02:14:07").Split(':')[0]);
            return h >= 19 || h < 6;
        }
        /// Which hints would do right now, most useful first.
        public static List<string> HintsNow(HintsFacts w, bool notesOpen)
        {
            var all = new List<string>();
            if (!w.Alive || w.Ended) return all;
            // On patrol: the lights, while driving with them off. (Getting in and out is on the use bar.)
            if (w.Patrol)
            {
                if (w.Broken && !w.FleetBusy && w.CanRepair) all.Add("repair");
                // A pursuit asked for a spike strip and none is out yet: they are in the trunk.
                else if (w.Seat == null && (w.Pursuit == "coming" || w.Pursuit == "chase") && !w.Strip && !w.Strips) all.Add("trunk");
                else if (w.Seat == 0 && w.Speed > 4 && !w.Lights) all.Add("lights");
                return all;
            }
            // Being shot at: get low.
            if (w.Shot && !w.Crouch) all.Add("crouch");
            if (w.State == "flee" && w.Near > 4) all.Add("sprint");
            if (w.LowAmmo && !w.Fleet && w.CanAmmo) all.Add("ammo");
            var emptyGun = w.Weapon == 1 && w.Ammo == 0 && w.Mags > 0;
            var emptyTaser = w.Weapon == 2 && w.Taser == 0 && w.TaserSpares > 0;
            if ((emptyGun || emptyTaser) && w.T >= w.ReloadUntil) all.Add("reload");
            // Cuffed is not checked: pat him down, then call Code 4.
            var cuffed = w.State == "cuffed";
            if (cuffed && !w.Searched && w.Near < 3 && !w.Watching) all.Add("search");
            if (!w.Light && IsDark(w) && w.T > 3) all.Add("light");
            // Nobody chats with the dead, unless somebody else is standing there.
            if ((w.Hp > 0 || w.Bystander) && w.InView && w.Near < 12 && !w.Watching) all.Add("talk");
            // Not "Code 4" and not the notebook: both stand on the screen already, with their keys, whenever they are of use.
            return all;
        }

        readonly IHintStore store;
        readonly Dictionary<string, double> holding = new Dictionary<string, double>(), shown = new Dictionary<string, double>();
        Dictionary<string, int> done;
        int? world;
        bool wasLight = true, wasNotes, wasCrouch, wasLights;
        public Hints(IHintStore store) => this.store = store;
        /// Once he knows it, it isn't counted on: the whole save was written anew in every single picture while the player ran.
        void Used(string id) { if (store.Uses(id) < HintUses) store.Use(id); }

        /// Once a picture; `dt` in real seconds. `notesOpen`: the notebook; `busy`: something else owns the screen (a wheel, the pause,
        /// the ride-along, a dark camera). The hint to draw, or null.
        public Hint Update(HintsFacts w, double dt, IReadOnlyDictionary<string, string> keys, bool notesOpen, bool busy)
        {
            if (w.World != world)
            {
                (world, done, wasLight, wasNotes) = (w.World, w.Done, w.Light, false);
                holding.Clear();
                shown.Clear();
            }
            // Counts what the player does, even with hints off, so they go away by themselves.
            foreach (var (id, n) in w.Done)
                for (var i = done[id]; i < n; i++) Used(id);
            done = w.Done;
            if (w.Light && !wasLight) Used("light");
            wasLight = w.Light;
            if (notesOpen && !wasNotes) Used("notes");
            wasNotes = notesOpen;
            if (w.Crouch && !wasCrouch) Used("crouch");
            wasCrouch = w.Crouch;
            if (w.Lights && !wasLights) Used("lights");
            wasLights = w.Lights;
            if (w.Pace > 5) Used("sprint");

            if (!store.Enabled || busy)
            {
                holding.Clear();
                return null;
            }
            double Of(Dictionary<string, double> d, string id) => d.TryGetValue(id, out var s) ? s : 0;
            var now = HintsNow(w, notesOpen);
            foreach (var (id, _, _) in All)
                if (now.Contains(id)) holding[id] = Of(holding, id) + dt;
                else holding.Remove(id);
            var pick = now.Find(id => store.Uses(id) < HintUses && Of(holding, id) >= SettleS && Of(shown, id) < ShowS);
            if (pick == null) return null;
            shown[pick] = Of(shown, pick) + dt;
            var of = Array.Find(All, h => h.id == pick);
            return new Hint { Id = pick, Key = Keys.Label(keys[of.action]), Text = of.text };
        }

        /// A key and a word on the plate every key prompt has, low on the screen: under the crosshair it lay across the mouth of
        /// whoever you were talking to.
        public static void DrawHint(Pen pen, Hint h, double y = Draw.H - 156) =>
            Prompt.DrawPrompt(pen, new[] { new PromptItem(h.Key, h.Text) }, Draw.W / 2, y, 17);
    }
}
