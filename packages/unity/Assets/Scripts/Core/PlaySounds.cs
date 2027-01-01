using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using S = PaidLeave.GameSound;
using V3 = PaidLeave.GameSound.V3;

namespace PaidLeave.Core
{
    /// The live call in the words of the sounds (Assets/Scripts/Audio): what happened, what goes on around the officer, and who is
    /// falling. The same map as Audio/VideoSound.cs has for a recording, but straight from the rules.
    public static class PlaySounds
    {
        public static V3 P(Vec3 p) => new V3(p.x, p.y, p.z);
        public static V3 P(Vec3 p, double y) => new V3(p.x, y, p.z);
        public static V3 P(Three.Vector3 p) => new V3(p.x, p.y, p.z);
        public static V3? Spot(Vec3 p) => p == null ? (V3?)null : P(p);
        static V3? Spot(ISimEventAtOrVec3OrXZ p) => p == null ? (V3?)null : new V3(p.x, Height(p), p.z);
        /// How high the place of an event is: some only say where on the ground.
        public static double Height(ISimEventAtOrVec3OrXZ p) => p is Vec3 v ? v.y : p is INoiseAt n ? n.y ?? 0 : 0;

        static int? Whole(double? v) => v is { } x ? (int)x : (int?)null;

        /// `again`: filled and given back, so a call full of events makes no rubbish.
        public static S.Happening Heard(SimEvent e, S.Happening again = null)
        {
            var h = again ?? new S.Happening();
            h.type = e.type; h.t = e.t; h.oi = Whole(e.oi); h.si = Whole(e.si); h.id = e.id; h.by = e.by as string; h.who = e.who as string;
            h.dur = e.dur ?? 0; h.at = Spot(e.at); h.pos = Spot(e.pos); h.p = Spot(e.p);
            h.cue = e.cue; h.how = e.how; h.phase = e.phase; h.kind = e.kind as string; h.target = e.target; h.what = e.what; h.words = e.words;
            h.to = e.to as string; h.later = string.IsNullOrEmpty(e.later) ? null : e.later;
            h.dead = e.dead == true; h.burst = e.burst == true; h.body = e.body == true; h.hit = Js.Truthy(e.hit); h.hard = e.hard == true; h.held = e.held == true;
            h.man = Whole(e.man); h.n = e.n is double n ? (int)n : 0; h.left = (int)(e.left ?? 0);
            return h;
        }

        // ---- fistSound.ts: where the person a punch landed on stands ----

        /// `suspect`: where the suspect is. Whoever took it, it was heard from the suspect, and it was he who grunted (found Dec 25).
        public static V3? PunchedAt(World w, SimEvent e, Vec3 suspect)
        {
            var id = e.target ?? "";
            Vec3 pos;
            if (id == "driver") pos = suspect;
            else if (id == "k9") pos = w.k9?.dog?.pos;
            else if (id == "k9:handler") pos = w.k9?.handler?.pos;
            else if (id.StartsWith("medic:", StringComparison.Ordinal)) pos = w.ems?.medics.At(Numbered(id, "medic:"))?.pos;
            else if (id.StartsWith("fire:", StringComparison.Ordinal)) pos = w.fireCrew?.men.At(Numbered(id, "fire:"))?.pos;
            else pos = w.walkers.At(Raycast.WalkerIndex(id))?.pos ?? w.civilians.Find(x => x.id == id)?.pos;
            return pos == null ? (V3?)null : P(pos, pos.y + 1.2);
        }
        /// The number after `kind` in an id like `medic:1`, or -1.
        public static double Numbered(string id, string kind) =>
            id != null && id.StartsWith(kind, StringComparison.Ordinal) && int.TryParse(id.Substring(kind.Length), out var n) ? n : -1;

        // ---- What goes on, once a picture ----

