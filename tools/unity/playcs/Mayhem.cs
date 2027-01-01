// The wilder falls and crashes (Rules/Sim/Mayhem.cs): the scenes of Core/Staged.cs with the switch off and on, with the real town and people.
// dotnet run -c Release -- chaos [skittles|sidewalk|chairs]
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave.Core;
using PaidLeave.GameSound;
using PaidLeave.People;
using PaidLeave.Sim;
using F = PaidLeave.Front;

static partial class Program
{
    /// Unity's physics without the physics: everything stays where it was put. Who and what it is asked about is written down.
    sealed class Stiff : ILimpPhysics
    {
        public readonly List<float[]> things = new();
        public readonly HashSet<int> thrown = new();
        public readonly Dictionary<int, float[]> at = new();
        public int woken, cars, heavy;
        public void Room(float[] boxes, double ground) => things.Clear();
        public void Thing(int id, float[] about, bool stays) { things.Add(about); if (about[7] > 2) heavy++; }
        public void Again() { }
        public void Fall(int who, float[] now, float[] was, double dt, int part, double x, double z) => at[who] = now;
        public void Throw(int who, float[] now, float[] was, double dt) { at[who] = now; thrown.Add(who); }
        public void Shape(int id, float[] line, double low, double high) => cars++;
        public void Wake(double x, double z) => woken++;
        public readonly List<(int id, int who)> kicked = new();
        public void Kick(int id, int who, double x, double y, double z) => kicked.Add((id, who));
        public void Cars(float[] at) { }
        public void Gun(int who, float[] from, float[] to, double turn) { }
        public void Hit(int who, double x, double y, double z, double dx, double dy, double dz) { }
        public void Want(int who, float[] to, double hold) => at[who] = to;
        public void Follow(int who) { }
        public void Free(int who) => at.Remove(who);
        public void Step() { }
        public void Put(int id, double x, double y, double z, double qx, double qy, double qz, double qw) { }
        public void Body(int who, float[] to) { if (at.TryGetValue(who, out var a)) a.CopyTo(to, 0); }
        public void Things(float[] to)
        {
            for (var i = 0; i < things.Count; i++)
            {
                Array.Copy(things[i], 0, to, 7 + i * 7, 3);
                (to[11 + i * 7], to[13 + i * 7]) = (MathF.Sin(things[i][6] / 2), MathF.Cos(things[i][6] / 2));
            }
        }
    }

    static readonly Dictionary<string, string> before = new();

    /// What was knocked away is in nobody's way, somebody who joins has it too, and the picture was told of each.
    static IEnumerable<string> Knocked(World w, Stiff stiff, Level level, IIncident call, bool on, string name)
    {
        if (!on) { if (w.knocked != null) yield return "things were knocked away with the switch off"; yield break; }
        if (name != "skittles" && !(w.knocked?.Count >= 2)) { yield return "nothing was knocked away"; yield break; }
        if (w.knocked == null) yield break;
        var g = SharedInterior.LevelGeometry(w.level);
        bool Blocks(World x, double i)
        {
            var b = g.colliders[(int)i];
            var now = StopCar.GeometryNow(x);
            return now.solids.Count != g.solids.Count || now.colliders.Count != g.colliders.Count
                || now.solids.Exists(s => s.minX < b.center.x && s.maxX > b.center.x && s.minZ < b.center.z && s.maxZ > b.center.z && s.maxX - s.minX < 3);
        }
        var late = SnapshotRules.Restore(level, call, SnapshotRules.Snapshot(w));
        foreach (var i in w.knocked)
        {
            if (Blocks(w, i)) yield return $"box {i} is knocked away and still in the way";
            if (Blocks(late, i)) yield return $"box {i} is in the way of somebody who joined later";
        }
        if (w.knocked.Distinct().Count() != w.knocked.Count) yield return "something was knocked away twice";
        var told = stiff.kicked.Select(k => k.id).Distinct().Count();
        if (told < w.knocked.Count) yield return $"{w.knocked.Count} things knocked away, the picture was told of {told}";
    }

