using System;
using System.Collections.Generic;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// Has the recordings of the lines that are likely to come next read in ahead, so nobody answers late
    /// (`createVoiceWarmer` in client/src/audio/predict.ts). It only reads the rules, and needs them on this computer.
    /// Once a picture: `Update`. For the game's own sounds:
    ///   new NextLines((text, voice, slot, take) => sounds.Clips.Soon(text, voice, slot, new GameSound.Delivery { take = take }))
    public sealed class NextLines
    {
        /// Starts reading in one line: its text, whose voice, whose mouth (null: the officer) and which recording of it (null: the first).
        public delegate void Fetch(string text, string voice, string slot, int? take);

        /// Further from the driver than this nobody is about to talk to him (metres).
        const double Near = 14;
        /// Seconds of the call between two looks.
        const double Every = 0.22;

        readonly Fetch fetch;
        World last;
        double next;
        int count = -1;

        public NextLines(Fetch fetch) => this.fetch = fetch;

        void Soon(string text, string voice, string slot = null, double? take = null)
        {
            if (!string.IsNullOrEmpty(text)) fetch(text, voice, slot, (int?)take);
        }

        /// What is waiting to be said goes first, then what a script says next, then the likely answers.
        public void Update(World w)
        {
            var waiting = w.floor.waiting;
            if (w == last && w.t < next && next - w.t < 0.6 && count == waiting.Count) return;
            count = waiting.Count;
            last = w;
            next = w.t + Every;
            var id = w.incident.id;
            var who = w.driver.personality?.id;
            for (var i = 0; i < waiting.Count && i < 4; i++) Event(waiting[i].e, false);
            // A scripted scene (the Real Calls) knows what it says next, nearest first.
            foreach (var e in SceneRules.SceneAhead(w)) Event(e, true);

            double dx = w.officer.pos.x - w.driver.pos.x, dz = w.officer.pos.z - w.driver.pos.z;
            if (w.opts.patrol == true || w.mission.ended || Math.Sqrt(dx * dx + dz * dz) > Near) return;
            var slot = SharedVoiceCast.SuspectSlot(id, 0, who);
            var t = DialogueCheckin.TopicFor(w);
            if (t != null)
            {
                foreach (var k in Theirs) Soon(t[k], "driver", slot);
                foreach (var k in Ours) Soon(t[k], "officer");
            }
            foreach (var a in DialogueUnasked.BackAnswers(w)) Soon(a.reply, "driver", slot);
            foreach (var action in Menu.QuickLines(w)) Soon(Menu.LineText(w, action), "officer");

            void Event(SimEvent e, bool how) =>
                Soon(e.text, DialogueFloor.VoiceOf(e), SharedVoiceCast.SpeakerSlot(id, e, who), how ? e.take : null);
        }
        static readonly string[] Theirs = { "open", "detail", "listen", "close", "help", "heard" };
        static readonly string[] Ours = { "question", "afterDetail", "afterListen" };
    }
}
