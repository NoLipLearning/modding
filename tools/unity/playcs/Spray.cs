// Pepper spray on every kind of person, and on several at once ("make the pepper spray better").
// dotnet run -c Release -- spray
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;

static partial class Program
{
    /// Everybody in the stream shows it: they cough for a while, lying down or cuffed too.
    static int Sprays(PaidLeave.Replay.CallBook book, string only)
    {
        Mayhem.On = Smash.On = Scuffle.On = true;
        var bad = 0;
        void Say(bool ok, string line) { if (!ok) bad++; Console.WriteLine((ok ? "ok  " : "BAD ") + line); }
        foreach (var (name, make) in Everybody(book))
        {
            if (only != null && !name.Contains(only)) continue;
            int tried = 0, felt = 0, fell = 0;
            var says = new SortedDictionary<string, int>();
            for (var seed = 1; seed <= 6; seed++)
            {
                var c = make(seed);
                if (c == null || !Stand(c, 2.2)) continue;
                var (w, o) = (c.w, c.w.officers[0]);
                c.high = Math.Max(c.high, 1.1);
                o.pepper = 5;
                for (var n = 0; n < 20 + seed * 7; n++) { Stand(c, 2.2); Tick(w, Aimed(c, false, 3)); }
                var (from, was) = (w.events.Count, c.state());
                Tick(w, Aimed(c, true, 3));
                if (w.events.Skip(from).FirstOrDefault(e => e.type == "spray") is not { hit: true }) continue;
                tried++;
                // Yelp and coughs are heard at once; his words wait for whoever is talking.
                var down = false;
                for (var n = 0; n < 240; n++) { Tick(w, Aimed(c, false, 3)); down |= c.state() is var s && (s.StartsWith("down") || s.Contains("limp") || s.StartsWith("prone")); if (w.t > 400) break; }
                if (Environment.GetEnvironmentVariable("TELL") != null) foreach (var e in w.events.Skip(from)) Console.WriteLine($"   {seed} {e.t:0.00} {e.type} {e.who} {e.id} {e.text}");
                var words = w.events.Skip(from).Count(e => e.type == "cough" && (e.who as string)?.Replace("officer1", "officer:1") == c.id) >= 3;
                if (words) felt++;
                if (down) fell++;
                var say = $"{was}>{c.state()}";
                says[say] = says.GetValueOrDefault(say) + 1;
            }
            Say(tried > 0 && felt == tried, $"{name,-20} {felt}/{tried} feel it, {fell} end up on the ground   {string.Join("; ", says.Select(x => $"{x.Key} x{x.Value}"))}");
        }
        if (only != null) return bad;
        // Three in a row: one burst, and all three have it.
        int all = 0, tries = 0, heaps = 0, twice = 0, floored = 0;
        for (var seed = 1; seed <= 8; seed++)
        {
            var call = book.Incident("drunk-disorderly");
            var w = WorldRules.CreateWorld(book.Level(call.level), call, new WorldOpts { seed = seed, driverMode = "fight", twists = "none", handsOn = true, time = "day" });
            Steps(w, 0.5);
            var (o, d) = (w.officers[0], w.driver);
            var near = w.civilians.Where(c => c.state is not ("gone" or "down")).Take(2).ToList();
            if (near.Count < 2) continue;
            var at = new Vec3(o.pos);
            Target t = new() { w = w, id = "driver", at = () => d.pos, state = () => d.state, high = 1.1 };
            void Row()
            {
                (d.pos.x, d.pos.z) = (at.x, at.z);
                for (var i = 0; i < 2; i++) (near[i].pos.x, near[i].pos.z, near[i].path) = (at.x + (i == 0 ? 0.6 : -0.6), at.z, new List<Vec3>());
                (o.pos.x, o.pos.z) = (at.x, at.z + 2.4);
            }
            o.pepper = 5;
            for (var n = 0; n < 15; n++) { Row(); Tick(w, Aimed(t, false, 3)); }
            Row();
            var from = w.events.Count;
            Tick(w, Aimed(t, true, 3));
            tries++;
            var hurt = near.Count(c => w.events.Skip(from).Any(e => e.type == "civilianHit" && e.id == c.id));
            if (hurt == 2 && d.fight?.sprays > 0) all++;
            else Console.WriteLine($"     seed {seed}: {hurt} of 2 by him, he {d.state} {d.fight?.sprays}");
            var fell = new HashSet<string>();
            for (var n = 0; n < 240; n++) { Tick(w, Aimed(t, false, 3)); foreach (var c in near) if (c.state == "down") fell.Add(c.id); if (d.ragdoll != null || d.state == "prone") fell.Add("driver"); }
            heaps += fell.Count;
            // Still up and still blind: a second burst puts him down.
            if (d.fight?.blind == null || d.ragdoll != null || d.state is not ("standing" or "flee")) continue;
            (o.pos.x, o.pos.z) = (d.pos.x, d.pos.z + 2);
            for (var n = 0; n < 12; n++) { (o.pos.x, o.pos.z) = (d.pos.x, d.pos.z + 2); Tick(w, Aimed(t, false, 3)); }
            if (d.fight?.blind == null || d.ragdoll != null) continue;
            (o.pos.x, o.pos.z) = (d.pos.x, d.pos.z + 2);
            var sofar = w.events.Count;
            Tick(w, Aimed(t, true, 3));
            if (!w.events.Skip(sofar).Any(e => e.type == "spray" && e.id == "driver")) continue;
            twice++;
            for (var n = 0; n < 6; n++) Tick(w, Aimed(t, false, 3));
            if (d.ragdoll != null || d.state == "prone") floored++;
        }
        Say(twice > 0 && floored == twice, $"a second burst      {floored}/{twice} of those still up and blind go down");
        Say(tries > 0 && all == tries, $"three in the stream  {all}/{tries} times all three have it; {heaps} of {tries * 3} go down");
        return bad;
    }
}
