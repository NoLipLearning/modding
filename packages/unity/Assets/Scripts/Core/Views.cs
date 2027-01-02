using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Animals;
using PaidLeave.CarPaint;
using PaidLeave.GameSound;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using PaidLeave.Views;

namespace PaidLeave.Core
{
    using Joint = PaidLeave.People.Joint;
    using Seen = PaidLeave.People.Seen;
    using Color = PaidLeave.Three.Color;
    using FlashLights = PaidLeave.Views.FlashLights;
    using GroundLimbs = PaidLeave.Views.GroundLimbs;
    using ILook = PaidLeave.Sim.ILook;
    using Hit = PaidLeave.Sim.Hit;
    using IPerson = PaidLeave.People.IPerson;
    using Look = PaidLeave.Sculpting.Look;
    using Mesh = PaidLeave.Three.Mesh;
    using Outfit = PaidLeave.Sculpting.Outfit;
    using Quaternion = PaidLeave.Three.Quaternion;
    using Scene = PaidLeave.Three.Scene;
    using SceneProps = PaidLeave.Views.SceneProps;
    using SpikeStrips = PaidLeave.Views.SpikeStrips;
    using RoadworkView = PaidLeave.Views.RoadworkView;
    using Skeleton = PaidLeave.Sim.Skeleton;
    using Terrain = PaidLeave.Town.Terrain;
    using Vector3 = PaidLeave.Three.Vector3;

    /// What the old game had Unity do in its place (`elsewhere`), for whoever puts the game together. Anything left out is done the browser's way.
    public sealed class ViewsLent
    {
        /// Another level is going to be on show, before anything is built or moves in it.
        public Action<Level> level;
        public IHaze haze;
        public IWreckGround wrecks;
        public IMuzzleFlame flame;
        public IRainElsewhere rain;
        /// Smoke, steam, water and fire in the air.
        public IAirFx air;
        /// Chips, sparks, glass and dust off a crash.
        public IChips chips;
        /// Falls on Unity's physics (`Install()` comes before the first level is built); null: the rules' own bodies.
        public Ragdolls falls;
        /// Reads the dog's model; null: the models folder.
        public Func<string, byte[]> file;
    }

    /// Everybody and everything a call shows (views.ts). The posing is in People/Poses, each kind of thing has a view of its own in Views.
    public sealed class Views : IViews
    {
        /// A raccoon hanging on to your own chest: this far in front of the camera, and its feet this far under it (m).
        const double LENS_OUT = 0.36, LENS_DOWN = 0.44;
        /// Where on somebody a punch lands: this high, and this far out of their face, toward the fist (m).
        const double JAW_UP = 1.3, JAW_OUT = 0.2;
        /// How far off somebody sitting indoors is drawn (m): across the street and through the window, no more.
        const double RESIDENTS_SEEN = 40;
        /// How long a hit shows on the face of somebody who is on their feet (again), and how long a tased face shakes.
        const double SORE_S = 1.5, TASED_FACE = 5;
        const int SPARE_MAX = 48;

        static Look Dress(int skin, int top, int bottom, int hair) => new Look { skin = skin, top = top, bottom = bottom, hair = hair };
        static readonly Look[] WALKER_LOOKS =
        {
            Dress(0xd1a07e, 0x4a5a3a, 0x2a2c34, 0x3b2618), Dress(0x6e4630, 0x8a3a2a, 0x3a3a44, 0x0f0c0a), Dress(0xe0b896, 0x2f4d6a, 0x4a3d2c, 0x8a6a3a),
            Dress(0x9a6a4a, 0xb8b4a8, 0x24262c, 0x1a1410), Dress(0xc59374, 0x5a2a5a, 0x3a3226, 0x2a2018),
        };
        static readonly Look[] CIV_LOOKS =
        {
            Dress(0xd1a07e, 0x6b2a2a, 0x3a3a44, 0x3b2618), Dress(0x6e4630, 0x2f5d7a, 0x24262c, 0x0f0c0a), Dress(0xe0b896, 0x8a7a52, 0x4a3d2c, 0x8a6a3a),
        };
        static readonly Look EXTRA_LOOK = Dress(0xc9a07a, 0x3a2a20, 0x22252a, 0x241a12);
        /// The ambulance crew in white uniform shirts.
        static readonly Look[] MEDIC_LOOKS = { Medical(0xc59374, 0x2a2018), Medical(0x7a5038, 0x0f0c0a) };
        static Look Medical(int skin, int hair)
        {
            var l = Dress(skin, 0xf2f4f6, 0x1b1f27, hair);
            (l.gloves, l.outfit, l.outfitName) = (true, Outfit.medic, "medic");
            return l;
        }
        static readonly Look HANDLER_LOOK = Handling();
        static Look Handling()
        {
            var l = Dress(0x8d5a3b, 0x1d2b4f, 0x1a2440, 0x1a1410);
            l.vest = true;
            return l;
        }
        static readonly Dictionary<string, DogBody.Mode> MODES = new Dictionary<string, DogBody.Mode>(StringComparer.OrdinalIgnoreCase);
        static Views()
        {
            foreach (DogBody.Mode m in Enum.GetValues(typeof(DogBody.Mode))) MODES[m.ToString()] = m;
        }

        /// The rules' look, for the people who sculpt.
        public static Look Dressed(ILook o)
        {
            if (o == null) return null;
            string Some(string s) => string.IsNullOrEmpty(s) ? null : s;
            var outfit = Some(o.outfit);
            return new Look
            {
                skin = (int)o.skin, top = (int)o.top, bottom = (int)o.bottom, hair = (int)o.hair,
                outfitName = outfit, outfit = outfit == null ? Outfit.none : Enum.TryParse(outfit, out Outfit k) ? k : Outfit.other,
                build = Some(o.build), hat = Some(o.hat), hairdo = Some(o.hairdo),
                glasses = o.glasses == true, old = o.old == true, barefoot = o.barefoot == true, woman = o.sex == "f",
            };
        }
        /// The same for two people dressed alike.
        static string Key(Look l) => l == null ? "" :
            $"{l.skin},{l.top},{l.bottom},{l.hair},{l.outfitName},{l.build},{l.hat},{l.hairdo},{l.glasses},{l.old},{l.barefoot},{l.woman},{l.vest},{l.gloves},{l.strapped},{l.bare},{l.big},{l.left},{l.right}";
        static List<Look> AllDressed(IReadOnlyList<ILook> looks)
        {
            var all = new List<Look>();
            if (looks != null) foreach (var l in looks) all.Add(Dressed(l));
            return all;
        }

        // ---- What there is ----

        public Scene scene { get; } = new Scene();
        public PerspectiveCamera camera { get; } = new PerspectiveCamera(74, 16.0 / 9, 0.03, 400);
        public LevelOnShow level { get; private set; }
        public IPerson driver { get; }
        public IPerson officer { get; }
        public IReadOnlyList<IPerson> extras => others;
        public IReadOnlyList<IPerson> civilians => bystanders;
        public IReadOnlyList<IPerson> teammates => mates;
        /// The two medics, for the checks.
        public IReadOnlyList<IPerson> Medics => medics;
        public IReadOnlyList<IPerson> Walkers => walkers;

        /// The cars' springs, for whoever connects the computers of a co-op call.
        public SprungCars Springs => springs;
        /// What flies off crashed cars, for the checks; null without `Smash.On`.
        public SmashFx Crashes => cars.smash;
        /// For checks: what came off a car and does not lie still yet.
        public IEnumerable<string> Restless => cars.Restless;
        public readonly Ragdolls Falls;

        readonly IPeople people;
        readonly Mouths mouths;
        readonly ViewsLent lent;
        readonly double maxAniso;
        Level levelData;
        NightLook look;
        /// The whole level as built, and the call's few additions on top of it, if any.
        LevelView whole, additions;

        readonly Rain rain;
        readonly UnderfootView underfoot;
        readonly GroundLimbs groundLimbs;
        readonly SceneProps props;
        readonly MovingCars cars;
        internal PaidLeave.Three.Group PatrolAt(double x, double z) => cars.PatrolAt(x, z);
        readonly SprungCars springs;
        readonly TyreSmoke tyreSmoke;
        readonly Clods clods;
        readonly SpikeStrips strips;
        readonly CrashFx crashes;
        readonly BoomFx booms;
        readonly RoadworkView roadwork;
        readonly MessView mess;
        readonly RamFx ram;
        readonly FleetView fleet;
        readonly LitterView litter;
        readonly FireDepartment fireDept;
        readonly DogCarry dogCarry;
        readonly FpvDrone racer;
        readonly MedicKit medicKit;
        readonly GurneyView gurney;
        readonly HitStars hitStars;
        readonly FlashLights flashes;
        readonly AnimalGround animalGround;
        readonly OtherFaces faces;
        readonly Gaze attention = new Gaze();
        readonly OfficerPosing posing = new OfficerPosing();

        readonly List<IPerson> others = new List<IPerson>(), bystanders = new List<IPerson>(), mates = new List<IPerson>();
        readonly HeadRoom headRoom = new HeadRoom();
        readonly List<IPerson> patients = new List<IPerson>();
        readonly List<IPerson> medics = new List<IPerson>(), walkers = new List<IPerson>(), motorists = new List<IPerson>();
        readonly List<WalkerPosing> walks = new List<WalkerPosing>();
        /// Who each passer-by is dressed as: somebody who belongs there, one of the road men, or nobody special.
        readonly List<object> walkerWas = new List<object>();
        readonly List<IPerson> all = new List<IPerson>();
        /// Bodies built ahead of a call, by look.
        readonly Dictionary<string, List<IPerson>> spare = new Dictionary<string, List<IPerson>>();
        double walkedAt;
        RaccoonView raccoons;
        SwarmView drones;
        DogView dog;
        IPerson handler;
        Group warmKit;
        /// Whose eyes the picture is seen through.
        int? worn;
        /// A runner's pants between his ankles and the dog's teeth: wide at the ankles, a twist at the mouth.
        readonly Mesh pull;
        readonly MeshToonMaterial cloth;

