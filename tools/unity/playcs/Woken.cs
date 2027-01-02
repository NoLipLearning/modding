using System;
using System.Linq;
using PaidLeave;
using PaidLeave.Core;

static partial class Sweep
{
    /// "game lagging really bad after closing screen and opening it" (Eric, Jan 2, report 712): what a sleep does to the game is noticed and put right.
    static void Woken(Kit k)
    {
        // ---- The speakers ----
        // A tone of 440, straight to the speakers.
        var mixer = new Mixer(48000, new Shelf(48000, _ => throw new NotSupportedException()));
        mixer.Post(new double[] { 1, 9, 4, 2, 9, 0, 7, 9, 0, 0, -1 });
        var wrong = "";
        mixer.Log = s => wrong = s;
        var speaking = new Speaking(mixer);
        (double tone, double time, float jump) Play(double rate)
        {
            var (from, all) = (mixer.Time, new System.Collections.Generic.List<float>());
            for (var n = 0; n < rate; n += 512)
            {
                var some = new float[1024];
                speaking.Ask(some, 2, rate);
                all.AddRange(some.Where((_, i) => i % 2 == 0));
            }
            var up = Enumerable.Range(1, all.Count - 1).Count(i => all[i - 1] < 0 && all[i] >= 0);
            return (up * rate / all.Count, (mixer.Time - from) * rate / all.Count, Enumerable.Range(1, all.Count - 1).Max(i => Math.Abs(all[i] - all[i - 1])));
        }
        Play(48000);
        foreach (var rate in new[] { 48000.0, 44100, 96000, 16000 })
        {
            var (tone, time, jump) = Play(rate);
            k.Want(wrong == "" && Math.Abs(tone - 440) < 3 && Math.Abs(time - 1) < 0.02 && jump < 0.3, $"speakers at {rate} a second: a tone of 440 is {tone:0}, a second lasts {time:0.00} s, no crackle ({jump:0.00}){wrong}");
        }
        var starts = 0;
        for (var i = 0; i < 60; i++) { speaking.Ask(new float[1024], 2, 48000); if (speaking.Turn(1 / 60.0)) starts++; }
        k.Want(starts == 0 && speaking.Stood == 0, "speakers that ask are left alone");
        var was = mixer.Time;
        for (var i = 0; i < 600; i++) if (speaking.Turn(1 / 60.0)) starts++;
        k.Want(starts is >= 4 and <= 6 && speaking.Stood == 1, $"speakers that went quiet for 10 s are started again every 2 s ({starts} times)");
        k.Want(mixer.Time - was is > 9 and < 10.1, $"   and the sound goes on meanwhile, so nobody waits for a line for ever ({mixer.Time - was:0.0} s)");

        // ---- The sleep itself ----
        var slept = new Slept();
        var (wall, ran) = (new DateTime(2027, 1, 2, 17, 0, 0), TimeSpan.Zero);
        bool Next(double gone, double counted) => slept.Look(wall = wall.AddSeconds(gone), ran += TimeSpan.FromSeconds(counted));
        var woke = Enumerable.Range(0, 100).Any(_ => Next(0.016, 0.016)) || Next(6, 6) || Next(0.016, 0.016);
        k.Want(!woke && slept.Last == null, "slow pictures and a long load are no sleep");
        k.Want(Next(600, 0.02) && Math.Abs(slept.Last.Value.slept - 600) < 1 && !Next(0.016, 0.016), "a Mac that slept ten minutes is noticed, once");
        k.Want(Next(600, 600) && !Next(0.016, 0.016), "and a PC, whose count goes on");

        // ---- Auto graphics ----
        string Slow(bool tell)
        {
            var g = new PerfGovernor("high");
            for (var i = 0; i < 300; i++) g.Frame(8);
            if (tell) g.Woke();
            for (var i = 0; i < 90; i++) g.Frame(60);
            for (var i = 0; i < 600; i++) g.Frame(8);
            return g.Quality;
        }
        k.Want(Slow(true) == "high" && Slow(false) != "high", $"five slow seconds right after waking don't turn the graphics down ({Slow(true)}; without being told: {Slow(false)})");
        var heavy = new PerfGovernor("high");
        heavy.Woke();
        for (var i = 0; i < 600; i++) heavy.Frame(60);
        k.Want(heavy.Quality != "high", "a computer that stays slow still gets lighter ones");
        var spent = new Spent();
        for (var i = 0; i < 300; i++) spent.Picture(100, 3);
        k.Want(spent.Say == "100.0 ms, 3.0 of it our own work", "a report can say what a picture costs: " + spent.Say);
    }
}
