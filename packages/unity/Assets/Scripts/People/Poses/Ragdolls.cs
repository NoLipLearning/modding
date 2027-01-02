// From packages/unity/bridge/limp.ts
using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using AddOptions = PaidLeave.Town.AddOptions;
using Batch = PaidLeave.Town.Batch;
using Skeleton = PaidLeave.Sim.Skeleton;

namespace PaidLeave.People
{
    /// Unity's physics as the bodies use it (Scripts/Limp.cs; LimpPhysics.cs is the Unity side).
    public interface ILimpPhysics
    {
        /// A new place: the boxes that stand fast there (six numbers each: middle, half sizes).
        void Room(float[] boxes, double ground);
        /// A thing that can be knocked about: `[x, y, z, half x, half y, half z, turn, weight]`. Heavy ones spring back.
        void Thing(int id, float[] about, bool stays);
        void Again();
        /// The doors that are shut from now on, boxes as in `Room`.
        void Shut(float[] boxes);
        void Fall(int who, float[] now, float[] was, double dt, int part, double x, double z);
        /// Hit by a car: his last two ticks in the rules' own hands.
        void Throw(int who, float[] now, float[] was, double dt);
        /// What a car is like from the side (see `CarSolid`), and then where they all are at the end of a tick.
        void Shape(int id, float[] line, double low, double high);
        /// A car comes by here: what stands close to it takes part from now on.
        void Wake(double x, double z);
        /// The rules say this thing is out of its place: from here on it goes where it is pushed, off with this speed (m/s; none: as it lies).
        void Kick(int id, double x, double y, double z);
        void Cars(float[] at);
        /// Whether nothing that was knocked about is in the way where he is wanted.
        bool Clear(int who);
        /// Whoever is on his feet close to what flies about: x, y, z at the end of this tick.
        void Stand(float[] at);
        void Gun(int who, float[] from, float[] to, double turn);
        void Hit(int who, double x, double y, double z, double dx, double dy, double dz);
        /// Where the rules have him; `hold` is how hard Unity's body goes after it (0 to 1).
        void Want(int who, float[] at, double hold);
        /// From here on he lies as `Want` says, to the millimetre, and only pushes things out of his way.
        void Follow(int who);
        void Free(int who);
        /// One tick of the rules.
        void Step();
        /// Puts a thing down somewhere else: x, y, z and its turn.
        void Put(int id, double x, double y, double z, double qx, double qy, double qz, double qw);
        /// Writes into `to`; leaves it alone for somebody there is no body for.
        void Body(int who, float[] to);
        /// Place and turn of the gun (7 numbers), then of every thing.
        void Things(float[] to);
    }

    public sealed class CoopMate
    {
        public string id;
        public double seat;
    }

    /// In co-op: my seat on the call, everybody's (-1: not on it), and how to tell one of them something.
    public sealed class CoopRoom
    {
        public double me;
        public IReadOnlyList<CoopMate> all;
        public Action<string, Told> tell;
    }

    /// Where the first seat has things at rest. `at`: the thing's number and then its seven numbers.
    public sealed class Told
    {
        public string limp;
        public double seat, t;
        public List<List<double>> at;
    }

    /// The dropped gun in this picture.
    public sealed class FlungGun
    {
        public readonly Vector3 p = new Vector3();
        public readonly Quaternion q = new Quaternion();
    }

    /// For the checks (`apart` in limp.ts).
    public sealed class ApartResult
    {
        public double hips, worst;
        public double[] each;
        public Clip unity, rules;
    }

    /// For the checks (`strewn` in limp.ts).
    public sealed class StrewnResult
    {
        public double t;
        public double[] bodies, things;
    }

    /// Unity's own physics for a suspect shot in the leg: his body, the gun he lets go of, and what stands on the tables; and for
    /// anybody at all who is hit by a car, with the cars he can land on. For the eye only. The rules go on moving their own body,
    /// which is the one that gets hit, cuffed and carried; Unity's starts as he stood when the round landed and is drawn towards
    /// the rules' one. Its clock is the rules' own, tick by tick, and it is fed nothing but what the rules recorded, so every copy
    /// of a co-op call sees the same fall however fast its pictures come. A Mac and a PC may still round differently: the gun and
    /// the body end where the rules have them, and where a mug came to rest the player in the first seat tells the others (`Tell`).
    /// Without a host everything is as the rules have it.
    public sealed class Ragdolls
    {
        /// Only this long after the round can a fall still be picked up; after that the rules' body is on show already.
        const double FRESH = 0.25;
        /// Handing the body back takes this long (s).
        const double BACK = 0.35;
        /// The fall is Unity's. Between these two (s after the round) it goes over into the rules' body, and from then on he is
        /// where a round, a hand or a pair of cuffs finds him.
        const double LED = 1;
        const double LIES = 1.8;
        /// Hit by a car, the same two: he is on his way for longer.
        const double LANDED = 1.2;
        const double STILL = 2;
        /// After a fall things may still roll about.
        const double SETTLE = 12;

        /// `home`: where it stands in a new call. `half`: of a table, for the checks.
        sealed class Knock
        {
            public Group group;
            public Matrix4 rest;
            public Vector3 home, half;
            public double size;
            /// Half of it, and how heavy.
            public double[] whole;
            /// Out of its place, as the rules have it (`World.knocked`).
            public bool off;
            /// Where the level has it, to the last digit.
            public (double, double) level;
            /// When somebody's foot last met it.
            public double foot = -9;
            public Still still;
            /// By the road: a car can send it flying (Rules/Sim/Mayhem.cs).
            public bool street;
        }

        sealed class Down
        {
            public double at;
            /// Hit by a car: who it is (see `LimpOf`), and the walls he can end up against.
            public string thrown;
            public List<ClipSolid> walls;
            /// `out`, `was`: the last two ticks of Unity's body; `end`, `ends`: of the rules' one, out of what it was in (`Freed`).
            public float[] @out, was, end, ends;
            /// `lean`: how much of the rules' body is in the picture (0 to 1).
            public double back, lean;
            /// With `Mayhem.On`: when he began to be led to where the rules have him, and from where.
            public double led = -1;
            public float[] from;
            public double over, lift;
        }

        readonly Func<World> world;
        readonly ILimpPhysics host;
        /// Unity also has the falls of people who were not shot (`hosts.falls`).
        readonly bool otherFalls;
        readonly Func<CoopRoom> room;

        List<Knock> things = new List<Knock>();
        Level level;
        World call;
        /// The last tick that went to Unity, and the one before: a picture is somewhere in between.
        double at = -1;
        const double TICKS = 30;
        double before = -1;
        double until = -1;
        double? gun;
        int shots;
        /// In the order they went down.
        readonly List<(int i, Down b)> bodies_ = new List<(int, Down)>();
        readonly Dictionary<int, double> given = new Dictionary<int, double>();

        static readonly List<string> TABLES = new List<string> { "table", "coffeeTable" };
        /// Weight (kg) of a thing, by how much room it takes: a mug is some 300 g, a laptop a kilo and a half.
        static double Heavy(Vector3 s) => Math.Min(2, Math.Max(0.15, s.x * s.y * s.z * 900));

        public Ragdolls(Func<World> world, ILimpPhysics host, bool otherFalls, Func<CoopRoom> room = null)
        {
            this.world = world;
            this.host = host;
            this.otherFalls = otherFalls;
            this.room = room;
        }

        // ---- Furniture and mugs ----

        /// Furniture and mugs that nobody has touched yet, some rooms' worth in one model, as the browser has them: hundreds of
        /// single mugs across a town cost two milliseconds in every picture. The first one that moves breaks its model up into the
        /// single things.
        sealed class Still
        {
            public Batch batch;
            public Group group;
            public bool broken;
        }

        const double CELL = 20;
        readonly Dictionary<string, Still> open = new Dictionary<string, Still>();
        readonly List<Still> opened = new List<Still>();
        /// What the browser leaves until the whole room has been handed over, in the order it was asked for.
        readonly Queue<Action> later = new Queue<Action>();

        /// The room is all in: makes the models. Every ask for a picture does it too, so only a caller that draws before that needs it.
        public void Built()
        {
            while (later.Count > 0) later.Dequeue()();
        }