        string mateKey = "", extraKey = "";
        /// Your own officer, seen in the video: the body of your seat in the uniform you picked.
        int seat;
        (int top, int bottom)? uniform;
        string speechScene = "";
        double speechSeed;
        IReadOnlyList<CivilianDef> civDefs = Array.Empty<CivilianDef>();
        List<Look> civLooks = new List<Look>();
        /// Which officer spoke last, and when each suspect was last tased.
        int talker;
        readonly Dictionary<int, double> tasedAt = new Dictionary<int, double>();
        /// When anybody who is not a suspect was first hit, and when it killed them, by id.
        readonly Dictionary<string, (double hurt, double dead)> wasHit = new Dictionary<string, (double, double)>();

        // Used again in every picture.
        TypesFrame now;
        readonly Dictionary<string, GazePerson> there = new Dictionary<string, GazePerson>(), known = new Dictionary<string, GazePerson>();
        readonly List<GroundLimbs.Lying> lost = new List<GroundLimbs.Lying>();
        readonly List<FrameCars> moving = new List<FrameCars>(), driven = new List<FrameCars>();
        readonly Table<double> glass = new Table<double>();
        readonly List<IncidentSwarmTargets> after = new List<IncidentSwarmTargets>();
        List<Sim.Litter> littered;
        readonly List<Items.Litter> lies = new List<Items.Litter>();
        readonly Vector3 _v = new Vector3(), _teeth = new Vector3(), _ankle = new Vector3(), _ankleR = new Vector3(), _eye = new Vector3();
        static readonly Vector3 UP = new Vector3(0, 1, 0);
        readonly Func<string, string> lyingFace, soreFace;
        readonly Func<int, Seen> hears;
        readonly Func<int, RaccoonPack.Perch> perch;

        /// `first`: the level to begin with. `mouths`: who is saying what (the sound's). `world`: the call that is played, or null (a video of one that is over). `lent`: what Unity does better, or null.
        public Views(Level first, double maxAniso, IPeople people, Mouths mouths, Func<World> world, ViewsLent lent = null)
        {
            (this.maxAniso, this.people, this.mouths, this.lent, levelData) = (maxAniso, people, mouths, lent ?? new ViewsLent(), first);
            lent = this.lent;
            Falls = lent.falls;
            // What the town leaves to others, before the first street is built: cars that stand about, and furniture that can be knocked over.
            PaidLeave.CarPaint.Standing.Hook();
            Falls?.Install();
            this.lent.level?.Invoke(first);
            faces = new OtherFaces(mouths);
            glances = new Glances((i, f) => PlaceBystander(bystanders[i], i, f), (i, f) => Falls?.Limp(Id(civDefs, i), f, f.civilians[i].body));
            scene.Add(ShadowWarmer());
            underfoot = new UnderfootView(scene);
            whole = Build(first);
            level = new LevelOnShow(whole);
            camera.rotation.order = "YXZ";
            scene.Add(camera);
            rain = new Rain(scene, camera, lent.rain);
            driver = people.Make(Dress(0x8a5a3c, 0x2d3138, 0x2b3552, 0x14110f), scene);
            officer = people.Make(OfficerDress(0), scene);
            officer.Bones.root.visible = false;
            officer.Bones.gun.visible = true;
            animalGround = new AnimalGround(() => levelData, OffWalls.CarsNow);
            groundLimbs = new GroundLimbs(scene, people);
            props = new SceneProps(scene);
            springs = new SprungCars(world);
            cars = new MovingCars(scene, springs);
            Cars.Sinks = Smash.On ? 0.55f : 0.28f;
            Cars.Drops = Smash.On;
            if (Smash.On) cars.Panels(world);
            if (Smash.On && lent.chips != null) cars.smash = new SmashFx(scene, lent.chips, lent.air?.Puffs(SmashFx.Most));
            tyreSmoke = new TyreSmoke(scene, lent.air?.Puffs(44));
            clods = new Clods(scene);
            cars.smokes = (c, t) => tyreSmoke.From(c.pos.x, c.pos.z, c.yaw, t);
            cars.digs = (c, t) => clods.Throw(c.pos.x, c.pos.z, c.yaw, c.speed, t);
            strips = new SpikeStrips(scene);
            crashes = new CrashFx(scene, lent.haze);
            booms = new BoomFx(scene, lent.haze, lent.wrecks);
            roadwork = new RoadworkView(scene);
            mess = new MessView(scene, lent.air);
            mess.SetLevel(first);
            ram = new RamFx(scene, lent.haze);
            fleet = new FleetView(scene, n => lent.air?.Puffs(n));
            litter = new LitterView(scene);
            fireDept = new FireDepartment(scene, people, faces, lent.air, Falls);
            fireDept.Glances = glances;
            fireDept.SetLevel(first);
            dogCarry = new DogCarry(scene);
            racer = new FpvDrone(scene, Suspect);
            cloth = Style.ToonUnique(new ToonOpts { color = 0xffffff });
            pull = new Mesh(new CylinderGeometry(0.035, 0.13, 1, 9, 3), cloth) { visible = false, castShadow = true };
            scene.Add(pull);
            gurney = PaintedCars.Gurney(scene);
            gurney.group.visible = false;
            medicKit = new MedicKit(scene, BodyWith, Terrain.GroundY);
            hitStars = new HitStars(scene);
            flashes = new FlashLights(scene, lent.flame);
            lyingFace = id => wasHit.ContainsKey(id) ? LyingFace(id) : null;
            soreFace = SoreFace;
            hears = i => attention.Hears("f" + i, now.t, 501 + i);
            perch = Perch;
        }

        // ---- The level ----

        LevelView Build(Level next, Additions only = null)
        {
            var v = new LevelView(next, maxAniso, scene, look, only);
            Hills.Set(next);
            OffWalls.SetWalls(next);
            if (only == null)
            {
                AtRest.Settle(v);
                Impacts.Ready(v.root);
            }
            return v;
        }

        void Rebuild(Level next)
        {
            var shadow = level.shadowMapSize;
            additions?.Dispose();
            additions = null;
            whole.Dispose();
            levelData = next;
            whole = Build(next);
            level = new LevelOnShow(whole);
            level.SetShadowMapSize(shadow);
        }

        public void SetLevel(Level next)
        {
            Finish();
            PutLevel(next);
        }
        void PutLevel(Level next)
        {
            props.Apply(null, new List<SimEvent>(), 0);
            if (next == levelData) return;
            lent.level?.Invoke(next);
            fireDept.SetLevel(next);
            mess.SetLevel(next);
            // A call that only parks cars and hangs lamps on the map already on show: keep the town and add just those.
            // Building everything anew froze the game for a moment on arrival.
            var more = SharedLevel.SiteExtrasOf(next);
            var onBase = SharedLevel.SiteExtrasOf(levelData)?.@base ?? levelData;
            if (next != onBase && more?.@base != onBase)
            {
                Rebuild(next);
                return;
            }
            var shadow = level.shadowMapSize;
            additions?.Dispose();
            additions = null;
            levelData = next;
            OffWalls.SetWalls(next);
            if (more != null && next != onBase)
            {
                additions = Build(next, new Additions { props = more.props, lights = more.lights, parent = whole.root, lamps = whole.lamps });
                additions.SetShadowMapSize(shadow);
            }
            level = new LevelOnShow(whole, additions);
        }

        // ---- A place that is built beside the game ----

        /// `SetPlace` only notes what is asked for: it is built on a thread of its own while the game asks `Built` once a picture and leaves
        /// everything here alone.
        public bool Aside;
        Action plan;
        /// `begun`: the last one that was started, also when another place was asked for since.
        System.Threading.Tasks.Task building, begun;
        public bool Building => plan != null;
        public bool Built(Action<Exception> wrong)
        {
            if (plan == null) return true;
            building ??= begun = System.Threading.Tasks.Task.Run(plan);
            // The pictures meanwhile are only a card, so wait here rather than let Unity do it: Unity fills the spare time of a picture with tidying
            // up memory, and every thread stands still for that, the one that builds too.
            try { if (!building.Wait(12)) return false; }
            catch (AggregateException) { }
            if (building.Exception is { } e) wrong?.Invoke(e.InnerException ?? e);
            Finish();
            return true;
        }
        /// Whoever can't wait for it.
        public void Finish()
        {
            if (plan == null) return;
            var (todo, was) = (plan, building);
            (plan, building) = (null, null);
            try { was?.Wait(); }
            catch (AggregateException) { was = null; }
            // Not begun, or it went wrong there: here, then.
            if (was == null) todo();
        }
        public void SetPlace(NightLook next, string time, bool ownClock, Level to)
        {
            // All of it is there already.
            if (plan == null && next == look && time == TimeOfDay.RenderTime() && to == levelData)
            {
                Place(next, time, ownClock, to, false);
                return;
            }
            // Another one is still being built: this one comes after it, on the same thread, and nobody waits here.
            if (!Aside) Finish();
            // (Only while it runs: a finished one would keep its place in memory.)
            var before = begun?.IsCompleted == false ? begun : null;
            var wrong = begun?.IsFaulted == true;
            begun = before;
            var tries = 0;
            building = null;
            plan = () =>
            {
                var anew = tries++ > 0 || wrong;
                try { before?.Wait(); }
                catch (AggregateException) { anew = true; }
                Place(next, time, ownClock, to, anew);
            };
            if (!Aside) Finish();
        }
        /// `SetLook` and `SetLevel` with the town built once instead of twice. `anew`: whatever is on show is not to be relied on.
        void Place(NightLook next, string time, bool ownClock, Level to, bool anew)
        {
            var same = !anew && next == look && time == TimeOfDay.RenderTime();
            TimeOfDay.SetRenderTime(time, ownClock);
            if (!same)
            {
                look = next;
                rain.rain.visible = look?.rain == true;
                var ground = SharedLevel.SiteExtrasOf(to)?.@base ?? to;
                if (ground != levelData)
                {
                    lent.level?.Invoke(ground);
                    fireDept.SetLevel(ground);
                    mess.SetLevel(ground);
                }
                Rebuild(ground);
            }
            PutLevel(to);
            // The furniture's models too, which would otherwise wait for the first picture.
            Falls?.Built();
        }