        static S.Around.Flight Flight(S.Around.Flight to, IFlightFrame n)
        {
            to.pos = P(n.pos); to.throttle = n.throttle; to.snow = n.snow; to.speed = n.speed; to.dead = n.dead == true; to.off = n.off == true;
            return to;
        }
        public static S.Around Fires(TypesFrame f) => new S.Around
        {
            t = f.t,
            fires = (f.fires ?? NoFires).Select(x => new S.Around.Fire { x = x.x, y = x.y, z = x.z, own = x.own == true, @out = x.@out }).ToList(),
            tyres = (f.fireWays?.tyres ?? NoTyres).Select(x => new S.Around.Tyre { x = x.x, z = x.z, speed = x.speed }).ToList(),
            foamy = f.fireWays?.foamy == true,
            mess = (f.mess ?? NoMess).Select(x => new S.Around.Mess { kind = x.kind, age = x.age, x = x.x, z = x.z }).ToList(),
            jets = (f.fireCrew?.jets ?? NoJets).Select(x => new S.Around.Jet { x = x.x, z = x.z, man = (int)x.man }).ToList(),
        };
        static readonly List<FrameFires> NoFires = new List<FrameFires>();
        static readonly List<WaysFrameTyres> NoTyres = new List<WaysFrameTyres>();
        static readonly List<FrameMess> NoMess = new List<FrameMess>();
        static readonly List<FrameFireCrewJets> NoJets = new List<FrameFireCrewJets>();

        public static S.Around Fleet(TypesFrame f) => f.fleet?.drones == null || f.fleet.drones.Count == 0 ? null : new S.Around
        {
            t = f.t, fleet = f.fleet.drones.Select(n => new S.Around.Drone { pos = P(n.pos), fixing = n.fixing }).ToList(),
        };
        public static S.Around Fpv(TypesFrame f)
        {
            if (f.fpv == null) return null;
            var n = (S.Around.Fpv)Flight(new S.Around.Fpv { phase = f.fpv.phase, battery = f.fpv.battery }, f.fpv);
            if (f.fpv.wing != null) n.wing = f.fpv.wing.Select(x => x == null ? null : Flight(new S.Around.Flight(), x)).ToList();
            return new S.Around { t = f.t, fpv = n };
        }
        public static S.Around Swarm(TypesFrame f) => f.swarm == null ? null : new S.Around
        {
            t = f.t,
            swarm = new S.Around.Swarm
            {
                phase = f.swarm.phase, at = f.swarm.at, hp = f.swarm.hp, n = (int)f.swarm.n, list = f.swarm.list.ToArray(),
                gens = f.swarm.gens == true, deluge = f.swarm.deluge == true,
            },
        };

        /// The cars as the ear needs them, into a list that is kept (`to`).
        public static List<S.Car> Cars(List<Vehicle> cars, List<S.Car> to)
        {
            Room(to, cars.Count);
            for (var i = 0; i < cars.Count; i++)
            {
                var (c, x) = (cars[i], to[i]);
                x.pos = P(c.pos); x.yaw = c.yaw; x.speed = c.speed; x.drift = c.drift ?? 0; x.hand = c.input?.handbrake == true; x.siren = c.siren;
            }
            return to;
        }
        public static List<S.Car> Cars(List<FrameCars> cars, List<S.Car> to)
        {
            Room(to, cars?.Count ?? 0);
            for (var i = 0; i < to.Count; i++)
            {
                var (c, x) = (cars[i], to[i]);
                x.pos = P(c.pos); x.yaw = c.yaw; x.speed = c.speed; x.drift = c.drift ?? 0; x.hand = c.hand == true; x.siren = c.siren;
            }
            return to;
        }
        static void Room(List<S.Car> to, int n)
        {
            while (to.Count < n) to.Add(new S.Car());
            if (to.Count > n) to.RemoveRange(n, to.Count - n);
        }

        static string Model(Prop p) => p.@params?["model"] as string;
        /// The loose things of a call that make a sound. None: null.
        public static List<S.Piece> Pieces(List<Prop> props) =>
            props?.Select(p => new S.Piece { id = p.id, model = Model(p), pos = P(p.pos) }).ToList();
        public static Dictionary<string, S.PieceState> StateOf(Table<PieceState> pieces)
        {
            if (pieces == null) return null;
            var to = new Dictionary<string, S.PieceState>();
            foreach (var (id, s) in pieces) if (s != null) to[id] = new S.PieceState { set = s.set, t = s.t };
            return to;
        }