        Still StillAt(Object3D root, double x, double z)
        {
            var key = $"{root.id} {Math.Floor(x / CELL)} {Math.Floor(z / CELL)}";
            if (!open.TryGetValue(key, out var c))
            {
                c = new Still { batch = new Batch(), group = new Group() };
                root.Add(c.group);
                // What it is made of comes right after this call; by the first picture it is all in.
                if (open.Count == 0)
                    later.Enqueue(() =>
                    {
                        foreach (var s in opened)
                        {
                            s.batch.Flush(s.group, true, double.PositiveInfinity);
                            Town.AtRest.Touch(s.group);
                        }
                        open.Clear();
                        opened.Clear();
                    });
                open[key] = c;
                opened.Add(c);
            }
            return c;
        }

        /// Breaks up the models of whatever is no longer where it stood.
        void Stir()
        {
            for (var i = 0; i < things.Count; i++)
            {
                var x = things[i];
                if (x.still.broken) continue;
                var o = 7 + i * 7;
                for (var k = 0; k < 7; k++)
                    if (Math.Abs((double)where[o + k] - stood[o + k]) > 0.0005)
                    {
                        Show(x.still, true);
                        break;
                    }
            }
        }

        void Show(Still c, bool broken)
        {
            c.broken = broken;
            c.group.visible = !broken;
            // The town it is part of is no longer looked through once it stands (`AtRest`): say so, and hang what moves outside of that.
            Town.AtRest.Touch(c.group);
            var town = c.group.parent;
            while (town != null && town.still && town.parent != null) town = town.parent;
            foreach (var x in things)
                if (x.still == c)
                {
                    x.group.visible = broken;
                    if (broken && x.group.parent == null) town?.Add(x.group);
                }
        }

        sealed class LooseBatch : Batch
        {
            readonly Ragdolls all;
            readonly Object3D root;
            public LooseBatch(Ragdolls all, Object3D root) { this.all = all; this.root = root; }

            public override void Add(Material mat, BufferGeometry geo, double x, double y, double z, AddOptions o = null)
            {
                var one = new Batch();
                one.Add(mat, geo, x, y, z, o);
                var g = new Group();
                one.Flush(g, true);
                root.Add(g);
                var b = new Box3().SetFromObject(g);
                var mid = b.GetCenter(new Vector3());
                var c = all.StillAt(root, mid.x, mid.z);
                c.batch.Add(mat, geo, x, y, z, o);
                // It stood where the piece is, turned any way: the box round it, unturned, is near enough for a mug.
                var ry = (o?.ry ?? 0) + (o?.frame?.ry ?? 0);
                geo.ComputeBoundingBox();
                var size = geo.boundingBox.GetSize(new Vector3());
                all.Hold(g, mid, size, ry, Heavy(size), false, c);
            }

            // Every part is a model of its own already.
            public override void Flush(Object3D to, bool cast, double least = 20_000) { }
        }

        sealed class WholeBatch : Batch
        {
            readonly Batch own;
            readonly Still c;
            public WholeBatch(Batch own, Still c) { this.own = own; this.c = c; }

            public override void Add(Material mat, BufferGeometry geo, double x, double y, double z, AddOptions o = null)
            {
                own.Add(mat, geo, x, y, z, o);
                c.batch.Add(mat, geo, x, y, z, o);
            }

            public override void Flush(Object3D root, bool cast, double least = 20_000) => own.Flush(root, cast, least);
        }

        /// All that was held here for a place that still stands, in the order it was built, and how many of them came since the last call began.
        readonly List<(Group group, double[] about, bool stays, Matrix4 rest, Still still, bool street)> held =
            new List<(Group, double[], bool, Matrix4, Still, bool)>();
        int fresh;

        /// What belongs to a place that was taken down is forgotten: the street behind the menus left its tables standing in every first call, solid
        /// and not to be seen. And a town that stays for the next call keeps its chairs.
        void Forget()
        {
            fresh = 0;
            held.RemoveAll(h =>
            {
                Object3D top = h.still.group;
                while (top.parent != null) top = top.parent;
                return !(top is Scene);
            });
        }

        void Hold(Group group, Vector3 mid, Vector3 size, double ry, double kg, bool stays, Still c, bool street = false)
        {
            var rest = new Matrix4().MakeRotationY(ry).SetPosition(mid);
            fresh++;
            held.Add((group, new[] { mid.x, mid.y, mid.z, size.x / 2, size.y / 2, size.z / 2, ry, kg }, stays, rest.Invert(), c, street));
            // Out of the scene altogether: hundreds that are only hidden are still gone through in every picture.
            group.RemoveFromParent();
        }

        /// From now on the town's furniture and what stands on it can be knocked over. Before a level is built.
        public void Install()
        {
            (Town.Loose.piece, Town.Loose.onTop, Town.Loose.street) = (Piece, OnTop, Street);
            Underfoot.things = Patches;
        }

        /// The soft dark patch under every chair, table and bin nearby. Small things stand on a table, or are too small to see one.
        void Patches(Vector3 eye, List<Patch> into)
        {
            const double near = 16;
            for (var i = 0; i < things.Count && where.Length >= 14 + i * 7; i++)
            {
                var x = things[i];
                if (x.size < 0.4) continue;
                var o = 7 + i * 7;
                _p2.Set(where[o], where[o + 1], where[o + 2]);
                if (_p2.DistanceToSquared(eye) > near * near) continue;
                _q2.Set(where[o + 3], where[o + 4], where[o + 5], where[o + 6]);
                if (Underfoot.Under(_p2, _q2, _half.Set(x.whole[0], x.whole[1], x.whole[2])) is { } p) into.Add(p);
            }
        }
        readonly Vector3 _half = new Vector3();

        /// A piece of furniture: what it is made of goes into the answer. Null: it can't be knocked.
        public Batch Piece(PaidLeave.Sim.Piece p, Object3D root)
        {
            if (host == null || !Mayhem.Loose(p.furniture)) return null;
            var g = new Group();
            root.Add(g);
            var s = SharedInterior.FURNITURE[p.furniture];
            var c = StillAt(root, p.center.x, p.center.z);
            var b = new WholeBatch(new Batch(), c);
            // What it is made of comes right after this call; by the first picture it is all in.
            later.Enqueue(() => b.Flush(g, true));
            Hold(g, new Vector3(p.center.x, p.center.y, p.center.z), new Vector3(s.w, s.h, s.d), (p.turns ?? 0) * (Math.PI / 2), TABLES.Contains(p.furniture) ? 18 : 6, TABLES.Contains(p.furniture), c);
            return b;
        }

        /// A bin, a mailbox or a flower pot by the road. Null: it stands fast.
        public Batch Street(string kind, Town.BatchFrame f, Object3D root)
        {
            if (host == null || !Mayhem.Gives(kind)) return null;
            var g = new Group();
            root.Add(g);
            var c = StillAt(root, f.x, f.z);
            var b = new WholeBatch(new Batch(), c);
            later.Enqueue(() => b.Flush(g, true));
            var size = kind == "bin" ? new Vector3(0.6, 0.96, 0.66) : kind == "mailbox" ? new Vector3(0.24, 1.22, 0.5) : new Vector3(0.44, 0.78, 0.44);
            Hold(g, new Vector3(f.x, size.y / 2, f.z), size, f.ry, kind == "bin" ? 16 : kind == "mailbox" ? 25 : 12, false, c, true);
            return b;
        }

        /// The small things standing on it.
        public Batch OnTop(PaidLeave.Sim.Piece p, Object3D root) =>
            host != null && TABLES.Contains(p.furniture) ? new LooseBatch(this, root) : null;

        // ---- Every picture ----

        const double FAR = 175;
        readonly Vector3 _eye = new Vector3();

        /// Every picture, whoever is in it: a player who is run over does not see his own body, but his copy has to throw it all
        /// the same, or what comes after it goes another way for him than for his friends. `fov`: the camera's, up and down, degrees.
        public void Picture(TypesFrame f, Object3D camera, double fov)
        {
            Built();
            var w = world();
            if (host == null || !Live(w, f)) return;
            Place(w);
            On(w, f);
            // A mug far away is less than three dots high: a town full of them costs time in every picture.
            var far = FAR / Math.Tan(((fov / 2) * Math.PI) / 180);
            camera.GetWorldPosition(_eye);
            for (var i = 0; i < things.Count; i++)
            {
                var x = things[i];
                if (x.half != null || !x.still.broken) continue;
                var o = 7 + i * 7;
                var reach = x.size * far;
                x.group.visible = _eye.DistanceToSquared(_p.Set(where[o], where[o + 1], where[o + 2])) < reach * reach;
            }
        }