        public void SetLook(NightLook next, string time = null, bool ownClock = false)
        {
            Finish();
            var same = next == look && time == TimeOfDay.RenderTime();
            TimeOfDay.SetRenderTime(time, ownClock);
            if (same) return;
            look = next;
            rain.rain.visible = look?.rain == true;
            Rebuild(levelData);
        }

        // ---- Who is in the call ----

        static Look OfficerDress(int i)
        {
            var l = OfficerLooks.OfficerLook(i);
            l.glasses = OfficerLooks.Glasses(i);
            return l;
        }

        void DressOwn()
        {
            var l = OfficerDress(seat);
            if (uniform is { } u) (l.top, l.bottom) = u;
            officer.SetLook(l);
        }

        public void SetUniform(double top, double bottom)
        {
            uniform = ((int)top, (int)bottom);
            DressOwn();
        }

        public void SetDriverLook(ILook look) => driver.SetLook(Dressed(look));

        // ---- Made a picture later ----

        /// A call begins whose bystanders could not be made on the way there: there was hardly any way. Whoever is in front of the officer is made
        /// first, with the picture dark for as long as that takes, the others in the pictures after it (`MakeNext`). All of a crowd at once held
        /// that picture up for a fifth of a second.
        public bool Soon
        {
            get => soon;
            set
            {
                soon = value;
                // The helper begins at the other end.
                if (!value && later.Count > 0) people.SculptAhead(Enumerable.Reverse(later).Select(x => x.look).ToList());
            }
        }
        bool soon;
        /// Stands in the row for everybody who is still to be made. Never seen.
        IPerson nobody;
        readonly List<(int i, Look look)> later = new List<(int, Look)>();

        /// Those the officer has before them first, nearest first: up to `Near` ms of them. Then a few ms of the others a picture.
        public bool MakeNext(TypesFrame f, OfficerFrame eye)
        {
            if (later.Count == 0) return false;
            var since = System.Diagnostics.Stopwatch.StartNew();
            (double far, bool seen) At(int i)
            {
                if (f.civilians == null || i >= f.civilians.Count || eye == null) return (1e9, false);
                double dx = f.civilians[i].pos.x - eye.pos.x, dz = f.civilians[i].pos.z - eye.pos.z, far = Math.Sqrt(dx * dx + dz * dz);
                return (far, far < 3 || -Math.Sin(eye.yaw) * dx - Math.Cos(eye.yaw) * dz > far * 0.25);
            }
            bool Near((double far, bool seen) a) => a.seen && a.far < 25;
            var line = later.Select(x => (x.i, x.look, at: At(x.i))).OrderBy(x => x.at.seen ? 0 : 1).ThenBy(x => x.at.far).ToList();
            foreach (var (i, look, at) in line)
            {
                while (people.Prebuild(look)) { }
                Put(i, look);
                if (since.Elapsed.TotalMilliseconds > (Near(at) ? NearTime : LaterTime)) break;
            }
            // Once they have all been there it is over: turning round makes no dark picture.
            return missing = missing && line.Exists(x => Near(x.at) && later.Exists(y => y.i == x.i));
        }
        const double NearTime = 50, LaterTime = 5;
        bool missing;

        void Put(int i, Look look)
        {
            later.RemoveAll(x => x.i == i);
            var h = people.Make(look, scene);
            h.Bones.gun.visible = h.Bones.phone.visible = false;
            bystanders[i] = h;
        }
        void MakeAll()
        {
            foreach (var (i, look) in later.ToList()) Put(i, look);
        }

        public void SetSpeechScene(string id, double seed = 0)
        {
            (speechSeed, speechScene) = (seed, id);
            tasedAt.Clear();
            wasHit.Clear();
            attention.Clear();
            mouths.Clear();
        }

        static void EmptyHands(IPerson h) => h.Bones.gun.visible = h.Bones.knife.visible = h.Bones.phone.visible = false;
        void Drop(List<IPerson> list)
        {
            foreach (var h in list) if (h != nobody) h?.Dispose();
            list.Clear();
        }

        /// Somebody who looks like this: built ahead if there is one, else built now.
        IPerson Take(Look look, bool soon = false)
        {
            if (!spare.TryGetValue(Key(look), out var list) || list.Count == 0)
            {
                if (!Soon || !soon) return people.Make(look, scene);
                if (nobody == null)
                {
                    nobody = people.Make(OfficerDress(0), scene);
                    nobody.Bones.root.visible = false;
                }
                return nobody;
            }
            var h = list[list.Count - 1];
            list.RemoveAt(list.Count - 1);
            h.Bones.root.visible = true;
            return h;
        }

        static bool Alike(List<Look> a, List<Look> b)
        {
            if (a.Count != b.Count) return false;
            for (var i = 0; i < a.Count; i++) if (Key(a[i]) != Key(b[i])) return false;
            return true;
        }

        public void SetCivilians(IReadOnlyList<CivilianDef> defs, IReadOnlyList<ILook> looks = null)
        {
            if (!Soon) MakeAll();
            defs ??= Array.Empty<CivilianDef>();
            var dressed = AllDressed(looks);
            if (defs == civDefs && Alike(dressed, civLooks)) return;
            Drop(bystanders);
            later.Clear();
            missing = true;
            (civDefs, civLooks) = (defs, dressed);
            for (var i = 0; i < defs.Count; i++)
            {
                var l = (i < dressed.Count ? dressed[i] : null) ?? Dressed(defs[i].look as ILook) ?? CIV_LOOKS[i % CIV_LOOKS.Length];
                var h = Take(l, true);
                if (h == nobody) later.Add((i, l));
                h.Bones.gun.visible = h.Bones.phone.visible = false;
                bystanders.Add(h);
            }
        }

        public void SetExtras(IReadOnlyList<ILook> looks)
        {
            var dressed = AllDressed(looks);
            var key = string.Join("|", dressed.ConvertAll(Key)) + "#" + dressed.Count;
            if (key == extraKey || extraKey == "" && dressed.Count == 0) return;
            extraKey = key;
            Drop(others);
            foreach (var l in dressed)
            {
                var h = Take(l ?? EXTRA_LOOK);
                EmptyHands(h);
                others.Add(h);
            }
        }

        public void SetTeammates(IReadOnlyList<string> names, int me, IReadOnlyList<ILook> looks = null)
        {
            var key = me + "|" + string.Join("|", names) + "|";
            if (looks != null) foreach (var l in looks) key += l?.top + "|";
            if (key == mateKey) return;
            mateKey = key;
            if (seat != Math.Max(0, me))
            {
                seat = Math.Max(0, me);
                DressOwn();
            }
            Drop(mates);
            for (var i = 0; i < names.Count; i++)
            {
                if (i == me)
                {
                    mates.Add(null);
                    continue;
                }
                var other = looks != null && i < looks.Count ? looks[i] : null;
                var h = people.Make(Dressed(other) ?? OfficerDress(i), scene);
                EmptyHands(h);
                h.Bones.gun.visible = other == null;
                h.Bones.root.Add(NameTag(names[i]));
                mates.Add(h);
            }
        }

        public IReadOnlyList<IPerson> People()
        {
            all.Clear();
            all.Add(driver);
            all.Add(officer);
            all.AddRange(others);
            all.AddRange(bystanders);
            all.AddRange(mates);
            all.AddRange(medics);
            all.AddRange(fireDept.Crew);
            all.AddRange(walkers);
            all.Add(handler);
            return all;
        }

        static Look Big(Look l)
        {
            var big = l.Copy();
            big.big = true;
            return big;
        }

        public void SetBig(bool on)
        {
            // A head nobody has sculpted yet takes a moment, and there can be twenty people: so one a picture, and only for who is there to be seen.
            foreach (var h in People())
            {
                if (h == null || on && (h.Look.big || !h.Bones.root.visible)) continue;
                if (on && people.Prebuild(Big(h.Look))) return;
                h.SetBig(on);
            }
        }

        // ---- Made ahead ----

        public bool PrewarmBody(IReadOnlyList<ILook> looks)
        {
            var dressed = AllDressed(looks);
            var keys = dressed.ConvertAll(Key);
            for (var i = 0; i < dressed.Count; i++)
            {
                // One body for each look asked for, counting those already waiting.
                var want = keys.FindAll(k => k == keys[i]).Count;
                var waiting = 0;
                foreach (var l in spare.Values) waiting += l.Count;
                if (!spare.TryGetValue(keys[i], out var have)) spare[keys[i]] = have = new List<IPerson>();
                if (have.Count >= want || waiting >= SPARE_MAX) continue;
                var h = people.Make(dressed[i], scene);
                h.Bones.root.visible = false;
                have.Add(h);
                return true;
            }
            return false;
        }

        /// The ambulance crew, the dog and the fire department may turn up halfway through any call.
        static List<Look> Crews()
        {
            var list = new List<Look> { OfficerDress(1) };
            list.AddRange(MEDIC_LOOKS);
            list.Add(HANDLER_LOOK);
            list.AddRange(FireDepartment.CrewLooks);
            return list;
        }

        public bool PrewarmShapes(IReadOnlyList<ILook> looks)
        {
            foreach (var l in AllDressed(looks)) if (people.Prebuild(l)) return true;
            foreach (var l in Crews()) if (people.Prebuild(l)) return true;
            var made = dog != null;
            BringDog();
            return !made;
        }

