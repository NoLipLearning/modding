using System;

namespace PaidLeave.GameSound
{
    /// The sound of a clip that is being made. A clip is drawn picture by picture, slower or faster than it plays, so its sound
    /// can't be recorded off the speakers: it has a mixer of its own, whose clock stands still at the picture being drawn.
    /// Today's game: audio/clipTape.ts.
    public sealed class Reel
    {
        const double Rate = 48000;
        readonly Engine all;
        readonly ISoundCard card;
        readonly Sfx.Tape tape;
        readonly double seconds;
        double at;

        /// Which film it is for, by the number the films have.
        public readonly int Id;
        public bool Over { get; private set; }

        Reel(Engine all, ISoundCard card, Sfx.Tape tape, int id, double seconds) => (this.all, this.card, this.tape, Id, this.seconds) = (all, card, tape, id, seconds);
        /// Null while the game has no sound.
        internal static Reel Open(Engine all, ISoundCard card, int id, double seconds)
        {
            var tape = all.Sfx.NewTape();
            if (tape == null) return null;
            card.TapeOn(id);
            return new Reel(all, card, tape, id, seconds);
        }

        /// Everything `play` makes sound with is on the clip, at the moment it stands at.
        public void Run(Action play) => tape.Run(play);
        /// Runs the clock on to `t` seconds of the clip.
        public void To(double t)
        {
            // It moves in blocks of 128 samples: less than two of those is no step at all.
            if (Over || t - at < 256 / Rate || t >= seconds) return;
            at = t;
            var step = 128 / card.Rate;
            On(Math.Ceiling(t / step - 1e-6) * step);
        }
        /// The footage starts, crickets and all, or is over; what still rings may ring out under the card.
        public void Footage(bool on) => tape.Run(() => all.Sfx.SetScene(on ? Scene.World : Scene.Quiet));
        /// Runs on to the end of the clip.
        public void End()
        {
            if (Over) return;
            Over = true;
            On(Math.Ceiling(seconds * Rate) / Rate);
        }
        void On(double until)
        {
            card.TapePost(Id, tape.Desk.Take() ?? new double[0], until);
            tape.Desk.Now = until;
        }
        internal bool Ended(int id) => tape.Desk.Ended(id);
    }
}