        // ---- fallSurface.ts, bodyFalls.ts: who is coming down, and on what ----

        /// A body is a list of places: the head, the neck and the hips come first.
        const int Neck = 3, Hips = 6;
        static void Add(List<S.Falling> to, string kind, double i, List<double> b)
        {
            if (b != null && b.Count > Hips + 2) to.Add(new S.Falling { id = kind + i, neck = b[Neck + 1], hips = new V3(b[Hips], b[Hips + 1], b[Hips + 2]) });
        }
        /// Everybody who is falling or down, whoever they are (director/src/limp.ts).
        public static List<S.Falling> Down(TypesFrame f, List<S.Falling> to)
        {
            to.Clear();
            Add(to, "officer:", 0, f.officer?.body);
            for (var i = 0; i < (f.others?.Count ?? 0); i++) Add(to, "officer:", i + 1, f.others[i]?.body);
            Add(to, "suspect:", 0, f.driver?.ragdoll);
            for (var i = 0; i < (f.extras?.Count ?? 0); i++) Add(to, "suspect:", i + 1, f.extras[i]?.ragdoll);
            for (var i = 0; i < (f.civilians?.Count ?? 0); i++) Add(to, "civ:", i, f.civilians[i]?.body);
            for (var i = 0; i < (f.walkers?.Count ?? 0); i++) Add(to, "walker:", i, f.walkers[i]?.body);
            for (var i = 0; i < (f.ems?.medics?.Count ?? 0); i++) Add(to, "medic:", i, f.ems.medics[i]?.body);
            Add(to, "handler:", 0, f.k9?.handler?.body);
            if (f.fireCrew?.men != null) foreach (var m in f.fireCrew.men) Add(to, "fire:", m.i, m.body);
            return to;
        }
        /// What there is to land on in a level.
        public static S.Ground GroundOf(Level level) => new S.Ground(
            SharedInterior.LevelGeometry(level).colliders.Select(c => new S.Ground.Block { tag = c.tag ?? "", center = P(c.center), half = P(c.half) }),
            (level.edges ?? new List<LevelEdges>()).Select(e => new S.Ground.Edge
            {
                kind = e.kind, area = e.area == null ? null : new S.Ground.Area { minX = e.area.minX, maxX = e.area.maxX, minZ = e.area.minZ, maxZ = e.area.maxZ },
            }));
    }

    /// The world that is played in, for the sounds: walls, doors and rooms (acoustics.ts).
    public sealed class PlayEars : S.IWorldEars, S.IWalls
    {
        World w;
        public PlayEars Of(World world) { w = world; return this; }

        static readonly RaycastOpts Things = new RaycastOpts { driver = false, civilians = false };
        static Vec3 V(V3 p) => new Vec3 { x = p.x, y = p.y, z = p.z };
        public string Hit(V3 a, V3 d, double max)
        {
            var hit = Raycast.Raycast_(w, V(a), V(d), max, Things);
            return hit?.kind == "world" ? (hit as RayHit2)?.tag : null;
        }
        public bool DoorOpen(string id)
        {
            var i = w.level.doors?.FindIndex(d => d.id == id) ?? -1;
            return i >= 0 && i < w.doors.Count && w.doors[i].open;
        }
        public IReadOnlyList<V3> Path(V3 from, V3 to) => Nav.FindPath(w.level, V(from), V(to))?.Select(p => PlaySounds.P(p)).ToList();
        public S.Heard Heard(V3 ear, V3 from) => S.Hearing.From(this, ear, from);
        public S.Space SpaceAt(double x, double z)
        {
            var id = SharedInterior.RoomAt(w.level, x, z);
            if (id == null) return S.Space.Outdoors;
            var room = w.level.interior?.rooms.Find(r => r.id == id);
            if (room == null) return S.Space.Small;
            var area = 0.0;
            foreach (var a in room.areas) area += (a.maxX - a.minX) * (a.maxZ - a.minZ);
            return S.Hearing.Classify(room.name, area);
        }
    }
}