        public bool PrewarmBig(IReadOnlyList<ILook> looks)
        {
            foreach (var l in AllDressed(looks)) if (people.Prebuild(Big(l))) return true;
            if (people.Prebuild(Big(OfficerDress(0)))) return true;
            foreach (var h in walkers) if (people.Prebuild(Big(h.Look))) return true;
            foreach (var l in MEDIC_LOOKS) if (people.Prebuild(Big(l))) return true;
            return false;
        }

        public void DropPrewarmed()
        {
            foreach (var list in spare.Values) Drop(list);
            spare.Clear();
        }

        /// These people turn up soon: their bodies are made beside the game.
        public void SculptAhead(IReadOnlyList<ILook> looks) => people.SculptAhead(looks.Select(Dressed).ToList());

        public void ReadyForAnything()
        {
            BringDog();
            people.SculptAhead(Crews());
            if (warmKit != null) return;
            // Somebody with small holes in an arm and a leg and a wound in the chest, the ambulance, and what its crew brings.
            var hurt = new Group();
            var h = people.Make(OfficerDress(1), hurt);
            h.Carve(Joint.Spine, new Vector3(0, 0.15, 0.1), 0.03, 1);
            h.Carve(Joint.Neck, new Vector3(0, 0.15, 0.1), 0.02, 1);
            h.Carve(Joint.ElbowL, new Vector3(0, -0.1, 0.04), 0.008, 1);
            h.Carve(Joint.KneeL, new Vector3(0, -0.1, 0.04), 0.008, 1);
            h.Bones.neck.Add(MedicKit.OxygenMask());
            PaintedCars.Ambulance(hurt);
            PaintedCars.Gurney(hurt);
            scene.Add(warmKit = WarmKit.Create(hurt, NameTag("")));
        }

        /// The dog and his handler: made on the way to a call, out of sight, so that his arrival stalls nothing.
        void BringDog()
        {
            if (dog != null) return;
            dog = new DogView(scene, animalGround, lent.file);
            handler = people.Make(HANDLER_LOOK, scene);
            EmptyHands(handler);
            dog.root.visible = handler.Bones.root.visible = false;
        }

        // ---- Whose body ----

        IPerson Suspect(int si) => si == 0 ? driver : si > 0 && si <= others.Count ? others[si - 1] : null;
        static IPerson At(IReadOnlyList<IPerson> list, string number) =>
            int.TryParse(number, out var i) && i >= 0 && i < list.Count ? list[i] : null;
        IPerson Bystander(string id)
        {
            for (var i = 0; i < civDefs.Count; i++) if (civDefs[i].id == id) return i < bystanders.Count ? bystanders[i] : null;
            return null;
        }

        /// Whoever has this id (emsPatient.ts in the rules gives them out).
        IPerson BodyWith(string id)
        {
            if (id == "driver") return driver;
            if (id.StartsWith("extra", StringComparison.Ordinal) && int.TryParse(id.Substring(5), out var e)) return e > 0 ? Suspect(e) : null;
            var at = id.IndexOf(':');
            if (at >= 0)
            {
                var n = id.Substring(at + 1);
                switch (id.Substring(0, at))
                {
                    case "walker": return At(walkers, n);
                    case "fire": return At(fireDept.Crew, n);
                    case "officer": return At(mates, n);
                }
            }
            return Bystander(id);
        }

        public IPerson BodyHit(Hit hit)
        {
            if (hit?.kind == "driver") return Suspect((int)(hit.si ?? 0));
            return hit?.kind == "civilian" ? BodyHit(hit.id) : null;
        }
        IPerson BodyHit(string id)
        {
            if (id == "k9:handler") return handler;
            if (id.StartsWith("medic:", StringComparison.Ordinal)) return At(medics, id.Substring(6));
            if (id.StartsWith("fire:", StringComparison.Ordinal)) return At(fireDept.Crew, id.Substring(5));
            if (id.StartsWith("officer:", StringComparison.Ordinal)) return At(mates, id.Substring(8));
            var wi = (int)Raycast.WalkerIndex(id);
            return wi >= 0 ? wi < walkers.Count ? walkers[wi] : null : Bystander(id);
        }

        // ---- Events ----

        public void AnimalHit(SimEvent e)
        {
            if (e.type == "swarmHit" || e.type == "swarmBoom") (drones ??= new SwarmView(scene, n => lent.air?.Puffs(n))).Event(e);
            else if (e.type == "critterHit") (raccoons ??= new RaccoonView(scene, animalGround)).Hit(e);
            else if (e.type == "k9Hit")
            {
                BringDog();
                dog.Hit(e);
            }
        }

        public void OfficerAct(SimEvent e)
        {
            attention.Note(e);
            fireDept.Note(e);
            if (e.type == "cmd" || e.type == "ask" || e.type == "speak" && e.who as string == "officer") talker = (int)(e.oi ?? 0);
            else if (e.type == "tased") tasedAt[(int)(e.si ?? 0)] = e.t;
            else if (e.type == "civilianHit")
            {
                var was = wasHit.TryGetValue(e.id, out var w) ? w : (double.PositiveInfinity, double.PositiveInfinity);
                wasHit[e.id] = (Math.Min(was.Item1, e.t), e.dead == true ? Math.Min(was.Item2, e.t) : was.Item2);
            }
            else if (e.type == "officerHit")
            {
                var id = Others.OfficerWho(e.oi ?? 0);
                wasHit[id] = (e.t, e.hp <= 0 ? e.t : double.PositiveInfinity);
            }
            // On their feet again.
            else if (e.type == "officerUp" && wasHit.TryGetValue(Others.OfficerWho(e.oi ?? 0), out var hurt)) wasHit[Others.OfficerWho(e.oi ?? 0)] = (hurt.Item1, double.PositiveInfinity);
            // Somebody new.
            else if (e.type == "hordeSpawn") wasHit.Remove(e.id);
            posing.Note(e);
            // With real hands on him nobody only reaches out.
            if (e.type == "pulled" && Holds.haul != null) return;
            if (e.type == "punch" && e.by as string != "officer") return;
            var by = e.type == "officerUp" ? e.by is double d ? (int)d : 0 : (int)(e.oi ?? 0);
            posing.Act(by, e.type == "punch" ? PaidLeave.People.OfficerAct.OfPunch(e.phase == "windup", e.hand, e.t, e.kind as string)
                : e.type == "beat" ? PaidLeave.People.OfficerAct.OfBeat(e.hands, e.@do, e.t)
                : PaidLeave.People.OfficerAct.Of(e.type, e.t, e.self == true, e.result == "pet", e.kind as string));
        }

        /// A fist on somebody's jaw: the head goes, the hat with it, and a star says where it landed.
        void Struck(double t, IPerson h, Vector3 from, double k, double side)
        {
            var at = h.Bones.root.position;
            double dx = at.x - from.x, dz = at.z - from.z;
            var l = Math.Sqrt(dx * dx + dz * dz);
            if (l == 0) l = 1;
            h.Jolt(t, k, dx, dz, 1.5, side);
            h.Dressed.KnockOff(t, dx, dz);
            hitStars.Add(t, new Vector3(at.x - dx / l * JAW_OUT, at.y + JAW_UP, at.z - dz / l * JAW_OUT));
        }

        public void Jolt(SimEvent e)
        {
            // A beanbag shoves harder than a round does, and it takes the hat along.
            if (e.type == "beanbag")
            {
                var h = e.id == "driver" ? Suspect((int)(e.si ?? 0)) : e.id == null ? null : BodyHit(e.id);
                if (h == null || e.dir == null) return;
                var at = h.Bones.root.position;
                h.Jolt(e.t, 1.8, e.dir.x, e.dir.z, SharedMath.Clamp((e.b.y - at.y - 0.5) / 0.36, 0, 1.6));
                if (e.zone == "head") h.Dressed.KnockOff(e.t, e.dir.x, e.dir.z, "all");
            }
            else if (e.type == "shot" && e.hit is Hit hit && (hit.kind == "driver" || hit.kind == "civilian"))
            {
                var h = BodyHit(hit);
                if (h == null) return;
                var at = h.Bones.root.position;
                var yaw = h.Bones.root.rotation.y;
                var side = (hit.p.x - at.x) * Math.Cos(yaw) - (hit.p.z - at.z) * Math.Sin(yaw);
                h.Jolt(e.t, hit.zone == "head" ? 1.3 : hit.zone == "torso" ? 1 : 0.6, e.dir.x, e.dir.z,
                    SharedMath.Clamp((hit.p.y - at.y - 0.5) / 0.36, 0, 1.6), SharedMath.Clamp(side, -0.3, 0.3));
                // A head hit knocks the hat (and the glasses) off.
                if (hit.zone == "head") h.Dressed.KnockOff(e.t, e.dir.x, e.dir.z, "all");
            }
            else if (e.type == "brawlHit")
            {
                IPerson Who(string id) => id == "driver" ? driver : id == null ? null : Bystander(id);
                var h = Who(e.id);
                if (h != null) Struck(e.t, h, (Who(e.by as string) ?? driver).Bones.root.position, 1.1, Math.Floor(e.t * 30 + 0.5) % 2 != 0 ? 0.1 : -0.1);
            }
            else if (e.type == "punch" && e.phase == "land" && !(e.hit is null || e.hit is false) && e.by as string == "officer")
            {
                var id = e.target ?? "";
                var h = id == "driver" ? Suspect((int)(e.si ?? 0)) : BodyHit(id);
                if (h == null) return;
                var oi = (int)(e.oi ?? 0);
                var mate = oi < mates.Count ? mates[oi] : null;
                Struck(e.t, h, mate != null ? mate.Bones.root.position : camera.position, 1.3 * Combo.Weight(e.kind as string), e.hand == "L" ? -0.1 : 0.1);
            }
        }

        // ---- Faces ----