    static int Chaos(PaidLeave.Replay.CallBook book, string content, string only)
    {
        Poser.On = true;
        var bad = 0;
        foreach (var name in Staged.Names)
        foreach (var on in name == "chairs" ? new[] { false, true, true } : new[] { false, true })
        {
            if (only != null && only != name) continue;
            Mayhem.On = on;
            answers.Clear();
            Play play = null;
            // WAV=<folder with sfx/*.ogg>: what is heard goes into <scene>-on.raw there (48 kHz, stereo, 32-bit floats).
            var wav = Environment.GetEnvironmentVariable("WAV");
            var card = wav == null ? null : new PaidLeave.SoundCard(wav, 48000, null) { Patient = true };
            var live = card == null ? null : new LiveSounds(card, () => new F.Settings(), () => play?.World, () => null, new Random(1).NextDouble);
            live?.Engine.Sfx.Begin(card.Now());
            var heard = new List<float>();
            var part = new float[1600];
            var sound = live?.Engine ?? new Engine(new Quiet(), new Random(1).NextDouble, new Desk.Numbers(1, 0));
            var clock = 0.0;
            var deps = new PlayDeps
            {
                renderer = Make<IPlayRenderer>("renderer"), settings = new F.Settings(), hints = new Learned(), sound = sound,
                random = new Random(2).NextDouble, now = () => clock, show = (o, t, anew) => { },
            };
            var flecks = new PaidLeave.Flecks();
            var effects = new EffectsLent(flecks, new PaidLeave.Billows(flecks));
            effects.Install();
            var stiff = new Stiff();
            effects.Lent.falls = new Ragdolls(() => play?.World, stiff, true);
            PaidLeave.Town.Loose.level = id => SharedLevel.LoadLevel(Json.Read(File.ReadAllText(System.IO.Path.Combine(content, "levels", id + ".json"))));
            // Everything about the level afresh: what gives way is worked out once for each.
            var fresh = PaidLeave.Replay.CallBook.Read(Directory.GetFiles($"{content}/levels", "*.json").OrderBy(f => f, StringComparer.Ordinal).Select(File.ReadAllText), new[] { File.ReadAllText($"{content}/incidents/{Staged.Call}.json") }, Array.Empty<string>());
            var call = fresh.Incident(Staged.Call);
            var views = new PaidLeave.Core.Views(fresh.Level(call.level), 8, new PeopleMaker(), sound.Mouths, () => play?.World, effects.Lent);
            var gore = new Gore(views.scene, () => 1, () => views.level.root, () => views.camera.GetWorldPosition(new PaidLeave.Three.Vector3()), () => effects.Solids, flecks);
            PlayLinks.Connect(deps, views, new PaidLeave.Views.ChestRig(views.camera), gore, new PaidLeave.Views.TaserWires(views.scene), new PaidLeave.Views.SprayMist(views.scene, views.camera, effects.Mist), deps.renderer);
            play = new Play(deps);
            var w = WorldRules.CreateWorld(fresh.Level(call.level), call, new WorldOpts { seed = 12, driverMode = "random", twists = "none", time = "day" });
            play.Start(w);
            Staged.Begin(play, name);
            var high = new Dictionary<string, double>();
            var far = new Dictionary<string, double>();
            var from = new Dictionary<string, (double, double)>();
            var seen = 0;
            var chairs = new HashSet<double>();
            for (var n = 0; n < 60 * 10; n++)
            {
                clock += 1000 / 60.0;
                if (live != null) live.Begin(clock); else sound.Tick(clock);
                play.Frame(1 / 60.0);
                if (live == null) sound.Settle();
                else { live.End(); card.Mixer.Fill(part, 2); heard.AddRange(part); }
                // SHOTS=<folder>, and TIMES=2,2.1,2.2 to choose: what the film's camera sees, for shots.mjs to draw.
                if (on && Environment.GetEnvironmentVariable("SHOTS") is { } shots && Array.Exists((Environment.GetEnvironmentVariable("TIMES") ?? "2,2.5,3,3.5,4,4.5,5,6").Split(','), x => (int)Math.Round(double.Parse(x, System.Globalization.CultureInfo.InvariantCulture) * 60) == n))
                    Shots.Write(System.IO.Path.Combine(shots, $"{name}-{n / 60.0:00.00}.tri"), views.scene, views.camera, views.camera.fov, name == "chairs" ? new(-22.4, 0, -19.5) : name == "skittles" ? new(0, 0, 27) : new(-76, 0, -75), name == "chairs" ? 4 : 15);
                for (; seen < w.events.Count; seen++)
                {
                    var e = w.events[seen];
                    if (e.type == "carHit") Console.WriteLine($"    {e.t:0.00} {e.by} {e.kind} {e.who} {(e.at is { } p ? $"{p.x:0.0},{p.z:0.0}" : "")}");
                    if (e.type is "coneHit" or "messHit" or "carCrash") Console.WriteLine($"    {e.t:0.00} {e.type} {(e.pos is Vec3 p ? $"{p.x:0.0},{p.z:0.0}" : "")}");
                }
                foreach (var (id, b) in (w.bodies ?? new Table<Fallen>()).Entries())
                {
                    var o = (int)RagdollBody.P.pelvis * 3;
                    if (!from.ContainsKey(id)) from[id] = (b.rd.pos[o], b.rd.pos[o + 2]);
                    high[id] = Math.Max(high.GetValueOrDefault(id), b.rd.pos[o + 1]);
                    // The row of chairs by the wall: which of them a flying body went into.
                    if (name == "chairs")
                        for (var j = 0; j < (int)b.rd.pos.Length / 3; j++)
                            foreach (var c in new[] { -24, -23.35, -22.7, -22.05, -21.4, -20.75 })
                                if (V8.Hypot(b.rd.pos[j * 3] - c, b.rd.pos[j * 3 + 2] + 18.4) < 0.3 && b.rd.pos[j * 3 + 1] < 0.95) chairs.Add(c);
                    far[id] = V8.Hypot(b.rd.pos[o] - from[id].Item1, b.rd.pos[o + 2] - from[id].Item2);
                }
                if (w.cars.Count > 0 && n % 60 == 0 && n > 0) Console.Write($" car {w.cars.Last().pos.x:0.0},{w.cars.Last().pos.z:0.0} at {w.cars.Last().speed:0.0};");
            }
            if (live != null)
                File.WriteAllBytes(System.IO.Path.Combine(wav, $"{name}-{(on ? "on" : "off")}.raw"), heard.SelectMany(BitConverter.GetBytes).ToArray());
            Console.WriteLine();
            // Lying still on the ground, or up again: nobody in the air.
            var floats = (w.bodies ?? new Table<Fallen>()).Entries().Where(x => x.Item2.rd.pos[(int)RagdollBody.P.pelvis * 3 + 1] > (name == "chairs" ? 0.8 : 0.45) && (x.Item2.rd.sleeping || name == "chairs")).Select(x => x.Item1).ToList();
            var wrong = floats.Count > 0 || (on ? far.Count < 2 && name != "sidewalk" || name == "sidewalk" && (w.toppled?.Count ?? 0) < 3 : w.toppled != null);
            if (name == "chairs") { Console.WriteLine($"    chairs hit: {chairs.Count} of 6"); wrong |= on && chairs.Count < 4; }
            foreach (var why in Knocked(w, stiff, fresh.Level(call.level), call, on, name)) { wrong = true; Console.WriteLine("    " + why); }
            if (on)
            {
                // The same call once more: in co-op both players' copies must have knocked over the same things.
                var list = string.Join(" ", w.knocked ?? new());
                if (before.TryGetValue(name, out var was) && was != list) { wrong = true; Console.WriteLine($"    another run knocked over something else: {was} / {list}"); }
                before[name] = list;
            }
            // Four seconds after the last hit nobody is drawn anywhere but where the rules have him, for cuffs and medics to find.
            var hit = w.events.FindLast(e => e.type == "carHit");
            if (hit != null && w.t > hit.t + 4 && stiff.at.Count > 0) { wrong = true; Console.WriteLine($"    still drawn by Unity: {string.Join(" ", stiff.at.Keys)}"); }
            if (wrong) bad++;
            Console.WriteLine($"{(wrong ? "BAD " : "ok  ")}{name}, {(on ? "wild" : "as it is")}: {far.Count} people went down, highest {string.Join(" ", high.Select(h => $"{h.Key} {h.Value:0.0}/{far[h.Key]:0.0}"))} (m up/away); {w.toppled?.Count ?? 0} street things run over, {w.knocked?.Count ?? 0} knocked out of the way; Unity got {stiff.things.Count} things ({stiff.heavy} big), {stiff.thrown.Count} bodies, {stiff.woken} wakes, {stiff.cars} car shapes; floating: {string.Join(", ", floats)}");
        }
        Mayhem.On = false;
        return bad;
    }
}
