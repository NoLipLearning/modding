using System;

namespace PaidLeave
{
    /// Between the mixer and the speakers. They ask for sound on a thread of their own, and that can stop: the lid of a laptop was shut, the
    /// headphones were pulled out, another speaker was picked. Then nobody moves the mixer on, and with it stand all sounds and whoever
    /// waits for a line to end. So while nobody asks, the game itself moves it on, unheard, and says when to start the speakers again.
    /// They may also come back at another speed (44100 in place of 48000 a second): what they get is stretched to fit. No Unity types.
    public sealed class Speaking
    {
        /// Silent for so long (seconds) is not just a slow moment; and so often they are started again.
        const double Silent = 0.5, Again = 2;

        readonly Mixer mixer;
        readonly object gate = new object();
        readonly float[] some = new float[256];
        int left;
        bool straight = true;
        double part = 1, silent, tried, owed;
        (float l, float r) was, next;
        volatile int asked;
        int seen;

        public Speaking(Mixer mixer) => this.mixer = mixer;
        /// How often the speakers asked; how often they had gone quiet.
        public int Asked => asked;
        public int Stood { get; private set; }

        /// The speakers want `data`, `wide` channels of it at `rate` a second. From their own thread.
        public void Ask(float[] data, int wide, double rate)
        {
            lock (gate)
            {
                asked++;
                if (rate <= 0 || rate == mixer.Rate) { mixer.Fill(data, wide); straight = true; return; }
                if (straight) (next, part, straight) = (One(), 1, false);
                var step = mixer.Rate / rate;
                for (var at = 0; at < data.Length; at += wide)
                {
                    for (; part >= 1; part--) (was, next) = (next, One());
                    var (l, r, p) = (was.l, was.r, (float)part);
                    data[at] = l + (next.l - l) * p;
                    if (wide > 1) data[at + 1] = r + (next.r - r) * p;
                    for (var c = 2; c < wide; c++) data[at + c] = 0;
                    part += step;
                }
            }
        }
        (float, float) One()
        {
            if (left == 0) { mixer.Fill(some, 2); left = some.Length; }
            var at = some.Length - left;
            left -= 2;
            return (some[at], some[at + 1]);
        }

        /// Once a picture, `dt` seconds after the one before. True: start the speakers again.
        public bool Turn(double dt)
        {
            dt = Math.Min(dt, 0.25);
            if (asked != seen)
            {
                (seen, silent, tried, owed) = (asked, 0, 0, 0);
                return false;
            }
            if ((silent += dt) < Silent) return false;
            if (silent - dt < Silent) Stood++;
            owed += dt * mixer.Rate * 2;
            lock (gate)
            {
                for (; owed >= some.Length; owed -= some.Length) mixer.Fill(some, 2);
                left = 0;
            }
            if (tried > 0 && silent < tried) return false;
            tried = silent + Again;
            return true;
        }
    }
}