        static string Id(IReadOnlyList<CivilianDef> defs, int i) => i < defs.Count ? defs[i].id : null;
        /// On the ground: dead, or only hurt.
        string LyingFace(string id) => wasHit.TryGetValue(id, out var h) && now.t >= h.dead ? "out" : "pain";
        /// Shot in an arm or a leg and up again: it hurts for a good while, and after that it comes and goes.
        string SoreFace(string id)
        {
            if (id == null || !wasHit.TryGetValue(id, out var hit) || now.t < hit.hurt) return null;
            if (string.IsNullOrEmpty(now.arms?[id]) && string.IsNullOrEmpty(now.limps?[id])) return null;
            var s = now.t - hit.hurt;
            return s < 16 || s % 9 < 5 ? "pain" : null;
        }
        /// A bystander's face once they have been hit: hurt until they are up again, and still when they died of it.
        string CivFace(string id, bool lies)
        {
            if (id == null || !wasHit.TryGetValue(id, out var hit) || now.t < hit.hurt) return null;
            if (now.t >= hit.dead) return "out";
            return lies || now.t < hit.hurt + SORE_S ? "pain" : null;
        }
        /// On the ground or on the gurney: limp, or posed lying (older recordings).
        static bool CivLies(FrameCivilians c) => c.body != null || (c.pose.Count > 0 ? c.pose[0] : 1) < 0.35;

        /// How high their eyes were when last drawn.
        double EyesOf(IPerson h) => _eye.SetFromMatrixPosition(h.Bones.neck.matrixWorld).y + 0.29;
        /// The rules say "straight ahead" with a place that is no number.
        static XZ Aim(XZ gaze) => gaze != null && double.IsNaN(gaze.x) ? Gaze.Nothing : gaze;

        // ---- Everybody who can look or be looked at ----

        GazePerson Stand(string key, XZ at, double y, string side, bool gone = false, string sex = null)
        {
            if (!known.TryGetValue(key, out var p)) known[key] = p = new GazePerson();
            (p.x, p.z, p.y, p.side, p.@out, p.sex, p.armed, p.aim) = (at.x, at.z, y, side, gone, sex, false, null);
            there[key] = p;
            return p;
        }
        static string Sex(IPerson h) => h.Look.woman ? "f" : "m";
        readonly XZ _at = new XZ();
        XZ Spot(double x, double z)
        {
            (_at.x, _at.z) = (x, z);
            return _at;
        }

        void WhoIsThere(TypesFrame f)
        {
            there.Clear();
            for (var i = 0; i <= (f.others?.Count ?? 0); i++)
            {
                var o = i == 0 ? f.officer : f.others[i - 1];
                var p = Stand("o" + i, Spot(o.pos.x, o.pos.z), o.pos.y + (o.lying == true || !o.alive ? 0.3 : o.crouch ? 1 : 1.4), "officer", !o.alive);
                p.armed = o.alive && (o.weapon == 1 || o.weapon == 4) && o.aimBlend > 0.5;
                p.aim = o.yaw + Math.PI;
            }
            for (var i = 0; i <= others.Count; i++)
            {
                var d = SuspectIn(f, i);
                if (d == null) continue;
                var h = Suspect(i);
                Stand("s" + i, Spot(d.pos.x, d.pos.z), EyesOf(h), "suspect", d.ragdoll != null || d.face == "out", Sex(h)).armed = d.gunOut;
            }
            for (var i = 0; i < bystanders.Count; i++)
            {
                var c = f.civilians != null && i < f.civilians.Count ? f.civilians[i] : null;
                if (c == null || c.gone) continue;
                Stand("c:" + Id(civDefs, i), Spot(c.pos.x, c.pos.z), EyesOf(bystanders[i]), "other", c.body != null || CivFace(Id(civDefs, i), true) == "out", Sex(bystanders[i]));
            }
            for (var i = 0; i < (f.walkers?.Count ?? 0); i++)
            {
                var w = f.walkers[i];
                Stand("c:" + Raycast.WalkerId(i), Spot(w.pos.x, w.pos.z), w.down == true ? 0.3 : 1.4, "other", w.down == true || w.body != null, i < walkers.Count ? Sex(walkers[i]) : null);
            }
            if (f.ems?.medics != null)
            {
                var n = 0;
                foreach (var m in f.ems.medics)
                    if (m.down != true && m.body == null) Stand(n++ == 0 ? "m" : "m" + (n - 1), Spot(m.pos.x, m.pos.z), m.pos.y + 1.4, "other");
            }
            if (f.fireCrew?.men != null)
                foreach (var m in f.fireCrew.men) Stand("f" + m.i, Spot(m.x, m.z), 1.4, "other", m.body != null || m.act == "down");
            if (f.k9 != null) Stand("h", Spot(f.k9.handler.pos.x, f.k9.handler.pos.z), 1.4, "other");
        }

        static SightRulesBody SuspectIn(TypesFrame f, int i) => i == 0 ? f.driver : f.extras != null && i <= f.extras.Count ? f.extras[i - 1] : null;

        // ---- One body at a time ----

        static Skeleton Limb(double[] body) => body == null ? null : RagdollSkeleton.RagdollSkeleton_(new List<double>(body));
        Skeleton Limp(string who, TypesFrame f, List<double> body) => body == null || Falls == null ? null : Limb(Falls.Limp(who, f, body));

        void PlaceSuspect(IPerson h, SightRulesBody d, TypesFrame f, int n)
        {
            var slot = n == 0 ? SharedVoiceCast.SuspectSlot(speechScene, 0, d.personality) : SharedVoiceCast.SuspectSlot(speechScene, n);
            var seed = speechSeed + n;
            var shocked = tasedAt.TryGetValue(n, out var at) ? f.t - at : double.NegativeInfinity;
            var listens = (int)(d.listening?.officer ?? 0);
            var target = (listens > 0 && f.others != null && listens <= f.others.Count ? f.others[listens - 1] : f.officer).pos;
            var attentive = FramePosing.Attentive(d);
            var eyes = attention.Look("s" + n, f.t, seed, Aim(d.gaze), d.attends == true);
            var open = mouths.Read(slot);
            FramePosing.Suspect(h, d, f, n, seed, shocked, new FramePosing.Extra
            {
                voice = open & 3, look = eyes, eyes = EyesOf(h), real = Real, elsewhere = d.ragdoll != null ? Falls?.Body(n, f) : null,
            });
            h.SetLost(d.lost);
            h.Dressed.SetCuffs(d.cuffs == true);
            h.SetPants(d.pantsDown == true);
            h.Update(f.t);
            var b = h.Bones;
            b.gun.visible = d.gunOut;
            if (d.gunOut) h.Dressed.tools.Set(!string.IsNullOrEmpty(d.big) ? 4 : 1, 0, f.t, false, d.big);
            b.knife.visible = d.knifeOut == true;
            b.phone.visible = d.phoneOut;
            h.Dressed.carry.Hold(d.gunOut || d.knifeOut == true || d.phoneOut ? null : d.hold);
            h.Dressed.carry.Wear(d.wear);
            h.SetBare(d.wear != null && d.wear.Contains("bare"));
            h.SetBareHead(d.wear != null && d.wear.Contains("bareHead"));
            h.SetFace(new FaceInput
            {
                mood = d.face, opening = open, eyes = attentive ? Attention.EyeState(f.t, seed, d.pos, d.yaw, target, d.personality) : 0,
                // What they feel shows whatever their hands are doing: on the ground, on the phone, behind a knife.
                expression = d.ragdoll != null ? null : d.expression, t = f.t, speaking = mouths.Speaking(slot),
                shock = shocked >= 0 && shocked < TASED_FACE && d.face == "pain",
                gaze = d.ragdoll != null || d.phoneOut || d.face == "pain" ? null : eyes,
            });
            // All of that together can ask for more than a neck has.
            if (d.ragdoll == null) b.neck.rotation.y = SharedMath.Clamp(b.neck.rotation.y, -FramePosing.NECK, FramePosing.NECK);
            Holds.Body(n, h, f, d.ragdoll == null, d.cuffs == true);
        }

        /// A call made after a real video: its moves are the video's.
        bool Real => speechScene.StartsWith("real-", StringComparison.Ordinal);

        /// Who of a big crowd is posed anew in this picture (Core/Glances.cs).
        readonly Glances glances;

        void PlaceBystander(IPerson h, int i, TypesFrame f)
        {
            var c = f.civilians != null && i < f.civilians.Count ? f.civilians[i] : null;
            if (c == null || c.gone)
            {
                h.Bones.root.visible = false;
                return;
            }
            var id = Id(civDefs, i);
            var slot = speechScene + "/" + id;
            var seed = speechSeed + i + 51;
            var eyes = attention.Look("c:" + id, f.t, seed, Aim(c.gaze), c.attends == true);
            // Hit: no more faces from the script. The dead lie still, the hurt look it until they are up again.
            var blind = FramePosing.Blind(f, id);
            var face = CivFace(id, CivLies(c)) ?? (c.body != null || blind ? "pain" : SoreFace(id));
            var open = mouths.Read(slot);
            FramePosing.Civilian(h, c, f, id, face != null, new FramePosing.Extra { voice = open & 3, look = eyes, eyes = EyesOf(h), real = Real, elsewhere = Limp(id, f, c.body) });
            h.Update(f.t);
            h.SetFace(new FaceInput
            {
                mood = face, opening = open, eyes = c.body != null ? 0 : Attention.EyeState(f.t, seed, c.pos, c.yaw, f.officer.pos),
                expression = c.expression, t = f.t, speaking = mouths.Speaking(slot), gaze = c.phone ? null : eyes, blind = blind,
            });
            h.Bones.phone.visible = c.phone && c.body == null;
            h.Dressed.carry.Hold(c.phone || c.body != null ? null : c.hold);
            h.Dressed.carry.Wear(c.wear);
            h.SetBareHead(c.wear != null && c.wear.Contains("bareHead"));
            // A suit for two is a person twice as big; out of it they are themselves again.
            var suited = Inflatable.KindOf(c.wear) != null;
            h.Bones.root.scale.SetScalar(PaidLeave.People.Rig.Scale * (suited ? c.size ?? 1 : 1));
            if (suited) Inflatable.Show(h.Dressed.carry, c.air ?? 1, c.haze ?? 0, c.sick ?? 0, c.wet ?? 0, h.Rough > ((c.size ?? 1) > 1 ? 1 : 0));
            // Shrunk tight the cloth goes where they look, and their face is pressed flat on the window: a nose as long as ever would be through it.
            var tight = suited && c.air is { } left ? SharedMath.Clamp((0.75 - left) / 0.25, 0, 1) : 0;
            var neck = h.Bones.neck;
            neck.scale.z = 1 - 0.34 * tight;
            if (tight > 0)
            {
                double most = 0.12 + 0.6 * (1 - tight);
                (neck.rotation.x, neck.rotation.y, neck.rotation.z) = (SharedMath.Clamp(neck.rotation.x, -most, most), SharedMath.Clamp(neck.rotation.y, -most, most), SharedMath.Clamp(neck.rotation.z, -most, most));
            }
            if (suited)
            {
                Inflatable.KeepIn(h.Dressed.carry, neck, PaidLeave.People.Rig.NeckY);
                Inflatable.ArmsOut(h.Dressed.carry, h.Bones.arms, f.t);
            }
            else if (neck.position.z != 0) neck.position.Set(0, PaidLeave.People.Rig.NeckY, 0);
            Holds.Bystander(id, h, f, c.body == null);
        }

