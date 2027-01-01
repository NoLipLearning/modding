using System;
using System.Collections.Generic;
using PaidLeave.GameSound;

namespace PaidLeave
{
    /// The sound card that is there, for the sounds in C# (Assets/Scripts/Audio).
    public sealed class Speakers : ISoundCard
    {
        readonly SoundCard card;
        /// A clip that is made has a mixer of its own (Tape/Clips.cs).
        public Action<int> TapeLoud = id => { };
        public Action<int, double[], double> TapeMix = (id, orders, until) => { };
        public Speakers(SoundCard card) => this.card = card;
        /// The sounds on it. Their numbers start where the script's never get to.
        public Engine Sounds(Func<double> random = null) =>
            new Engine(this, random ?? new Random().NextDouble, new GameSound.Desk.Numbers(SoundCard.Native, SoundCard.Native));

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
