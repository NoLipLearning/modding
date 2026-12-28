using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text;
using Microsoft.ML.OnnxRuntime;

namespace PaidLeave
{
    /// Speech to words on this computer, with the model the browser game uses (mic/listenWorker.ts): Moonshine Tiny, English, MIT.
    /// build/listen.mjs gets its files. Knows nothing about Unity.
    public sealed class Moonshine : IDisposable
    {
        const int Heads = 8, Head = 36, Start = 1, End = 2, Hz = 16000;
        readonly InferenceSession hears, speaks;
        readonly string[] words;
        readonly string[] pasts;

        /// `folder`: with encoder.onnx, decoder.onnx and words.txt.
        public Moonshine(string folder)
        {
            // Two threads: a phrase is done in a tenth of a second, and the game goes on beside it.
            using var how = new SessionOptions { IntraOpNumThreads = 2, InterOpNumThreads = 1, LogSeverityLevel = OrtLoggingLevel.ORT_LOGGING_LEVEL_ERROR };
            hears = new InferenceSession(Path.Combine(folder, "encoder.onnx"), how);
            speaks = new InferenceSession(Path.Combine(folder, "decoder.onnx"), how);
            words = File.ReadAllText(Path.Combine(folder, "words.txt")).Split('\n');
            pasts = speaks.InputMetadata.Keys.Where(k => k.StartsWith("past_key_values")).ToArray();
        }

        /// What is said in this: one channel, 16,000 samples a second.
        public string Hear(float[] pcm)
        {
            using var no = new RunOptions();
            using var sound = OrtValue.CreateTensorValueFromMemory(pcm, new long[] { 1, pcm.Length });
            using var heard = hears.Run(no, new[] { hears.InputMetadata.Keys.First() }, new[] { sound }, hears.OutputMetadata.Keys.ToArray());
            var said = new List<int>();
            // What it remembers of its own words, and of the sound (that stays the same after the first word).
            var past = pasts.ToDictionary(k => k, _ => OrtValue.CreateTensorValueFromMemory(Array.Empty<float>(), new long[] { 1, Heads, 0, Head }));
            var outs = speaks.OutputMetadata.Keys.ToArray();
            try
            {
                // Six pieces of a word in a second at most, or a small model starts to repeat itself. The browser's library counts whole
                // seconds only, so it cuts "which way" down to "which"; a short order needs its last word, hence a few more.
                var most = (int)Math.Ceiling(pcm.Length * 6.0 / Hz) + 4;
                for (long word = Start; said.Count < most;)
                {
                    using var last = OrtValue.CreateTensorValueFromMemory(new[] { word }, new long[] { 1, 1 });
                    using var again = OrtValue.CreateTensorValueFromMemory(new[] { said.Count > 0 }, new long[] { 1 });
                    var names = speaks.InputMetadata.Keys.ToArray();
                    var given = names.Select(n => n switch
                    {
                        "input_ids" => last, "encoder_hidden_states" => heard[0], "use_cache_branch" => again, _ => past[n],
                    }).ToArray();
                    var got = speaks.Run(no, names, given, outs);
                    word = Best(got[Array.IndexOf(outs, "logits")]);
                    for (var i = 0; i < outs.Length; i++)
                    {
                        var name = outs[i].Replace("present", "past_key_values");
                        if (!past.ContainsKey(name) || (said.Count > 0 && name.Contains(".encoder."))) got[i].Dispose();
                        else
                        {
                            past[name].Dispose();
                            past[name] = got[i];
                        }
                    }
                    if (word == End) break;
                    said.Add((int)word);
                }
            }
            finally
            {
                foreach (var p in past.Values) p.Dispose();
            }
            return Say(said);
        }

        static long Best(OrtValue logits)
        {
            var all = logits.GetTensorDataAsSpan<float>();
            var best = 0;
            for (var i = 1; i < all.Length; i++) if (all[i] > all[best]) best = i;
            return best;
        }

        string Say(List<int> said)
        {
            var bytes = new List<byte>();
            foreach (var id in said)
            {
                // The rest are signs that nobody says.
                if (id <= End || id >= words.Length) continue;
                var w = words[id];
                if (w.Length == 6 && w.StartsWith("<0x")) bytes.Add(Convert.ToByte(w.Substring(3, 2), 16));
                else bytes.AddRange(Encoding.UTF8.GetBytes(w.Replace('\u2581', ' ')));
            }
            return Encoding.UTF8.GetString(bytes.ToArray()).Trim();
        }

        public void Dispose()
        {
            hears.Dispose();
            speaks.Dispose();
        }
    }
}
