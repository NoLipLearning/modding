using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using PaidLeave;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.Online;
using System.Diagnostics;
using System.Threading;
using Json = PaidLeave.Front.Json;
using Sim = PaidLeave.Sim;

/// Looks for faults in the whole game, not for differences with the old one. In front of whole.mjs:
/// ALONE=calls:0/4    every fourth call and Real Call, from the first: played to its end by the chaos bot, its review read, its video watched to the end
/// ALONE=calls:bar-fight   that one
/// ALONE=buttons      every button, list and slider of every screen
/// ALONE=modes        (or one of modes:keys, pause, rideBtn, spikeBtn, swarmBtn, shiftBtn, roam, crowd, horde) shifts of every kind, the horde to its end, pause, restart and quit, every key in a call, saves after a restart
/// ALONE=pages        a picture of each menu page and of the horde's first wave, in the folder SHOTS names (Whole.cs)
/// ALONE=room         co-op from the menus: this game hosts, a friend joins, drops out and comes back; a call with its review and video, a shift; leaving, a closed room and a cut line in the middle of a call
/// ALONE=fixed        faults that were found and mended, each looked at once so that it stays away
/// ALONE=still        what stands still in the town and is changed all the same says so (windows shot out, rough play); CALLS=a,b: in these calls
/// ALONE=reported     what Eric reported from playing, each fault looked at once (Reported.cs)
/// ALONE=ontime       recordings that take a moment to read: is every line heard from its first word, and what the call is at the start of it? (Talking.cs)
/// ALONE=talk:0/3     the same for every third call, told line by line with somebody who walks up and talks; talk:bar-fight: that one, TOLD=1: every line
/// SEED=5             another run of the same
static partial class Sweep
{
    public sealed class Kit
    {
        public App App;
        public string Made, Site, Content;
        public Action<bool, string> Want;
        public Action<double, Func<bool>> Turn;
        public Func<int> Faults;
        /// How many clips were begun so far.
        public Func<int> Films;
        /// What was asked for and is not there.
        public SortedSet<string> Missing;
        /// Errors that somebody caught without a word.
        public SortedDictionary<string, int> Quiet = new();
        /// The words the display was last drawn with.
        public Func<string> Display, Browsed;
        /// A picture of the page, in the folder SHOTS names.
        public Action<string> Shot;
        /// How far down the display's last words in this font are, and whether these words were last drawn with an edge round them.
        public Func<string, double> Lowest;
        /// How far down the words that begin like this are.
        public Func<string, double> Row;
        public Func<string, bool> Edged;
        /// What the lens was told for the last picture.
        public Func<PaidLeave.Replay.PostParams> Lens;
    }

    static double Seed => double.Parse(Environment.GetEnvironmentVariable("SEED") ?? "12");

    public static void Listen(Kit k)
    {
        AppDomain.CurrentDomain.FirstChanceException += (_, e) =>
        {
            var where = e.Exception.StackTrace?.Split('\n').FirstOrDefault(l => l.Contains("PaidLeave"))?.Trim() ?? "";
            var said = $"{e.Exception.GetType().Name}: {e.Exception.Message} {where}";
            lock (k.Quiet) k.Quiet[said] = k.Quiet.GetValueOrDefault(said) + 1;
        };
    }

    static readonly string[] Bad = { "undefined", "NaN", "[object", "System.", "PaidLeave.", "Infinity", "{0", "${" };
    /// Words no player should ever read.
    static string Nonsense(string text) => text == null ? null : Bad.FirstOrDefault(b => text.Contains(b, StringComparison.Ordinal)) ?? (text.Split(' ', '\n', '\u0001').Any(w => w is "null" or "null." or "null,") ? "null" : null);
    static void Read(Kit k, string where, string text, HashSet<string> said)
    {
        if (Nonsense(text) is { } b && said.Add(where + b))
        {
            var at = text.IndexOf(b, StringComparison.Ordinal);
            k.Want(false, $"{where}: \"{b}\" in the words: {text.Substring(Math.Max(0, at - 50), Math.Min(120, text.Length - Math.Max(0, at - 50))).Replace('\n', ' ').Replace('\u0001', '|')}");
        }
    }
    static bool Odd(double v) => double.IsNaN(v) || double.IsInfinity(v);
    static IEnumerable<El> Seen(string sel) => Doc.QueryAll(sel).Where(e => e.GetBoundingClientRect() is { W: > 0, H: > 0 });

    /// Everybody who should be on the screen is, and is somewhere.
    static void Look(Kit k, string call, HashSet<string> said)
    {
        var w = k.App.Play.World;
        if (w == null) return;
        var v = k.App.Views;
        void Man(string who, Sim.Vec3 at, PaidLeave.People.IPerson p, bool gone)
        {
            if (gone || at == null) return;
            if (Odd(at.x) || Odd(at.y) || Odd(at.z)) { if (said.Add(who + "nan")) k.Want(false, $"{call}: {who} is nowhere at {w.t:0} s"); return; }
            if (at.y < -3 && said.Add(who + "low")) k.Want(false, $"{call}: {who} is under the ground ({at.y:0.0}) at {w.t:0} s");
            if (p == null) { if (said.Add(who + "none")) k.Want(false, $"{call}: {who} has no body at {w.t:0} s"); return; }
            var r = p.Bones.root;
            if (!r.visible) { if (said.Add(who + "unseen")) Console.WriteLine($"     note {call}: {who} is not shown at {w.t:0} s"); return; }
            var far = Math.Sqrt(Math.Pow(r.position.x - at.x, 2) + Math.Pow(r.position.z - at.z, 2));
            if ((Odd(far) || far > 3) && said.Add(who + "far")) k.Want(false, $"{call}: the body of {who} is {far:0.0} m from where he is, at {w.t:0} s");
            // The shins bend with bones of their own. Worked out as the picture does it, they have to be under him.
            r.Traverse(o =>
            {
                if (o is not PaidLeave.People.LegMesh { skeleton: { } bones } leg) return;
                var knee = new PaidLeave.Three.Vector3().FromBufferAttribute(leg.geometry.attributes.position, 0).ApplyMatrix4(bones.bones[0].matrixWorld).ApplyMatrix4(leg.Unbind());
                leg.LocalToWorld(knee);
                var off = Math.Sqrt(Math.Pow(knee.x - r.position.x, 2) + Math.Pow(knee.z - r.position.z, 2));
                if ((Odd(off) || off > 3) && said.Add(who + "legs")) k.Want(false, $"{call}: a shin of {who} is {off:0.0} m from him, at {w.t:0} s");
            });
            foreach (var n in r.matrixWorld.elements) if (Odd(n)) { if (said.Add(who + "odd")) k.Want(false, $"{call}: the body of {who} has a place that is no number"); break; }
        }
        foreach (var c in k.App.Play.Captions()) if (c.text.Contains("{") && said.Add("raw")) k.Want(false, $"{call}: a raw word is said: {c.text}");
        Man("the suspect", w.driver.pos, v.driver, w.driver.state == "gone" || w.opts.patrol == true || w.horde != null);
        for (var i = 0; i < w.civilians.Count; i++) Man($"civilian {i} ({w.civilians[i].state})", w.civilians[i].pos, i < v.civilians.Count ? v.civilians[i] : null, w.civilians[i].state == "gone");
        if (Odd(w.officer.pos.x) || Odd(w.officer.pos.y)) { if (said.Add("me")) k.Want(false, $"{call}: the officer is nowhere"); }
        foreach (var n in v.camera.matrixWorld.elements) if (Odd(n)) { if (said.Add("cam")) k.Want(false, $"{call}: the camera is nowhere at {w.t:0} s"); break; }
    }

