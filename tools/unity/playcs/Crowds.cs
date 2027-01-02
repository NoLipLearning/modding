using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Sim;

/// Crowds (Rules/Sim/Mobs.cs): what one costs, and whether it behaves. `dotnet run -c Release -- crowd`; "crowd cost" only measures.
static partial class Program
{
    const string CrowdCall = "bar-fight";

    static World Crowd(PaidLeave.Replay.CallBook book, int n, double seed = 7, string mood = "protest")
    {
        var incident = book.Incident(CrowdCall);
        var w0 = WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts { seed = seed, driverMode = "comply", twists = "asHappened" });
        var o = w0.officer.pos;
        return WorldRules.CreateWorld(book.Level(incident.level), incident, new WorldOpts
        {
            seed = seed, driverMode = "comply", twists = "asHappened",
            mobs = n == 0 ? null : new List<MobPlan> { new MobPlan { id = "test", n = n, at = new XZ { x = o.x, z = o.z - 9 }, r = 9, mood = mood } },
        });
    }

    static PlayerInput Idle(World w) => new PlayerInput { move = new XZ(), yaw = w.officer.yaw, pitch = w.officer.pitch };

    /// The officer walks about in it, and shoots now and then.
    static PlayerInput CrowdInput(World w, bool quiet)
    {
        var i = Idle(w);
        i.yaw = w.t * 0.5;
        i.move = new XZ { x = 0, z = w.tick / 60 % 3 == 0 ? 1 : 0 };
        if (!quiet) { i.weapon = 1; i.aim = true; i.fire = w.tick % 240 == 200; }
        return i;
    }

    /// "crowd calls 0/4": every call that gets a crowd, a quarter of them: who is there and where, and the chaos bot plays two minutes of it.
    static int CrowdCalls(PaidLeave.Replay.CallBook book, string part)
    {
        var bad = 0;
        var (k, of) = (int.Parse(part.Split('/')[0]), int.Parse(part.Split('/')[1]));
        foreach (var id in Gather.Calls.Where((_, i) => i % of == k))
        {
            var incident = book.Incident(id);
            if (incident == null) { bad++; Console.WriteLine($"BAD  there is no call {id}"); continue; }
            var level = book.Level(incident.level ?? "neighborhood");
            if (incident.level == null && WorldRules.MatchingSites(level, incident).Count == 0) { Console.WriteLine($"     {id}: no place for it on the map"); continue; }
            World Make(double seed, bool crowds) => WorldRules.CreateWorld(level, incident, new WorldOpts { seed = seed, driverMode = "random", twists = "random", crowds = crowds ? true : (bool?)null });
            var w = Make(7, true);
            var mobs = w.civilians.Where(c => c.mob != null).ToList();
            var asked = Mobs.Of(w.opts)?.Sum(p => p.n) ?? 0;
            var road = mobs.Count(c => Gather.OnRoad(w.level, c.pos));
            var near = mobs.Count == 0 ? 0 : mobs.Min(c => Math.Sqrt(Math.Pow(c.pos.x - w.driver.pos.x, 2) + Math.Pow(c.pos.z - w.driver.pos.z, 2)));
            var inside = mobs.Count(c => SharedInterior.RoomAt(w.level, c.pos.x, c.pos.z) != null);
            // The same bot on both: whatever goes wrong only with the crowd is the crowd's doing.
            string Play(bool crowds)
            {
                var world = Make(7, crowds);
                var bot = PaidLeave.Sim.Chaos.ChaosBot(7);
                var said = new SortedSet<string>();
                for (var t = 0; t < 30 * 60 && !WorldRules.IsFinished(world); t++)
                {
                    WorldRules.Step(world, bot(world, 0));
                    if (t % 30 == 0) foreach (var s in PaidLeave.Sim.Chaos.Sanity(world)) said.Add(s[0]);
                }
                return string.Join(", ", said);
            }
            string Try(bool crowds) { try { return Play(crowds); } catch (Exception e) { return e.GetType().Name + " " + e.Message + e.StackTrace.Split('\n')[0]; } }
            var (with, without) = (Try(true), Try(false));
            var ok = mobs.Count >= asked * 0.7 && asked > 0 && road == 0 && with == without;
            if (!ok) bad++;
            if (Environment.GetEnvironmentVariable("WHERE") != null) Console.WriteLine($"{id} officer {w.officer.pos.x:0},{w.officer.pos.z:0} suspect {w.driver.pos.x:0},{w.driver.pos.z:0} " + string.Join(" ", Mobs.Of(w.opts).Select(p => $"{p.at.x:0},{p.at.z:0}")));
            Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {id}: {mobs.Count} of {asked}, {inside} inside, {road} on the road, nearest {near:0.0} m, in {string.Join(" ", Mobs.Of(w.opts)?.Select(p => p.id + " " + p.n) ?? new string[0])}{(with != without ? $"; with: {with}; without: {without}" : "")}");
        }
        return bad > 0 ? 1 : 0;
    }

    /// Everybody who lies there, from head to hips to feet.
    static List<(string id, (double x, double z)[] line)> Lying(World w) => w.civilians.Where(c => c.state == "down" && w.bodies?[c.id]?.rd != null).Select(c =>
    {
        var p = w.bodies[c.id].rd.pos;
        (double, double) At(double i) => (p[(int)i * 3], p[(int)i * 3 + 2]);
        var (l, r) = (At(RagdollBody.P.footL), At(RagdollBody.P.footR));
        return (c.id, new[] { At(RagdollBody.P.head), At(RagdollBody.P.pelvis), ((l.Item1 + r.Item1) / 2, (l.Item2 + r.Item2) / 2) });
    }).ToList();
    static double From((double x, double z)[] line, double x, double z)
    {
        var least = 99.0;
        for (var i = 0; i + 1 < line.Length; i++)
        {
            double dx = line[i + 1].x - line[i].x, dz = line[i + 1].z - line[i].z, k = Math.Clamp(((x - line[i].x) * dx + (z - line[i].z) * dz) / Math.Max(1e-6, dx * dx + dz * dz), 0, 1);
            least = Math.Min(least, Math.Sqrt(Math.Pow(x - line[i].x - dx * k, 2) + Math.Pow(z - line[i].z - dz * k, 2)));
        }
        return least;
    }

    /// Nobody walks through what the town shows: people on the ground, the park's slide, a chair in the street of the horde.
    static int Through(PaidLeave.Replay.CallBook book)
    {
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine((ok ? "ok   " : "BAD  ") + what); }
        int through = 0, piles = 0, trips = 0, lay = 0;
        for (var seed = 1; seed <= 6; seed++)
        {
            var w = Crowd(book, 60, seed);
            var since = new Dictionary<string, int>();
            var stood = new Dictionary<string, int>();
            for (var k = 0; k < 15 * 30; k++)
            {
                WorldRules.Step(w, CrowdInput(w, true));
                if (k == 60 || k == 240) Mobs.Scare(w, w.officer.pos.x, w.officer.pos.z, 30);
                var all = Lying(w);
                foreach (var id in since.Keys.ToList()) if (!all.Exists(b => b.id == id)) since.Remove(id);
                foreach (var b in all) since[b.id] = since.GetValueOrDefault(b.id) + 1;
                // Half a second to land.
                var down = all.Where(b => since[b.id] > 15).ToList();
                lay += down.Count;
                foreach (var c in w.civilians)
                {
                    if (c.mob == null || c.state == "down" || c.state == "gone") { stood[c.id] = 0; continue; }
                    // And half a second to step aside after getting up.
                    stood[c.id] = stood.GetValueOrDefault(c.id) + 1;
                    if (stood[c.id] > 15 && c.mob.act == "flee" && RisingRules.RisingNow(w, c.id) == null && down.Exists(b => From(b.line, c.pos.x, c.pos.z) < 0.35)) through++;
                }
                for (var i = 0; i < down.Count; i++)
                    for (var j = i + 1; j < down.Count; j++)
                        if (down[i].line.Any(q => From(down[j].line, q.x, q.z) < 0.25) || down[j].line.Any(q => From(down[i].line, q.x, q.z) < 0.25)) piles++;
            }
            trips += (int)w.mobs.trips;
        }
        // Half a crowd: the same people every time, about half as many, and the same in the horde.
        {
            var bank = book.Incident("bank-heist");
            World Half(double? crowd) => WorldRules.CreateWorld(book.Level("neighborhood"), bank, new WorldOpts { seed = 7, driverMode = "random", twists = "random", crowds = true, crowd = crowd });
            int N(World w) => w.civilians.Count(c => c.mob != null);
            string Where(World w) => string.Join(" ", w.civilians.Select(c => $"{c.id} {c.pos.x:R} {c.pos.z:R}"));
            int all = N(Half(null)), half = N(Half(0.5)), few = N(Half(0.25));
            Check(half >= all * 0.35 && half <= all * 0.65 && few >= 4 && few < half && Where(Half(0.5)) == Where(Half(0.5)), $"fewer people come on a slower computer, the same ones each time ({all}, {half}, {few})");
            int Most(bool? crowds, double? crowd)
            {
                var w = WorldRules.CreateWorld(book.Level("neighborhood"), Horde.HordeIncident(book.Incident("bar-fight"), crowds == true), new WorldOpts { seed = 12, driverMode = "comply", horde = true, crowds = crowds, crowd = crowd });
                Horde.StartHorde(w);
                var most = 0;
                for (var k = 0; k < 20 * 30; k++) { WorldRules.Step(w, CrowdInput(w, true)); most = Math.Max(most, w.civilians.Count(c => c.state != "gone" && c.state != "down")); }
                return most;
            }
            int usual = Most(null, null), some = Most(true, 0.5), big = Most(true, null);
            Check(usual < some && some < big, $"and in the horde ({usual} as before, {some}, {big})");
        }
        // What the computer shows it can hold decides how many come next time, and a long shift does not add up.
        {
            PaidLeave.Front.Kept.Forget();
            double After(double ms, double made, double came, bool rough = false, int pictures = 5000)
            {
                PaidLeave.Front.Kept.Forget();
                var room = new PaidLeave.Core.CrowdRoom();
                for (var k = 0; k < pictures; k++) room.Frame(ms, made, came, rough);
                return new PaidLeave.Core.CrowdRoom().Share;
            }
            double fresh = After(16.7, 5, 0.5, false, 100), fast = After(16.7, 5, 0.5), slow = After(30, 25, 0.5), fine = After(16.7, 13, 0.5), screen = After(33.3, 5, 0.5), rough = After(16.7, 5, 0.5, true);
            Check(fresh == 0.5 && fast > 0.6 && slow <= 0.3 && slow >= 0.25 && fine == 0.5 && screen == 0.5 && rough == 0.5, $"the crowd fits the computer (new {fresh}, fast {fast}, slow {slow}, just right {fine}, slow screen {screen}, graphics turned down {rough})");
            PaidLeave.Front.Kept.Forget();
        }
        Check(trips > 20, $"people still fall over each other ({trips} in six crowds of sixty)");
        Check(through < 30, $"nobody runs through somebody on the ground ({through} ticks of {lay} that somebody lay there)");
        Check(piles < lay * 0.06, $"those on the ground don't lie in each other ({piles} ticks of {lay})");

        var park = book.Incident("park-streaker");
        var (slide, seen) = (0, 0);
        foreach (var seed in new[] { 12.0, 7, 3 })
        {
            var w = WorldRules.CreateWorld(book.Level("neighborhood"), park, new WorldOpts { seed = seed, driverMode = "random", twists = "random", crowds = true });
            for (var k = 0; k < 30 * 30; k++)
            {
                WorldRules.Step(w, Idle(w));
                if (k == 600) Mobs.Scare(w, -25, 18, 30);
                foreach (var c in w.civilians)
                    if (c.mob != null && c.state != "gone") { seen++; if (c.pos.x > -23.4 && c.pos.x < -20.2 && Math.Abs(c.pos.z - 12.5) < 0.35 && c.state != "down") slide++; }
            }
        }
        Check(slide < 5, $"nobody walks through the slide in the park ({slide} of {seen})");

        foreach (var big in new[] { true, false })
        {
            var bar = book.Incident("bar-fight");
            var w = WorldRules.CreateWorld(book.Level(bar.level ?? "neighborhood"), bar, new WorldOpts { seed = 12, driverMode = "comply", twists = "random", horde = true, crowds = big ? true : (bool?)null });
            w.horde.wave = 2;
            var bot = PaidLeave.Sim.Chaos.ChaosBot(12);
            int chair = 0, near = 0;
            for (var k = 0; k < 40 * 30; k++)
            {
                w.officer.hp = 100;
                WorldRules.Step(w, bot(w, 0));
                foreach (var c in w.civilians)
                {
                    if (c.fighter == null || c.state == "down" || c.state == "gone") continue;
                    foreach (var p in w.horde.props)
                    {
                        if (p.kind != "chair" || p.gone) continue;
                        var d = SharedMath.Dist2d(p.pos, c.pos);
                        if (d < 1.2) near++;
                        if (d < 0.4) chair++;
                    }
                }
            }
            Check(chair < 5, $"no rioter walks through a chair in the street {(big ? "with a big horde" : "as before")} ({chair} ticks, {near} close by)");
        }
        return bad > 0 ? 1 : 0;
    }

    /// "crowd near x,z,r": what the rules know of there: things, and what stops people.
    static int Nearby(PaidLeave.Replay.CallBook book, string at)
    {
        var q = at.Split(',').Select(double.Parse).ToArray();
        var l = Crowd(book, 0).level;
        foreach (var p in l.props) if (Math.Abs(p.pos.x - q[0]) < q[2] && Math.Abs(p.pos.z - q[1]) < q[2]) Console.WriteLine($"{p.kind} {(p.@params == null ? "" : string.Join(" ", p.@params.Keys().Select(k => k + "=" + p.@params[k])))} at {p.pos.x:0.00},{p.pos.y:0.00},{p.pos.z:0.00} ry {p.rotY}");
        foreach (var s in SharedInterior.LevelGeometry(l).solids) if (s.minX < q[0] + q[2] && s.maxX > q[0] - q[2] && s.minZ < q[1] + q[2] && s.maxZ > q[1] - q[2]) Console.WriteLine($"solid {s.minX:0.00}..{s.maxX:0.00}  {s.minZ:0.00}..{s.maxZ:0.00}");
        return 0;
    }

    /// "crowd inside park-streaker": whoever stands in something solid, for a minute of a call as `look:` films it.
    static int Inside(PaidLeave.Replay.CallBook book, string id)
    {
        var incident = book.Incident(id);
        var w = WorldRules.CreateWorld(book.Level(incident.level ?? "neighborhood"), incident, new WorldOpts { seed = 7, driverMode = "random", twists = "random", crowds = true });
        var seen = new SortedDictionary<string, (int n, string at)>();
        for (var t = 0; t < 30 * 60; t++)
        {
            WorldRules.Step(w, Idle(w));
            var solids = StopCar.GeometryNow(w).solids;
            void Look(string who, Vec3 p)
            {
                foreach (var s in solids)
                    if (p.x > s.minX - 0.1 && p.x < s.maxX + 0.1 && p.z > s.minZ - 0.1 && p.z < s.maxZ + 0.1)
                        seen[who] = ((seen.TryGetValue(who, out var v) ? v.n : 0) + 1, seen.ContainsKey(who) ? seen[who].at : $"from {w.t:0.0} s at {p.x:0.0},{p.z:0.0} in {s.minX:0.0}..{s.maxX:0.0} {s.minZ:0.0}..{s.maxZ:0.0}");
            }
            foreach (var c in w.civilians) if (c.state != "gone") Look($"{c.id} {c.behavior} {(c.mob != null ? "crowd" : "")}", c.pos);
            foreach (var c in w.walkers) Look($"walker {w.walkers.IndexOf(c)}", c.pos);
            Look("suspect", w.driver.pos);
            foreach (var d in w.extras) Look("extra", d.pos);
        }
        foreach (var (k, v) in seen) Console.WriteLine($"{k}: {v.n} ticks, {v.at}");
        Console.WriteLine($"{seen.Count} in something at {id}");
        return 0;
    }

    static PaidLeave.Three.Mesh Worn(string outfit)
    {
        PaidLeave.Three.Mesh found = null;
        new PaidLeave.People.Person(new PaidLeave.Sculpting.Look { outfitName = outfit }, new PaidLeave.Three.Scene()).Bones.root.Traverse(o => { if (o is PaidLeave.Three.Mesh m && m.geometry?.GetAttribute("rest") != null) found = m; });
        return found;
    }
    /// A long coat over walking and sitting legs: its light and shade is worked out in a shorter way than for any other shape (`Skirt.Even`), and must look the same.
    static void Coat(Action<bool, string> check)
    {
        foreach (var (name, fall) in new[] { ("coat", PaidLeave.Items.Skirt.COAT), ("robe", PaidLeave.Items.Skirt.ROBE), ("gown", PaidLeave.Items.Skirt.GOWN), ("apron", null) })
        {
            var mesh = fall == null ? Worn("apron") : new PaidLeave.Three.Mesh(PaidLeave.Items.Apron.OwnFlap(PaidLeave.Items.Skirt.SkirtShape(fall, new PaidLeave.Items.Skirt.Cut { belly = 1, wide = 1 }, (1, 1))), new PaidLeave.Three.MeshBasicMaterial());
            var legs = new PaidLeave.People.Leg[2];
            for (var k = 0; k < 2; k++)
            {
                legs[k] = new PaidLeave.People.Leg { hip = new PaidLeave.Three.Object3D(), knee = new PaidLeave.Three.Object3D() };
                legs[k].hip.position.Set(k == 0 ? 0.1 : -0.1, -0.02, 0);
                legs[k].knee.position.Set(0, -PaidLeave.People.Rig.Thigh, 0);
            }
            double least = 1;
            var took = new Stopwatch();
            const int Times = 1200; // (The second half is timed.)
            for (var n = 0; n < Times; n++)
            {
                var sit = n % 3 == 2;
                for (var k = 0; k < 2; k++)
                {
                    legs[k].hip.rotation.Set(sit ? -1.5 + 0.0003 * n : (k == 0 ? 1 : -1) * Math.Sin(n * 0.3) * 0.5, 0, 0);
                    legs[k].knee.rotation.Set(sit ? 1.5 : 0.3 + 0.3 * Math.Sin(n * 0.3 + k), 0, 0);
                }
                if (n >= Times / 2) took.Start();
                if (fall == null) PaidLeave.Items.Apron.DrapeFlap(mesh, legs);
                else PaidLeave.Items.Skirt.DrapeSkirt(mesh, legs);
                took.Stop();
                if (n % 50 > 2) continue;
                var got = mesh.geometry.GetAttribute("normal").array;
                var plain = mesh.geometry.Clone();
                plain.ComputeVertexNormals();
                var want = plain.GetAttribute("normal").array;
                const int seam = PaidLeave.Items.Skirt.ROUND;
                // (Of an apron only the front: the edges, a centimetre wide, keep what they had, and the back is the front seen from behind.)
                var face = 3 * PaidLeave.Items.Apron.ACROSS * PaidLeave.Items.Apron.DOWN;
                for (var i = fall == null ? got.Length - 2 * face : 0; i + 2 < (fall == null ? got.Length - face : got.Length); i += 3)
                    // (Up the back two corners share a spot, and the plain sum only knows half the triangles of each.)
                    if (fall == null || i / 3 % (seam + 1) is > 0 and < seam) least = Math.Min(least, got[i] * (double)want[i] + got[i + 1] * (double)want[i + 1] + got[i + 2] * (double)want[i + 2]);
            }
            check(least > 0.9999, $"{name}: lit as any other shape ({Math.Acos(Math.Min(1, least)) * 180 / Math.PI:0.00} degrees off at most); laying it once takes {took.Elapsed.TotalMilliseconds * 2000 / Times:0} us for {mesh.geometry.GetAttribute("position").count} corners");
        }
    }

    /// A face that comes out as it is already is not handed over to be painted again; one that changes is, and so is one that creeps.
    static void Repaint(Action<bool, string> check)
    {
        var face = new PaidLeave.Three.Page { width = 480, height = 576 };
        var g = face.GetContext();
        var tex = new PaidLeave.Three.CanvasTexture(face);
        var scene = new PaidLeave.Three.Scene();
        scene.Add(new PaidLeave.Three.Mesh(new PaidLeave.Three.BoxGeometry(1, 1, 1), new PaidLeave.Three.MeshBasicMaterial { map = tex }));
        var eye = new PaidLeave.Three.PerspectiveCamera(70, 1, 0.1, 100);
        eye.position.Set(0, 0, 5);
        var host = new Counted();
        long Painted(double x, string ink)
        {
            g.ClearRect(0, 0, 480, 576);
            g.fillStyle = ink;
            g.FillRect(x, 10, 20, 20);
            tex.needsUpdate = true;
            host.Draw(scene, eye);
            return host.load.pictures;
        }
        Painted(100, "#000");
        Painted(100, "#000");
        long same = 0, creeps = 0;
        for (var i = 0; i < 20; i++) same += Painted(100 + 1e-5 * (i % 2), "#000");
        for (var i = 1; i <= 100; i++) creeps += Painted(100 + 0.001 * i, "#000");
        long moved = Painted(103, "#000"), red = Painted(103, "#f00");
        // (The sheet remembers the ink it was left with, so the first time after another colour is written down differently.)
        Painted(103, "#f00");
        var again = Painted(103, "#f00");
        check(same == 0 && again == 0, $"a face that stays as it is is not painted again ({same} and {again} times)");
        check(moved == 1 && red == 1 && creeps is >= 10 and <= 50, $"one that moves, changes its colour or creeps is (creeping a tenth of a dot: {creeps} times)");
    }

    /// The incident video goes back in time: somebody shot in the face, 30 seconds dead, is seen again half a second after the shot, and as they were
    /// before it. What is on the face then has to be what belongs there.
    static void JumpBack(Action<bool, string> check)
    {
        var scene = new PaidLeave.Three.Scene();
        var dead = new PaidLeave.People.Person(new PaidLeave.Sculpting.Look(), scene);
        var eye = new PaidLeave.Three.PerspectiveCamera(70, 1, 0.1, 100);
        eye.position.Set(0, 1.5, 1.5);
        eye.LookAt(0, 1.5, 0);
        eye.UpdateMatrixWorld();
        var host = new Counted();
        PaidLeave.Three.Page page = null;
        int off = 0, painted = 0, pictures = 0;
        double[] At(double t, string mood)
        {
            dead.SetClock(t);
            scene.UpdateMatrixWorld();
            PaidLeave.People.FaceRig.LookFrom(eye, 1, t);
            dead.SetFace(new PaidLeave.People.FaceInput { mood = mood });
            if (page == null) scene.Traverse(o => { if (o is PaidLeave.Three.Mesh m && m.material?.map is { source: { canvas: { width: 480 } c } }) page = c; });
            // (Nothing written down since: it wasn't drawn again.)
            var wanted = page.orders.ToArray();
            host.Draw(scene, eye);
            pictures++;
            if (host.load.pictures > 0) painted++;
            // What this picture asked for is what is on the face, whether it was painted again or not.
            if (wanted.Length > 0 && (wanted.Length != host.face.Length || Enumerable.Range(0, wanted.Length).Any(i => Math.Abs(wanted[i] - host.face[i]) > 0.004))) off++;
            return host.face;
        }
        double[] Play(double from, double to, string mood) { var f = At(from, mood); for (var t = from + 1 / 60.0; t < to; t += 1 / 60.0) f = At(t, mood); return f; }
        bool Like(double[] a, double[] b) => a.Length == b.Length && Enumerable.Range(0, a.Length).All(i => Math.Abs(a[i] - b[i]) < 0.5);
        Play(0, 1, "calm");
        dead.Carve(PaidLeave.People.Joint.Neck, new PaidLeave.Three.Vector3(0.05, 0.25, 0.25), 0.03, 7);
        Play(1, 31, "out");
        painted = pictures = 0;
        var late = Play(31, 33, "out");
        var still = painted;
        var wasPictures = pictures;
        var back = At(1.5, "out");
        // (A jump settles straight into the new face, so the first half second after the shot, still moving, is not for comparing.)
        double[] later = Play(1.5, 31, "out"), again = At(1.5, "out");
        check(off == 0 && !Like(back, late) && Like(back, again) && Like(later, late), "a dead face goes back with the video: half a second after the shot it isn't the face of 30 s later, and that one comes again when its time comes");
        check(still < wasPictures / 4, $"and lying there it is painted {still} times in {wasPictures} pictures");
        dead.Heal();
        check(!Like(Play(0.5, 1, "calm"), back) && off == 0, $"before the shot the face is whole again (a wrong face in {off} pictures)");
    }

    static int Crowds(PaidLeave.Replay.CallBook book, string only, string part = "0/1")
    {
        if (only == "calls") return CrowdCalls(book, part);
        if (only == "through") return Through(book);
        if (only == "inside") return Inside(book, part);
        if (only == "near") return Nearby(book, part);
        if (only == "where") { foreach (var seed in new[] { 7.0, 12 }) { var o = Crowd(book, 0, seed).officer; Console.WriteLine($"{o.pos.x:0.0} {o.pos.y:0.0} {o.pos.z:0.0} yaw {o.yaw:0.00}"); } return 0; }
        var bad = 0;
        void Check(bool ok, string what) { if (!ok) bad++; Console.WriteLine($"{(ok ? "ok  " : "BAD ")} {what}"); }

        if (only is "check" or "coat") { Coat(Check); Repaint(Check); JumpBack(Check); }
        if (only == "coat") return bad > 0 ? 1 : 0;
        if (only == "film")
        {
            // The recording for the incident video: everybody of the crowd is in it, and what it weighs.
            foreach (var n in new[] { 0, 60 })
            {
                var w = Crowd(book, n);
                var before = GC.GetTotalMemory(true);
                for (var k = 0; k < 1800; k++) WorldRules.Step(w, CrowdInput(w, k < 900));
                var weighs = (GC.GetTotalMemory(true) - before) / 1048576.0;
                var r = Recorder.ToRecording(w);
                var seen = Mobs.Filmed(book.IncidentOf(r.incidentId), r.civilians.ConvertAll(c => (c.id, c.name))).civilians;
                Check(seen.Count(c => Mobs.Is(c.id)) == w.civilians.Count(c => c.mob != null) && r.frames[^1].civilians.Count == r.civilians.Count, $"a video has the whole crowd in it ({r.civilians.Count} of {w.civilians.Count}); a minute of it weighs {weighs:0} MB");
                GC.KeepAlive(w);
            }
            return bad > 0 ? 1 : 0;
        }
        if (only != "check") foreach (var quiet in new[] { true, false })
            foreach (var n in new[] { 0, 0, 20, 40, 60, 100 })
            {
                var w = Crowd(book, n);
                var (times, sweeps) = (new List<double>(), new List<double>());
                var made = GC.GetAllocatedBytesForCurrentThread();
                for (var k = 0; k < 900; k++)
                {
                    var swept = GC.CollectionCount(0);
                    var t = Stopwatch.StartNew();
                    WorldRules.Step(w, CrowdInput(w, quiet));
                    // The memory being swept is .NET's own affair, and counted apart.
                    if (GC.CollectionCount(0) != swept) { sweeps.Add(t.Elapsed.TotalMilliseconds); continue; }
                    times.Add(t.Elapsed.TotalMilliseconds);
                }
                made = GC.GetAllocatedBytesForCurrentThread() - made;
                var late = times.Skip(100).OrderBy(x => x).ToList();
                Console.WriteLine($"{(quiet ? "quiet" : "shots")} {n,3} asked, {w.civilians.Count(c => c.mob != null),3} there: a step {late.Average():0.00} ms, slowest 1 in 100 {late[late.Count * 99 / 100]:0.00}, slowest {late[^1]:0.0}, swept {sweeps.Count} times up to {sweeps.DefaultIfEmpty().Max():0} ms, new memory {made / 900 / 1024} KB a step; down {w.civilians.Count(c => c.state == "down")}, trips {w.mobs?.trips}, shots {w.events.Count(e => e.type == "shot")}");
            }
        if (only == "cost") return 0;

        // Saved and restored half way, it goes on exactly the same.
        var a = Crowd(book, 60);
        for (var k = 0; k < 400; k++) WorldRules.Step(a, CrowdInput(a, false));
        var inc = book.Incident(CrowdCall);
        var b = SnapshotRules.Restore(book.Level(inc.level), inc, SnapshotRules.Snapshot(a));
        Check(b.incident.civilians.Count == a.incident.civilians.Count, "a restored game has the same people in its cast");
        for (var k = 0; k < 400; k++) { WorldRules.Step(a, CrowdInput(a, false)); WorldRules.Step(b, CrowdInput(b, false)); }
        string All(World w) => string.Join(";", w.civilians.Select(c => $"{c.id},{c.state},{c.pos.x:R},{c.pos.z:R},{c.yaw:R}"));
        Check(All(a) == All(b), "two computers show the same crowd 13 s later");

        // Nobody wears what somebody else there does.
        var worn = Looks.CallLooks(a.incident, a.seed).civilians.Where((_, i) => Mobs.Is(a.incident.civilians[i].id)).Select(l => (l.outfit, l.top)).ToList();
        Check(worn.Count - worn.Distinct().Count() <= 2, $"sixty people in {worn.Distinct().Count()} different outfits, {worn.Count(l => l.outfit == "hivis")} in a yellow vest");

        // Somebody left out of a picture who is in it after all may leave somebody else out in turn: that stopped the horde dead on the Mac.
        {
            PaidLeave.Three.Object3D cam = new PaidLeave.Three.Object3D(), root = new PaidLeave.Three.Object3D(), neck = new PaidLeave.Three.Object3D();
            new PaidLeave.Three.Scene().Add(root);
            root.Add(neck);
            var moved = 0;
            string wrong = null;
            try
            {
                PaidLeave.Views.Unseen.Lens(cam);
                PaidLeave.Views.Unseen.LeaveOut(root, neck, () => { if (moved++ == 0) PaidLeave.Views.Unseen.LeaveOut(root, neck, () => moved++); });
                PaidLeave.Views.Unseen.DrawnFrom(cam);
            }
            catch (Exception e) { wrong = e.Message; }
            Check(wrong == null && moved == 2, $"whoever turns out to be in the picture gets their face, those found out late too ({wrong ?? moved + " of 2"})");
        }

        // Onlookers: still in their own corner after a minute, off the road, and never quite still.
        var bank = book.Incident("bank-heist");
        var g = WorldRules.CreateWorld(book.Level("neighborhood"), bank, new WorldOpts { seed = 7, driverMode = "random", twists = "asHappened", crowds = true });
        var (chats, strolls, start) = (0, 0, g.civilians.Where(c => c.mob != null).ToDictionary(c => c.id, c => new Vec3(c.pos)));
        for (var k = 0; k < 900; k++)
        {
            WorldRules.Step(g, Idle(g));
            if (k % 30 == 0) { chats += g.civilians.Count(c => c.mob?.act == "chat"); strolls += g.civilians.Count(c => c.mob != null && c.stride != null); }
        }
        var calm = g.civilians.Where(c => c.mob != null && c.mob.act != "flee" && c.state == "idle").ToList();
        Check(chats > 30 && strolls > 10, $"onlookers chat and shuffle about ({chats / 30.0:0.0} talking and {strolls / 30.0:0.0} walking at any moment, of {start.Count})");
        Check(g.events.Any(e => e.type == "shot") || calm.All(c => !Gather.OnRoad(g.level, c.pos)), $"and stay off the road ({calm.Count(c => Gather.OnRoad(g.level, c.pos))} on it{(g.events.Any(e => e.type == "shot") ? ", after shots" : "")})");

        // Nobody is left standing in somebody else, in a wall or in a doorway.
        var q = Crowd(book, 60);
        bool Door(World w, Civilian c) => w.level.doors?.Any(d => SharedMath.Dist2d(d.hinge, c.pos) < 1) == true;
        for (var k = 0; k < 300; k++) WorldRules.Step(q, CrowdInput(q, true));
        var up = q.civilians.Where(c => c.mob != null && c.state != "down").ToList();
        var inside = up.Sum(c => up.Count(o => o != c && SharedMath.Dist2d(o.pos, c.pos) < 0.35)) / 2;
        Check(inside == 0, $"nobody stands in somebody else ({inside} pairs)");
        Check(!up.Any(c => Door(q, c)), $"nobody stands in a doorway ({up.Count(c => Door(q, c))})");

        // A shot: most of them run, some fall over each other, and the same people get up and come back.
        var s = Crowd(book, 60);
        for (var k = 0; k < 60; k++) WorldRules.Step(s, CrowdInput(s, true));
        Mobs.Scare(s, s.officer.pos.x, s.officer.pos.z, 30);
        int ran = 0, fell = 0, mixed = 0;
        for (var k = 0; k < 150; k++)
        {
            WorldRules.Step(s, CrowdInput(s, true));
            var on = s.civilians.Where(c => c.mob != null && c.state != "down" && c.state != "gone").ToList();
            for (var i = 0; i < on.Count; i++) for (var j = i + 1; j < on.Count; j++) if (SharedMath.Dist2d(on[i].pos, on[j].pos) < 0.42) mixed++;
            ran = Math.Max(ran, s.civilians.Count(c => c.mob?.act == "flee"));
            fell = Math.Max(fell, s.civilians.Count(c => c.mob != null && c.state == "down"));
        }
        Check(mixed < 10, $"nobody runs through anybody ({mixed} times a pair was within 42 cm, in 5 s)");
        Check(ran >= 30, $"a shot sends most of sixty running ({ran})");
        Check(fell >= 2 && fell <= 30, $"some fall over each other ({fell} on the ground at once, {s.mobs.trips} trips)");
        for (var k = 0; k < 900; k++) WorldRules.Step(s, CrowdInput(s, true));
        var lying = s.civilians.Where(c => c.mob != null && c.state == "down").Select(c => $"{c.id} {c.t:0.0} s, hp {c.hp:0}").ToList();
        Check(!s.civilians.Any(c => c.mob != null && c.state == "down" && c.t > 12), $"half a minute later nobody is still lying there ({string.Join("; ", lying)})");

        // Right through the middle: the officer is never stuck.
        var p = Crowd(book, 100);
        var from = new Vec3(p.officer.pos);
        for (var k = 0; k < 240; k++)
        {
            var i = Idle(p);
            (i.yaw, i.move) = (0, new XZ { x = 0, z = 1 });
            WorldRules.Step(p, i);
        }
        var far = SharedMath.Dist2d(from, p.officer.pos);
        // A shift's streets: groups and whoever comes the other way keep their distance.
        var shift = ShiftRules.CreateShift(book.Level("neighborhood"), new ShiftOpts { seed = 12, time = "day", crowds = true, driverMode = "random", twists = "random", length = 600, names = new List<string> { "Unit 12" }, incidents = new List<IIncident> { inc } });
        var street = shift.patrol;
        int near = 0, pairs = 0, tree = 0;
        for (var k = 0; k < 1800; k++)
        {
            WorldRules.Step(street, Idle(street));
            if (k < 60) continue;
            var on = street.walkers.Where(x => x.down != true && x.brain != null && x.post == null && x.job == null && x.stop == null).ToList();
            for (var i = 0; i < on.Count; i++) for (var j = i + 1; j < on.Count; j++)
            {
                var d = SharedMath.Dist2d(on[i].pos, on[j].pos);
                if (d < 2) pairs++;
                if (d < 0.5) near++;
            }
        }
        Check(pairs > 1000 && near < pairs / 200, $"passers-by keep out of each other ({near} of {pairs} times two of them met)");
        Check(far > 12, $"an officer walks straight through a hundred people ({far:0.0} m in 8 s)");

        // After a shot nobody is back where they stood, and some of them stay well away.
        {
            int all = 0, same = 0, away = 0, wrong = 0;
            double before = 0, after = 0;
            foreach (var id in new[] { "bar-fight", "bank-heist", "park-streaker", "grill-incident", "shoplifter" })
            {
                var call = book.Incident(id);
                var w = WorldRules.CreateWorld(book.Level(call.level ?? "neighborhood"), call, new WorldOpts { seed = 12, driverMode = "comply", twists = "random", crowds = true });
                for (var k = 0; k < 60; k++) WorldRules.Step(w, Idle(w));
                var was = w.civilians.Where(c => c.mob != null).ToDictionary(c => c.id, c => new Vec3(c.pos));
                var gun = new Vec3(w.officer.pos);
                Mobs.Scare(w, gun.x, gun.z, 30);
                for (var k = 0; k < 30 * 30; k++) WorldRules.Step(w, Idle(w));
                foreach (var c in w.civilians.Where(c => c.mob != null && c.state == "idle" && c.mob.nook != null))
                {
                    all++;
                    double d = SharedMath.Dist2d(was[c.id], gun), now = SharedMath.Dist2d(c.pos, gun);
                    (before, after) = (before + d, after + now);
                    if (SharedMath.Dist2d(was[c.id], c.pos) < 1.5) same++;
                    if (now > d + 6) away++;
                    if (Gather.OnRoad(w.level, c.mob.home) || SharedInterior.RoomAt(w.level, c.mob.home.x, c.mob.home.z) != null || w.level.doors.Any(o => SharedMath.Dist2d(new Vec3 { x = o.hinge.x, z = o.hinge.z }, new Vec3(c.pos) { y = 0 }) < 1.2)) wrong++;
                }
            }
            Check(all > 30 && same < all / 12 && away > all / 5 && wrong == 0, $"after a shot they stand somewhere else ({all} who ran: {same} on the old spot, {away} well away, {wrong} on the road or in a door; {before / all:0.0} m off before, {after / all:0.0} m now)");
        }

        // Whatever the player chose for the driver in the settings: "as it happened" is what they come with.
        {
            var none = new List<string>();
            foreach (var mode in new[] { "asHappened", "random", "comply", "flee", "fight" })
                foreach (var id in Gather.Calls)
                {
                    var call = book.Incident(id);
                    var w = WorldRules.CreateWorld(book.Level(call.level ?? "neighborhood"), call, new WorldOpts { seed = 5, driverMode = mode, twists = mode == "asHappened" ? "asHappened" : "random", crowds = true, crowd = 0.5 });
                    if (!w.civilians.Exists(c => c.mob != null)) none.Add(mode + " " + id);
                }
            Check(none.Count == 0, $"every call has its onlookers, whatever the settings say about the driver ({string.Join(", ", none)})");
            var real = book.Real.Count(i => WorldRules.CreateWorld(book.Level(i.level ?? "neighborhood"), i, new WorldOpts { seed = 5, driverMode = "asHappened", twists = "asHappened", crowds = true }).civilians.Exists(c => c.mob != null));
            Check(real == 0, $"and the real calls are as they happened ({real} of {book.Real.Count()} have some)");
        }

        // No two people beside each other in the same top.
        {
            int groups = 0, twins = 0, tops = 0, people = 0;
            foreach (var id in Gather.Calls)
                for (var seed = 1; seed <= 4; seed++)
                {
                    var call = book.Incident(id);
                    var w = WorldRules.CreateWorld(book.Level(call.level ?? "neighborhood"), call, new WorldOpts { seed = seed, driverMode = "comply", twists = "random", crowds = true });
                    var looks = Looks.CallLooks(w.incident, seed).civilians;
                    var on = w.civilians.Where(c => c.mob != null).Select(c => (c, l: looks[w.incident.civilians.FindIndex(d => d.id == c.id)])).ToList();
                    people += on.Count;
                    groups += w.opts is WorldOpts { mobs: { } m } ? m.Count : 0;
                    for (var i = 0; i < on.Count; i++) for (var j = i + 1; j < on.Count; j++)
                    {
                        if (on[i].c.mob.plan != on[j].c.mob.plan && SharedMath.Dist2d(on[i].c.pos, on[j].c.pos) > 6 || !Wardrobe.Alike(on[i].l.top, on[j].l.top)) continue;
                        tops++;
                        if (on[i].l.outfit == on[j].l.outfit) twins++;
                    }
                }
            var pass = Enumerable.Range(0, 60).Select(n => Looks.StreetLook(n)).ToList();
            var walk = 0;
            for (var n = 16; n < 60; n++) for (var j = Math.Max(0, n - 3); j < n; j++) if (Wardrobe.Alike(pass[n].top, pass[j].top)) walk++;
            Check(Wardrobe.Alike(0x30a060, 0x9ad0a0) && !Wardrobe.Alike(0x1f5a3a, 0xb8d860) && !Wardrobe.Alike(0xd02030, 0x3f74c0), "two pale greens are the same top, a dark and a light green are not");
            Check(twins == 0 && tops < people / 50, $"nobody in a group has somebody else's clothes ({people} people in {groups} groups: {twins} pairs dressed the same, {tops} in the same colour)");
            Check(walk <= 2, $"and friends on the sidewalk don't either ({walk} pairs)");
        }

        // The same people, but where the officer is; and nobody sees them come.
        {
            var (by, beside, seen, moved) = (0.0, 0.0, 0, 0);
            var w = ShiftRules.CreateShift(book.Level("neighborhood"), new ShiftOpts { seed = 12, time = "day", crowds = true, crowd = 0.5, driverMode = "random", twists = "random", length = 900, names = new List<string> { "Unit 12" }, incidents = new List<IIncident> { inc } }).patrol;
            var arrived = 0;
            var ticks = 0;
            foreach (var spot in BrainLife.WalksOf(w.level).Select(x => x.points[0]))
            {
                (w.officer.seated, w.officer.pos) = (null, new Vec3 { x = spot.x, y = SharedTerrain.HeightAt(w.level, spot.x, spot.z), z = spot.z });
                List<Vec3> old = null;
                for (var k = 0; k < 30 * 60; k++)
                {
                    var older = old;
                    old = w.walkers.Select(x => new Vec3(x.pos)).ToList();
                    WorldRules.Step(w, Idle(w));
                    var eye = new List<Vec3> { Player.EyeOf(w.officer) };
                    for (var i = 0; i < old.Count; i++)
                        if (SharedMath.Dist2d(old[i], w.walkers[i].pos) > 1.5)
                        {
                            moved++;
                            // (They went on a step first: whoever is behind a wall by then is out of sight.)
                            if (Gather.Seen(w.level, eye, old[i].x, old[i].z) && (older == null || Gather.Seen(w.level, eye, 2 * old[i].x - older[i].x, 2 * old[i].z - older[i].z)) || Gather.Seen(w.level, eye, w.walkers[i].pos.x, w.walkers[i].pos.z)) seen++;
                        }
                    var close = w.walkers.Count(x => SharedMath.Dist2d(x.pos, w.officer.pos) < 60);
                    if (k == 0) arrived += close;
                    if (k > 600) { by += close; beside += w.walkers.Count(x => SharedMath.Dist2d(x.pos, w.officer.pos) < 20); ticks++; }
                }
            }
            var places = BrainLife.WalksOf(w.level).Count;
            Check(moved > 0 && seen == 0 && by / ticks > 1.25 * arrived / places, $"people are where the officers are ({w.walkers.Count} out: {(double)arrived / places:0.0} within 60 m on arrival, {by / ticks:0.0} later, {beside / ticks:0.0} of them within 20 m; {moved} came round a corner, {seen} of them seen)");
        }
        return bad;
    }
}
