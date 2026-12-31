using System;
using System.IO;
using Newtonsoft.Json.Linq;
using PaidLeave.Made;

namespace PaidLeave
{
    // Plays the recorded town walk in the source clock, independent of Unity DSP block size.
    public sealed class TownTrack
    {
        public const int Rate = 48000;
        public readonly int Length;
        readonly TownSounds native;
        readonly float[] reference, block;
        readonly (double x, double z, bool day, bool world)[] steps;
        // Match Town.cs chunk boundaries. The original filters round at each call.
        const int Piece = 371;
        readonly float[] chunk = new float[Piece], remainder;
        int position;

        public TownTrack(string folder, string name)
        {
            var tape = JObject.Parse(File.ReadAllText(Path.Combine(folder, "town.json")));
            var runs = (JArray)tape["runs"];
            JToken run = null;
            foreach (var item in runs)
                if ((string)item["name"] == name) { run = item; break; }
            if (run == null) throw new InvalidDataException("Unknown town run " + name);
            var zones = (JArray)run["zones"];
            var spots = new TownSounds.Zone[zones.Count];
            for (int i = 0; i < spots.Length; i++)
            {
                var z = zones[i];
                spots[i] = new TownSounds.Zone
                {
                    x = (double)z["at"]["x"], z = (double)z["at"]["z"], r = (double)z["r"],
                    day = z["day"].ToObject<string[]>(), night = z["night"].ToObject<string[]>()
                };
            }
            double[] dice = tape["dice"].ToObject<double[]>();
            int roll = 0;
            native = new TownSounds(spots, () => dice[roll++ % dice.Length], Rate);
            var walk = (JArray)run["walk"];
            steps = new (double, double, bool, bool)[walk.Count];
            for (int i = 0; i < walk.Count; i++)
            {
                var s = walk[i];
                steps[i] = ((double)s[0], (double)s[1], (int)s[2] == 1, (int)s[3] == 1);
            }
            block = new float[(int)tape["every"]];
            remainder = new float[block.Length % Piece];
            Length = checked(block.Length * steps.Length);
            var bytes = File.ReadAllBytes(Path.Combine(folder, "town_" + name + ".browser.f32"));
            if (bytes.Length != checked(Length * sizeof(float)) || !BitConverter.IsLittleEndian)
                throw new InvalidDataException("Expected matching little-endian browser PCM");
            reference = new float[Length];
            Buffer.BlockCopy(bytes, 0, reference, 0, bytes.Length);
        }

        // Always advance both sources. Switching never adds a second stream or restarts a voice.
        public void Read(float[] mono, bool useBrowser)
        {
            int written = 0;
            while (written < mono.Length && position < Length)
            {
                int offset = position % block.Length;
                if (offset == 0)
                {
                    var s = steps[position / block.Length];
                    native.Update(block.Length / (double)Rate, s.x, s.z, s.day, s.world);
                    for (int start = 0; start < block.Length; start += Piece)
                    {
                        var part = block.Length-start >= Piece ? chunk : remainder;
                        native.Fill(part);
                        Array.Copy(part, 0, block, start, part.Length);
                    }
                }
                int n = Math.Min(block.Length-offset, mono.Length-written);
                Array.Copy(useBrowser ? reference : block, useBrowser ? position : offset, mono, written, n);
                position += n;
                written += n;
            }
            Array.Clear(mono, written, mono.Length-written);
        }
    }
}