    static Json Call(string id, double seed) => Json.Object(("mission", id), ("seed", seed), ("driverMode", "random"), ("twists", "random"), ("ragdoll", "floppy"));

    /// Watches what is on until the player would be back at the review.
    static void Video(Kit k, string call, HashSet<string> said)
    {
        var p = k.App.Video.Player;
        var t = 0.0;
        var at = (-1.0, "");
        var still = 0.0;
        // (Long enough for the longest call, 13 minutes of it.)
        while (k.App.Desk.Mode == "video" && t < 600)
        {
            k.Turn(1, () => k.App.Desk.Mode != "video");
            t++;
            if (k.App.Desk.Mode != "video") break;
            Read(k, call + ", the video", k.Display(), said);
            still = at == (p.Time, p.Phase) ? still + 1 : 0;
            at = (p.Time, p.Phase);
            // The last card stays until somebody closes it.
            if (p.Phase == "outro" && still > 12) break;
            if (still > 40) break;
        }
        k.Want(p.Phase == "outro" || k.App.Desk.Mode != "video", $"{call}: the video comes to its end (after {t:0} s: {p.Phase} at {p.Time:0.0}, still for {still:0})");
        if (k.App.Desk.Mode == "video") k.App.Video.Videos.Exit();
        k.Turn(0.3, null);
        k.Want(k.App.Desk.Mode == "review", $"{call}: after the video comes the review ({k.App.Desk.Mode})");
    }

    public static void Calls(Kit k, int from, int of, string only = null)
    {
        var all = k.App.Files.Book.Incidents.Select(i => i.id).Concat(k.App.Files.Book.Real.Select(i => i.id)).Distinct().Where(i => only == null || i == only).ToList();
        Console.WriteLine($"{all.Count} calls");
        for (var n = from; n < all.Count; n += of)
        {
            var id = all[n];
            var said = new HashSet<string>();
            var before = k.Faults();
            try
            {
                k.App.Desk.Start(Call(id, Seed));
                k.App.Desk.Mode = "play";
                k.App.Play.Input.Resume();
                var captions = new HashSet<string>();
                // At a player's own pace first, then faster.
                var w = k.App.Play.World;
                for (var i = 0; i < 8 && k.App.Desk.Mode == "play"; i++)
                {
                    k.Turn(0.5, null);
                    Look(k, id, said);
                    Read(k, id + ", the display", k.App.Play.DisplayReads(), said);
                }
                k.Want(w.t > 2, $"{id} is on: {w.t:0.0} s");
                var bot = Sim.Chaos.ChaosBot(Seed);
                k.App.Play.TestInput = null;
                k.App.Play.Autopilot = (_, x) => bot(x, 0);
                var t = 0;
                for (; t < 1500 && k.App.Desk.Mode == "play"; t++)
                {
                    k.App.Play.Advance(1);
                    k.Turn(0.07, null);
                    foreach (var (who, text) in k.App.Play.Captions()) { captions.Add(text); Read(k, id + ", a caption", who + " " + text, said); }
                    if (t % 5 == 0) { Look(k, id, said); Read(k, id + ", the display", k.App.Play.DisplayReads(), said); }
                }
                k.App.Play.Autopilot = null;
                k.Want(k.App.Desk.Mode == "review", $"{id}: comes to its end ({k.App.Desk.Mode}, {w.t:0} s, the suspect is {w.driver.state}, {captions.Count} lines)");
                if (captions.Count == 0) k.Want(false, $"{id}: nobody said a word");
                if (k.App.Desk.Mode != "review") { k.App.Menus.ToMenu(); continue; }
                k.Turn(0.3, null);
                var review = Doc.ById("review").TextContent;
                k.Want(review.Length > 150, $"{id}: a review of {review.Length} letters");
                Read(k, id + ", the review", review, said);
                var b = Seen("#review button").FirstOrDefault(e => e.TextContent.Contains("watch", StringComparison.OrdinalIgnoreCase));
                k.Want(b != null, $"{id}: the video can be watched");
                b?.Click();
                k.Turn(0.2, null);
                if (b != null) Video(k, id, said);
                k.App.Menus.ToMenu();
                k.Turn(0.2, null);
            }
            catch (Exception e) { k.Want(false, $"{id}: {e}"); k.App.Play.Autopilot = null; k.App.Menus.ToMenu(); }
            Console.WriteLine($"{(k.Faults() == before ? "GOOD" : "BAD ")} {id}");
        }
    }

    // ---- What was mended ----

    sealed class Deaf : PaidLeave.Talk.IListenWorker
    {
        public int Loads;
        public Action<PaidLeave.Talk.WorkerNews> OnMessage { get; set; }
        public Action OnError { get; set; }
        public void Load() => Loads++;
        public void Hear(int id, float[] samples) => OnMessage(Loads < 2 ? new() { type = "failed", id = id, why = "broken" } : new() { type = "heard", id = id, text = "hands up" });
    }

    sealed class Place : Sim.ISceneCastIncCivilians { public string id { get; set; } public object Copy() => new Place { id = id }; }
    /// How often each recording was unpacked.
    public static readonly System.Collections.Concurrent.ConcurrentDictionary<string, int> Unpacked = new();