        /// The place of this call, once: what stands fast, and what can be knocked.
        void Place(World w)
        {
            var h = host;
            if (w == call) return;
            // Put right by the server in the middle of a call: the same call, so what lies about goes on lying there.
            var same = call != null && Name(call) == Name(w) && Math.Abs(w.t - at) < 5;
            call = w;
            if (same)
            {
                shots = w.events.FindAll(e => e.t <= at + 1e-6).Count;
                // Should the room have been built again for it, the same things lie in it.
                if (fresh > 0) Forget();
                for (var i = 0; i < held.Count && i < things.Count; i++)
                    (things[i].group, things[i].rest, things[i].still) = (held[i].group, held[i].rest, held[i].still);
                Stir();
                laid = -1;
                return;
            }
            at = before = until = rest = laid = heeded = -1;
            gun = null;
            said = null;
            slide = null;
            shots = w.events.Count;
            bodies_.Clear();
            about.Clear();
            pots = null;
            heard = 0;
            given.Clear();
            shapes.Clear();
            // (By the level itself, not its name: the same town has other cars parked in it for each call.)
            if (w.level == level && fresh == 0)
            {
                h.Again();
                foreach (var x in things) x.off = false;
                Settle();
                return;
            }
            level = w.level;
            var boxes = new List<float>();
            walls = new List<ClipSolid>();
            var geometry = SharedInterior.LevelGeometry(w.level);
            // Chairs, sofas and benches as they are drawn: on the seat, not on a block as high as the back.
            foreach (var c in geometry.colliders.FindAll(c => !Mayhem.Light(w.level, c)).SelectMany(c => LimpCars.SoftSeat(w.level, geometry, c))
                .Concat(Mayhem.Apart ? LimpCars.Panes(w.level) : new List<Box>()))
            {
                walls.Add(Wall(c));
                boxes.AddRange(new[] { (float)c.center.x, (float)c.center.y, (float)c.center.z, (float)c.half.x, (float)c.half.y, (float)c.half.z });
            }
            h.Room(boxes.ToArray(), 0);
            (shut, fast) = (0, walls);
            // (Broken up by the last call, and not in this one's list: whole again.)
            foreach (var x in things) if (x.still.broken) Show(x.still, false);
            Forget();
            things = new List<Knock>();
            for (var i = 0; i < held.Count; i++)
            {
                var (group, about, stays, inverse, still, street) = held[i];
                h.Thing(i, Floats(about), stays);
                things.Add(new Knock
                {
                    group = group,
                    rest = inverse,
                    still = still,
                    street = street,
                    whole = new double[] { about[3], about[4], about[5], about[7] },
                    home = new Vector3().FromArray(about),
                    size = Math.Max(about[3], Math.Max(about[4], about[5])) * 2,
                    half = stays ? new Vector3().FromArray(about, 3) : null,
                });
            }
            Settle();
        }

        /// The doors that are shut are walls. Only told when one of them opens or shuts.
        void Doors(World w)
        {
            if (!Mayhem.Apart || fast == null) return;
            var now = 1L;
            for (var i = 0; i < w.doors.Count; i++)
                if (!w.doors[i].open && w.doors[i].off == null && Math.Abs(w.doors[i].angle) <= 0.02) now = now * 1000003 + i;
            if (now == shut) return;
            shut = now;
            walls = new List<ClipSolid>(fast);
            var boxes = new List<float>();
            foreach (var c in LimpCars.ShutDoors(w))
            {
                walls.Add(Wall(c));
                boxes.AddRange(new[] { (float)c.center.x, (float)c.center.y, (float)c.center.z, (float)c.half.x, (float)c.half.y, (float)c.half.z });
            }
            host.Shut(boxes.ToArray());
        }
        long shut;
        /// Without the doors.
        List<ClipSolid> fast;

        static ClipSolid Wall(Box c) => new ClipSolid
        {
            p = new Vector3(c.center.x, c.center.y, c.center.z),
            half = new Vector3(c.half.x, c.half.y, c.half.z),
        };

        /// Where everything stands in a new call.
        float[] stood = new float[0];
        List<ClipSolid> walls = new List<ClipSolid>();

        /// All that he can be in, the tables as they stand now.
        List<ClipSolid> Solids()
        {
            var all = new List<ClipSolid>(walls);
            for (var i = 0; i < things.Count; i++)
            {
                var half = things[i].half;
                if (half == null) continue;
                var o = 10 + i * 7;
                all.Add(new ClipSolid
                {
                    p = new Vector3(where[7 + i * 7], where[8 + i * 7], where[9 + i * 7]),
                    q = new Quaternion(where[o], where[o + 1], where[o + 2], where[o + 3]),
                    half = half,
                });
            }
            return all;
        }

        void Settle()
        {
            Read();
            stood = (float[])where.Clone();
            where.CopyTo(whereWas, 0);
            foreach (var x in things)
                if (x.still.broken) Show(x.still, false);
            Lay(0);
            laid = -1;
        }

        /// Frames of a video of the call are older than the call itself: those show what the rules had.
        static bool Live(World w, TypesFrame f) => w != null && w.frames.Count > 1 && f.t > w.t - 0.2;

        readonly Matrix4 _m = new Matrix4();
        readonly Vector3 _p = new Vector3();
        readonly Quaternion _q = new Quaternion();
        readonly Vector3 _p2 = new Vector3();
        readonly Quaternion _q2 = new Quaternion();
        readonly Vector3 _one = new Vector3(1, 1, 1);
        float[] where = new float[7];
        float[] whereWas = new float[7];
        /// Where things were when a friend's copy put them down somewhere else, to slide there from (`Tell`).
        float[] slide;
        double slideAt;
        const double SLIDE = 0.6;

        void Read()
        {
            var n = 7 + things.Count * 7;
            if (where.Length != n) (where, whereWas) = (new float[n], new float[n]);
            host?.Things(where);
        }

        /// Thing `o / 7 - 1` (0: the gun) as it is at `t`, into `p` and `q`.
        void Between(int o, double t, Vector3 p, Quaternion q)
        {
            var u = at > before ? Math.Max(0, Math.Min(1, (t - before) / (at - before))) : 1;
            p.Set(whereWas[o], whereWas[o + 1], whereWas[o + 2]).Lerp(_p2.Set(where[o], where[o + 1], where[o + 2]), u);
            q.Set(whereWas[o + 3], whereWas[o + 4], whereWas[o + 5], whereWas[o + 6])
                .Slerp(_q2.Set(where[o + 3], where[o + 4], where[o + 5], where[o + 6]), u);
            if (slide == null || o == 0) return;
            var k = Math.Min(1, Math.Max(0, (t - slideAt) / SLIDE));
            p.Lerp(_p2.Set(slide[o], slide[o + 1], slide[o + 2]), 1 - k);
            q.Slerp(_q2.Set(slide[o + 3], slide[o + 4], slide[o + 5], slide[o + 6]), 1 - k);
        }

        double laid = -1;

        void Lay(double t)
        {
            if (t == laid) return;
            laid = t;
            for (var i = 0; i < things.Count; i++)
            {
                var x = things[i];
                Between(7 + i * 7, t, _p, _q);
                _m.Compose(_p, _q, _one).Multiply(x.rest);
                x.group.matrixAutoUpdate = false;
                x.group.matrix.Copy(_m);
                x.group.matrixWorldNeedsUpdate = true;
            }
            if (slide != null && t > slideAt + SLIDE) slide = null;
            if (!Mayhem.On) return;
            // Hands and feet bend out of them where they are now.
            var flung = new List<Solid>();
            var gone = new HashSet<(double, double)>();
            foreach (var i in about)
            {
                var x = things[i];
                gone.Add(x.level);
                if (x.whole[3] <= 2) continue;
                Between(7 + i * 7, t, _p, _q);
                // Of a chair the seat and what is under it; its back is only a few slats.
                var high = x.whole[3] < 7 ? Math.Min(0.2475, x.whole[1]) : x.whole[1];
                _p.Add(_p2.Set(0, high - x.whole[1], 0).ApplyQuaternion(_q));
                flung.Add(new Solid { x = _p.x, y = _p.y, z = _p.z, hx = x.whole[0], hy = high, hz = x.whole[2], turn = new Quaternion().Copy(_q) });
            }
            // A shoe lies across somebody's neck, not in it.
            foreach (var (_, d) in bodies_)
            {
                var b = d.@out;
                if (d.thrown == null || b == null) continue;
                var hips = new Vector3(b[6], b[7], b[8]);
                void Part(int from, int to, double wide)
                {
                    _p.Set(b[from * 3], b[from * 3 + 1], b[from * 3 + 2]);
                    _p2.Set(b[to * 3], b[to * 3 + 1], b[to * 3 + 2]);
                    var along = new Vector3().Copy(_p2).Sub(_p);
                    var far = along.Length();
                    if (far < 0.01) return;
                    _p.Add(_p2).MultiplyScalar(0.5);
                    flung.Add(new Solid { x = _p.x, y = _p.y, z = _p.z, hx = wide, hy = far / 2 + wide * 0.5, hz = wide, turn = new Quaternion().SetFromUnitVectors(new Vector3(0, 1, 0), along.Normalize()), whose = hips });
                }
                Part(0, 1, 0.19);
                Part(1, 2, 0.14);
                for (var k = 9; k < 15; k += 3) Part(k, k + 1, 0.085);
            }
            OffWalls.SetFlung(flung, gone);
        }

