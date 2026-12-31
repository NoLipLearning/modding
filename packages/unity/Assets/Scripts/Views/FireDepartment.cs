// client/src/render/fireDepartment.ts, with what it takes from fireCrewKit.ts and waterCuts.ts (`cutsOf`)
using System;
using System.Collections.Generic;
using System.Globalization;
using PaidLeave.GameSound;
using PaidLeave.Items;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using IPerson = PaidLeave.People.IPerson;
    using Js = PaidLeave.Town.Js;
    using Look = PaidLeave.Sculpting.Look;
    using Seen = PaidLeave.People.Seen;
    using Seat = PaidLeave.Town.Seat;
    using Level = PaidLeave.Sim.Level;
    using Box = PaidLeave.Sim.Box;
    using Loose = PaidLeave.Sim.Loose;
    using Skeleton = PaidLeave.Sim.Skeleton;
    using Mesh = PaidLeave.Three.Mesh;

    /// What a fire and the people putting it out look like: flames, twelve firefighters, their hoses, the
    /// water in the air and on the ground, and the smoke it all leaves behind. Everything it needs is in
    /// the frame (`fires`, `fireCrew`), so co-op players and the incident video see the same thing. Water
    /// and smoke move on by themselves between frames, and start again when a replay jumps.
    public sealed class FireDepartment
    {
        const int SMOKE = 0x3a3634, STEAM = 0xe6e9ec, DIRTY = 0xa3a2a2, SOOT = 0x6d6a69;
        /// Drops each jet throws a second, and the litres in one when it lands.
        const double RATE = 75, LITRES = 0.3;
        const int MAX_FIRES = 8, MAX_PUFFS = 300, MAX_DROPS = 520;
        const int HOSE_SEG = 46, HOSE_SIDES = 6;
        const double HOSE_R = 0.045;
        /// How many of them there are.
        static readonly int FIRE_CREW = (int)FireCrewRules.CREW;
        /// Who has a hose.
        static readonly int[] HOSE_MEN = { 1, 3, 5 };
        const int PIECES = 3, MAX_CUTS = 3 * (PIECES + 1);
        const double STREAM_R = 0.55, SPLASH_R = 1;

        static bool HoseMan(double man) => man == 1 || man == 3 || man == 5;
        static bool HasTank(int man) => man != 0 && man != 9 && man % 2 == 0;
        static string ToolOf(int man, string act)
        {
            if (act == "fallen" || act == "tased" || act == "down") return null;
            switch (man)
            {
                case 0: return "megaphone";
                case 6: case 7: return "bucket";
                case 8: return "extinguisher";
                case 10: return "fireAxe";
                default: return null;
            }
        }

        /// All of them, in the order the rules give out the jobs: 0 is the captain. Black coat or tan.
        public static IReadOnlyList<Look> CrewLooks { get; } = MakeLooks();
        static Look[] MakeLooks()
        {
            int[] coats = { 0x2b2c33, 0xa38c68 };
            int[] skins = { 0xe3b596, 0x8a5a3c, 0xc59374, 0x6e4630, 0xd1a07e, 0xe0b896, 0x9a6a4a };
            int[] hairs = { 0x3b2618, 0x14110f, 0x8a6a3a, 0x0f0c0a, 0x5a3a22, 0xa8522a };
            string[] builds = { "heavy", "average", "stocky", "slim", "average", "heavy", "slim" };
            var all = new Look[FIRE_CREW];
            for (var i = 0; i < all.Length; i++)
            {
                var coat = coats[i % 3 == 1 ? 1 : 0];
                var woman = FireCrewLines.FIRE_SEX[i] == "f";
                all[i] = new Look
                {
                    skin = skins[(i * 3) % skins.Length], top = coat, bottom = coat, hair = hairs[(i * 5) % hairs.Length],
                    woman = woman, build = i == 0 ? "heavy" : builds[i % builds.Length], gloves = true,
                    outfit = Outfit.turnout, outfitName = "turnout", hat = i == 0 ? "chiefHelmet" : "fireHelmet",
                    hairdo = woman ? (i % 2 != 0 ? "bob" : "bun") : "short",
                };
            }
            return all;
        }

        /// A hose lying on the ground: a tube bent afresh every frame, never rebuilt.
        sealed class Hose
        {
            public readonly Mesh mesh;
            public Object3D nozzle;
            readonly BufferAttribute pos, nor;
            public readonly List<Vector3> points = new List<Vector3>(12);
            readonly Vector3[] pool = new Vector3[12];
            readonly CatmullRomCurve3 curve;
            readonly Vector3 p = new Vector3(), d = new Vector3(), behind = new Vector3(), side = new Vector3(), up = new Vector3();

            public Hose(Object3D scene)
            {
                for (var i = 0; i < pool.Length; i++) pool[i] = new Vector3();
                var count = (HOSE_SEG + 1) * HOSE_SIDES;
                var geo = new BufferGeometry();
                pos = new BufferAttribute(new float[count * 3], 3);
                nor = new BufferAttribute(new float[count * 3], 3);
                geo.SetAttribute("position", pos);
                geo.SetAttribute("normal", nor);
                var index = new List<int>(HOSE_SEG * HOSE_SIDES * 6);
                for (var i = 0; i < HOSE_SEG; i++)
                    for (var j = 0; j < HOSE_SIDES; j++)
                    {
                        var a = i * HOSE_SIDES + j;
                        var b = i * HOSE_SIDES + ((j + 1) % HOSE_SIDES);
                        index.Add(a); index.Add(b); index.Add(a + HOSE_SIDES);
                        index.Add(b); index.Add(b + HOSE_SIDES); index.Add(a + HOSE_SIDES);
                    }
                geo.SetIndex(index);
                mesh = new Mesh(geo, PartKits.Paint(0xe8d9a8));
                mesh.name = "fireHose";
                mesh.frustumCulled = false;
                mesh.castShadow = true;
                mesh.visible = false;
                scene.Add(mesh);
                curve = new CatmullRomCurve3(points, false, "centripetal");
            }

            /// The next point of the line it is to lie along.
            public Vector3 Point() { var v = pool[points.Count]; points.Add(v); return v; }

            public void Lay()
            {
                for (var i = 0; i <= HOSE_SEG; i++)
                {
                    var u = (double)i / HOSE_SEG;
                    curve.GetPoint(u, p);
                    curve.GetPoint(Math.Min(1, u + 0.0001), d);
                    curve.GetPoint(Math.Max(0, u - 0.0001), behind);
                    d.Sub(behind).Normalize();
                    side.Set(d.z, 0, -d.x);
                    if (side.LengthSq() < 1e-6) side.Set(1, 0, 0);
                    side.Normalize();
                    up.CrossVectors(d, side).Normalize();
                    p.y = Math.Max(HOSE_R, p.y);
                    for (var j = 0; j < HOSE_SIDES; j++)
                    {
                        var a = (double)j / HOSE_SIDES * Math.PI * 2;
                        double c = Math.Cos(a), s = Math.Sin(a);
                        var n = i * HOSE_SIDES + j;
                        nor.SetXYZ(n, side.x * c + up.x * s, side.y * c + up.y * s, side.z * c + up.z * s);
                        pos.SetXYZ(n, p.x + nor.GetX(n) * HOSE_R, p.y + nor.GetY(n) * HOSE_R, p.z + nor.GetZ(n) * HOSE_R);
                    }
                }
                pos.needsUpdate = true;
                nor.needsUpdate = true;
            }
        }

        /// One of the crew as they are drawn.
        sealed class Man
        {
            public IPerson body;
            public readonly FirefighterPosing posing = new FirefighterPosing();
            public string who, slot;
        }

        readonly Object3D scene;
        readonly IPeople people;
        readonly OtherFaces faces;
        readonly IAirFx airFx;
        readonly Ragdolls ragdolls;
        readonly List<IPerson> crew = new List<IPerson>();
        readonly List<Man> men = new List<Man>();
        Level level;
        double last = -1, now;
        WaterGrid grid;
        IWaterSheet surface;
        /// Where the grid lies.
        bool laid;
        double laidX, laidZ;
        readonly List<Box> solid = new List<Box>();
        readonly IPuffs puffs;
        readonly BloodSplats splashes;
        readonly IDrops drops;
        readonly Hose[] hoses = new Hose[3];
        int? me = 0;
        bool hot;
        double hotX, hotZ, hotSize;
        long seed = 7;
        readonly FireDraw[] flames = new FireDraw[MAX_FIRES];
        readonly Mesh[] scorches = new Mesh[MAX_FIRES];
        readonly FireTrail trail;
        readonly FireWaysView ways;
        readonly List<Cut> cuts = new List<Cut>(MAX_CUTS);
        readonly Cut[] cutPool = new Cut[MAX_CUTS];
        readonly Loose jet = new Loose();
        readonly Vector3[] along = new Vector3[PIECES + 1];
        /// Foam smothers it: less smoke to see through.
        double thin = 1;
        // The fractions of something still to be made.
        readonly double[] owedS = new double[MAX_FIRES], owedW = new double[MAX_FIRES], owedH = new double[MAX_FIRES];
        readonly double[] owedF;
        double owedTrail, owedCan;
        readonly Dictionary<double, double> owedJ = new Dictionary<double, double>();
        readonly Dictionary<int, double> threw = new Dictionary<int, double>();
        readonly Dictionary<double, (double from, double until)> yelling = new Dictionary<double, (double, double)>();
        /// When each of them last coughed.
        readonly Dictionary<double, double> coughs = new Dictionary<double, double>();
        readonly List<double> line = new List<double>();
        readonly Vector3 end = new Vector3();

        /// The bodies there are so far, by their number in the crew (`fire:<i>`).
        public IReadOnlyList<IPerson> Crew => crew;

        /// `airFx`: smoke, water and fire ways drawn by somebody else (`elsewhere`); `ragdolls`: the physics a knocked-down body follows (`elsewhere.limp`).
        public FireDepartment(Object3D scene, IPeople people, OtherFaces faces, IAirFx airFx = null, Ragdolls ragdolls = null)
        {
            this.scene = scene;
            this.people = people;
            this.faces = faces;
            this.airFx = airFx;
            this.ragdolls = ragdolls;
            owedF = new double[FIRE_CREW];
            puffs = airFx?.Puffs(MAX_PUFFS) ?? new SmokePuffs(MAX_PUFFS);
            // Where it lands on dry ground it splashes, as blood does; the pool then runs over the splashes.
            splashes = new BloodSplats(scene, 90, Liquid.SplashBlobs(), Liquid.SplashStreak(), Liquid.LiquidMaterial(new Color(Liquid.LIQUID.water.pool)));
            drops = airFx?.Drops(MAX_DROPS, Landed) ?? new WaterDrops(MAX_DROPS, Landed);
            scene.Add(puffs.Mesh);
            scene.Add(drops.Mesh);
            for (var n = 0; n < hoses.Length; n++) hoses[n] = new Hose(scene);
            foreach (var h in hoses)
            {
                h.nozzle = Carried.BuildHold("fireNozzle");
                h.nozzle.visible = false;
                h.nozzle.rotation.order = "YXZ";
                scene.Add(h.nozzle);
            }
            // The flames, made once and moved to wherever something is burning.
            var seats = new List<Seat>(22);
            for (var i = 0; i < 22; i++)
            {
                var r = Math.Sqrt((i + 0.5) / 22);
                var a = i * 2.4;
                seats.Add(new Seat { x = Math.Cos(a) * r, y = 0, z = Math.Sin(a) * r, h = (0.8 + 0.5 * ((i * 37) % 10) * 0.1) * (1.2 - r * 0.6) });
            }
            for (var i = 0; i < MAX_FIRES; i++)
            {
                var draw = FireKit.Fire("fire", seats, 1.4, 1);
                draw.group.visible = false;
                var scorch = new Mesh(new CircleGeometry(1, 20).RotateX(-Math.PI / 2),
                    Style.Toon(0x17120f, new ToonOpts { transparent = true, opacity = 0.8, depthWrite = false }));
                scorch.visible = false;
                scene.Add(draw.group);
                scene.Add(scorch);
                flames[i] = draw;
                scorches[i] = scorch;
            }
            trail = new FireTrail(scene, airFx?.Running());
            ways = new FireWaysView(scene, airFx?.Licks());
            for (var i = 0; i < MAX_CUTS; i++) cutPool[i] = new Cut();
        }

        double Rnd()
        {
            seed = (seed * 16807) % 2147483647;
            return seed / 2147483647.0;
        }
        double Spread(double r) => (Rnd() - 0.5) * 2 * r;

        /// On something: a drop bounces off. On the ground: it stays.
        void Landed(double x, double y, double z, double r)
        {
            if (y < 0.1 && grid != null && grid.DepthAt(x, z) < 0.004 && Rnd() < 0.3)
            {
                var size = 0.05 + Rnd() * 0.13;
                var turn = Rnd() < 0.25 ? Rnd() * 6.3 : (double?)null;
                splashes.Add(x, z, size, turn);
            }
            var k = r / 0.045;
            grid?.Add(x, z, LITRES * (k * k), 0.18);
            if (Rnd() < 0.55) drops.Burst(x, y, z, 2, 1.3, 0.022);
            if (hot && Rnd() < 0.05 && Js.Hypot(x - hotX, z - hotZ) < hotSize + 0.6)
                puffs.Add(x, 0.3, z, up: 1.5, r: 0.2, grow: 0.9, life: 4, color: STEAM);
        }

        /// How many of something to make now, at `rate` a second.
        static int Due(ref double owed, double rate, double dt)
        {
            var n = owed + rate * dt;
            var whole = Math.Floor(n);
            owed = n - whole;
            return (int)whole;
        }
        /// The same for smoke and steam, which foam thins.
        int DueSmoke(ref double owed, double rate, double dt)
        {
            var n = owed + rate * dt * thin;
            var whole = Math.Floor(n);
            owed = n - whole;
            return (int)whole;
        }

        void Restart()
        {
            grid?.Place(0, 0);
            surface?.Draw();
            puffs.Clear();
            drops.Clear();
            splashes.Reset();
            trail.Clear();
            laid = false;
            threw.Clear();
            yelling.Clear();
            coughs.Clear();
        }

        void LayGrid(double x, double z)
        {
            if (laid && x == laidX && z == laidZ) return;
            (laid, laidX, laidZ) = (true, x, z);
            if (grid == null)
            {
                grid = new WaterGrid();
                var color = new Color(Liquid.LIQUID.water.pool);
                surface = airFx?.Water(grid, 0.022, color) ?? new WaterSurface(grid);
                scene.Add(surface.Mesh);
            }
            solid.Clear();
            if (level?.colliders != null)
                foreach (var b in level.colliders)
                    if (b.center.y - b.half.y < 0.2 && b.center.y + b.half.y > 0.3 && b.half.x + b.half.z > 0.8) solid.Add(b);
            Place(x, z);
        }
        void Place(double x, double z) => grid.Place(x, z, Dips, Walled);
        /// Nowhere is dead flat: shallow dips, so it lies in puddles.
        static double Dips(double px, double pz) => 0.012 * (Math.Sin(px * 1.1 + pz * 0.4) + Math.Sin(pz * 1.4 - px * 0.5) + 2) * 0.5;
        bool Walled(double px, double pz)
        {
            foreach (var b in solid)
                if (Math.Abs(px - b.center.x) < b.half.x && Math.Abs(pz - b.center.z) < b.half.z) return true;
            return false;
        }

        /// Where the water goes through things: every stream as a few straight lengths, and the wide place where it lands.
        void CutsOf(TypesFrame f)
        {
            cuts.Clear();
            var jets = f.fireCrew?.jets;
            if (jets == null) return;
            foreach (var j in jets)
            {
                if (!HoseMan(j.man) && !(j.man >= 20)) continue;
                Aim(j);
                for (var k = 0; k <= PIECES; k++)
                {
                    var at = Water.JetAt(jet, (j.t * k) / PIECES);
                    (along[k] ??= new Vector3()).Set(at.x, at.y, at.z);
                }
                var tip = along[PIECES];
                for (var k = 1; k <= PIECES; k++) AddCut(along[k - 1].x, along[k - 1].y, along[k - 1].z, along[k].x, along[k].y, along[k].z, STREAM_R);
                AddCut(tip.x, 0, tip.z, tip.x, tip.y + 0.7, tip.z, SPLASH_R);
            }
        }
        void Aim(FrameFireCrewJets j) => (jet.x, jet.y, jet.z, jet.vx, jet.vy, jet.vz) = (j.x, j.y, j.z, j.vx, j.vy, j.vz);
        void AddCut(double ax, double ay, double az, double bx, double by, double bz, double r)
        {
            if (cuts.Count >= MAX_CUTS) return;
            var c = cutPool[cuts.Count];
            (c.ax, c.ay, c.az, c.bx, c.by, c.bz, c.r) = (ax, ay, az, bx, by, bz, r);
            cuts.Add(c);
        }

        void DrawFires(TypesFrame f, double dt, Vector3 eye)
        {
            var fires = f.fires;
            var count = fires?.Count ?? 0;
            hot = false;
            // Several fires share the smoke of about one and a half, or it hides the whole fight.
            var big = 0;
            for (var i = 0; i < count; i++) if (Fires.SmokeReach(fires[i].size, fires[i].age, fires[i].@out) > 1) big++;
            var share = 1.4 / Math.Max(1.4, big);
            for (var i = 0; i < MAX_FIRES; i++)
            {
                var draw = flames[i];
                var scorch = scorches[i];
                var x = i < count ? fires[i] : null;
                scorch.visible = x != null && x.own != true;
                if (x == null)
                {
                    draw.group.visible = false;
                    continue;
                }
                var own = x.own == true;
                var near = Js.Hypot(x.x - eye.x, x.z - eye.z) < 60;
                var alight = x.@out == null ? 1 : Math.Max(0, 1 - x.@out.Value / (FireKit.DIE_S * 0.5));
                if ((x.@out == null || x.@out < 20) && !hot) (hot, hotX, hotZ, hotSize) = (true, x.x, x.z, x.size);
                var b = f.fireWays?.sheet;
                if (own || (b != null && b.down > 0.6 && Js.Hypot(x.x - b.x, x.z - b.z) < 1.9)) draw.group.visible = false;
                else
                {
                    var size = x.size * 0.8;
                    scorch.position.Set(x.x, 0.014 + Terrain.GroundY(x.x, x.z), x.z);
                    scorch.scale.SetScalar(size * 1.25 * Math.Min(1, x.age / 3));
                    draw.group.position.Set(x.x, x.y + Terrain.GroundY(x.x, x.z), x.z);
                    draw.group.scale.Set(size, Math.Max(0.7, size), size);
                    var whoomp = Math.Max(0, 1 - Math.Abs(x.age - 0.35) / 0.4);
                    draw.draw(f.t + i * 3, alight * (0.35 + 0.75 * x.heat) * Math.Min(1, x.age / 0.3) + whoomp * 0.8, 0, cuts);
                }
                if (!near || dt <= 0) continue;
                var floor = x.y + Terrain.GroundY(x.x, x.z);
                var r = x.size * 0.7;
                if (alight > 0.2)
                    for (var n = DueSmoke(ref owedS[i], own ? 1 : 2.4 + x.heat * 2, dt); n > 0; n--)
                    {
                        double px = x.x + Spread(r), pz = x.z + Spread(r);
                        double vx = Spread(0.7), vz = Spread(0.7);
                        puffs.Add(px, floor + 1.1 + x.heat, pz, up: 2.3, vx: vx, vz: vz, r: 0.4, grow: 0.9 + x.size * 0.35, life: 5, color: SMOKE);
                    }
                // Water on it: great rolls of steam that go sideways, at everybody.
                for (var n = DueSmoke(ref owedW[i], x.steam * 9 * Math.Sqrt(share), dt); n > 0; n--)
                {
                    var a = Rnd() * Math.PI * 2;
                    double px = x.x + Spread(r), pz = x.z + Spread(r);
                    var grow = 0.7 + Rnd() * 0.6;
                    var color = Rnd() < 0.7 ? STEAM : DIRTY;
                    puffs.Add(px, floor + 0.4, pz, up: 0.9, vx: Math.Cos(a) * 3.2, vz: Math.Sin(a) * 3.2, r: 0.35, grow: grow, life: 6, color: color);
                }
                // And all of it rolls out along the ground, over the road and everybody on it, and stays there.
                var reach = Fires.SmokeReach(x.size, x.age, x.@out);
                if (reach > 1)
                {
                    var wet = x.@out != null || x.steam > 0.1;
                    for (var n = DueSmoke(ref owedH[i], (own ? 0.5 : share) * Math.Min(20, reach * reach * 0.11), dt); n > 0; n--)
                    {
                        var a = Rnd() * Math.PI * 2;
                        var d = Math.Sqrt(Rnd()) * reach;
                        var shade = Rnd();
                        double px = x.x + Math.Cos(a) * d, pz = x.z + Math.Sin(a) * d;
                        var high = Rnd();
                        high *= Rnd();
                        var y = Terrain.GroundY(px, pz) + 0.05 + high * 1.9;
                        // Fat in the middle, wisps at the edge.
                        var fat = Rnd();
                        fat *= Rnd();
                        var grow = (0.7 + fat * 0.9) * (1.1 - (d / reach) * 0.3);
                        var life = 7 + Rnd() * 3;
                        var color = wet ? (shade < 0.45 ? DIRTY : shade < 0.9 ? STEAM : SOOT) : shade < 0.5 ? SOOT : DIRTY;
                        puffs.Add(px, y, pz, up: 0.16, vx: Math.Cos(a) * 0.7, vz: Math.Sin(a) * 0.7, r: 0.3, grow: grow, life: life, color: color);
                    }
                }
            }
        }

        /// The fire that runs: flames all along it, and smoke coming off it.
        void DrawTrail(TypesFrame f, double dt, Vector3 eye)
        {
            line.Clear();
            if (f.fireLines != null) line.AddRange(f.fireLines);
            if (f.fireWays?.bits != null) line.AddRange(f.fireWays.bits);
            trail.Draw(line, f.t, cuts);
            ways.Draw(f, eye);
            var bits = line.Count / 3.0;
            for (var n = bits != 0 ? DueSmoke(ref owedTrail, Math.Min(7, bits * 0.5), dt) : 0; n > 0; n--)
            {
                var k = (int)Math.Floor(Rnd() * bits) * 3;
                var px = line[k] + Spread(0.2);
                var pz = line[k + 1] + Spread(0.2);
                double vx = Spread(0.4), vz = Spread(0.4);
                puffs.Add(px, 0.7, pz, up: 1.6, vx: vx, vz: vz, r: 0.16, grow: 0.5, life: 2.6, color: SMOKE);
            }
        }

        static FrameFireCrewMen Numbered(List<FrameFireCrewMen> list, double i)
        {
            if (list != null)
                foreach (var m in list) if (m.i == i) return m;
            return null;
        }

        void DrawCrew(TypesFrame f, double dt, Func<string, string> lying, Func<string, string> sore, Func<int, Seen> hears)
        {
            var c = f.fireCrew;
            // One body a frame, while the engine is still on its way.
            if (c != null && crew.Count < FIRE_CREW)
            {
                var i = crew.Count;
                var h = people.Make(CrewLooks[i], scene);
                h.Bones.gun.visible = h.Bones.phone.visible = h.Bones.knife.visible = false;
                h.Bones.root.visible = false;
                if (HasTank(i)) h.Dressed.carry.Wear(new List<string> { "airTank" });
                crew.Add(h);
                men.Add(new Man { body = h, who = Sim.Others.FireWho(i), slot = VoiceTone.FireSlot(i) });
            }
            for (var i = 0; i < men.Count; i++)
            {
                var man = men[i];
                var h = man.body;
                var m = Numbered(c?.men, i);
                h.Bones.root.visible = m != null;
                if (m == null) continue;
                h.Dressed.carry.Hold(ToolOf(i, m.act));
                var legs = m.act == "walk" || m.act == "run" || m.act == "panic" || m.act == "bucketRun";
                var hack = f.t - (coughs.TryGetValue(i, out var began) ? began : -9);
                var choking = hack >= 0 && hack < 1.7;
                // A Real Call: the rules leave faces and gestures to the video, so only the cough and the yell show.
                var plain = f.acting?[man.who] == null;
                var yells = yelling.TryGetValue(i, out var y);
                var loud = yells && f.t >= y.from && f.t < y.until;
                // Lips on the recording where there is one; a scream or a line without one flaps.
                var open = loud ? 2 + (Math.Sin((f.t - y.from) * 19) > -0.3 ? 1 : 0) : choking ? 2 : 0;
                var down = m.act == "down";
                var hurt = down ? lying?.Invoke(man.who) : sore?.Invoke(man.who);
                var heard = m.act == "stand" || m.act == "walk" ? hears?.Invoke(i) : null;
                var extra = new FramePosing.Extra { voice = faces.Mouth(man.slot, open) & 3 };
                if (m.body != null && ragdolls != null)
                {
                    var limp = ragdolls.Limp(man.who, f, m.body);
                    if (limp != null) extra.elsewhere = RagdollSkeleton.RagdollSkeleton_(limp);
                }
                man.posing.Pose(h, m, f, hack, loud, hurt, heard, extra, ToolOf(i, m.act) != null);
                var face = down ? hurt ?? "out" : m.body != null || plain && (m.act == "panic" || loud || choking) ? "pain" : hurt;
                // The face belongs to the body before anything lifts it off the ground.
                var lift = m.y ?? 0;
                h.Bones.root.position.y -= lift;
                faces.Show(h, man.who, f, 501 + i, m.x, m.z, m.yaw, null, face, man.slot, open, heard);
                h.Bones.root.position.y += lift;
                if (dt <= 0) continue;
                if (legs && grid != null && !grid.Dry && grid.DepthAt(m.x, m.z) > 0.006)
                    for (var n = Due(ref owedF[i], 5, dt); n > 0; n--)
                    {
                        grid.Push(m.x, m.z, 1.6);
                        drops.Burst(m.x, 0.05, m.z, 2, 1.1, 0.022);
                    }
                if (m.act == "extinguish")
                    for (var n = Due(ref owedCan, 5, dt); n > 0; n--)
                    {
                        var vx = Math.Sin(m.yaw) * 3 + Spread(0.4);
                        var vz = Math.Cos(m.yaw) * 3 + Spread(0.4);
                        puffs.Add(m.x + Math.Sin(m.yaw) * 0.8, 0.95, m.z + Math.Cos(m.yaw) * 0.8,
                            up: 0.1, vx: vx, vz: vz, r: 0.09, grow: 0.5, life: 2.4, color: 0xf4f6f8);
                    }
                var before = threw.TryGetValue(i, out var was) ? was : 9;
                var at = m.act == "throw" ? m.@for : 9;
                threw[i] = at;
                if (at >= FireCrewPose.THROW_AT && at < 9 && before < FireCrewPose.THROW_AT)
                    for (var n = 0; n < 26; n++)
                    {
                        var a = m.yaw + Spread(0.22);
                        var s = 3.6 + Rnd() * 2.8;
                        var py = 1.1 + Spread(0.12);
                        var vy = 1.6 + Rnd();
                        var r = 0.04 + Rnd() * 0.05;
                        drops.Throw(m.x + Math.Sin(m.yaw) * 0.6, py, m.z + Math.Cos(m.yaw) * 0.6, Math.Sin(a) * s, vy, Math.Cos(a) * s, r);
                    }
            }
            DrawHoses(f);
        }

        static void Over(Hose hose, double x, double y, double z) => hose.Point().Set(x, y + Terrain.GroundY(x, z), z);

        void DrawHoses(TypesFrame f)
        {
            FrameCars car = null;
            if (f.cars != null)
                foreach (var x in f.cars) if (x.engine == true) { car = x; break; }
            var sheet = f.fireWays?.sheet;
            var gunOn = false;
            if (f.fireCrew?.jets != null)
                foreach (var x in f.fireCrew.jets) gunOn |= x.man >= 20;
            for (var n = 0; n < hoses.Length; n++)
            {
                var hose = hoses[n];
                var number = HOSE_MEN[n];
                var man = Numbered(f.fireCrew?.men, number);
                // In an officer's hands, or on the ground by itself?
                HeldHose held = null;
                if (f.fireCrew?.held != null)
                    foreach (var x in f.fireCrew.held) if (x.man == number) { held = x; break; }
                var loose = held != null && held.oi == null;
                var has = held != null || man != null;
                double mx = 0, mz = 0, yaw = 0, who = number;
                string act = null;
                if (held != null) (mx, mz, yaw, who, act) = (held.x, held.z, held.yaw, held.man, loose ? "fallen" : "hose");
                else if (man != null) (mx, mz, yaw, who, act) = (man.x, man.z, man.yaw, man.i, man.act);
                hose.mesh.visible = held != null || (has && act != "down" && sheet == null && !gunOn);
                hose.nozzle.visible = hose.mesh.visible && !(held?.oi != null && held.oi == me);
                if (!has || !hose.mesh.visible) continue;
                double s = Math.Sin(yaw), c = Math.Cos(yaw);
                var low = act == "fallen" || act == "tased" || act == "getUp";
                var high = act == "whip" ? 1.2 : 0.8;
                // The nozzle points where the water goes, and the hands are on it.
                FrameFireCrewJets j = null;
                if (f.fireCrew?.jets != null)
                    foreach (var x in f.fireCrew.jets) if (x.man == who) { j = x; break; }
                var flat = j != null ? Js.Hypot(j.vx, j.vz) : 1;
                hose.nozzle.position.Set(mx + s * 0.42, (low ? 0.35 : high) + Terrain.GroundY(mx, mz), mz + c * 0.42);
                hose.nozzle.rotation.Set(j != null ? -Math.Atan2(j.vy, flat) : 0.2, j != null ? Math.Atan2(j.vx, j.vz) : yaw, 0);
                if (loose && j != null) hose.nozzle.position.Set(j.x, j.y, j.z);
                hose.points.Clear();
                hose.nozzle.LocalToWorld(hose.Point().Set(0, -0.05, -0.3));
                Over(hose, mx - s * 0.05 - c * 0.26, low ? 0.2 : high * 0.85, mz - c * 0.05 + s * 0.26);
                Over(hose, mx - s * 0.75 - c * 0.2, low ? 0.05 : 0.34, mz - c * 0.75 + s * 0.2);
                Over(hose, mx - s * 1.35, 0.05, mz - c * 1.35);
                var from = hose.points[3];
                // The pump panel is in the middle of whichever side of the engine faces them.
                if (car != null)
                {
                    double cs = Math.Sin(car.yaw), cc = Math.Cos(car.yaw);
                    double sd = (mx - car.pos.x) * cc - (mz - car.pos.z) * cs > 0 ? 1 : -1;
                    var on = 0.55 - n * 0.35;
                    var half = FireCrewRules.ENGINE_HALF.x;
                    Spot(end, car, cs, cc, sd, on, half + 0.75, 0.05);
                    Wind(hose, from, end, n);
                    hose.Point().Copy(end);
                    Spot(hose.Point(), car, cs, cc, sd, on, half + 0.32, 0.6);
                    Spot(hose.Point(), car, cs, cc, sd, on, half - 0.02, 0.92);
                }
                else
                {
                    double tx = mx - s * 7, tz = mz - c * 7;
                    end.Set(tx, 0.05 + Terrain.GroundY(tx, tz), tz);
                    Wind(hose, from, end, n);
                    hose.Point().Copy(end);
                }
                hose.Lay();
            }
        }

        /// A place beside the engine.
        static void Spot(Vector3 to, FrameCars car, double cs, double cc, double sd, double on, double out_, double y)
        {
            var x = car.pos.x + cc * sd * out_ + cs * on;
            var z = car.pos.z - cs * sd * out_ + cc * on;
            to.Set(x, y + Terrain.GroundY(x, z), z);
        }

        /// Loops on the ground between two places, always the same ones for the same hose.
        static void Wind(Hose hose, Vector3 a, Vector3 b, int n)
        {
            var d = Js.Hypot(b.x - a.x, b.z - a.z);
            if (d < 0.8) return;
            double ux = (b.x - a.x) / d, uz = (b.z - a.z) / d;
            var w = Math.Min(0.9, d * 0.12) * (n % 2 != 0 ? -1 : 1);
            Loop(hose, a, b, ux, uz, w, 0.25, 1);
            Loop(hose, a, b, ux, uz, w, 0.5, -0.8);
            Loop(hose, a, b, ux, uz, w, 0.75, 0.7);
        }
        static void Loop(Hose hose, Vector3 a, Vector3 b, double ux, double uz, double w, double k, double off) =>
            Over(hose, a.x + (b.x - a.x) * k + uz * w * off, 0.05, a.z + (b.z - a.z) * k - ux * w * off);

        void DrawWater(TypesFrame f, double dt, Vector3 eye)
        {
            var c = f.fireCrew;
            if (c?.jets != null && c.jets.Count > 0)
            {
                if (hot) LayGrid(hotX, hotZ);
                else if (f.fires != null && f.fires.Count > 0) LayGrid(f.fires[0].x, f.fires[0].z);
            }
            if (c?.jets != null)
                foreach (var j in c.jets)
                {
                    var gun = j.man >= 20;
                    if (f.fireWays?.foamy == true || (!HoseMan(j.man) && !gun)) continue;
                    // An officer's comes from their eye's height in the rules; anybody else sees it leave the nozzle at their hip.
                    var lift = j.by != null && j.by != me && j.t > 0.12 ? Math.Max(0, j.y - 0.95) : 0;
                    owedJ.TryGetValue(j.man, out var owed);
                    var count = Due(ref owed, gun ? 60 : RATE, dt);
                    owedJ[j.man] = owed;
                    Aim(j);
                    for (var n = 0; n < count; n++)
                    {
                        // Spread over the frame, so the stream is even at any frame rate.
                        var back = ((n + Rnd()) / count) * dt;
                        var p = Water.JetAt(jet, back);
                        if (lift != 0) p.y -= lift * (1 - back / j.t);
                        var w = 1 + Spread(0.045);
                        var vx = j.vx * w + Spread(0.25);
                        var vy = (j.vy + lift / j.t) * w - 9.8 * back + Spread(0.25);
                        var vz = j.vz * w + Spread(0.25);
                        var r = gun ? 0.085 + Rnd() * 0.05 : (j.by == null ? 0.034 : 0.044) + Rnd() * 0.022;
                        drops.Throw(p.x, p.y, p.z, vx, vy, vz, r, j.hit == true ? j.t - back : 9);
                    }
                }
            drops.Update(dt, eye);
            if (grid != null && surface != null && grid.Update(dt)) surface.Draw();
        }

        /// Whose eyes the picture is seen through (an officer's number, null for nobody's): their nozzle is in their hands.
        public void Mine(int? oi) => me = oi;

        /// The ground they will be standing on: its walls hold the water in.
        public void SetLevel(Level next)
        {
            level = next;
            // The same men come to the next fire: whole again, helmets on.
            foreach (var h in crew) h.Heal();
            Restart();
        }

        /// Yells open mouths; a soaking splashes.
        public void Note(SimEvent e)
        {
            if (e.type == "yell")
            {
                if (e.man != null) yelling[e.man.Value] = (e.t, e.t + (e.dur ?? 0));
            }
            else if (e.type == "cough")
            {
                if (e.who is string who && who.StartsWith("fire:", StringComparison.Ordinal) &&
                    double.TryParse(who.Substring(5), NumberStyles.Float, CultureInfo.InvariantCulture, out var i)) coughs[i] = e.t;
            }
            else if (e.type == "soaked" && Math.Abs(e.t - now) < 0.5 && e.at is { } at)
                drops.Burst(at.x, 1, at.z, e.man == null ? 8 : 22, 2.4, 0.035);
        }

        /// `eye` is where the picture is seen from. `lying`: how somebody who was hit looks, lying there (nothing when it was
        /// the smoke); `sore`: the same for one who is up again; `hears`: somebody talking near man i, worth a look away from the fire.
        public void Apply(TypesFrame f, Vector3 eye, Func<string, string> lying = null, Func<string, string> sore = null, Func<int, Seen> hears = null)
        {
            now = f.t;
            var gap = f.t - last;
            last = f.t;
            if (gap < 0 || gap > 0.6) Restart();
            var dt = gap > 0 && gap <= 0.6 ? Math.Min(gap, 0.1) : 0;
            var busy = f.fires != null || f.fireLines != null || f.fireWays != null || f.fireCrew != null ||
                drops.Count() > 0 || puffs.Count() > 0 || (grid != null && !grid.Dry);
            if (!busy && !AnyShown())
            {
                for (var i = 0; i < MAX_FIRES; i++) flames[i].group.visible = scorches[i].visible = false;
                ways.Draw(f, eye);
                return;
            }
            CutsOf(f);
            thin = f.fireWays?.foamy == true ? 0.45 : 1;
            DrawFires(f, dt, eye);
            DrawTrail(f, dt, eye);
            DrawCrew(f, dt, lying, sore, hears);
            DrawWater(f, dt, eye);
            puffs.Update(dt, eye, cuts);
        }

        bool AnyShown()
        {
            foreach (var h in crew) if (h.Bones.root.visible) return true;
            return false;
        }
    }
}