    /// The town stands still for the scene until somebody says otherwise (`AtRest`). Here everything a call can change in it is changed: rough play,
    /// every window of every car shot out, the call's own pieces taken away. Whatever stands still and looks different must have said so.
    public static void Still(Kit k)
    {
        var broken = 0;
        foreach (var call in (Environment.GetEnvironmentVariable("CALLS") ?? "traffic-stop,cartel-shootout,case-pump-three,stuck-at-crossing,bank-heist,grill-incident").Split(','))
        {
            k.App.Alone(call, 12);
            k.Turn(1, null);
            var root = k.App.Views.level.root;
            List<double> Look(PaidLeave.Three.Object3D o)
            {
                var to = new List<double>();
                PaidLeave.Town.AtRest.Look(o, to);
                o.Traverse(c =>
                {
                    if (c is PaidLeave.Three.Mesh m && m.geometry != null) to.Add(m.geometry.attributes.color?.version ?? 0);
                });
                return to;
            }
            List<PaidLeave.Three.Object3D> Parts(PaidLeave.Three.Object3D o) { var to = new List<PaidLeave.Three.Object3D>(); o.Traverse(to.Add); return to; }
            var all = root.children.Where(o => o.still).Select(o => (o, was: Look(o), said: o.changed, parts: Parts(o).Select(Look).ToList())).ToList();
            var silent = new HashSet<PaidLeave.Three.Object3D>();
            void See(string when)
            {
                foreach (var (o, was, said, parts) in all)
                {
                    if (o.changed != said || Look(o).SequenceEqual(was) || !silent.Add(o)) continue;
                    // Which one: the deepest whose numbers are others now.
                    var now = Parts(o);
                    var at = parts.Count == now.Count ? Enumerable.Range(0, now.Count).Last(i => !Look(now[i]).SequenceEqual(parts[i])) : -1;
                    var path = "";
                    for (var p = at < 0 ? o : now[at]; p != null; p = p.parent) path = $"{p.GetType().Name} '{p.name}' ({p.parent?.children.IndexOf(p)}){(path == "" ? "" : " > ")}{path}";
                    k.Want(false, $"{call}, {when}: changed without a word: {path}{(at < 0 ? $", {parts.Count} parts before, {now.Count} now" : "")}");
                }
            }
            k.App.Play.TestInput = PaidLeave.Core.Rough.Of(k.App.Play, 12);
            for (var i = 0; i < 20; i++) { k.Turn(2, null); See("rough play"); }

            // Every pane of every car, three rounds each.
            var hits = new PaidLeave.People.Impacts(k.App.Views.scene, () => root, new NoChips());
            var panes = 0;
            root.UpdateMatrixWorld(true);
            var glass = new List<PaidLeave.Three.Mesh>();
            root.Traverse(o => { if (o is PaidLeave.Three.Mesh m && m.userData.TryGetValue("part", out var part) && part as string is "glass" or "glassDoor") glass.Add((PaidLeave.Three.Mesh)o); });
            var loose = glass.Count(m => { for (PaidLeave.Three.Object3D o = m; o != null; o = o.parent) if (o.still) return false; return true; });
            foreach (var m in glass)
            {
                var at = m.geometry.attributes.position;
                for (var first = 0; first + 6 <= at.count; first += 6)
                {
                    PaidLeave.Three.Vector3 V(int i) => new PaidLeave.Three.Vector3().FromBufferAttribute(at, first + i).ApplyMatrix4(m.matrixWorld);
                    var (a, b, c) = (V(0), V(1), V(2));
                    var mid = a.Clone().Add(b).Add(c).MultiplyScalar(1 / 3.0);
                    var n = b.Clone().Sub(a).Cross(c.Clone().Sub(a)).Normalize();
                    var version = at.version;
                    for (var i = 0; i < 3; i++)
                        hits.Hit(new PaidLeave.Sim.SimEvent
                        {
                            type = "shot", t = i, from = new PaidLeave.Sim.Vec3 { x = mid.x + n.x, y = mid.y + n.y, z = mid.z + n.z }, dir = new PaidLeave.Sim.Vec3 { x = -n.x, y = -n.y, z = -n.z },
                            hit = new PaidLeave.Sim.Hit { kind = "world", tag = "car", p = new PaidLeave.Sim.Vec3 { x = mid.x, y = mid.y, z = mid.z }, n = new PaidLeave.Sim.Vec3 { x = n.x, y = n.y, z = n.z } },
                        }, false);
                    if (at.version != version) panes++;
                }
            }
            See("windows shot out");
            broken += panes;
            hits.Reset();
            See("windows whole again");
            // What is moved by hand may hang in nothing that stands still.
            foreach (var m in k.App.Views.level.Moving())
                for (var o = m; o != null; o = o.parent) if (o.still) { k.Want(false, $"{call}: '{m.name}' moves, in something that stands still"); break; }
            Console.WriteLine($"     {call}: {all.Count} things stand still, {glass.Count} windows' meshes, {glass.Count - loose} of them in something that stands still, {panes} panes shot out");
        }
        k.Want(broken > 0, $"{broken} panes came down");
    }
    sealed class NoChips : PaidLeave.People.IChips
    {
        public void Throw(PaidLeave.Three.Vector3 at, PaidLeave.Three.Vector3 n, int many, uint seed, IReadOnlyList<int> colours, bool fly, double speed, double size, PaidLeave.People.Surface what, IReadOnlyList<PaidLeave.Three.Vector3> pane = null) { }
        public void Puff(PaidLeave.Three.Vector3 at, PaidLeave.Three.Vector3 n, int many, uint seed, int colour) { }
        public void Blood(PaidLeave.Three.Vector3 at, PaidLeave.Three.Vector3 way, int many, double speed, uint seed) { }
        public IReadOnlyList<PaidLeave.People.Landed> Landed() => new PaidLeave.People.Landed[0];
        public void Update(double dt) { }
        public void Reset() { }
        public int Count => 0;
    }