        static Driver Suspect(World w, int i) => i == 0 ? w.driver : At(w.extras, i - 1);
        static SightRulesBody Shown(TypesFrame f, int i) => i == 0 ? f.driver : At(f.extras, i - 1);
        static T At<T>(List<T> list, int i) where T : class => list != null && i >= 0 && i < list.Count ? list[i] : null;

        static float[] Floats(IReadOnlyList<double> a)
        {
            var o = new float[a.Count];
            for (var i = 0; i < o.Length; i++) o[i] = (float)a[i];
            return o;
        }

        static double[] Doubles(float[] a)
        {
            var o = new double[a.Length];
            for (var i = 0; i < o.Length; i++) o[i] = a[i];
            return o;
        }

        static float[] Points(SightRulesBody d) =>
            Floats((IReadOnlyList<double>)d.ragdoll ?? RagdollBody.ParticlesFromSkeleton(Raycast.DriverSkeletonFromFrame(d)));

        /// Everything on to the tick this picture is on its way to.
        void On(World w, TypesFrame f)
        {
            // This may be the first picture for a while: the clock starts just before the fall, whoever draws it how late.
            if (at < 0)
            {
                var first = double.PositiveInfinity;
                for (var i = 0; i < w.extras.Count + 1; i++) first = Math.Min(first, Suspect(w, i)?.legDrop?.at ?? double.PositiveInfinity);
                foreach (var e in w.events)
                    if (e.type == "carHit" && e.t > f.t - FRESH) first = Math.Min(first, e.t);
                first = Math.Min(first, otherFalls ? f.t - 1 / TICKS : double.PositiveInfinity) - 1 / TICKS;
                var from = w.frames.Find(x => x.t > first - 0.01 && x.t < first + FRESH);
                at = before = from?.t ?? f.t;
            }
            if (at < f.t)
            {
                // Ticks come in order, and most often it is only the last one.
                var i = w.frames.Count;
                while (i > 0 && w.frames[i - 1].t > at + 1e-6) i--;
                for (; i < w.frames.Count && at < f.t - 1e-6; i++)
                {
                    // Put right by the server, a copy can skip a few ticks: what lies about still gets all of its time.
                    var missed = Math.Min(30, Js.Round((w.frames[i].t - at) * TICKS) - 1);
                    if (at <= until)
                        for (var n = 0; n < missed; n++) host.Step();
                    Tick(w, w.frames, i);
                }
            }
            if (f.t < until + 1 || slide != null) Lay(f.t);
        }

        int Find(int i) => bodies_.FindIndex(x => x.i == i);

        void Set(int i, Down b)
        {
            var k = Find(i);
            if (k < 0) bodies_.Add((i, b));
            else bodies_[k] = (i, b);
        }

        void Tick(World w, List<TypesFrame> frames, int n)
        {
            var f = frames[n];
            before = at;
            at = f.t;
            Doors(w);
            for (var i = 0; i <= w.extras.Count; i++)
                if (Find(i) < 0) Fall(w, i, frames, n);
            Thrown(w, frames, n);
            // Also for somebody who joined long after it was all over.
            if (told != null && told.limp == Name(w) && at >= told.t) Heed();
            if (Mayhem.On)
            {
                Ploughs(w, f);
                Kicked(w, f);
            }
            if (Mayhem.Apart) Beside(w, f);
            if (at > until) return;
            var h = host;
            for (; shots < w.events.Count && w.events[shots].t <= at + 1e-6; shots++)
            {
                var e = w.events[shots];
                if (e.type != "shot" || !(e.hit is Hit hit) || hit.kind != "driver") continue;
                var si = (int)(e.si ?? 0);
                var k = Find(si);
                if (k >= 0 && e.t > bodies_[k].b.at + 0.01)
                {
                    var dir = (Vec3)e.dir;
                    h.Hit(si, hit.p.x, hit.p.y, hit.p.z, dir.x, dir.y, dir.z);
                }
            }
            Drive(w, f);
            if (Mayhem.On) Standing(f);
            for (var k = 0; k < bodies_.Count; k++)
            {
                var (i, b) = bodies_[k];
                if (b.thrown != null)
                {
                    var r = LimpOf(w.civilians, f, b.thrown);
                    if (Mayhem.Apart && r != null)
                    {
                        Lead(w, f, i, b, r);
                        continue;
                    }
                    var who = i < OTHERS ? Suspect(w, i) : null;
                    // On his feet again, in cuffs, somebody about to lay hands on him, or lying just as the rules have him for a while already.
                    if (b.back < 0 && (r == null || who?.handsBehind == true || at > b.at + STILL + 0.3 || (at > b.at + LANDED && Helped(f, r[6], r[8])))) b.back = at;
                    if (r == null || (b.back >= 0 && at > b.back + BACK))
                    {
                        h.Free(i);
                        bodies_.RemoveAt(k--);
                        continue;
                    }
                    b.ends = b.end;
                    b.end = Clipping.Freed(r, b.walls);
                    h.Want(i, b.end, Math.Max(0.3, Math.Min(1, 0.3 + (at - b.at - 0.5) * 0.7)));
                    continue;
                }
                var d = Shown(f, i);
                var s = Suspect(w, i);
                // The cuffs, the medics and whoever else has hands on him go by the rules' body: from here on so does the picture.
                if (b.back < 0 && (d?.ragdoll == null || d.cuffs == true || s == null || s.handsBehind || s.state != "prone")) b.back = at;
                if (d?.ragdoll == null || (b.back >= 0 && at > b.back + BACK))
                {
                    h.Free(i);
                    bodies_.RemoveAt(k--);
                    continue;
                }
                // Nearly a free fall first, led just enough to come down on the same side of things. Then the rules' body, which
                // by now lies about there, has the last word.
                b.ends = b.end;
                // A table that flies off is not where the rules have it either.
                b.end = Clipping.Freed(d.ragdoll, Mayhem.On ? walls : Solids());
                h.Want(i, b.end, Math.Max(0.16, Math.Min(1, (at - b.at - 0.4) / 1.1)));
            }
            h.Step();
            foreach (var (i, b) in bodies_)
            {
                b.@out.CopyTo(b.was, 0);
                h.Body(i, b.@out);
                if (Mayhem.Apart && b.thrown != null) continue;
                var (from, to) = b.thrown != null ? (LANDED, STILL) : (LED, LIES);
                b.lean = Math.Max(0, Math.Min(1, (at - b.at - from) / (to - from)));
                if (b.lean == 1) h.Follow(i);
            }
            where.CopyTo(whereWas, 0);
            Read();
            Stir();
            if (rest > 0 && at >= rest - 0.01) Tell(w);
        }