        public void DrawOfficer(IPerson h, int i, OfficerFrame o, TypesFrame f, bool recorded)
        {
            now = f;
            var who = Others.OfficerWho(i);
            var slot = i == talker ? Mouths.Officer : null;
            var open = faces.Mouth(slot);
            var up = PaidLeave.People.OfficerPosing.Up(o);
            var b = h.Bones;
            var flies = f.fpv != null && FpvRules.FpvPilot(f.fpv, i);
            b.gun.visible = o.alive && o.seated != true && o.weapon != 0 && !flies;
            var x = new FramePosing.Extra { voice = open & 3, elsewhere = o.seated == true ? null : Limp(who, f, o.body) };
            var wear = o.seated == true ? RiotGear.InCar(o.wear) : o.wear;
            if (wear != null && posing.NotYet(i, f.t) is { } inHand) wear = wear.FindAll(p => p != inHand);
            h.Dressed.carry.Wear(wear);
            h.Dressed.tools.Sprayer(RiotGear.HasFogger(o.wear));
            if (o.seated == true)
            {
                posing.Pose(h, i, o, f, levelData.doors, x);
                h.Update(f.t);
                h.SetFace(new FaceInput
                {
                    mood = o.alive ? CivFace(who, false) : "out", opening = open, expression = o.alive ? f.acting?[who]?.expression : null, t = f.t,
                    speaking = slot == null ? null : mouths.Speaking(slot),
                });
                return;
            }
            var shown = posing.Shown(i, o, f.t);
            h.Dressed.carry.Hold(up && o.bottle == true ? "extinguisher" : shown);
            h.Dressed.tools.Set(shown != null ? 0 : (int)o.weapon, o.recoil, f.t, recorded, o.lg);
            posing.Pose(h, i, o, f, levelData.doors, x);
            faces.Show(h, who, f, 501 + i, b.root.position.x, b.root.position.z, posing.Yaw, null, up ? CivFace(who, false) : o.lying == true ? "pain" : "out", slot);
            // After the pose: the box goes where his hands are now.
            FpvPilot.DressPilot(h, up && flies ? f.fpv : null, f.t);
            RiotGear.Steady(h.Dressed, posing.Yaw);
        }

        // ---- Every picture ----

        public void Wearer(int? oi)
        {
            worn = oi;
            fireDept.Mine(oi);
        }

        public void ApplyTeammates(TypesFrame f, bool recorded = false)
        {
            for (var i = 0; i < mates.Count; i++)
            {
                var h = mates[i];
                if (h == null) continue;
                var o = i == 0 ? f.officer : f.others != null && i <= f.others.Count ? f.others[i - 1] : null;
                var root = h.Bones.root;
                root.visible = o != null;
                if (o == null) continue;
                if (o.seated == true)
                {
                    // Sits facing the way the car points (the nearest car is the one they're in).
                    FrameCars car = null;
                    var least = double.PositiveInfinity;
                    if (f.cars != null)
                        foreach (var c in f.cars)
                        {
                            double dx = c.pos.x - o.pos.x, dz = c.pos.z - o.pos.z, d = dx * dx + dz * dz;
                            if (d < least) (car, least) = (c, d);
                        }
                    root.position.Set(o.pos.x, Terrain.GroundY(o.pos.x, o.pos.z) + (o.perch ?? 0), o.pos.z);
                    root.rotation.Set(0, car?.yaw ?? o.yaw + Math.PI, 0);
                }
                else
                {
                    root.position.Set(o.pos.x, o.pos.y, o.pos.z);
                    root.rotation.Set(0, o.yaw + Math.PI, 0);
                }
                DrawOfficer(h, i, o, f, recorded);
            }
        }

        public void ApplyFpv(TypesFrame f, int flown)
        {
            racer.Apply(f.fpv, flown, f.t);
            // The opening is a shot from a film: nobody has a name over their head.
            foreach (var h in mates)
            {
                var tag = h?.Bones.root.GetObjectByName("nameTag");
                if (tag != null) tag.visible = f.fpv?.phase != "open";
            }
        }

        public void ApplySwarm(TypesFrame f, IReadOnlyList<SwarmTarget> targets)
        {
            if (f.swarm != null) drones ??= new SwarmView(scene, n => lent.air?.Puffs(n));
            if (drones == null) return;
            var n = targets?.Count ?? 0;
            while (after.Count > n) after.RemoveAt(after.Count - 1);
            while (after.Count < n) after.Add(new IncidentSwarmTargets());
            for (var i = 0; i < n; i++) (after[i].at, after[i].kind) = (targets[i].at, targets[i].kind);
            drones.Apply(f.swarm, after, f.t, camera.position);
        }

        public void HideDog()
        {
            if (dog != null) dog.root.visible = false;
            // The cloth ends at his teeth, in mid-air without him.
            pull.visible = false;
        }

        public bool DogCrown(Vector3 to) => dog?.Crown(to) != null;

        public void ApplyFrame(TypesFrame f)
        {
            now = f;
            people.Begin(camera, speechSeed, f.t);
            Unseen.Lens(camera);
            hitStars.Update(f.t, camera);
            OffWalls.SetCarsAt(f.cars);
            WhoIsThere(f);
            attention.See(there);
            PlaceSuspect(driver, f.driver, f, 0);
            for (var i = 0; i < others.Count; i++)
            {
                var d = SuspectIn(f, i + 1);
                others[i].Bones.root.visible = d != null;
                if (d != null) PlaceSuspect(others[i], d, f, i + 1);
            }
            LayLimbs(f);
            glances.Begin(f, camera, civDefs);
            for (var i = 0; i < bystanders.Count; i++)
                if (bystanders[i] == nobody) continue;
                else if (glances.Skips(bystanders[i], i, f)) glances.Move(bystanders[i], f.civilians[i]);
                else PlaceBystander(bystanders[i], i, f);
            PlaceDoors(f);
            PlaceCars(f);
            level.ApplyPieces(f.pieces, f.t);
            LayLitter(f.litter);
            crashes.Apply(f.crashes);
            booms.Apply(f.cars, f.t);
            roadwork.Apply(f.roadwork, f.t);
            mess.Apply(f.mess, f.t, camera.position);
            ram.Apply(f.ram, f.ram != null && f.cars != null && f.ram.car >= 0 && f.ram.car < f.cars.Count ? f.cars[(int)f.ram.car] : null);
            fireDept.Apply(f, camera.position, lyingFace, soreFace, hears);
            PlaceMedics(f);
            PlaceAnimals(f);
            PlaceGurney(f.ems);
            Everybody = true;
            bodies.Restart();
            PlaceWalkers(f);
            PlaceMotorists(f);
            MedicsClear(f);
            // What the medics have put on people: once everybody is where they are going to be.
            medicKit.Apply(f.ems);
            LayGun(f);
        }

        void LayLimbs(TypesFrame f)
        {
            lost.Clear();
            for (var i = 0; i <= (f.extras?.Count ?? 0); i++)
            {
                var gone = SuspectIn(f, i)?.lost;
                if (gone == null) continue;
                foreach (var l in gone) lost.Add(new GroundLimbs.Lying { limb = l.limb, at = l.at, ry = l.ry, look = (Suspect(i) ?? driver).Look });
            }
            groundLimbs.Apply(lost);
        }

        void PlaceDoors(TypesFrame f)
        {
            if (level.sedanDoor != null) level.sedanDoor.rotation.y = f.driver.doorAngle * 1.48;
            if (f.doors == null) return;
            for (var i = 0; i < f.doors.Count && i < level.doors.Count; i++)
            {
                var g = level.doors[i];
                if (levelData.doors != null && i < levelData.doors.Count)
                {
                    FrameLifted off = null;
                    if (f.lifted != null) foreach (var l in f.lifted) if (off == null && l.i == i) off = l;
                    DoorOff.PlaceDoor(g, levelData.doors[i], f.doors[i], off);
                }
                var wedge = g.GetObjectByName("wedge");
                if (wedge != null) wedge.visible = f.wedged != null && f.wedged.Contains(i);
            }
        }