    public static void Fixed(Kit k)
    {
        // The microphone.
        k.Want(Settings.Read(Json.Parse("{\"micListener\":\"browser\"}")).MicListener == "offline", "a browser game's save listens on this computer");
        k.Want(PaidLeave.Talk.VoiceCommands.Normalize("Don\u2019t move!") == "don't move", "a curly apostrophe is heard as a plain one");
        var (deaf, heard) = (new Deaf(), new List<string>());
        var ear = new PaidLeave.Talk.OfflineListener(() => deaf);
        for (var i = 0; i < 2; i++) ear.Hear(new PaidLeave.Talk.Clip { samples = new float[10] }, heard.Add);
        k.Want(heard.Count == 2 && heard[0] == null && heard[1] == "hands up", "the listener broke once and hears again");

        // A headlamp's beam: whole on somebody's feet, gone on somebody flat on the ground.
        var head = new PaidLeave.Three.Object3D();
        var lamp = new PaidLeave.Three.Object3D { name = PaidLeave.Items.Carried.GLARE };
        var beam = new PaidLeave.Three.Object3D { name = PaidLeave.Items.Carried.BEAM };
        head.Add(lamp); head.Add(beam);
        foreach (var (high, seen) in new[] { (1.4, true), (0.3, false) })
        {
            head.position.Set(0, PaidLeave.Town.Terrain.GroundY(0, 0) + high, 0);
            head.UpdateMatrixWorld(true);
            PaidLeave.Items.Carried.Glare(lamp, new PaidLeave.Three.Matrix4());
            k.Want(beam.visible == seen, $"a headlamp {high} m up {(seen ? "throws" : "throws no")} beam");
        }

        // Things that were written but hung from nothing: the shadows under feet, the lamps, the clouds, a dye pack's smoke and a fire's glow.
        var folk = k.App.Views.scene.children.FindAll(o => o.userData.ContainsKey("person"));
        k.Want(folk.Count > 0 && folk.TrueForAll(o => o.userData.ContainsKey("feet") && o.userData.ContainsKey(PaidLeave.Items.Carried.LAMPS)), $"all {folk.Count} people have shadows under their feet, and lamps that turn");
        foreach (var o in folk) o.UpdateWorldMatrix(true, true);
        var spots = PaidLeave.People.Underfoot.Lay(k.App.Views.scene, folk[0].position, new PaidLeave.People.LaidPatch[PaidLeave.People.Underfoot.MOST]);
        k.Want(spots > 0, $"{spots} soft shadows lie under them");
        // They go along with whoever walks or kneels: what is not marked as new counts as standing still, and is drawn where it was.
        var patches = (PaidLeave.Three.InstancedMesh)k.App.Views.scene.children.Find(o => o.name == "underfoot");
        var drawnAt = patches.instanceMatrix.version;
        k.App.Views.BeforeDraw(new PaidLeave.Three.PerspectiveCamera());
        k.Want(patches.instanceMatrix.version > drawnAt, "the shadows are laid afresh for every picture");
        var day = PaidLeave.Town.Sky.BuildSky(PaidLeave.Town.Sky.DAY_SKY, new PaidLeave.Three.Vector3(1, 1, 1)).mesh;
        day.onBeforeRender?.Invoke();
        k.Want((double)((PaidLeave.Three.ShaderMaterial)day.material).uniforms["uTime"] > 0, "the clouds move");
        var dye = PaidLeave.Town.DyeSmokes.CreateDyeSmoke();
        dye.update(1);
        k.Want(dye.points.visible && dye.points.material is PaidLeave.Three.ArtMaterial { art: 2, transparent: true } && dye.points.geometry.GetAttribute("look").array[1] > 0.1, "a dye pack's smoke is to be seen");
        dye.update(null);
        k.Want(!dye.points.visible, "and goes away");
        var fire = PaidLeave.Town.Flamess.Flames("fire", new List<PaidLeave.Town.Seat> { new PaidLeave.Town.Seat { x = 0.3, h = 1 } });
        k.Want(((PaidLeave.Three.Mesh)fire.group.children[0]).material is PaidLeave.Three.MeshBasicMaterial, "a fire throws its glow on the ground");

        // The first aid bag on a hill.
        var hill = k.App.Files.Book.LevelOf("hillside");
        PaidLeave.Town.Terrain.SetTerrain(hill);
        double top = 0, hx = 0, hz = 0;
        for (var x = -60; x <= 60; x += 4)
            for (var z = -60; z <= 60; z += 4)
                if (PaidLeave.Town.Terrain.GroundY(x, z) is var h && h > top) (top, hx, hz) = (h, x, z);
        var (scene, body) = (new PaidLeave.Three.Scene(), new PaidLeave.Three.Group());
        scene.Add(body);
        body.position.Set(hx, top, hz);
        var aid = new PaidLeave.People.AidScene(scene);
        for (var i = 0; i < 2; i++) aid.Start(null, body, new PaidLeave.Three.Vector3(hx + 1, top + 1.3, hz), false);
        var bag = scene.children.First(c => c != body && c.visible);
        k.Want(top > 0.5 && Math.Abs(bag.position.y - PaidLeave.Town.Terrain.GroundY(bag.position.x, bag.position.z)) < 0.01, $"the bag stands on the hill ({bag.position.y:0.00} of {top:0.00} m)");

        // The drone mission (Eric, Jan 1: "unplayable because of too much lag"): its voices pushed each other out and were unpacked without end.
        k.App.Alone("real-drone-shoplifters", Seed);
        k.App.Play.TestInput = Rough.Of(k.App.Play, Seed);
        Unpacked.Clear();
        for (var i = 0; i < 90 && !Sim.FpvRules.FpvFlying(k.App.Play.World); i++) k.Turn(1, null);
        k.Turn(25, null);
        k.App.Play.TestInput = null;
        k.Want(Sim.FpvRules.FpvFlying(k.App.Play.World) && Unpacked.Count > 50 && Unpacked.Values.Sum(n => n - 1) < 5, $"in the air every voice is unpacked once ({Unpacked.Count} recordings, {Unpacked.Values.Sum(n => n - 1)} times more)");

        // The man in the library stays down when he shows his hands.
        k.App.Desk.Start(Call("real-third-time-today", Seed));
        k.App.Desk.Mode = "play";
        k.App.Play.Input.Resume();
        k.Turn(1, null);
        var w = k.App.Play.World;
        foreach (var order in new[] { "hands", "hands", "hands", "stop", "turn" })
        {
            Sim.Commands.IssueCommand(w, order);
            k.App.Play.Advance(1.5);
            k.Want(w.driver.state == "standing" && w.driver.stage.body == "lie" && !w.driver.facingAway, $"told \"{order}\" the man in the library stays down ({w.driver.state}, {w.driver.stage.body}, will {w.driver.compliance:0})");
        }
        k.App.Menus.ToMenu();

        // What hangs on a wall is a thing of its own, and little of the room is. (Doors and the dark sheets on a wall go with it, and those reach the floor.)
        k.App.Desk.Start(Call("bar-fight", Seed));
        k.App.Desk.Mode = "play";
        k.Turn(1, null);
        int hung = 0, walls = 0, corners = 0, all = 0;
        k.App.Views.scene.Traverse(o =>
        {
            if (o is not PaidLeave.Three.Mesh m) return;
            var n = (int)(m.geometry.attributes.position?.count ?? 0);
            all += n;
            if (o.name == PaidLeave.Town.Hung.Wall) walls++;
            if (o.name != PaidLeave.Town.Hung.Name) return;
            (hung, corners) = (hung + 1, corners + n);
        });
        k.Want(hung > 0 && walls > 0 && corners < all / 4, $"{hung} meshes of what hangs, {corners} of {all} corners; {walls} of walls");
        k.App.Menus.ToMenu();
        k.Want(File.Exists(k.Content + "/../packages/client/public/menu/calls/data-center.webp"), "the data center has its picture");

        // By day in town it is day outside an open front door too.
        foreach (var id in new[] { "case-duck-pond-accords", "noise-complaint" })
        {
            k.App.Desk.Start(Call(id, Seed));
            k.App.Desk.Mode = "play";
            k.Turn(1, null);
            w = k.App.Play.World;
            var sky = PaidLeave.Sim.SharedTimeOfDay.CallTime(new Sim.CallTimeIncident { when = w.incident.when, env = w.incident.env, clock = w.incident.clock }, new Place { id = w.level.id });
            k.Want(sky != null, $"{id} has the sky of its hour");
            k.App.Menus.ToMenu();
        }

        // The talk list leaves the taser's readout free.
        var at = PaidLeave.Front.OffFaces.ClearSpot(new[] { (728d, 410d), (874d, 410d) }, 190, 134, new List<PaidLeave.Front.Box> { new PaidLeave.Front.Box(770, 445, 858, 510) });
        k.Want(at == 1, "the talk list moves off the taser's readout");

        // A ticket for somebody who was stopped for nothing in particular.
        var ticket = Sim.Commands.Filled(Sim.Commands.COMMANDS["ticket"].text, new Sim.Table<string>());
        k.Want(ticket == "I'm writing you a ticket.", $"a ticket without a reason: \"{ticket}\"");

        // Pulling a car over is a stop at any hour; with none to run the car drives on. It was taken out of the street, and nothing happened.
        foreach (var (time, call) in new[] { ("day", "traffic-stop"), ("dusk", "traffic-stop"), ("night", "traffic-stop"), ("day", "bar-fight") })
        {
            var s = Sim.ShiftRules.CreateShift(k.App.Files.Book.LevelOf("neighborhood"), new Sim.ShiftOpts { seed = 12, time = time, driverMode = "random", twists = "random", length = 600, names = new List<string> { "Unit 12" }, incidents = k.App.Files.ShiftCalls.FindAll(c => c.id == call) });
            void Go() => Sim.ShiftRules.StepShift(s, new List<Sim.PlayerInput> { Sim.WorldRules.EmptyInput(Sim.ShiftRules.ShiftWorld(s)) });
            Go();
            s.nextCallAt = 1e9;
            var car = s.patrol.cars.Find(c => c.ai?.mode == "drive");
            car.ai.mode = "stopped";
            Go();
            if (call == "traffic-stop")
            {
                k.Want(s.call?.incident.id == "traffic-stop" && s.call.time == time, $"a car pulled over by {time} is a traffic stop");
                typeof(Sim.ShiftRules).GetMethod("CloseCall", System.Reflection.BindingFlags.NonPublic | System.Reflection.BindingFlags.Public | System.Reflection.BindingFlags.Static).Invoke(null, new object[] { s });
                k.Want(s.radio.Exists(l => l.text == "Unit 12, clear from the traffic stop.") && !s.radio.Exists(l => l.text.Contains("on view")), $"and the radio says so: \"{s.radio[^1].text}\"");
            }
            else k.Want(s.call == null && s.patrol.cars.Contains(car) && car.ai.mode == "drive", "with no stop to run the car stays in the street and drives on");
        }
    }