        /// With `Mayhem.On`: in the picture he is where Unity has him, and nowhere in between, or he would be in a chair on the way.
        /// He is drawn to where the rules have him, and pushes away whatever lies there. Once he lies as they say, or somebody needs him
        /// where they say, he is led the last bit by hand, and stays there, solid to whoever and whatever comes his way, until he is up.
        void Lead(World w, TypesFrame f, int i, Down b, IReadOnlyList<double> r)
        {
            b.ends = b.end;
            b.end = Clipping.Freed(r, b.walls);
            var t = at - b.at;
            var needed = i < OTHERS && Suspect(w, i)?.handsBehind == true || t > LANDED && Helped(f, r[6], r[8]) || Rises(w, b.thrown);
            if (b.back < 0 && needed) b.back = at;
            if (b.led < 0)
            {
                double off = 0;
                for (var k = 0; k < 45; k += 3) off = Math.Max(off, V8.Hypot(b.@out[k] - b.end[k], b.@out[k + 1] - b.end[k + 1], b.@out[k + 2] - b.end[k + 2]));
                if (t < LONGEST * 2 && (!host.Clear(i) && (!needed || at < b.back + 1) || !needed && !(t > LANDED && off < 0.08) && t < LONGEST))
                {
                    host.Want(i, b.end, Math.Max(0.3, Math.Min(1, 0.3 + (t - 0.5) * 0.7)));
                    return;
                }
                (b.led, b.from, b.over) = (at - 1 / TICKS, (float[])b.@out.Clone(), BACK + Math.Min(0.6, off * 0.6));
                // The rules have him on the other side of a low wall or a counter: he scrambles over it, not through it.
                b.lift = Math.Max(Mayhem.Over(w, b.from, r), OverThings(b.from, r));
                if (b.lift > 0) b.over += 0.3;
                host.Follow(i);
            }
            double Soft(double x) => x * x * (3 - 2 * x);
            var lean = Soft(Math.Min(1, (at - b.led) / b.over));
            var exact = b.back < 0 ? 0 : Soft(Math.Min(1, (at - b.back) / BACK));
            var to = new float[45];
            for (var k = 0; k < 45; k++)
            {
                var end = b.end[k] + (r[k] - b.end[k]) * exact;
                to[k] = (float)(b.from[k] + (end - b.from[k]) * lean);
            }
            if (b.lift > 0) for (var k = 1; k < 45; k += 3) to[k] += (float)(b.lift * Soft(Math.Min(1, 5 * Math.Min(lean, 1 - lean))));
            if (lean < 1) Mayhem.Round(w, to, r);
            host.Want(i, to, 1);
            // From the last tick on it is the rules' own, to the millimetre.
            b.lean = lean >= 1 ? 1 : 0;
        }

        /// How far he must be lifted (m) to get over the tables and bins that lie on the way, as they lie now. (A chair he pushes along.)
        double OverThings(float[] from, IReadOnlyList<double> to)
        {
            double lift = 0;
            for (var i = 0; i < things.Count; i++)
            {
                var (o, half) = (7 + i * 7, things[i].whole);
                if (half[3] < 12 || V8.Hypot(where[o] - from[6], where[o + 2] - from[8]) > 3) continue;
                _p2.Set(where[o], where[o + 1], where[o + 2]);
                _q2.Set(where[o + 3], where[o + 4], where[o + 5], where[o + 6]).Invert();
                foreach (var part in new[] { 0, 1, 2 })
                    for (var k = 1; k < 20; k++)
                    {
                        // As high as it takes: a little more each time until he is out of it.
                        while (lift < 1.3)
                        {
                            _half.Set(from[part * 3] + (to[part * 3] - from[part * 3]) * k / 20, from[part * 3 + 1] + (to[part * 3 + 1] - from[part * 3 + 1]) * k / 20 + lift, from[part * 3 + 2] + (to[part * 3 + 2] - from[part * 3 + 2]) * k / 20);
                            _half.Sub(_p2).ApplyQuaternion(_q2);
                            if (Math.Abs(_half.x) > half[0] + 0.13 || Math.Abs(_half.y) > half[1] + 0.13 || Math.Abs(_half.z) > half[2] + 0.13) break;
                            lift += 0.05;
                        }
                    }
            }
            return lift;
        }

        /// He lay still, and is off once more: shot where he lay. To the rules a table that was knocked over is gone, and he went right through it.
        /// So Unity has him again, and there it is solid.
        void Again(World w, int i, Down b, IReadOnlyList<double> r)
        {
            // Still on his way to where the rules have him: from where he is seen, off as fast as they say.
            var midway = b.lean < 1;
            var old = midway ? b.ends : b.end;
            var now = midway ? b.end : Floats(r);
            double Gone(int p) => V8.Hypot(now[p * 3] - old[p * 3], now[p * 3 + 1] - old[p * 3 + 1], now[p * 3 + 2] - old[p * 3 + 2]) * TICKS;
            if (Gone(2) < 1.5 || Gone(2) > 30 || !about.Exists(k => V8.Hypot(where[7 + k * 7] - r[6], where[9 + k * 7] - r[8]) < 4)) return;
            if (Hilly(w, r[6], r[8], 1, 0, -4, 0, 4) || Hilly(w, r[6], r[8], 0, 1, -4, 4)) return;
            var o = Floats(r);
            var from = (float[])old.Clone();
            if (midway) for (var k = 0; k < 45; k++) (from[k], o[k]) = (b.@out[k], b.@out[k] + b.end[k] - b.ends[k]);
            host.Free(i);
            host.Throw(i, o, (float[])from.Clone(), 1.0 / TICKS);
            Set(i, new Down { at = at, @out = o, was = from, end = now, ends = now, back = -1, lean = 0, thrown = b.thrown, walls = b.walls });
            until = Math.Max(until, at + STILL + 2);
            (until, rest) = (Math.Max(until, at + SETTLE + 8), at + SETTLE);
        }

        /// As long as this after the hit he can take to lie as the rules have him (s).
        const double LONGEST = 3.5;

        /// On his way up again, by the rules.
        static bool Rises(World w, string who) => w.bodies?[who]?.upAt is double up && w.t >= up - EARLY;

        /// So long before that (s) he is led to where he gets up.
        const double EARLY = 1.3;

        /// Whoever lies close to somebody who flies is solid to him as well, and nobody gets up through a chair.
        void Beside(World w, TypesFrame f)
        {
            for (var k = 0; k < bodies_.Count; k++)
            {
                var (i, b) = bodies_[k];
                if (b.thrown == null) continue;
                if (LimpOf(w.civilians, f, b.thrown) == null)
                {
                    Shove(b.end);
                    host.Free(i);
                    bodies_.RemoveAt(k--);
                }
                else if (Rises(w, b.thrown)) until = Math.Max(until, at + 1);
                else if (b.lean == 1 || b.led >= 0) Again(w, i, b, LimpOf(w.civilians, f, b.thrown));
            }
            if (about.Count == 0 && !bodies_.Exists(x => x.b.thrown != null && x.b.led < 0)) return;
            void Lies(string who, IReadOnlyList<double> r)
            {
                if (r == null) return;
                var i = Number(who);
                if (Find(i) >= 0) return;
                // Or something that was knocked about lies where he does.
                if (!bodies_.Exists(x => x.b.led < 0 && V8.Hypot(x.b.@out[6] - r[6], x.b.@out[8] - r[8]) < 6)
                    && !about.Exists(k => V8.Hypot(where[7 + k * 7] - r[6], where[9 + k * 7] - r[8]) < 1.6)) return;
                // Just going down: that is another matter (`Fall`, `Thrown`).
                if (w.events.FindLast(e => e.type == "carHit" && e.who as string == who) is { } hit && hit.t > at - FRESH) return;
                if (Hilly(w, r[6], r[8], 1, 0, -1, 0, 1)) return;
                var o = Floats(r);
                host.Throw(i, o, o, 1 / TICKS);
                host.Follow(i);
                Set(i, new Down { at = at - LONGEST, thrown = who, walls = new List<ClipSolid>(), @out = o, was = (float[])o.Clone(), end = o, ends = o, from = o, led = 0, over = BACK, back = 0, lean = 1 });
            }
            for (var i = 0; i < (f.walkers?.Count ?? 0); i++) Lies("walker:" + i, f.walkers[i].body);
            foreach (var c in w.civilians) Lies(c.id, LimpOf(w.civilians, f, c.id));
            for (var i = 0; i < (f.others?.Count ?? 0) + 1; i++) Lies("officer:" + i, LimpOf(w.civilians, f, "officer:" + i));
            for (var i = 0; i < (f.ems?.medics?.Count ?? 0); i++) Lies("medic:" + i, LimpOf(w.civilians, f, "medic:" + i));
            for (var i = 0; i <= w.extras.Count; i++)
                if (Suspect(w, i)?.legDrop == null || at > Suspect(w, i).legDrop.at + LIES + 1) Lies("suspect:" + i, LimpOf(w.civilians, f, "suspect:" + i));
        }

        /// Out of the way of somebody getting to his feet.
        void Shove(float[] him)
        {
            foreach (var i in about)
            {
                double dx = where[7 + i * 7] - him[6], dz = where[9 + i * 7] - him[8], far = V8.Hypot(dx, dz);
                if (far > 0.9 || where[8 + i * 7] > 1.6) continue;
                things[i].foot = at;
                var k = far > 0.01 ? 2.4 / far : 0;
                host.Wake(him[6], him[8]);
                host.Kick(i, dx * k, 0.9, dz * k);
                (until, rest) = (Math.Max(until, at + 4), at + 3);
            }
        }