        void PlaceCars(TypesFrame f)
        {
            FrameCars stopped = null;
            moving.Clear();
            if (f.cars != null)
                foreach (var c in f.cars)
                    if (c.stopped == true) stopped ??= c;
                    else moving.Add(c);
            glass.Clear();
            if (f.glass != null) foreach (var (key, v) in f.glass) if (v is { } broken) glass[key] = broken;
            level.BreakGlass(glass);
            if (stopped != null) level.PlaceStopCar(_v.Set(stopped.pos.x, stopped.pos.y, stopped.pos.z), stopped.yaw, stopped.window ?? 0, stopped.glass ?? 0);
            cars.Apply(moving, f.t, (camera.position.x, camera.position.z));
            clods.Apply(f.t);
            tyreSmoke.Apply(f.t, camera.position);
            fleet.Apply(f, camera.position);
            strips.Apply(f.strips);
        }

        void LayLitter(List<Sim.Litter> list)
        {
            if (list == littered && (list?.Count ?? 0) == lies.Count) return;
            littered = list;
            lies.Clear();
            if (list != null) foreach (var l in list) lies.Add(new Items.Litter { item = l.item, x = l.pos.x, y = l.pos.y, z = l.pos.z, ry = l.ry });
            litter.Apply(lies);
        }

        readonly bool[] rests = new bool[MEDIC_LOOKS.Length];
        void PlaceMedics(TypesFrame f)
        {
            var crew = f.ems?.medics;
            while (crew != null && crew.Count > 0 && medics.Count < MEDIC_LOOKS.Length)
            {
                var h = people.Make(MEDIC_LOOKS[medics.Count], scene);
                EmptyHands(h);
                medics.Add(h);
            }
            for (var i = 0; i < medics.Count; i++)
            {
                FrameEmsMedics m = null;
                int up = -1, standing = 0;
                for (var n = 0; crew != null && n < crew.Count; n++)
                {
                    if (m == null && (crew[n].i ?? n) == i) (m, up) = (crew[n], crew[n].down == true ? -1 : standing);
                    if (crew[n].down != true) standing++;
                }
                var h = medics[i];
                h.Bones.root.visible = m != null;
                if (m == null) continue;
                h.Dressed.carry.Hold(m.item);
                // Hands on the patient: eyes on the patient, unless they are the one talking.
                var eyes = m.body != null || CrewPosing.Busy(m) && mouths.Speaking("medic") == null ? null : attention.Look(up > 0 ? "m" + up : up < 0 ? "m-1" : "m", f.t, 301 + i);
                var who = Others.MedicWho(i);
                var face = m.down == true ? LyingFace(who) : SoreFace(who);
                var slot = up == 0 ? "medic" : null;
                var number = i;
                void Pose()
                {
                    CrewPosing.Medic(h, m, f, number, face, new FramePosing.Extra { voice = faces.Mouth(slot) & 3, look = eyes, elsewhere = Limp(who, f, m.body) });
                    faces.Show(h, who, f, 301 + number, m.pos.x, m.pos.z, m.yaw, eyes, face, slot);
                }
                rests[i] = glances.Rests(h, m.body == null && m.down != true, face ?? m.item, m.pos.x, Hills.Y(m.pos.x, m.pos.z) + (m.up ?? 0), m.pos.z, m.yaw, f, Pose);
                if (!rests[i]) Pose();
            }
        }

        /// A medic's head keeps out of whoever he is bent over, once both are where they are drawn.
        void MedicsClear(TypesFrame f)
        {
            if (f.ems?.medics == null || f.ems.medics.Count == 0 || medics.Count > 0 && Array.TrueForAll(rests, r => r)) return;
            patients.Clear();
            patients.Add(driver);
            patients.AddRange(others);
            patients.AddRange(bystanders);
            patients.AddRange(walkers);
            patients.AddRange(mates);
            // (Whoever kept their pose has their head out of the way already.)
            for (var i = 0; i < medics.Count; i++) if (!rests[i]) headRoom.Keep(medics[i].Bones, patients, medics, f.t);
        }

        RaccoonPack.Perch Perch(int oi)
        {
            var o = oi == 0 ? now.officer : now.others != null && oi <= now.others.Count ? now.others[oi - 1] : null;
            if (o == null) return default;
            // On your own camera: right in front of the lens, whichever way that looks by now.
            if (oi == worn)
            {
                var e = camera.matrixWorld.elements;
                var yaw = Math.Atan2(e[8], e[10]);
                var p = camera.position;
                return new RaccoonPack.Perch { there = true, x = p.x - Math.Sin(yaw) * LENS_OUT, y = p.y - LENS_DOWN, z = p.z - Math.Cos(yaw) * LENS_OUT, yaw = yaw };
            }
            var c = CrittersRules.CLING;
            return new RaccoonPack.Perch { there = true, x = o.pos.x - Math.Sin(o.yaw) * c.@out, y = o.pos.y + c.y, z = o.pos.z - Math.Cos(o.yaw) * c.@out, yaw = o.yaw };
        }

        void PlaceAnimals(TypesFrame f)
        {
            if (f.critters != null) raccoons ??= new RaccoonView(scene, animalGround);
            if (raccoons != null)
            {
                camera.GetWorldPosition(raccoons.Eye);
                raccoons.Apply(f.critters, f.t, perch);
            }
            if (f.k9 != null) BringDog();
            if (dog == null) return;
            dog.root.visible = handler.Bones.root.visible = f.k9 != null;
            if (f.k9 == null)
            {
                dog.Clear();
                dogCarry.Show(null, null, 0);
                pull.visible = false;
                return;
            }
            var d = f.k9.dog;
            dog.Update(f.t, MODES[d.mode], new DogView.At { x = d.pos.x, z = d.pos.z, yaw = d.yaw, up = d.up ?? 0 }, (camera.position.x, camera.position.z));
            // The dog's own ground is flat; on a hill he is lifted onto it.
            dog.root.position.y += Terrain.GroundY(d.pos.x, d.pos.z);
            dogCarry.Show(d.item, dog.Mouth(_teeth), dog.root.rotation.y);
            StretchPants(f, d);
            var m = f.k9.handler;
            handler.Dressed.carry.Hold(m.down == true ? null : m.item);
            var eyes = attention.Look("h", f.t, 351);
            var face = m.down == true || m.body != null ? LyingFace(Others.HANDLER) : SoreFace(Others.HANDLER);
            CrewPosing.Handler(handler, m, f, face, new FramePosing.Extra { look = eyes, elsewhere = Limp(Others.HANDLER, f, m.body) });
            faces.Show(handler, Others.HANDLER, f, 351, m.pos.x, m.pos.z, m.yaw, eyes, face);
        }

        /// The man he has by the pants: the cloth stretched from the ankles to his teeth.
        void StretchPants(TypesFrame f, FrameK9Dog d)
        {
            IPerson his = null;
            for (var i = 0; d.mode == "tug" && his == null && i <= others.Count; i++)
                if (SuspectIn(f, i)?.pantsDown == true && Suspect(i).Bones.root.visible) his = Suspect(i);
            pull.visible = his != null && dog.Mouth(_teeth) != null;
            if (!pull.visible) return;
            var (l, r) = (his.Bones.LL.knee, his.Bones.RL.knee);
            l.UpdateWorldMatrix(true, false);
            r.UpdateWorldMatrix(true, false);
            l.LocalToWorld(_ankle.Set(0, -0.17, 0)).Add(r.LocalToWorld(_ankleR.Set(0, -0.17, 0)));
            _ankle.MultiplyScalar(0.5);
            cloth.color.SetHex(his.Look.bottom);
            pull.position.Copy(_ankle).Lerp(_teeth, 0.5);
            pull.scale.Set(1, _ankle.DistanceTo(_teeth), 0.45);
            pull.quaternion.SetFromUnitVectors(UP, _teeth.Sub(_ankle).Normalize());
        }

        void PlaceGurney(FrameEms ems)
        {
            var g = ems?.gurney;
            gurney.group.visible = g != null;
            if (g == null) return;
            // Stood on its foot end round a tight corner: it turns about its foot wheels.
            var a = g.tilt ?? 0;
            var s = 0.22 * Math.Sin(a);
            gurney.group.position.Set(g.pos.x + Math.Sin(g.yaw) * s, Terrain.GroundY(g.pos.x, g.pos.z) + (g.up ?? 0) + EmsCrew.CotLift(g.deck, a), g.pos.z + Math.Cos(g.yaw) * s);
            gurney.group.rotation.Set(-a, g.yaw, 0, "YXZ");
            var drip = false;
            if (ems.medics != null) foreach (var m in ems.medics) drip |= m.item == "drip";
            gurney.set(g.deck, g.load == true, g.load == true && !drip);
        }

        /// Everybody a shift puts in the street, and how many of them have been asked for.
        List<Look> town;
        int met;
        bool metLow;
        /// Has the people of a shift's street sculpted beside the title screen, so that its first picture needn't wait for all of them at once. One after
        /// another, so that the people of a call that is picked meanwhile don't wait long. Once a picture.
        public void MeetTheTown()
        {
            if (town == null)
            {
                town = new List<Look>();
                foreach (var (_, r) in Residents.RESIDENTS) town.Add(Dressed(r.look));
                for (var i = 0; i < RoadworkRules.WORKERS.Count; i++) town.Add(Dressed(Looks.WorkLook(i)));
                for (var i = 0; i < 16; i++) town.Add(Dressed(Looks.StreetLook(i)));
                for (var i = 0; i < 14; i++) town.Add(MotoristLook(i));
            }
            if (metLow != BodyShapes.Low) (metLow, met) = (!metLow, 0);
            if (PaidLeave.People.SculptAhead.Busy) PaidLeave.People.SculptAhead.Deliver();
            else if (met < town.Count) people.SculptAhead(new[] { town[met++] });
        }

        /// Behind the loading card: only as many new bodies in one picture as go in this time (ms). `Everybody`: nobody had to wait in the last one.
        const double BodyTime = 40;
        readonly System.Diagnostics.Stopwatch bodies = new System.Diagnostics.Stopwatch();
        public bool Gently;
        public bool Everybody { get; private set; }
        bool Enough()
        {
            if (!Gently || bodies.Elapsed.TotalMilliseconds < BodyTime) return false;
            Everybody = false;
            return true;
        }