    // ---- Buttons ----

    /// A real click of the mouse in the middle of it; false when something else lies over it.
    static string lastHit = "";
    static bool Hit(El e)
    {
        var r = e.GetBoundingClientRect();
        double x = r.X + r.W / 2, y = r.Y + r.H / 2;
        if (x < 0 || y < 0 || x > 1280 || y > 720) return false;
        var got = false;
        lastHit = "nothing";
        void Heard(Happening h) => got = true;
        void Any(Happening h) => lastHit = h.Target is El o ? Name(o) : "?";
        e.AddEventListener("click", Heard);
        Doc.Root.AddEventListener("click", Any);
        PageWindow.Move(x, y);
        PageWindow.Button(0, true);
        PageWindow.Button(0, false);
        e.RemoveEventListener("click", Heard);
        Doc.Root.RemoveEventListener("click", Any);
        return got;
    }
    static string Name(El e)
    {
        if (e.Id != "") return "#" + e.Id;
        var t = string.Join(" ", e.TextContent.Split((char[])null, StringSplitOptions.RemoveEmptyEntries));
        return $"{e.Tag}.{e.ClassName} '{(t.Length > 40 ? t[..40] : t)}'";
    }
    /// What the player sees, as words: for "did that do anything".
    static string Page(Kit k) => k.App.Desk.Mode + k.App.Desk.Now.World + k.App.Desk.Now.Shift + string.Join("|", Doc.QueryAll("*").Where(e => e.GetBoundingClientRect().W > 0).Select(e => e.Id + e.ClassName + string.Join(",", e.Attributes.Select(a => a.name + a.value)) + (e.Children.Any() ? "" : e.TextContent) + (e.Tag is "input" or "select" or "textarea" ? e.Value + e.Checked : ""))) + k.App.Play.Input.Paused + k.Browsed();

    /// The graphics in the settings: every choice there is changes what is drawn, and Auto and High are as sharp as the window.
    static void Graphics(Kit k)
    {
        var (preset, scale, shadows) = (Doc.ById("qualitySel"), Doc.ById("gfxScale"), Doc.ById("gfxShadows"));
        void Pick(El e, string v) { e.Value = v; e.Tell("change"); Clock.Settle(); k.Turn(0.07, null); }
        QualityPreset Now() => k.App.Graphics;
        k.Want(scale.Options.Count == 4 && scale.Options.All(o => Js.ParseFloat(o.Value) <= 1), "no sharpness is offered that Unity does not draw");
        foreach (var name in new[] { "high", "ultra", "auto" })
        {
            Pick(preset, name);
            k.Want(Now().Part == 1 && Now().ShadowMap >= 2048 && scale.Value == "1", $"{name} is as sharp as the window ({Now().Key}, the list says {scale.Value})");
        }
        Pick(shadows, "1024");
        k.Want(Now().Part == 1 && Now().ShadowMap == 1024, $"softer shadows alone leave the sharpness as it is ({Now().Key})");
        foreach (var o in scale.Options.Select(o => o.Value).ToList())
        {
            Pick(scale, o);
            k.Want(Js.Str(Now().Part) == o && scale.Value == o, $"sharpness {o} is drawn at {Now().Part}");
        }
        Pick(preset, "auto");
    }

    public static void Buttons(Kit k)
    {
        Graphics(k);
        var said = new HashSet<string>();
        var luck = new Random((int)Seed);
        var (tried, did, under) = (new SortedDictionary<string, int>(), new HashSet<string>(), new SortedDictionary<string, int>());
        var over = new Dictionary<string, string>();
        var trail = new Queue<string>();
        var playing = 0;
        for (var n = 0; n < 400; n++)
        {
            var mode = k.App.Desk.Mode;
            // In a call for a while: then the pause, whose buttons are like any others.
            if (mode == "play" && !k.App.Play.Input.Paused && ++playing % 3 == 0) PageWindow.Key("Escape", true);
            if (mode == "video" && luck.Next(6) == 0) k.App.Video.Videos.Exit();
            var all = Seen("button, select, input, summary, a, textarea").Where(e => !e.Disabled && e.Id != "quitBtn" && e.Id != "hostBtn" && e.Type != "file").ToList();
            if (all.Count == 0) { k.Turn(0.3, null); continue; }
            // What was pressed least comes first, or nobody ever gets to the far ends.
            var e = all.OrderBy(x => tried.GetValueOrDefault(Name(x)) + luck.NextDouble() * 3).First();
            var name = Name(e);
            tried[name] = tried.GetValueOrDefault(name) + 1;
            trail.Enqueue(name);
            if (trail.Count > 6) trail.Dequeue();
            var (before, bad) = (Page(k), k.Faults());
            try
            {
                if (e.Tag == "select" && e.Options.Count > 0) { e.Value = e.Options[luck.Next(e.Options.Count)].Value; e.Tell("input"); e.Tell("change"); }
                else if (e.Type == "range") { e.Value = Js.Str(Js.Num(e.Min) + luck.NextDouble() * (Js.Num(e.Max) - Js.Num(e.Min))); e.Tell("input"); e.Tell("change"); }
                else if (e.Types) { e.Focus(); PageWindow.Type("Ab"); e.Tell("change"); }
                else if (!Hit(e))
                {
                    var r = e.GetBoundingClientRect();
                    if (r.X + r.W / 2 is >= 0 and <= 1280 && r.Y + r.H / 2 is >= 0 and <= 720) { under[name] = under.GetValueOrDefault(name) + 1; over[name] = lastHit; }
                    if (e.IsConnected) e.Click();
                }
                Clock.Settle();
                k.Turn(0.07, null);
                if (Page(k) != before) did.Add(name);
                k.Turn(k.App.Desk.Mode == "menu" ? 0.1 : 0.4, null);
                Read(k, "the page", string.Join("\n", Seen("*").Where(x => !x.Children.Any()).Select(x => x.TextContent)), said);
            }
            catch (Exception x) { k.Want(false, $"{name}: {x}"); }
            if (k.Faults() != bad) Console.WriteLine($"     after: {string.Join(" > ", trail)}");
        }
        Console.WriteLine($"{tried.Count} different things pressed, {tried.Values.Sum()} times");
        foreach (var (name, times) in tried) if (!did.Contains(name)) Console.WriteLine($"DEAD {name}: pressed {times}x and nothing changed");
        foreach (var (name, times) in under) Console.WriteLine($"UNDER {name}: {times}x a click did not get to it, but to {over[name]}");
    }

    // ---- Shifts, the horde, keys and saves ----

