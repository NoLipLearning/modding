using System;
using System.Globalization;
using System.Runtime.InteropServices;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Microsoft.ClearScript.V8.FastProxy;
using PaidLeave.GameSound;

namespace PaidLeave
{
    /// `hosts.audio`: the game's sounds in C# (Assets/Scripts/Audio) on the sound card that is there, for bridge/nativeSound.ts.
    /// Without it the browser game's own sound code makes them.
    public sealed class NativeSound
    {
        readonly Speakers speakers;
        public readonly Calls Calls;
        readonly bool every;
        /// A clip that is made has a mixer of its own (Tape/Clips.cs).
        public Action<int> TapeLoud { get => speakers.TapeLoud; set => speakers.TapeLoud = value; }
        public Action<int, double[], double> TapeMix { get => speakers.TapeMix; set => speakers.TapeMix = value; }
        public readonly Engine Engine;
        ScriptObject hears, space;

        /// `every`: all of the sounds. Else only the town's own noises, beside today's code for the others.
        public NativeSound(SoundCard card, bool every, Func<double> random = null)
        {
            (speakers, this.every) = (new Speakers(card), every);
            Engine = speakers.Sounds(random);
            Calls = new Calls(Engine, speakers, Hears, (x, z) => space == null ? 0 : Convert.ToInt32(space.Invoke(false, x, z)));
            Quick = new V8FastHostFunction("sounds", 4, (bool made, in V8FastArgs a, in V8FastResult r) =>
            {
                var filled = a.GetInt32(0);
                Copy(filled);
                r.Set(Calls.Quick(a.GetBoolean(1), a.GetDouble(2), a.GetDouble(3), scratch, filled));
            });
        }

        // ---- What the game asks ----
        public bool All() => every;
        /// The script's own list of numbers, the same one until it grows out of it.
        public void Room(ITypedArray<double> list) => (numbers, scratch) = (list, new double[(int)list.Length]);
        ITypedArray<double> numbers;
        double[] scratch;
        void Copy(int filled)
        {
            // Past the end of the list would be somebody else's memory.
            if (filled < 0 || filled > scratch.Length) throw new ArgumentOutOfRangeException(nameof(filled));
            if (filled > 0) numbers.InvokeWithDirectAccess(at => Marshal.Copy(at, scratch, 0, filled));
        }
        /// A picture of only numbers, the short way in (QuickCalls.cs): (how many, first, ms, game), and the sound's clock back.
        public readonly V8FastHostFunction Quick;
        public string Told() => Calls.Told();
        public string Do(bool first, double ms, double game, int filled, string list, bool over)
        {
            Copy(filled);
            return Calls.Do(first, ms, game, scratch, filled, list, over);
        }
        public void Say(int id, ITypedArray<float> pcm) => Calls.Say(id, pcm.ToArray());
        /// Walls and doors are still the browser game's: these two answer for them.
        public void World(ScriptObject hears, ScriptObject space) => (this.hears, this.space) = (hears, space);
        double[] Hears(V3 ear, V3 at)
        {
            if (hears == null) return new[] { 1, 0, at.x, at.y, at.z };
            var said = (string)hears.Invoke(false, ear.x, ear.y, ear.z, at.x, at.y, at.z);
            return Array.ConvertAll(said.Split(','), n => double.Parse(n, CultureInfo.InvariantCulture));
        }
    }
}
