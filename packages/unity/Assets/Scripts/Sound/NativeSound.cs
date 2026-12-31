using System;
using System.Collections.Generic;
using System.Globalization;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using PaidLeave.GameSound;

namespace PaidLeave
{
    /// `hosts.audio`: the game's sounds in C# (Assets/Scripts/Audio) on the sound card that is there, for bridge/nativeSound.ts.
    /// Without it the browser game's own sound code makes them.
    public sealed class NativeSound : ISoundCard
    {
        readonly SoundCard card;
        public readonly Calls Calls;
        readonly bool every;
        /// A clip that is made has a mixer of its own (Tape/Clips.cs).
        public Action<int> TapeLoud = id => { };
        public Action<int, double[], double> TapeMix = (id, orders, until) => { };
        public readonly Engine Engine;
        ScriptObject hears, space;

        /// `every`: all of the sounds. Else only the town's own noises, beside today's code for the others.
        public NativeSound(SoundCard card, bool every, Func<double> random = null)
        {
            (this.card, this.every) = (card, every);
            Engine = new Engine(this, random ?? new Random().NextDouble, new GameSound.Desk.Numbers(SoundCard.Native, SoundCard.Native));
            Calls = new Calls(Engine, this, Hears, (x, z) => space == null ? 0 : Convert.ToInt32(space.Invoke(false, x, z)));
        }

        // ---- What the game asks ----
        public bool All() => every;
        public string Do(bool first, double ms, double game, string list, bool over) => Calls.Do(first, ms, game, list, over);
        public void Say(int id, ITypedArray<float> pcm) => Calls.Say(id, pcm.ToArray());
        /// Walls and doors are still the browser game's: these two answer for them.
        public void World(ScriptObject hears, ScriptObject space) => (this.hears, this.space) = (hears, space);
        double[] Hears(V3 ear, V3 at)
        {
            if (hears == null) return new[] { 1, 0, at.x, at.y, at.z };
            var said = (string)hears.Invoke(false, ear.x, ear.y, ear.z, at.x, at.y, at.z);
            return Array.ConvertAll(said.Split(','), n => double.Parse(n, CultureInfo.InvariantCulture));
        }

        // ---- What the sounds ask ----
        double ISoundHost.Rate => card.Rate();
        double ISoundHost.Late => card.Late();
        double ISoundCard.Now => card.Now();
        void ISoundHost.Made(int id, int channel, int whole, double rate, float[] pcm) => card.Shelf.Made(id, channel, whole, rate, pcm);
        string ISoundHost.Text(string path) => card.Text(path);
        void ISoundHost.Load(int id, string path) => card.Load(id, path);
        float[] ISoundHost.Pcm(int id, int channel) => card.Shelf.Pcm(id, channel);
        void ISoundCard.Post(double[] orders) => card.Post(orders);
        void ISoundCard.TapeOn(int reel) => TapeLoud(reel);
        void ISoundCard.TapePost(int reel, double[] orders, double until) => TapeMix(reel, orders, until);
        IEnumerable<(int id, int length, int channels)> ISoundCard.Arrived() => card.NativeArrived();
        IEnumerable<int> ISoundCard.Ended() => card.NativeEnded();
    }
}