    public static void Modes(Kit k, string only)
    {
        bool On(string part) => only == "" || only == part;
        var said = new HashSet<string>();
        var app = k.App;
        string Mode() => app.Desk.Mode;
        void Until(Func<bool> done, int most) { for (var i = 0; i < most && !done(); i++) { app.Play.Advance(1); k.Turn(0.07, null); if (i % 20 == 0) { Look(k, "a shift", said); Read(k, "the display", app.Play.DisplayReads(), said); } } }
        void Bot(bool go)
        {
            var bot = Sim.Chaos.ChaosBot(Seed);
            app.Play.TestInput = null;
            app.Play.Autopilot = !go ? null : (shift, w) =>
            {
                var to = shift != null && shift.call == null ? shift.calls.Find(c => c.state == "enRoute") : null;
                if (to == null)
                {
                    // The answer key with nothing to answer signs off in free roam.
                    var keys = bot(w, 0);
                    if (shift?.opts.freeRoam == true && !shift.calls.Exists(c => c.state == "offered")) keys.answer = false;
                    return keys;
                }
                // (Somebody in a seat is put back into it with every step.)
                foreach (var car in w.cars) if (car.seats.IndexOf(0) is var seat && seat >= 0) car.seats[seat] = -1;
                (w.officer.seated, w.officer.pos) = (null, new Sim.Vec3(to.at));
                return Sim.WorldRules.EmptyInput(w);
            };
        }
        void Press(string id)
        {
            var b = Doc.ById(id);
            k.Want(b != null, $"there is a button {id}");
            b?.Click();
            Clock.Settle();
            k.Turn(0.5, null);
        }
        void Leave()
        {
            Bot(false);
            if (Mode() == "video") { app.Video.Videos.Exit(); k.Turn(0.3, null); }
            if (Mode() == "play") { PageWindow.Key("Escape", true); k.Turn(0.2, null); k.Want(app.Desk.Now.Paused, "Escape pauses"); Press("pauseQuit"); Press("pauseYes"); }
            else if (Mode() != "menu") app.Menus.ToMenu();
            k.Turn(0.3, null);
            k.Want(Mode() == "menu", $"back at the title screen ({Mode()})");
        }
        void End(string what, int most)
        {
            Bot(true);
            Until(() => Mode() != "play", most);
            Bot(false);
            var s = app.Play.Shift;
            k.Want(Mode() != "play", $"{what} comes to its end ({Mode()}, {s?.t:0} s)");
            if (Mode() == "play" && s != null) Console.WriteLine($"     it stands at step {Sim.RideAlong.RideAlongStep(s)}, in a call {s.call != null}, calls {string.Join(",", s.calls.Select(c => c.state))}, the officer at {app.Play.World.officer.pos.x:0.0} {app.Play.World.officer.pos.z:0.0}");
            if (Mode() == "video") { k.Turn(4, null); app.Video.Videos.Exit(); k.Turn(0.3, null); }
            if (Mode() == "review") { k.Turn(0.3, null); var text = Doc.ById("review").TextContent; Read(k, what + ", the report", text, said); k.Want(text.Length > 150, $"{what}: a report of {text.Length} letters"); }
        }

        if (On("keys"))
        {
            // Every key, in a call and in a car; then a pause, a restart and out.
            Press("shiftBtn");
            k.Want(Mode() == "play" && app.Desk.Now.Shift != 0, "a Patrol Shift starts");
            k.Turn(1, null);
            foreach (var round in new[] { "on patrol", "in a call" })
            {
                if (round == "in a call") { Leave(); app.Desk.Start(Call("bar-fight", Seed)); app.Desk.Mode = "play"; app.Play.Input.Resume(); k.Turn(1, null); }
                var at = app.Play.World.officer.pos.x + app.Play.World.officer.pos.z;
                PageWindow.Key("KeyW", true); k.Turn(1.5, null); PageWindow.Key("KeyW", false);
                k.Want(Math.Abs(app.Play.World.officer.pos.x + app.Play.World.officer.pos.z - at) > 0.3, $"{round}: W walks");
                foreach (var (action, _, code) in Keys.Actions.Concat(new[] { ("1", "", "Digit1"), ("2", "", "Digit2"), ("3", "", "Digit3"), ("4", "", "Digit4"), ("5", "", "Digit5"), ("6", "", "Digit6"), ("7", "", "Digit7"), ("8", "", "Digit8"), ("tab", "", "Tab"), ("space", "", "Space"), ("mute", "", "KeyM"), ("enter", "", "Enter"), ("F8", "", "F8") }))
                {
                    var bad = k.Faults();
                    PageWindow.Key(code, true); k.Turn(0.15, null); PageWindow.Key(code, false); k.Turn(0.15, null);
                    PageWindow.Key(code, true); k.Turn(0.8, null); PageWindow.Move(640, 360, 40, 25); k.Turn(0.1, null); PageWindow.Key(code, false); k.Turn(0.3, null);
                    // (A shot ends the call soon enough, and a click may press a button of the review.)
                    foreach (var b in Mode() == "play" ? new[] { 0, 1, 2 } : new int[0]) { PageWindow.Button(b, true); k.Turn(0.1, null); PageWindow.Button(b, false); k.Turn(0.1, null); }
                    if (Mode() != "play")
                    {
                        Console.WriteLine($"     over after the key for {action} ({Mode()})");
                        app.Menus.ToMenu(); k.Turn(0.3, null);
                        app.Desk.Start(Call("traffic-stop", Seed)); app.Desk.Mode = "play"; app.Play.Input.Resume(); k.Turn(0.5, null);
                    }
                    Look(k, round, said);
                    Read(k, round + ", the display", app.Play.DisplayReads(), said);
                    if (k.Faults() != bad) Console.WriteLine($"     after the key for {action}");
                    if (app.Desk.Now.Paused) { app.Play.Input.Resume(); k.Turn(0.2, null); }
                }
            }
            k.Want(Mode() == "play", "still in the call after every key");
            Leave();
        }
        if (On("pause"))
        {
            Press("startBtn");
            k.Want(Mode() == "play", "the start button");
            k.Turn(2, null);
            var seed = app.Desk.Now.Seed;
            PageWindow.Key("Escape", true); k.Turn(0.3, null);
            var t = app.Desk.Now.T; k.Turn(1, null);
            k.Want(app.Desk.Now.T == t, "time stands still in the pause");
            Press("pauseSame"); Press("pauseYes");
            k.Want(Mode() == "play" && app.Desk.Now.Seed == seed && !app.Desk.Now.Paused, $"the same again ({Mode()}, {app.Desk.Now.Seed} and {seed}, paused {app.Desk.Now.Paused})");
            PageWindow.Key("Escape", true); k.Turn(0.3, null);
            Press("pauseResume");
            k.Want(!app.Desk.Now.Paused, "resume goes on");
            Leave();

        }
        foreach (var (what, id, most) in new[] { ("the ride-along", "rideBtn", 1500), ("the Spike Strip", "spikeBtn", 900), ("the data center", "swarmBtn", 1500), ("a shift", "shiftBtn", 3000) })
        {
            if (!On(id)) continue;
            Press(id);
            k.Want(Mode() == "play", $"{what} starts");
            k.Turn(3, null);
            End(what, most);
            Leave();
        }
        // Big crowds as a player gets them: from the menu, with the settings as they come (films and timings start their calls another way).
        if (On("crowd"))
        {
            var was = (Sim.Gather.On, Sim.Gather.Share, app.Menus.Settings.Mission);
            (Sim.Gather.On, Sim.Gather.Share) = (true, 0.5);
            int Crowd() => app.Play.World?.civilians.Count(c => c.mob != null) ?? 0;
            k.Want(app.Menus.Settings.Driver == new PaidLeave.Front.Settings().Driver, "the settings are as they come");
            app.Menus.Settings.Mission = "bar-fight";
            Press("startBtn");
            k.Want(Mode() == "play" && app.Play.World.incident.id == "bar-fight" && Crowd() > 5, $"a bar fight from the menu has its onlookers ({Crowd()})");
            Leave();
            app.Menus.Settings.Mission = was.Mission;
            Press("shiftBtn");
            Bot(true);
            Until(() => Mode() != "play" || Crowd() > 0, 900);
            Bot(false);
            k.Want(Mode() == "play" && Crowd() > 5, $"and so has a call in a shift from the menu ({app.Play.World?.incident.id}, {Crowd()})");
            Leave();
            (Sim.Gather.On, Sim.Gather.Share) = (was.On, was.Share);
        }
        if (On("roam"))
        {
            Press("roamBtn");
            k.Want(Mode() == "play", "free roam starts");
            Bot(true); Until(() => Mode() != "play", 300); Bot(false);
            k.Want(Mode() == "play" && app.Desk.Now.Shift != 0, $"free roam goes on ({Mode()}, {app.Play.Shift?.t:0} s, {(Mode() == "review" ? Doc.ById("review").TextContent[..260] : "")})");
            Leave();
        }
        if (On("horde"))
        {
            app.Desk.Start(Json.Object(("mission", "bar-fight"), ("seed", Seed), ("driverMode", "comply"), ("twists", "random"), ("ragdoll", "floppy"), ("horde", true)));
            app.Desk.Mode = "play"; app.Play.Input.Resume();
            k.Turn(8, null);
            k.Want(app.Play.Captions().All(c => c.who != "DISPATCH"), "the horde: the bar fight's radio call stays out of it");
            k.Want(PlayFacts.Hints(app.Play.World).State == "gone" && PlayFacts.Quick(app.Play.World).Lines.Length == 0, "the horde: nobody to pat down or talk to");
            End("the horde", 900);
            Leave();

        }
        // The daily, and what is kept of everything.
        var daily = Seen("#dailyStrip button").FirstOrDefault() ?? Doc.ById("dailyStrip");
        daily?.Click(); k.Turn(0.3, null);
        var save = new SortedDictionary<string, string>();
        k.Turn(1, null);
        foreach (var f in Directory.GetFiles(k.Made + "/saves")) save[Path.GetFileName(f)] = $"{new FileInfo(f).Length}";
        Console.WriteLine("     saved: " + string.Join(", ", save.Select(x => $"{x.Key} {x.Value}")));
        k.Want(only != "" && only != "shiftBtn" || SaveData.Load().Count("shifts") > 0 && SaveData.Load().Count("calls") > 0, $"the career is on the disk: {SaveData.Load().Count("shifts")} shifts, {SaveData.Load().Count("calls")} calls, {SaveData.Load().Xp} XP");
    }