        /// The people of the street while the unit is at a call, out of sight. All of them were made anew in the first picture after it, and the last one of
        /// the call, black because the bodycam is off, stayed up that long (0.2 to 0.5 s outside Unity).
        readonly Dictionary<string, IPerson> resting = new Dictionary<string, IPerson>();
        const int RESTING_MAX = 160;
        /// Who is not told by name or job is dressed by their place in the row.
        static string WalkerKey(int i, object who) => who == null ? "street " + i : who is string name ? "who " + name : "job " + who;
        void Rest(string key, IPerson h)
        {
            if (resting.Count >= RESTING_MAX || resting.ContainsKey(key))
            {
                h.Dispose();
                return;
            }
            if (h.Look.big) h.SetBig(false);
            var root = h.Bones.root;
            (root.visible, root.held, root.away) = (false, false, false);
            resting.Add(key, h);
        }
        IPerson Rested(string key)
        {
            if (!resting.Remove(key, out var h)) return null;
            h.Bones.root.visible = true;
            return h;
        }

        static object WhoIs(FrameWalkers w) => w.who ?? (object)w.job;

        void PlaceWalkers(TypesFrame f)
        {
            var n = f.walkers?.Count ?? 0;
            // Fewer people now, or number 9 is somebody else than last shift: dressed anew from there on.
            var keep = 0;
            while (keep < n && keep < walkers.Count && Equals(walkerWas[keep], WhoIs(f.walkers[keep]))) keep++;
            while (walkers.Count > keep)
            {
                var last = walkers.Count - 1;
                Rest(WalkerKey(last, walkerWas[last]), walkers[last]);
                walkers.RemoveAt(last);
                walks.RemoveAt(last);
                walkerWas.RemoveAt(last);
            }
            var gap = Math.Min(0.1, Math.Max(0, f.t - walkedAt));
            walkedAt = f.t;
            while (walkers.Count < n && !Enough())
            {
                // Passers-by are dressed by hand, the same for everyone who sees them.
                var w = f.walkers[walkers.Count];
                var h = Rested(WalkerKey(walkers.Count, WhoIs(w)));
                if (h == null)
                {
                    h = people.Make(Dressed(!string.IsNullOrEmpty(w.who) ? Residents.RESIDENTS[w.who].look : w.job is { } job ? Looks.WorkLook(job) : Looks.StreetLook(walkers.Count)), scene);
                    if (w.who == "judge") h.Bones.spine.Add(CourtKit.JudgeCollar());
                }
                EmptyHands(h);
                walkers.Add(h);
                walks.Add(new WalkerPosing());
                walkerWas.Add(WhoIs(w));
            }
            n = walkers.Count;
            for (var i = 0; i < n; i++)
                if (!glances.Waits(walkers[i], f.walkers[i], i, f, camera, late ??= PlaceWalker)) PlaceWalker(i, f, glances.Gap(walkers[i], gap));
        }
        Action<int, TypesFrame, double> late;

        void PlaceWalker(int i, TypesFrame f, double gap)
        {
            {
                var w = f.walkers[i];
                var h = walkers[i];
                var b = h.Bones;
                // Passers-by look at you as they come by, and at whatever is going on near them.
                var eyes = attention.Passing("c:" + Raycast.WalkerId(i), f.t, 401 + i);
                // The people in the courthouse and the jail are behind walls until you are nearly there.
                double dx = w.pos.x - camera.position.x, dz = w.pos.z - camera.position.z;
                b.root.visible = (w.ride ?? 0) > -5 && (string.IsNullOrEmpty(w.who) || dx * dx + dz * dz < RESIDENTS_SEEN * RESIDENTS_SEEN);
                b.phone.visible = w.down != true && w.pose == "holdPhone";
                b.smoke.visible = w.down != true && w.pose != null && (w.pose.IndexOf("smoke", StringComparison.OrdinalIgnoreCase) >= 0 || w.pose.IndexOf("drag", StringComparison.OrdinalIgnoreCase) >= 0);
                h.Dressed.SetCuffs(w.cuffs == true);
                // Somebody hit lies hurt; what everyone still up makes of it comes from the rules.
                var who = Others.WalkerWho(i);
                var down = w.down == true || w.body != null;
                var face = down ? LyingFace(who) : SoreFace(who);
                var slot = StreetTalk.StreetSlot(i, WhoIs(w));
                walks[i].Pose(h, w, f, i, gap, face, new FramePosing.Extra { voice = faces.Mouth(slot) & 3, look = eyes, elsewhere = Limp(who, f, w.body) });
                faces.Show(h, who, f, 401 + i, w.pos.x, w.pos.z, w.yaw, eyes, face, slot);
                Holds.Body(Holds.WALKER_ID + i, h, f, !down, w.cuffs == true);
            }
        }

        /// Only the top half shows: an outfit and maybe a hat or glasses, no new colours.
        static Look MotoristLook(int n)
        {
            var worn = Dressed(Looks.RollLook(n * 104729.0 + 7, "motorist"));
            var l = WALKER_LOOKS[(n + 2) % WALKER_LOOKS.Length].Copy();
            (l.outfit, l.outfitName, l.build, l.hat, l.glasses, l.woman) = (worn.outfit, worn.outfitName, worn.build, worn.hat, worn.glasses, n % 2 != 0);
            return l;
        }

        /// Somebody behind the wheel of each traffic car, in the same spot as the suspect in the stopped one.
        void PlaceMotorists(TypesFrame f)
        {
            driven.Clear();
            foreach (var c in moving) if (!c.police && c.ambulance != true) driven.Add(c);
            while (motorists.Count > driven.Count)
            {
                Rest("driver " + (motorists.Count - 1), motorists[motorists.Count - 1]);
                motorists.RemoveAt(motorists.Count - 1);
            }
            while (motorists.Count < driven.Count && !Enough())
            {
                var h = Rested("driver " + motorists.Count) ?? people.Make(MotoristLook(motorists.Count), scene);
                EmptyHands(h);
                motorists.Add(h);
            }
            for (var i = 0; i < motorists.Count; i++)
            {
                var c = driven[i];
                CrewPosing.Motorist(motorists[i], c, (c.hirail == true ? PaintedCars.RAIL_TOP : 0) + Terrain.CarSits(c.pos, c.yaw).y, f.t);
                motorists[i].Update(f.t);
            }
        }

        /// The dropped weapon lies where it fell: the pistol, the knife or a long gun.
        void LayGun(TypesFrame f)
        {
            Falls?.Picture(f, camera, camera.fov);
            var g = f.groundGun;
            var flung = g.visible ? Falls?.Gun(f) : null;
            var knife = g.item == "knife";
            void Lay(Object3D o, bool on)
            {
                if (o == null) return;
                o.visible = g.visible && on;
                o.position.Set(g.pos.x, g.pos.y, g.pos.z);
                o.rotation.Set(0, g.ry, 0);
                if (flung == null) return;
                o.position.Copy(flung.p);
                o.quaternion.Copy(flung.q);
            }
            Lay(level.groundGun, !knife && string.IsNullOrEmpty(g.big));
            Lay(level.groundKnife, knife);
            foreach (var big in SharedSchemas.BIG_GUNS) Lay(level.groundBig[big], big == g.big);
        }

        /// Just before a picture is drawn from `from`, once everybody stands where they are going to be.
        static readonly System.Diagnostics.Stopwatch running = System.Diagnostics.Stopwatch.StartNew();
        readonly Vector3 drawnFrom = new Vector3();
        public void BeforeDraw(PerspectiveCamera from)
        {
            level.BeforeDraw(from.GetWorldPosition(drawnFrom), running.Elapsed.TotalMilliseconds);
            underfoot.Draw(from);
            foreach (var o in scene.children)
                if (o.visible && o.userData.TryGetValue(Items.Carried.LAMPS, out var turn)) ((Action<Matrix4>)turn)(from.matrixWorld);
        }

        // ---- Small things ----

        public void SceneProps(IIncident incident, List<SimEvent> events, double t) => props.Apply(incident, events, t);
        public void StripGhost(LayPreviewResult at) => strips.SetGhost(at?.a, at?.b);
        public void Flash(Vector3 at, int which, SimEvent shot = null) => flashes.Flash(at, which, shot);
        public void FlashUpdate(double dt) => flashes.Update(dt);

        /// A name floating over a teammate's head.
        static Sprite NameTag(string text)
        {
            var page = new Page { width = 256, height = 64 };
            var g = page.GetContext();
            g.font = "600 34px system-ui, sans-serif";
            g.textAlign = "center";
            g.textBaseline = "middle";
            g.lineWidth = 6;
            g.strokeStyle = "rgba(0,0,0,0.75)";
            g.StrokeText(text, 128, 32);
            g.fillStyle = "#9fd4ff";
            g.FillText(text, 128, 32);
            var tag = new Sprite(new MeshBasicMaterial { map = new CanvasTexture(page) { srgb = true }, depthTest = false, transparent = true }) { renderOrder = 10, name = "nameTag" };
            tag.scale.Set(0.9, 0.225, 1);
            tag.position.y = 2.15;
            return tag;
        }

        /// A speck under the ground that casts a shadow from every light in every picture, with a picture on it. A light builds a second shader
        /// for the first such thing it sees; without this, aiming the flashlight at a wall stalled a picture in the middle of a call.
        static Mesh ShadowWarmer()
        {
            var m = new Mesh(new PlaneGeometry(0.01, 0.01), new MeshBasicMaterial { map = new DataTexture(new byte[] { 255, 255, 255, 255 }, 1, 1), colorWrite = false, depthWrite = false })
            {
                castShadow = true, frustumCulled = false, name = "shadowWarmer",
            };
            m.position.Set(0, -20, 0);
            return m;
        }
    }
}