        /// An officer or a medic on his feet this close to him: what they reach for is the rules' body, so that is the one to show.
        static bool Helped(TypesFrame f, double x, double z)
        {
            bool Near(Vec3 p, IReadOnlyList<double> body) => p != null && body == null && V8.Hypot(p.x - x, p.z - z) < 1.8;
            if (Near(f.officer.pos, f.officer.body)) return true;
            if (f.others != null) foreach (var o in f.others) if (Near(o.pos, o.body)) return true;
            if (f.ems?.medics != null) foreach (var m in f.ems.medics) if (Near(m.pos, m.body)) return true;
            return false;
        }

        /// His first tick on the way down: from here Unity has a body for him.
        void Fall(World w, int i, List<TypesFrame> frames, int n)
        {
            var f = frames[n];
            var drop = Suspect(w, i)?.legDrop;
            var prev = n > 0 ? Shown(frames[n - 1], i) : null;
            var current = Shown(f, i);
            var found = drop != null;
            double lAt = 0, part = 0, dx = 0, dz = 0;
            if (drop != null) (lAt, part, dx, dz) = (drop.at, drop.part, drop.dir.x, drop.dir.z);
            if (otherFalls &&
                (drop == null || f.t - drop.at > FRESH) &&
                prev != null &&
                prev.ragdoll == null &&
                current?.ragdoll != null &&
                current.cuffs != true &&
                Suspect(w, i)?.state != "tased" &&
                // A car has its own way with him (`Thrown`).
                !w.events.Exists(e => e.type == "carHit" && e.kind as string == "hit" && e.who as string == $"suspect:{i}" && e.t > f.t - FRESH))
            {
                var start = Points(prev);
                var landed = current.ragdoll;
                // Recorded pelvic travel gives the velocity of the impact without deciding damage.
                found = true;
                (lAt, part, dx, dz) = (f.t, -1, (landed[6] - start[6]) * TICKS, (landed[8] - start[8]) * TICKS);
            }
            if (!found || (given.TryGetValue(i, out var had) && had == lAt) || f.t < lAt - 1e-6 || Shown(f, i)?.ragdoll == null) return;
            given[i] = lAt;
            // Somebody who joins later finds him lying there.
            if (f.t - lAt > FRESH) return;
            var from = Shown(f, i).pos;
            if (Hilly(w, from.x, from.z, 1, 0, -1.5, 0, 1.5) || Hilly(w, from.x, from.z, 0, 1, -1.5, 1.5)) return;
            // The last two ticks he was on his feet.
            var up = new List<TypesFrame>();
            for (var k = Math.Max(0, n - 9); k < n; k++)
                if (Shown(frames[k], i) != null && Shown(frames[k], i).ragdoll == null) up.Add(frames[k]);
            var b = Shown(up.Count > 0 ? up[up.Count - 1] : f, i);
            var a = up.Count > 1 ? Shown(up[up.Count - 2], i) : b;
            var now = Points(b);
            host.Fall(i, now, Points(a), 1.0 / 30, (int)part, dx, dz);
            var g = w.groundGun;
            if (part >= 0 && g.visible && w.events.Exists(e => e.type == "drop" && Math.Abs(e.t - lAt) < 0.05))
            {
                var y = SharedTerrain.HeightAt(w.level, g.pos.x, g.pos.z);
                host.Gun(i, new[] { now[24], now[25], now[26] }, new[] { (float)g.pos.x, (float)(y + 0.02), (float)g.pos.z }, g.ry);
                gun = lAt;
            }
            Set(i, new Down { at = lAt, @out = now, was = (float[])now.Clone(), end = now, ends = now, back = -1, lean = 0 });
            Read();
            where.CopyTo(whereWas, 0);
            until = at + SETTLE + 8;
            rest = at + SETTLE;
        }

        // ---- Hit by a car ----

        /// Unity goes by numbers: suspects have their own, everybody else gets one from here on.
        const int OTHERS = 100;
        readonly Dictionary<string, int> numbers = new Dictionary<string, int>();

        /// For the checks: his number in Unity.
        public int NumberOf(string who) => Number(who);

        int Number(string who)
        {
            var (kind, i) = Split(who);
            if (kind == "suspect") return i ?? 0;
            if (!numbers.ContainsKey(who)) numbers[who] = OTHERS + numbers.Count;
            return numbers[who];
        }

        static (string kind, int? i) Split(string who)
        {
            var parts = who.Split(':');
            return (parts[0], parts.Length > 1 && int.TryParse(parts[1], out var i) ? i : (int?)null);
        }

        /// The rules' limp body of anybody, by the name the rules have for them (sim/src/carHit.ts, `onFoot`).
        public static IReadOnlyList<double> LimpOf(IReadOnlyList<Civilian> civilians, TypesFrame f, string who)
        {
            var (kind, n) = Split(who);
            var i = n ?? 0;
            switch (kind)
            {
                case "suspect": return n == null ? null : Shown(f, i)?.ragdoll;
                case "officer": return (i != 0 ? At(f.others, i - 1) : f.officer)?.body;
                case "medic": return n == null ? null : At(f.ems?.medics, i)?.body;
                case "fire": return f.fireCrew?.men.Find(m => m.i == n)?.body;
                case "walker": return n == null ? null : At(f.walkers, i)?.body;
                case "k9": return f.k9?.handler.body;
                default:
                    for (var k = 0; k < civilians.Count; k++)
                        if (civilians[k].id == who) return At(f.civilians, k)?.body;
                    return null;
            }
        }

        /// Unity's ground is flat. Who goes down on a hill stays with the rules, which know how high it is.
        static bool Hilly(World w, double x, double z, double dx, double dz, params double[] along)
        {
            foreach (var d in along)
                if (Math.Abs(SharedTerrain.HeightAt(w.level, x + dx * d, z + dz * d)) > 0.12) return true;
            return false;
        }

        /// Everybody a car hit just now. They start from the rules' body, one tick after it: by then it is known how fast that goes.
        void Thrown(World w, List<TypesFrame> frames, int n)
        {
            var f = frames[n];
            if (n == 0) return;
            var last = frames[n - 1];
            for (var k = w.events.Count - 1; k >= 0 && w.events[k].t > f.t - FRESH; k--)
            {
                var e = w.events[k];
                if (e.type != "carHit" || e.kind as string != "hit" || last.t < e.t - 1e-6) continue;
                var who = (string)e.who;
                var i = Number(who);
                var now = LimpOf(w.civilians, f, who);
                var was = LimpOf(w.civilians, last, who);
                if ((given.TryGetValue(i, out var had) && had == e.t) || now == null || was == null) continue;
                given[i] = e.t;
                if (Hilly(w, e.at.x, e.at.z, e.dir.x, e.dir.z, -4, 0, 6, 14)) continue;
                var o = Floats(now);
                host.Throw(i, o, Floats(was), f.t - last.t);
                var close = walls.FindAll(s =>
                    V8.Hypot(Math.Max(0, Math.Abs(s.p.x - e.at.x) - s.half.x), Math.Max(0, Math.Abs(s.p.z - e.at.z) - s.half.z)) < 25);
                Set(i, new Down { at = e.t, @out = o, was = (float[])o.Clone(), end = o, ends = o, back = -1, lean = 0, thrown = who, walls = close });
                until = Math.Max(until, at + STILL + 2);
                if (things.Count > 0) (until, rest) = (Math.Max(until, at + SETTLE + 8), at + SETTLE);
            }
        }

        /// What Unity has every car down as, by its place in the picture.
        readonly Dictionary<int, string> shapes = new Dictionary<int, string>();

        /// The moving cars with something by the road close to them, by their place in the picture.
        readonly HashSet<int> ploughs = new HashSet<int>();

        void Ploughs(World w, TypesFrame f)
        {
            ploughs.Clear();
            for (var i = 0; f.cars != null && i < f.cars.Count; i++)
            {
                var c = f.cars[i];
                if (Math.Abs(c.speed) < 1) continue;
                for (var k = 0; k < things.Count; k++)
                {
                    if (!things[k].street) continue;
                    double dx = where[7 + k * 7] - c.pos.x, dz = where[9 + k * 7] - c.pos.z;
                    if (dx * dx + dz * dz > 49) continue;
                    ploughs.Add(i);
                    host.Wake(c.pos.x, c.pos.z);
                    (until, rest) = (Math.Max(until, at + SETTLE), at + SETTLE - 2);
                    break;
                }
            }
        }

        /// How many of `World.knocked` Unity has heard of.
        int heard;
        /// What lies about, for `Feet`.
        readonly List<int> about = new List<int>();