    // ---- Co-op ----

    /// Everything as the host sees it, with real lines and so in real time.
    public static void Room(Kit k, LanCheck.RealRoom ours)
    {
        var app = k.App;
        var said = new HashSet<string>();
        var watch = Stopwatch.StartNew();
        LanCheck.Player friend = null;
        bool Until(Func<bool> done, double seconds)
        {
            for (var end = watch.Elapsed.TotalSeconds + seconds; watch.Elapsed.TotalSeconds < end;)
            {
                var at = watch.Elapsed.TotalSeconds;
                friend?.Turn(at);
                k.Turn(0.034, null);
                if (done()) return true;
                var rest = 1 / 30.0 - (watch.Elapsed.TotalSeconds - at);
                if (rest > 0) Thread.Sleep((int)(rest * 1000));
            }
            return false;
        }
        void Press(string id)
        {
            var b = Doc.ById(id);
            k.Want(b != null && b.GetBoundingClientRect().W > 0 && !b.Disabled, $"the button {id} can be pressed ({b?.GetBoundingClientRect().W}, {b?.Disabled}, {b?.Hidden}, {b?.Closest("[hidden]")?.Id})");
            b?.Click();
            Clock.Settle();
        }
        // By the title screen's own buttons.
        void ToCoop()
        {
            for (var i = 0; i < 4 && Seen("button").FirstOrDefault(e => e.ClassName.Contains("back")) is { } back; i++) { back.Click(); Until(() => false, 0.3); }
            if (!Seen("[data-go='coop']").Any()) Press("playBtn");
            Until(() => false, 0.3);
            Seen("[data-go='coop']").FirstOrDefault()?.Click();
        }
        string Mode() => app.Desk.Mode;
        int Off() => ours.Coop.Lag.Summary().Resyncs + friend.Coop.Lag.Summary().Resyncs;
        string Errors() => string.Join(" | ", friend.Errors.Take(3));
        string Says() => Doc.ById("coopStatus").TextContent;
        bool Both() => ours.Coop.Status == CoopStatus.Playing && friend.Coop.Status == CoopStatus.Playing;

        ToCoop();
        Until(() => false, 0.5);
        Press("lanHostBtn");
        k.Want(Until(() => ours.Coop.Code.Length == 4, 6), $"a room: {ours.Coop.Code} ({Says()})");
        Until(() => false, 0.5);
        var code = Doc.ById("lobbyCode").TextContent;
        var (room, host) = LanUi.ReadJoinCode(code);
        k.Want(room == ours.Coop.Code && host != null, $"the code to pass on: {code}");
        if (host == null) return;
        friend = new LanCheck.Player(app.Files, LanUi.Ws(new LanUi.Host("127.0.0.1", host.Port)), 1.3);
        friend.Coop.Join(room, "Ben");
        k.Want(Until(() => ours.Coop.Players.Count == 2, 6), "a friend comes in");
        Until(() => false, 0.5);
        k.Want(Doc.ById("lobbyPlayers").TextContent.Contains("Ben"), "and is in the list");

        Press("coopStart");
        k.Want(Until(() => Both() && Mode() == "play", 10), $"the call starts for both ({Mode()}) {Errors()}");
        var me = app.Play.World.officer.pos.x + app.Play.World.officer.pos.z;
        PageWindow.Key("KeyW", true); Until(() => false, 1.5); PageWindow.Key("KeyW", false);
        k.Want(Math.Abs(app.Play.World.officer.pos.x + app.Play.World.officer.pos.z - me) > 0.3, "W walks here too");
        for (var i = 0; i < 5; i++) { Until(() => false, 2); Look(k, "co-op", said); Read(k, "the display in co-op", k.Display() + app.Play.DisplayReads(), said); }
        k.Want(app.Play.World.officers.Count == 2, $"{app.Play.World.officers.Count} officers");
        k.Want(Off() == 0 && Errors() == "", $"both games the same: {Off()} times not {Errors()}");
        PageWindow.Key("Escape", true); Until(() => false, 0.5);
        k.Want(app.Desk.Now.Paused && Seen("#pauseVoice").Any(), "the pause, with the friend's voice in it");
        Read(k, "the pause in co-op", string.Join(" ", Seen("#pause *").Where(x => !x.Children.Any()).Select(x => x.TextContent)), said);
        Press("pauseResume");
        friend.Break();
        k.Want(Until(() => friend.Coop.Status != CoopStatus.Playing, 5) && Until(Both, 12), $"the friend drops out and is back {Errors()}");

        // To its end by the same bot, as far as the host's keys go.
        var bot = Sim.Chaos.ChaosBot(Seed);
        app.Play.Autopilot = (_, x) => bot(x, 0);
        var over = Until(() => Mode() != "play", 30);
        app.Play.Autopilot = null;
        if (over)
        {
            k.Want(Mode() == "review", $"the review after the call ({Mode()})");
            Until(() => false, 1);
            Read(k, "the review in co-op", Doc.ById("review").TextContent, said);
            var b = Seen("#review button").FirstOrDefault(e => e.TextContent.Contains("watch", StringComparison.OrdinalIgnoreCase));
            k.Want(b != null, "the video can be watched together");
            b?.Click();
            Until(() => false, 4);
            k.Want(Mode() == "video", $"the video runs ({Mode()})");
            Read(k, "the video in co-op", k.Display(), said);
            app.Video.Videos.Exit();
            Until(() => false, 0.5);
        }
        else
        {
            Console.WriteLine("     the call was not over in time; the host leaves it");
            PageWindow.Key("Escape", true); Until(() => false, 0.4);
            Press("pauseQuit"); Press("pauseYes");
            Until(() => Mode() == "menu", 5);
        }
        k.Want(Off() == 0 && Errors() == "", $"still the same: {Off()} times not {Errors()}");
        foreach (var (what, id) in new[] { ("a shift together", "coopShift"), ("free roam together", "coopRoam") })
        {
            if (!Seen("#" + id).Any()) { ToCoop(); Until(() => false, 0.5); }
            Press(id);
            k.Want(Until(() => Both() && Mode() == "play" && friend.Coop.Shift != null, 15), $"{what} ({Mode()}, {ours.Coop.Status}, {friend.Coop.Status}) {Errors()} {Says()}");
            Until(() => false, 6);
            Look(k, what, said);
            k.Want(Off() == 0 && Errors() == "", $"{what}: {Off()} times not the same {Errors()}");
            PageWindow.Key("Escape", true); Until(() => false, 0.4);
            Press("pauseQuit"); Press("pauseYes");
            k.Want(Until(() => Mode() == "menu" && friend.Coop.Status != CoopStatus.Playing, 6), $"the host ends it for both ({Mode()}, {friend.Coop.Status})");
            Until(() => false, 0.5);
        }
        // Here the friend hosts nothing: he leaves, and then so do we.
        friend.Coop.Leave();
        k.Want(Until(() => ours.Coop.Players.Count == 1, 5), "the friend leaves");
        if (!Seen("#leaveBtn").Any()) { ToCoop(); Until(() => false, 0.5); }
        Press("leaveBtn");
        k.Want(Until(() => Seen("#lanHostBtn").Any(), 5), $"and the room is closed ({Says()})");

        // A new room, for what follows.
        Press("lanHostBtn");
        k.Want(Until(() => ours.Coop.Code.Length == 4, 6), $"another room: {ours.Coop.Code} ({Says()})");
        (room, host) = LanUi.ReadJoinCode(Doc.ById("lobbyCode").TextContent);
        friend = new LanCheck.Player(app.Files, LanUi.Ws(new LanUi.Host("127.0.0.1", host.Port)), 1.3);
        friend.Coop.Join(room, "Ben");
        k.Want(Until(() => ours.Coop.Players.Count == 2, 6), "the friend comes in again");
        // Somebody goes in the middle of a call. The friend: it goes on without him.
        void Call()
        {
            if (!Seen("#coopStart").Any()) { ToCoop(); Until(() => false, 0.5); }
            Press("coopStart");
            k.Want(Until(() => Both() && Mode() == "play", 10), $"another call ({Mode()}, {ours.Coop.Status}, {friend.Coop.Status}) {Says()}");
            Until(() => false, 1);
        }
        Call();
        friend.Coop.Leave();
        var t0 = app.Play.World.t;
        Until(() => false, 2);
        k.Want(Mode() == "play" && app.Play.World.t > t0 + 1, $"the friend leaves a call and it goes on ({Mode()}, {app.Play.World?.t - t0:0.0} s)");
        // Us, by a button that is hidden then.
        Doc.ById("leaveBtn").Click();
        Until(() => false, 1);
        k.Want(Mode() == "menu" && Says() == "You left the room.", $"we leave in the middle of a call ({Mode()}: {Says()})");
        var line = Doc.ById("coopStatus").GetBoundingClientRect();
        k.Want(line.H > 0 && line.Y > 0 && line.Y + line.H < 720, $"and the line that says so is on the screen ({line.Y:0} to {line.Y + line.H:0} of 720)");
        if (Environment.GetEnvironmentVariable("SHOTS") != null) k.Shot("left-the-room");
        // The friend hosts, we are on his call, and he closes the room; then again, and his line is cut without a word.
        string no = null;
        foreach (var told in new[] { true, false })
        {
            using var his = new LanServer(app.Files, e => no = e.ToString());
            LanUi.Host at = null;
            his.HostLan((h, why) => (at, no) = (h, why));
            k.Want(at != null, $"the friend hosts {no}");
            if (at == null) return;
            var local = new LanUi.Host("127.0.0.1", at.Port);
            friend = new LanCheck.Player(app.Files, LanUi.Ws(local), 1.3);
            friend.Also = his.Turn;
            friend.Coop.Host("Ben", Json.Object(("incidentId", "traffic-stop")));
            k.Want(Until(() => friend.Coop.Code.Length == 4, 5), "his room");
            Server.Use(LanUi.Ws(local));
            ours.Coop.Join(friend.Coop.Code, "Ann");
            k.Want(Until(() => friend.Coop.Players.Count == 2, 5), "we are in it");
            friend.Coop.Start(Json.Object(("incidentId", "traffic-stop"), ("seed", 12)));
            k.Want(Until(() => Both() && Mode() == "play", 10), $"on his call ({Mode()})");
            Until(() => false, 1);
            if (told)
            {
                his.StopLan();
                k.Want(Until(() => Mode() == "menu", 5), $"he closes the room: we are in the menu ({Mode()}: {Says()})");
                k.Want(Says().StartsWith("The room is gone"), $"and know why: {Says()}");
            }
            else
            {
                friend.Coop.Leave();
                t0 = app.Play.World.t;
                Until(() => false, 2);
                k.Want(Mode() == "play" && app.Play.World.t > t0 + 1 && ours.Coop.IsHost, $"only he leaves: it goes on and we are the host ({Mode()}, {app.Play.World?.t - t0:0.0} s, {ours.Coop.IsHost})");
                friend.Also = null;
                ours.Cut();
                Until(() => false, 2);
                var hud = Doc.ById("coopHud");
                k.Want(!hud.Hidden && hud.TextContent.StartsWith("Connection lost"), $"the line is cut: {hud.TextContent}");
                PageWindow.Key("Escape", true); Until(() => false, 0.5);
                Press("pauseQuit"); Press("pauseYes");
                k.Want(Until(() => Mode() == "menu", 5) && ours.Coop.Status == CoopStatus.Idle, $"and Esc gets us out ({Mode()}, {ours.Coop.Status})");
            }
            Server.Use(null);
        }
    }

    public static void Done(Kit k)
    {
        foreach (var m in k.Missing) Console.WriteLine("MISSING " + m);
        lock (k.Quiet) foreach (var (what, n) in k.Quiet) Console.WriteLine($"QUIET {n}x {what}");
        k.Want(k.Faults() == 0, $"{k.Faults()} faults in all");
    }
}
