using System;
using System.Collections.Generic;
using System.Threading;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Matches recordings to mouths beside the game, so a new line never holds up a picture: what `Lips` in Stage.cs did in a script
    /// engine of its own (bridge/lips.ts), asked and answered in the same words.
    public sealed class LipJobs : IDisposable
    {
        // As quick as the game's own thread, as it always was: somebody is speaking already.
        readonly Jobs jobs = new Jobs("Lips", 1, ThreadPriority.Normal);
        readonly Queue<(int id, string track)> done = new Queue<(int, string)>();
        readonly Action<string> say;
        LipSounds sounds;

        /// `model` and `words`: the texts of lipModel.json and lipWords.json. They are read beside the game too, ahead of the first line.
        /// `say` hears what went wrong; that line's mouth then goes by how loud the voice is.
        public LipJobs(string model, string words, Action<string> say = null)
        {
            this.say = say;
            jobs.Ask<object>("lips", (me, give) => sounds = new LipSounds(model, words), null, say);
        }

        /// `job` says the `text`, and without a recording how many `seconds` it takes.
        public void Ask(int id, string job, float[] pcm, double hz) => jobs.Ask<string>("lips", (me, give) =>
        {
            // The sounds could not be read, and that was said.
            if (sounds == null) return;
            var j = (Table<object>)Json.Read(job);
            var text = (string)j["text"];
            give((pcm != null ? LipSync.Heard(pcm, hz, text, sounds) : LipSync.Mimed(text, j["seconds"] as double? ?? 1, sounds)).Text());
        }, track => done.Enqueue((id, track)), say);

        /// The next line that is ready, if there is one.
        public bool Done(out int id, out string track)
        {
            if (done.Count == 0) jobs.DeliverAll();
            var ok = done.Count > 0;
            (id, track) = ok ? done.Dequeue() : default;
            return ok;
        }

        public void Dispose() => jobs.Dispose();
    }
}
