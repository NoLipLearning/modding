using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.GameSound
{
    /// One picture of the sounds: `Begin` before the game moves, `End` once everything of it has been asked for. And the clips that
    /// are being made, which have a mixer of their own.
    public sealed class Turns
    {
        readonly Engine all;
        readonly ISoundCard card;
        readonly Dictionary<int, Reel> reels = new Dictionary<int, Reel>();
        readonly List<(int id, int length, int channels)> come = new List<(int, int, int)>();
        /// The town's noises while all the other sounds are still today's (`Calls`).
        internal Desk Alone;

        public Turns(Engine all, ISoundCard card) => (this.all, this.card) = (all, card);

        /// The sound comes on, from the first click or key. Asked again it does nothing.
        public void Wake() => all.Sfx.Begin(card.Now);

        /// A new picture, `ms` on its own clock.
        public void Begin(double ms)
        {
            all.Tick(ms);
            var now = card.Now;
            if (all.Sfx.Desk != null) all.Sfx.Desk.Now = now;
            if (Alone != null) Alone.Now = now;
            come.AddRange(card.Arrived());
            foreach (var id in card.Ended())
                if (all.Sfx.Desk?.Ended(id) != true && Alone?.Ended(id) != true)
                    foreach (var r in reels.Values) if (r.Ended(id)) break;
        }
        /// That was all of the picture: the mixer gets it.
        public void End()
        {
            if (all.Sfx.Desk?.Take() is { } orders) card.Post(orders);
            if (Alone?.Take() is { } more) card.Post(more);
            // A recording that is in, and what somebody waited for, is for the next picture, as it is in a browser.
            foreach (var (id, length, channels) in come) all.Arrived(id, length, channels);
            come.Clear();
            all.Settle();
        }

        /// The sound of the clip with this number, `seconds` long; null while the game has no sound.
        public Reel Tape(int id, double seconds)
        {
            var r = Reel.Open(all, card, id, seconds);
            if (r == null) return null;
            foreach (var old in reels.Where(x => x.Value.Over).Select(x => x.Key).ToList()) reels.Remove(old);
            return reels[id] = r;
        }
        internal Reel Film(int id) => reels.TryGetValue(id, out var r) ? r : null;
    }
}