        /// What the rules say was knocked out of its place since last time (Rules/Sim/Mayhem.cs).
        void Kicked(World w, TypesFrame f)
        {
            var all = w.knocked;
            // Put right by the server it may be a tick behind what was seen here.
            for (; heard < (all?.Count ?? 0); heard++)
            {
                var b = SharedInterior.LevelGeometry(w.level).colliders[(int)all[heard]];
                var i = things.FindIndex(x => Math.Abs(x.home.x - b.center.x) < 0.01 && Math.Abs(x.home.z - b.center.z) < 0.01 && Math.Abs(x.home.y - b.center.y) < 0.5 && x.size > 0.4);
                if (i < 0) continue;
                things[i].off = true;
                things[i].level = (b.center.x, b.center.z);
                about.Add(i);
                var e = w.events.FindLast(x => x.type == "coneHit" && x.dir != null && x.t > at - FRESH && x.pos is Vec3 p && p.x == b.center.x && p.z == b.center.z);
                // Cars run into it themselves, and so does whoever flies into it. This is so that it is never left standing, and goes off to the
                // side, as what is not hit dead centre does: going the same way as him it ended up under him.
                var v = e?.dir is Vec3 going ? going : new Vec3();
                double fast = V8.Hypot(v.x, v.z), side = 0;
                if (things[i].street && fast > 4)
                {
                    foreach (var (_, d) in bodies_)
                        if (d.thrown != null && V8.Hypot(d.@out[6] - b.center.x, d.@out[8] - b.center.z) < 3)
                            side += (b.center.x - d.@out[6]) * v.z - (b.center.z - d.@out[8]) * v.x;
                    side = (side < 0 || side == 0 && i % 2 == 0 ? -1 : 1) * Math.Min(4, 1.5 + fast * 0.15) * 2.5 / fast;
                }
                var hit = e != null && e.kind as string == "body";
                var on = hit ? 0.2 : 0;
                host.Kick(i, v.x * on + v.z * side, hit ? 0.5 : side != 0 ? 1.5 : 0, v.z * on - v.x * side);
                (until, rest) = (Math.Max(until, at + SETTLE), at + SETTLE - 2);
            }
            // A flower pot is not in the rules' way at all: whoever lands on it takes it along.
            if (pots == null)
            {
                pots = new List<int>();
                var solid = SharedInterior.LevelGeometry(w.level).colliders;
                for (var i = 0; i < things.Count; i++)
                    if (things[i].street && !solid.Exists(b => Math.Abs(things[i].home.x - b.center.x) < 0.01 && Math.Abs(things[i].home.z - b.center.z) < 0.01)) pots.Add(i);
            }
            for (var k = pots.Count - 1; k >= 0; k--)
            {
                var x = things[pots[k]];
                // (Near a hill Unity does not have him, and he would come to lie in it: it goes off the other way.)
                var by = x.off ? null : f.walkers?.Find(p => p.body != null && V8.Hypot(p.body[6] - x.home.x, p.body[8] - x.home.z) < 1.1)?.body;
                if (!x.off && by == null && !bodies_.Exists(b => b.b.thrown != null && V8.Hypot(b.b.@out[6] - x.home.x, b.b.@out[8] - x.home.z) < 1.5)) continue;
                if (!x.off)
                {
                    x.off = true;
                    about.Add(pots[k]);
                    double dx = by == null ? 0 : x.home.x - by[6], dz = by == null ? 0 : x.home.z - by[8], far = Math.Max(0.01, V8.Hypot(dx, dz));
                    if (by != null) host.Wake(x.home.x, x.home.z);
                    host.Kick(pots[k], dx / far * 3, by == null ? 0 : 1, dz / far * 3);
                    (until, rest) = (Math.Max(until, at + SETTLE), at + SETTLE - 2);
                }
                pots.RemoveAt(k);
            }
            Feet(w, f);
        }

        /// The things by the road that the rules let everybody through, and that still stand.
        List<int> pots;

        /// Whoever walks into what lies about kicks it out of his way: in the rules there is nothing there any more.
        void Feet(World w, TypesFrame f)
        {
            if (about.Count == 0) return;
            void Foot(Vec3 p, IReadOnlyList<double> body)
            {
                if (p == null || body != null) return;
                foreach (var i in about)
                {
                    var x = things[i];
                    if (at < x.foot + 0.25) continue;
                    double dx = where[7 + i * 7] - p.x, dy = where[8 + i * 7] - p.y, dz = where[9 + i * 7] - p.z, far = V8.Hypot(dx, dz);
                    if (far > 0.3 + x.size * 0.3 || dy < -0.3 || dy > 1.2) continue;
                    x.foot = at;
                    var k = far > 0.01 ? 1.6 / far : 0;
                    host.Wake(p.x, p.z);
                    host.Kick(i, dx * k, 0.7, dz * k);
                    (until, rest) = (Math.Max(until, at + 4), at + 3);
                }
            }
            OnFeet(f, Foot);
        }

        bool upright;

        void Standing(TypesFrame f)
        {
            var all = new List<float>();
            void One(Vec3 p, IReadOnlyList<double> body)
            {
                if (p == null || body != null) return;
                foreach (var i in about)
                {
                    double dx = where[7 + i * 7] - p.x, dz = where[9 + i * 7] - p.z;
                    if (dx * dx + dz * dz > 9) continue;
                    all.AddRange(new[] { (float)p.x, (float)p.y, (float)p.z });
                    return;
                }
            }
            OnFeet(f, One);
            if (all.Count == 0 && !upright) return;
            upright = all.Count > 0;
            host.Stand(all.ToArray());
        }

        static void OnFeet(TypesFrame f, Action<Vec3, IReadOnlyList<double>> one)
        {
            one(f.officer.pos, f.officer.body);
            foreach (var o in f.others ?? new List<OfficerFrame>()) one(o.pos, o.body);
            foreach (var c in f.civilians ?? new List<FrameCivilians>()) one(c.pos, c.body);
            foreach (var c in f.walkers ?? new List<FrameWalkers>()) one(c.pos, c.body);
            for (var i = 0; i <= (f.extras?.Count ?? 0); i++)
                if (Shown(f, i) is { } d) one(d.pos, d.ragdoll);
        }

        /// The cars close to somebody who was thrown, as the rules have them at the end of this tick.
        void Drive(World w, TypesFrame f)
        {
            var flying = new List<Down>();
            foreach (var (_, b) in bodies_)
                if (b.thrown != null) flying.Add(b);
            if (flying.Count == 0 && shapes.Count == 0 && ploughs.Count == 0) return;
            var all = new List<double>();
            var shown = new HashSet<int>();
            for (var i = 0; f.cars != null && i < f.cars.Count; i++)
            {
                var c = f.cars[i];
                if (!ploughs.Contains(i) && !flying.Exists(b => V8.Hypot(b.@out[6] - c.pos.x, b.@out[8] - c.pos.z) < 14)) continue;
                var half = At(w.cars, i)?.half;
                var s = RagdollCarSolid.CarSolid(new Vehicle
                {
                    pos = c.pos, yaw = c.yaw, speed = c.speed, suv = c.suv, ambulance = c.ambulance, engine = c.engine, half = half,
                });
                var like = $"{s.line.Count} {s.@long} {s.low} {s.high}";
                if (!shapes.TryGetValue(i, out var had) || had != like)
                {
                    shapes[i] = like;
                    var line = new List<float>();
                    foreach (var pair in s.line)
                        foreach (var v in pair) line.Add((float)v);
                    host.Shape(i, line.ToArray(), s.low, s.high);
                }
                shown.Add(i);
                all.AddRange(new[] { i, c.pos.x, c.pos.y + SharedTerrain.CarOnGround(w.level, c.pos, c.yaw).y, c.pos.z, c.yaw });
            }
            foreach (var i in new List<int>(shapes.Keys))
                if (!shown.Contains(i)) shapes.Remove(i);
            host.Cars(Floats(all));
        }

        // ---- Where things came to rest ----

        /// When what was knocked about lies still, for `Tell`.
        double rest = -1;
        /// What the first seat said, until this copy is as far.
        Told told;
        double heeded = -1;
        /// Said already, and to whom: somebody who joins later hears it too.
        sealed class Said
        {
            public Told what;
            public readonly HashSet<string> to = new HashSet<string>();
        }
        Said said;
        static string Name(World w) => $"{w.incident.id} {Js.Str(w.seed)}";

        void Tell(World w)
        {
            // He may still shove things about as he crawls: again every so often, and once more when Unity is done with it all.
            rest = at < until - 0.01 ? Math.Min(at + 2, until) : -1;
            var r = room?.Invoke();
            if (r == null) return;
            var moved = new List<List<double>>();
            for (var i = 0; i < things.Count; i++)
            {
                var o = 7 + i * 7;
                var a = new List<double> { i };
                var off = false;
                for (var k = 0; k < 7; k++)
                {
                    var v = Js.Round(where[o + k] * 1e4) / 1e4;
                    a.Add(v);
                    off |= Math.Abs(v - stood[o + k]) > 0.001;
                }
                if (off) moved.Add(a);
            }
            if (said != null && Same(said.what.at, moved)) return;
            said = new Said { what = new Told { limp = Name(w), seat = r.me, t = at, at = moved } };
            Pass();
        }

        static bool Same(List<List<double>> a, List<List<double>> b)
        {
            if (a.Count != b.Count) return false;
            for (var i = 0; i < a.Count; i++)
            {
                if (a[i].Count != b[i].Count) return false;
                for (var k = 0; k < a[i].Count; k++)
                    if (a[i][k] != b[i][k]) return false;
            }
            return true;
        }

        void Pass()
        {
            var r = said != null ? room?.Invoke() : null;
            if (r == null) return;
            foreach (var p in r.all)
                if (p.seat > r.me && !said.to.Contains(p.id))
                {
                    said.to.Add(p.id);
                    r.tell(p.id, said.what);
                }
        }

        /// From a friend's computer, so anything may be in it: a `Told`, or a table as the rules' `Json.Read` gives it.
        /// True: it was about where things came to rest.
        public bool Heard(object data)
        {
            if (host == null) return false;
            object limp = null, seat = null, t = null, list = null;
            if (data is Told own) (limp, seat, t, list) = (own.limp, own.seat, own.t, own.at);
            else if (data is Table<object> d)
            {
                object Get(string k) => d.Has(k) ? d[k] : null;
                (limp, seat, t, list) = (Get("limp"), Get("seat"), Get("t"), Get("at"));
            }
            if (!(limp is string name)) return false;
            // Who has only just joined may hear it before the call is on the screen: whether it is about this one is seen to later.
            var me = room?.Invoke()?.me ?? double.PositiveInfinity;
            if (!(seat is double from) || from >= me || !(t is double when)) return true;
            if (!(list is System.Collections.IList rows) || rows.Count > 200) return true;
            if (told != null && told.limp == name && told.seat < from) return true;
            var at_ = new List<List<double>>();
            foreach (var row in rows)
            {
                if (!(row is System.Collections.IList a) || a.Count != 8) continue;
                var numbers_ = new List<double>();
                foreach (var v in a)
                    if (v is double x && Js.IsFinite(x)) numbers_.Add(x);
                if (numbers_.Count == 8) at_.Add(numbers_);
            }
            told = new Told { limp = name, seat = from, t = when, at = at_ };
            return true;
        }

        void Heed()
        {
            if (told.t > heeded)
            {
                heeded = told.t;
                var from = (float[])where.Clone();
                foreach (var a in told.at)
                {
                    var i = a[0];
                    if (!(i >= 0 && i < things.Count && Math.Floor(i) == i)) continue;
                    var h = things[(int)i].home;
                    if (V8.Hypot(a[1] - h.x, a[2] - h.y, a[3] - h.z) < (Mayhem.On ? 60 : 6)) host.Put((int)i, a[1], a[2], a[3], a[4], a[5], a[6], a[7]);
                }
                Read();
                where.CopyTo(whereWas, 0);
                Stir();
                slide = from;
                slideAt = at;
            }
            told = null;
        }

        // ---- What the game asks for ----

        /// Suspect `i`'s body in this picture, or null: as the rules have it.
        public Skeleton Body(int i, TypesFrame f)
        {
            Built();
            var w = world();
            if (host == null || !Live(w, f)) return null;
            Place(w);
            On(w, f);
            var r = Shown(f, i).ragdoll;
            var own = r != null ? Drawn(i, r, f) : null;
            return own != null ? RagdollSkeleton.RagdollSkeleton_(own) : null;
        }

        /// Anybody else's limp body in this picture, by the name the rules have for them, or null: as it is in `body`.
        public double[] Limp(string who, TypesFrame f, IReadOnlyList<double> body)
        {
            Built();
            var w = world();
            if (host == null || !Live(w, f)) return null;
            Place(w);
            On(w, f);
            return Drawn(Number(who), body, f);
        }

        /// Number `i` in this picture, whose body the rules have at `r`; or null, if that is all there is.
        double[] Drawn(int i, IReadOnlyList<double> r, TypesFrame f)
        {
            var n = Find(i);
            if (n < 0) return null;
            var b = bodies_[n].b;
            // (While he is led there, Unity has him: halfway between the two he would be in the wall he is led round.)
            var k = b.back < 0 || Mayhem.Apart && b.thrown != null && b.lean < 1 ? 0 : Math.Max(0, Math.Min(1, (f.t - b.back) / BACK));
            double Soft(double x) => x * x * (3 - 2 * x);
            var lean = 1 - (1 - Soft(b.lean)) * (1 - Soft(k));
            var u = at > before ? Math.Max(0, Math.Min(1, (f.t - before) / (at - before))) : 1;
            // Cuffs and hands go by the rules' body to the millimetre, so there it is that one.
            var exact = Soft(k);
            var all = new double[r.Count];
            for (var j = 0; j < all.Length; j++)
            {
                var own = b.was[j] + ((double)b.@out[j] - b.was[j]) * u;
                var end = b.ends[j] + ((double)b.end[j] - b.ends[j]) * u;
                all[j] = own + (end + (r[j] - end) * exact - own) * lean;
            }
            if (i == 0)
                for (var j = 0; j < all.Length; j++) seen[j] = (float)all[j];
            return all;
        }

        /// The body in the last picture, for the checks.
        readonly float[] seen = new float[45];

        readonly FlungGun lies = new FlungGun();
        static readonly Vector3 Upright = new Vector3(0, 1, 0);
        const double FLIES = 4;

        /// The dropped weapon in this picture, or null: where it lies.
        public FlungGun Gun(TypesFrame f)
        {
            Built();
            var w = world();
            if (host == null || !Live(w, f)) return null;
            Place(w);
            On(w, f);
            if (said != null) Pass();
            if (gun == null || f.t > gun + FLIES)
            {
                gun = null;
                return null;
            }
            Between(0, f.t, lies.p, lies.q);
            // The last bit of the way, if something was in between.
            var k = Math.Max(0, Math.Min(1, (f.t - gun.Value - FLIES + 0.6) / 0.6));
            if (k != 0)
            {
                var g = w.groundGun;
                lies.p.Lerp(_p.Set(g.pos.x, g.pos.y, g.pos.z), k);
                lies.q.Slerp(_q.SetFromAxisAngle(Upright, g.ry), k);
            }
            return lies;
        }

        // ---- For the checks ----

        /// How far the body on show is from the rules' one, at the hips and at the worst point (m), and how deep either of them is
        /// in the room or in himself.
        public ApartResult Apart()
        {
            var w = world();
            var r = w?.driver.ragdoll?.pos;
            if (r == null) return null;
            var k = Find(0);
            var p = Doubles(k >= 0 ? seen : Floats(r));
            var still = new List<ClipSolid>();
            foreach (var c in SharedInterior.LevelGeometry(w.level).colliders) still.Add(Wall(c));
            double Off(int i) => V8.Hypot(p[i * 3] - r[i * 3], p[i * 3 + 1] - r[i * 3 + 1], p[i * 3 + 2] - r[i * 3 + 2]);
            var worst = double.NegativeInfinity;
            var each = new double[15];
            for (var i = 0; i < 15; i++)
            {
                worst = Math.Max(worst, Off(i));
                each[i] = Js.Round(Off(i) * 100);
            }
            return new ApartResult
            {
                hips = Off(2),
                worst = worst,
                each = each,
                unity = Clipping.Of(p, k >= 0 ? Solids() : still),
                rules = Clipping.Of(r, still),
            };
        }

        /// The last tick, everybody Unity has a body for, and all that can be knocked about, the gun first.
        public StrewnResult Strewn()
        {
            var all = new List<double>();
            foreach (var (_, b) in bodies_) all.AddRange(Doubles(b.@out));
            return new StrewnResult { t = at, bodies = all.ToArray(), things = Doubles(where) };
        }
    }
}
