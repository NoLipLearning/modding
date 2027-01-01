using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    /// The others of a co-op call, for what lies about of a car: whoever connects the computers hangs in here.
    public interface ICarRoom
    {
        /// Which seat is mine, and who else is here (seat below 0: only watches).
        int Me { get; }
        IReadOnlyList<(string id, int seat)> All { get; }
        void Tell(string id, CarsTold what);
    }
    /// `cars`: which call it is about; `at`: a car's place at `t`, then what `Cars.Keep` says of it.
    public sealed class CarsTold { public string cars; public int seat; public double t; public double[][] at; }

    /// Cars on real springs, bumpers that tear off, hubcaps that pop off and doors that swing (Cars/Cars.cs, and `bridge/cars.ts` as it was
    /// between that and the browser's drawing). For the eye only: where a car is and whom it hits stays with the rules. In a call it is fed
    /// the rules' own ticks, one after the other, so what it makes of them does not depend on how many pictures a computer manages, and both
    /// players of a co-op call see the same.
    public sealed class SprungCars : ICarSprings
    {
        const double TICK = 1.0 / 30;
        /// A body tips about the middles of its wheels, this high up (`Car.Hub`).
        const double HUB = 0.34;
        /// Further than this between two ticks (m) it is another car, or one put somewhere else.
        const double JUMP = 4;
        const int PARTS = Cars.Parts, WHEELS = 3 + PARTS * 8, WHEEL = Cars.Wheel, LAMPS = WHEELS + 4 * WHEEL, DASH = LAMPS + 4, SIZE = Cars.Size, KEPT = Cars.Kept;
        /// Then how far each wheel went on its flat tyre (`Cars.All`).
        const int RAN = PARTS * KEPT, ALL = Cars.All;
        /// More than this between two pictures of a call (s), and it did not just draw slowly: it stood still. That long at most (s) is played
        /// over; the rest of a longer wait is left out.
        const double STOOD = 0.5, OVER = 3;
        /// All of it is said again after this long (s): somebody's copy may have lost it in the meantime.
        const double AGAIN = 5;
        const int LOOK = 30;

        sealed class Known { public Pieces pieces; public int id; public string kind; public double x, z, sag; public int dents, tyres; }

        readonly Cars host;
        readonly Func<World> world;
        /// The others in a co-op call, or null for somebody on their own.
        public Func<ICarRoom> room;
        /// Is the new metal of this one still on its way? (`CarDents`)
        public Func<Object3D, bool> Bending { get; set; }

        /// The cars as they were in the last tick, in the rules' order.
        List<Known> known = new List<Known>();
        int ids;
        /// The last tick that was handed over, the call it was of, and where the cars were then and one before.
        double fed = -1;
        string fedOf = "";
        IReadOnlyList<FrameCars> now = Array.Empty<FrameCars>(), was = Array.Empty<FrameCars>();
        /// The last picture, for a film: its ticks are worked out from the pictures.
        (double t, IReadOnlyList<FrameCars> cars)? shown;
        string level;
        float[] all = new float[1];
        /// Something may lie loose: worth asking before the next tick.
        bool loosened = true;
        /// The kerbs that were handed over, and how many numbers those were.
        List<double> laid;
        int @long;
        (double x, double y, double z)[] late = Array.Empty<(double, double, double)>();

        /// `world`: the call that is played, or null (a film of one that is over).
        public SprungCars(Func<World> world, Cars host = null) { this.world = world; this.host = host ?? new Cars(); }

        static (double track, double axle, double weight, double sag, XZ half) Build(FrameCars c) =>
            c.engine == true ? (1, 2.3, 1.15, 0.09, FireCrewRules.ENGINE_HALF)
            : c.ambulance == true ? (0.9, 1.9, 0.95, 0.1, VehicleRules.AMBULANCE_HALF)
            : (0.86, 1.45, c.suv == true || c.hirail == true ? 0.68 : 0.55, 0.11, VehicleRules.CAR_HALF);
        /// What comes off it: 1 the bumpers, 2 the hubcaps, 4 the front doors. The truck on the rails keeps everything.
        static int LooseOf(FrameCars c) => c.hirail == true ? 0 : c.engine == true ? 3 : 7;
        static string KindOf(FrameCars c) => $"{(c.engine == true ? "e" : c.ambulance == true ? "a" : c.hirail == true ? "r" : c.suv == true ? "s" : c.police ? "p" : "")}{c.color}";
        static (double y, double nose, double left) Settled(FrameCars c)
        {
            var s = Terrain.CarSits(new XZ { x = c.pos.x, z = c.pos.z }, c.yaw);
            return (s.y + (c.hirail == true ? PaintedCars.RAIL_TOP : 0), s.nose, s.left);
        }
        static IReadOnlyList<FrameCars> Standing(TypesFrame f) => f.cars?.FindAll(c => c.stopped != true) ?? new List<FrameCars>();
        static double Apart(FrameCars a, FrameCars b) => Js.Hypot(a.pos.x - b.pos.x, a.pos.z - b.pos.z);
        static FrameCars Like(FrameCars c, double x, double y, double z, double yaw)
        {
            var to = (FrameCars)c.Copy();
            to.pos = new Vec3 { x = x, y = y, z = z };
            to.yaw = yaw;
            return to;
        }

        void Forget()
        {
            foreach (var k in known) host.Go(k.id);
            known = new List<Known>();
            fed = -1;
            now = was = Array.Empty<FrameCars>();
            shown = null;
            trail.Clear();
            lain.Clear();
            said.Clear();
        }

        /// Which car of the last tick each of these is: the list can lose one in the middle.
        List<Known> Match(IReadOnlyList<FrameCars> cars)
        {
            // (In their order, so that every computer picks the same one.)
            var left = new List<Known>(known);
            double Near(Known k, FrameCars c) => k != null && left.Contains(k) && k.kind == KindOf(c) ? Js.Hypot(k.x - c.pos.x, k.z - c.pos.z) : double.PositiveInfinity;
            var next = new List<Known>(cars.Count);
            for (var i = 0; i < cars.Count; i++)
            {
                var c = cars[i];
                var best = i < known.Count && Near(known[i], c) < JUMP ? known[i] : null;
                if (best == null) foreach (var o in left) if (Near(o, c) < Math.Min(JUMP, Near(best, c))) best = o;
                var dents = c.dents?.Count ?? 0;
                // (Fewer dents: it was mended.)
                if (best != null && best.dents <= dents) left.Remove(best);
                else best = null;
                var b = Build(c);
                var k = best ?? new Known { pieces = CarPieces.Of(c), id = ids++, kind = KindOf(c), sag = b.sag };
                if (best == null)
                {
                    host.Come(k.id, b.track, b.axle, -b.axle, b.weight, b.sag, b.half.x, b.half.z, LooseOf(c));
                    host.Shape(k.id, CarPieces.Sizes(k.pieces));
                }
                for (var n = k.dents; n < dents; n++)
                {
                    var d = c.dents[n];
                    host.Hurt(k.id, d.x, d.z, d.deep, best == null);
                    loosened = true;
                }
                var flats = (int)(c.flats ?? 0);
                var tyres = flats * 4 + (MovingCars.TyresSlide(c) ? 1 : 0) + (c.mud == true ? 2 : 0);
                if (tyres != k.tyres) host.Tyres(k.id, flats, tyres & 3);
                k.tyres = tyres;
                (k.x, k.z, k.dents) = (c.pos.x, c.pos.z, dents);
                next.Add(k);
            }
            foreach (var k in left) host.Go(k.id);
            return next;
        }

        void Tick(IReadOnlyList<FrameCars> cars, double t)
        {
            known = Match(cars);
            var at = new float[cars.Count * 8];
            for (var i = 0; i < cars.Count; i++)
            {
                var c = cars[i];
                var s = Settled(c);
                double x = Math.Sin(c.yaw) * Cars.Ahead, z = Math.Cos(c.yaw) * Cars.Ahead;
                new[] { (float)c.pos.x, (float)s.y, (float)c.pos.z, (float)c.yaw, (float)s.nose, (float)s.left, (float)Terrain.GroundY(c.pos.x + x, c.pos.z + z), (float)Terrain.GroundY(c.pos.x - x, c.pos.z - z) }.CopyTo(at, i * 8);
            }
            if (loosened)
            {
                var spots = new List<float>();
                var n = host.Loose(spots);
                if (n > 0)
                {
                    var under = new float[n * 3];
                    for (var i = 0; i < n; i++)
                    {
                        double x = spots[i * 2], z = spots[i * 2 + 1];
                        float Slope(double dx, double dz) => (float)Math.Max(-1, Math.Min(1, (Terrain.GroundY(x + dx, z + dz) - Terrain.GroundY(x - dx, z - dz)) / 0.3));
                        (under[i * 3], under[i * 3 + 1], under[i * 3 + 2]) = ((float)Terrain.GroundY(x, z), Slope(0.15, 0), Slope(0, 0.15));
                    }
                    host.Under(under);
                }
            }
            loosened = host.Next(known.Select(k => (float)k.id).ToArray(), at);
            // (A car that was not there a tick ago was where it is now.)
            var before = now;
            was = cars.Select((c, i) => i < before.Count && Apart(before[i], c) < JUMP ? before[i] : c).ToArray();
            now = cars;
            fed = t;
            trail.Add((t, known.Select(k => (k.id, k.x, k.z)).ToArray()));
            if (trail.Count > 90) trail.RemoveAt(0);
        }

        // ---- co-op: the lowest seat says where things came to rest, and whoever joins later is told all of it ----

        static string Name(World w) => $"{w.incident.id} {w.seed.ToString(CultureInfo.InvariantCulture)}";
        /// Heard and not yet done: this copy is not as far, or the call is not on the screen.
        List<CarsTold> told = new List<CarsTold>();
        /// Who was in the room the last time, and when somebody new is to be told.
        HashSet<string> there;
        List<(string id, double t)> due = new List<(string, double)>();
        /// Where the cars were in the last three seconds, and what lay where when it was last looked at and last said.
        readonly List<(double t, (int id, double x, double z)[] at)> trail = new List<(double, (int, double, double)[])>();
        readonly Dictionary<string, string> lain = new Dictionary<string, string>();
        readonly Dictionary<string, (string how, double t)> said = new Dictionary<string, (string, double)>();

        /// How a part is, to see whether it changed: what lies loose, by where; what hangs swings about, and is one thing.
        static string How(double[] all, int n) =>
            all[n] == 2 ? string.Join(",", all.Skip(n + 5).Take(KEPT - 5).Select(v => v.ToString(CultureInfo.InvariantCulture))) : all[n].ToString(CultureInfo.InvariantCulture);
        double[] Kept(int id)
        {
            var o = new float[ALL];
            host.Keep(id, o);
            return Array.ConvertAll(o, v => Math.Floor(v * 1e4 + 0.5) / 1e4);
        }
        static double[] Row(double x, double z, double[] o) { var a = new double[2 + ALL]; (a[0], a[1]) = (x, z); o.CopyTo(a, 2); return a; }
        static bool Worn(double[] o) { for (var n = RAN; n < ALL; n++) if (o[n] != 0) return true; return false; }

        void Share(World w)
        {
            var mine = Name(w);
            foreach (var d in told.FindAll(x => x.cars == mine && x.t <= fed + 1e-4)) Heed(d, w);
            told = told.FindAll(x => x.cars == mine && x.t > fed + 1e-4);
            var room = this.room?.Invoke();
            if (room == null)
            {
                there = null;
                due.Clear();
                return;
            }
            var old = there;
            var here = new List<(string id, int seat)>(room.All.Where(p => p.seat >= 0));
            there = new HashSet<string>(here.Select(p => p.id));
            // (Again a little later: the first may come before the call is on their screen.)
            if (old != null) foreach (var p in here) if (!old.Contains(p.id) && p.seat != room.Me) { due.Add((p.id, fed)); due.Add((p.id, fed + 4)); }
            var waits = new HashSet<string>(due.Select(d => d.id));
            var first = here.All(p => p.seat >= room.Me || waits.Contains(p.id));
            var greet = due.FindAll(d => d.t <= fed + 1e-4);
            due = due.FindAll(d => d.t > fed + 1e-4);
            void Say(IEnumerable<string> to, List<double[]> at)
            {
                if (at.Count > 0) foreach (var id in to) room.Tell(id, new CarsTold { cars = mine, seat = room.Me, t = fed, at = at.ToArray() });
            }
            if (first && greet.Count > 0)
            {
                var whole = new List<double[]>();
                foreach (var k in known)
                {
                    var o = Kept(k.id);
                    var some = Worn(o);
                    for (var n = 0; n < RAN; n += KEPT) some |= o[n] != 0;
                    if (some) whole.Add(Row(k.x, k.z, o));
                }
                Say(greet.Select(d => d.id).Distinct(), whole);
            }
            if ((long)Math.Floor(fed * LOOK + 0.5) % LOOK != 0) return;
            // What has not moved for a second has come to rest, and what hung a second ago and still does goes on hanging. What is gone here is
            // said too: a copy that lost it asks like that, and whoever still has it answers (`Heed`).
            var rest = new List<double[]>();
            foreach (var k in known)
            {
                if (k.dents == 0 && k.tyres < 4) continue;
                var o = Kept(k.id);
                var some = false;
                for (var e = 0; e < PARTS; e++)
                {
                    string key = $"{k.id} {e}", how = How(o, e * KEPT);
                    var spoke = said.TryGetValue(key, out var last);
                    var stays = o[e * KEPT] > 0 && lain.TryGetValue(key, out var lay) && lay == how;
                    if (first && stays && (!spoke || last.how != how || fed - last.t > AGAIN - TICK))
                    {
                        said[key] = (how, fed);
                        some = true;
                    }
                    else Array.Clear(o, e * KEPT, KEPT);
                    lain[key] = how;
                }
                // How far a flat tyre has come changes all the time: that goes out every now and then.
                var tyres = $"{k.id} tyres";
                if (first && Worn(o) && (!said.TryGetValue(tyres, out var ago) || fed - ago.t > AGAIN - TICK))
                {
                    said[tyres] = ("", fed);
                    some = true;
                }
                else Array.Clear(o, RAN, ALL - RAN);
                if (some) rest.Add(Row(k.x, k.z, o));
            }
            Say(here.Where(p => p.seat != room.Me).Select(p => p.id), rest);
        }

        /// From a friend's computer, so anything may be in it.
        public void Heard(CarsTold d)
        {
            if (d?.cars == null || d.at == null || d.at.Length > 60 || double.IsNaN(d.t) || double.IsInfinity(d.t)) return;
            var at = d.at.Where(a => a != null && a.Length == 2 + ALL && a.All(v => Math.Abs(v) < 1e5)).ToArray();
            told.Add(new CarsTold { cars = d.cars, seat = d.seat, t = d.t, at = at });
            if (told.Count > 12) told.RemoveRange(0, told.Count - 12);
        }
        void Heed(CarsTold d, World w)
        {
            var room = this.room?.Invoke();
            var me = room?.Me ?? int.MaxValue;
            if (trail.Count == 0) return;
            // (A copy that waited has no picture of just that moment.)
            var then = trail[0];
            foreach (var b in trail) if (Math.Abs(b.t - d.t) < Math.Abs(then.t - d.t)) then = b;
            if (then.at.Length == 0) return;
            var back = new List<double[]>();
            foreach (var row in d.at)
            {
                double Far((int id, double x, double z) k) => Js.Hypot(k.x - row[0], k.z - row[1]);
                var car = then.at[0];
                foreach (var b in then.at) if (Far(b) < Far(car)) car = b;
                var here = Far(car) < 1.5 ? known.Find(k => k.id == car.id) : null;
                if (here == null) continue;
                var o = row.Skip(2).ToArray();
                var mine = Kept(here.id);
                var has = (double[])mine.Clone();
                bool some = false, more = false;
                for (var n = 0; n < RAN; n += KEPT)
                {
                    double theirs = o[n], own = mine[n];
                    var moved = false;
                    for (var i = 5; i < 8; i++) moved |= Math.Abs(o[n + i] - mine[n + i]) > 0.02;
                    // It has been lying here since the last look, so it did not just fall off after that was sent.
                    var lies = own == 2 && lain.TryGetValue($"{here.id} {n / KEPT}", out var lay) && lay == How(mine, n);
                    // Gone, for all this copy knows: anybody who was there knows better. Else the lower seat has it right.
                    var take = own == 3 ? theirs == 1 || theirs == 2 : d.seat < me && own > 0 && ((theirs == 2 && moved) || (theirs == 1 && lies));
                    if (take) some = true;
                    else Array.Clear(o, n, KEPT);
                    // The other way round: they lost what is still here.
                    if (theirs == 3 && (own == 1 || own == 2)) more = true;
                    else Array.Clear(has, n, KEPT);
                }
                var worn = Worn(o);
                for (var n = RAN; n < ALL; n++)
                {
                    if (o[n] > mine[n]) some = true;
                    // Theirs is less worn: they stood still, or came later. (A metre or two is only the way since.)
                    if (mine[n] > o[n] + 2 && worn) more = true;
                }
                if (some)
                {
                    host.Put(here.id, Array.ConvertAll(o, v => (float)v));
                    loosened = true;
                }
                if (more) back.Add(Row(here.x, here.z, has));
            }
            if (back.Count == 0 || room == null || d.seat == me) return;
            foreach (var p in room.All)
                if (p.seat == d.seat) { room.Tell(p.id, new CarsTold { cars = Name(w), seat = me, t = fed, at = back.ToArray() }); break; }
        }

        // ---- which ticks are due ----

        static double Turn(double a, double b, double k) => a + CarMotion.Wrap(b - a) * k;
        /// The cars between two moments that are known.
        static IReadOnlyList<FrameCars> Between(IReadOnlyList<FrameCars> a, IReadOnlyList<FrameCars> b, double k) => b.Select((c, i) =>
        {
            if (i >= a.Count || Apart(a[i], c) > JUMP * 4) return c;
            var o = a[i];
            return Like(c, o.pos.x + (c.pos.x - o.pos.x) * k, c.pos.y, o.pos.z + (c.pos.z - o.pos.z) * k, Turn(o.yaw, c.yaw, k));
        }).ToArray();
        /// Up to `cars` at `t`, in steps of a tick, when some of the way is not known.
        void Fill(IReadOnlyList<FrameCars> from, double since, IReadOnlyList<FrameCars> cars, double t)
        {
            var start = fed;
            for (var n = 1; start + n * TICK <= t + 1e-4; n++)
            {
                var at = start + n * TICK;
                Tick(t - since < 1e-6 ? cars : Between(from, cars, Math.Min(1, (at - since) / (t - since))), at);
            }
        }

        /// The game stood still for a while, or was put right by the server, and the call went on without it. The cars are still the same ones,
        /// with what hangs on them: they are taken from where they were to where they are now, instead of coming as new (what an old dent took
        /// off is gone for those).
        void Over(IReadOnlyList<FrameCars> cars, double t)
        {
            var reach = JUMP + (t - fed) * 35;
            var before = now;
            var left = new List<int>(Enumerable.Range(0, before.Count));
            double Near(int i, FrameCars c) => left.Contains(i) && KindOf(before[i]) == KindOf(c) ? Apart(before[i], c) : double.PositiveInfinity;
            var from = cars.Select((c, n) =>
            {
                var best = Near(n, c) < reach ? n : -1;
                if (best < 0) foreach (var i in left) if (Near(i, c) < Math.Min(reach, Near(best, c))) best = i;
                if (best < 0) return c;
                left.Remove(best);
                return before[best];
            }).ToArray();
            fed = Math.Max(fed, t - OVER);
            var start = fed;
            var steps = (int)Math.Floor((t - fed) / TICK + 0.5);
            for (var n = 1; n <= steps; n++)
            {
                var at = cars.Select((c, i) =>
                {
                    var o = from[i];
                    if (n == steps || o == c) return c;
                    var k = n / (double)steps;
                    var to = Like(c, o.pos.x + (c.pos.x - o.pos.x) * k, o.pos.y + (c.pos.y - o.pos.y) * k, o.pos.z + (c.pos.z - o.pos.z) * k, Turn(o.yaw, c.yaw, k));
                    // (When it was hit in the meantime nobody knows. Where: most likely there, where it stopped.)
                    (to.dents, to.flats) = (o.dents, o.flats);
                    return to;
                }).ToArray();
                Tick(at, n == steps ? t : start + n * TICK);
            }
        }

        public void Picture(IReadOnlyList<FrameCars> cars, double t)
        {
            var w = world();
            if (w != null && w.level.id != level)
            {
                level = w.level.id;
                Forget();
                laid = null;
                var boxes = new List<float>();
                foreach (var c in SharedInterior.LevelGeometry(w.level).colliders) boxes.AddRange(new[] { (float)c.center.x, (float)c.center.y, (float)c.center.z, (float)c.half.x, (float)c.half.y, (float)c.half.z });
                host.Room(boxes.ToArray());
            }
            var kerbs = Terrain.Kerbs();
            if (kerbs != laid || kerbs.Count != @long)
            {
                (laid, @long) = (kerbs, kerbs.Count);
                host.Kerbs(kerbs.ConvertAll(v => (float)v).ToArray());
            }
            var frames = w?.frames;
            // Films of a call show frames older than the call itself.
            var live = frames != null && frames.Count > 1 && t > w.t - 0.2 && t <= w.t + 0.05;
            var same = live && fedOf == Name(w);
            if (fed >= 0 && (t < fed - 0.2 || (t > fed + STOOD && !same))) Forget();
            if (live)
            {
                fedOf = Name(w);
                // (A call keeps all it had, so nothing of a wait is missing there; patrol keeps the last eight ticks.)
                for (var n = Math.Max(0, frames.Count - (fed < 0 ? 8 : (int)(OVER / TICK + 0.5))); n < frames.Count; n++)
                {
                    var f = frames[n];
                    if (f.t <= fed + 1e-4) continue;
                    if (fed >= 0 && f.t - fed > STOOD) Over(Standing(f), f.t);
                    else if (fed >= 0 && f.t - fed > TICK * 1.5) Fill(now, fed, Standing(f), f.t);
                    else Tick(Standing(f), f.t);
                    Share(w);
                }
            }
            else
            {
                fedOf = "";
                if (fed < 0) Tick(cars, t);
                else if (shown is { } last) Fill(last.cars, last.t, cars, t);
            }
            shown = (t, cars);
            // A call shows what lies between its last two ticks; a film is a tick behind, and catches up below.
            var k = Math.Max(0, Math.Min(1, live ? (t - fed) / TICK + 1 : (t - fed) / TICK));
            if (known.Count > 0) all = host.Look((float)k);
            late = new (double, double, double)[cars.Count];
            for (var i = 0; i < cars.Count; i++)
            {
                if (i >= known.Count || i >= was.Count || i >= now.Count) continue;
                FrameCars a = was[i], b = now[i], c = cars[i];
                double sa = Settled(a).y, sb = Settled(b).y;
                late[i] = (c.pos.x - a.pos.x - (b.pos.x - a.pos.x) * k, Settled(c).y - sa - (sb - sa) * k, c.pos.z - a.pos.z - (b.pos.z - a.pos.z) * k);
            }
        }

        bool Has(int i) => i < known.Count && all.Length >= 1 + (i + 1) * SIZE;
        public (double heave, double pitch, double roll) Sits(int i)
        {
            var n = 1 + i * SIZE;
            return Has(i) ? (all[n], all[n + 1], all[n + 2]) : (0, 0, 0);
        }
        public float[] Dash(int i) => Has(i) ? new ArraySegment<float>(all, 1 + i * SIZE + DASH, SIZE - DASH).ToArray() : null;
        public void Marks(Action<double, double, double, double, double, double> lay)
        {
            if (known.Count == 0 || all[0] == 0) return;
            var m = host.Marks();
            for (var i = 0; i + Cars.Mark <= m.Count; i += Cars.Mark) lay(m[i], m[i + 1], m[i + 2], m[i + 3], m[i + 4], m[i + 5]);
        }
        public void Clear()
        {
            Forget();
            foreach (var r in rigs.Values) foreach (var g in r.off) Bin(g);
            rigs.Clear();
        }

        // ---- the car as it is drawn ----

        /// What a car model has that is moved on its own: axles, the shadow under it, and what came off it.
        sealed class Rig
        {
            public readonly List<(Object3D g, double z, double r)> roads = new List<(Object3D, double, double)>();
            public readonly List<(Object3D g, Matrix4 rest)> shades = new List<(Object3D, Matrix4)>();
            public readonly Group[] off = new Group[PARTS];
            /// By wheel (front left, front right, rear left, rear right): how its flat tyre looks; `tried` and still null if it cannot.
            public readonly Flat[] flat = new Flat[4];
            public readonly bool[] tried = new bool[4];
            public Lit lit;
        }
        readonly Dictionary<Object3D, Rig> rigs = new Dictionary<Object3D, Rig>();
        Rig RigOf(Object3D group)
        {
            if (rigs.TryGetValue(group, out var r)) return r;
            // Models that are gone take their loose bumpers with them.
            foreach (var g in rigs.Keys.Where(g => g.parent == null).ToArray())
            {
                foreach (var o in rigs[g].off) Bin(o);
                rigs.Remove(g);
            }
            r = new Rig();
            foreach (var g in group.children)
            {
                if (g.name != null && g.name.StartsWith("road:", StringComparison.Ordinal))
                {
                    var axle = g.children[0].position;
                    r.roads.Add((g, axle.z, axle.y));
                }
                if (g.name != "shade") continue;
                g.UpdateMatrix();
                r.shades.Add((g, g.matrix.Clone()));
            }
            return rigs[group] = r;
        }
        static void Bin(Group g)
        {
            if (g == null) return;
            g.parent?.Remove(g);
            g.Traverse(o => (o as PaidLeave.Three.Mesh)?.geometry?.Dispose());
        }
        static void Lay(Object3D g, Matrix4 m)
        {
            g.matrixAutoUpdate = false;
            g.matrix.Copy(m);
            g.matrixWorldNeedsUpdate = true;
        }

        readonly Matrix4 _r = new Matrix4(), _g = new Matrix4(), _g2 = new Matrix4(), _a = new Matrix4();
        readonly Quaternion _q = new Quaternion();
        readonly Euler _e = new Euler();
        readonly Vector3 _v = new Vector3(), _one = new Vector3(1, 1, 1);

        public void Placed(int i, Group group, double by)
        {
            if (!Has(i)) return;
            var k = known[i];
            var p = 1 + i * SIZE;
            var rig = RigOf(group);
            double heave = all[p] * by, pitch = all[p + 1] * by, roll = all[p + 2] * by;
            // The road under it, as the car would lie on it with no springs.
            var turned = group.rotation;
            _e.Set(turned.x - pitch, turned.y, turned.z - roll, "YXZ");
            _g.Compose(_v.Set(group.position.x, group.position.y - heave, group.position.z), _q.SetFromEuler(_e), _one);
            var back = Math.Sin(pitch) * HUB;
            group.position.x -= Math.Sin(turned.y) * back;
            group.position.z -= Math.Cos(turned.y) * back;
            _r.Compose(group.position, _q.SetFromEuler(turned), _one).Invert().Multiply(_g);
            foreach (var (g, z, r) in rig.roads)
            {
                // A wheel follows its corner up only once its spring is all the way out. (A kerb lifts it, and a flat tyre lets it down.)
                var first = z > 0 ? 0 : 2;
                var track = k.pieces.@out[first / 2];
                int WheelOf(int side) => p + WHEELS + (first + (side > 0 ? 0 : 1)) * WHEEL;
                // (How far it hangs in the air goes by the springs themselves: the body may be drawn rocking less.)
                double Up(int side)
                {
                    double road = all[WheelOf(side)];
                    return road + by * Math.Max(0, all[p] - all[p + 1] * z + all[p + 2] * side * track - k.sag - road);
                }
                double l = Up(1), o = Up(-1);
                _a.MakeRotationZ(Math.Atan2(l - o, 2 * track)).SetPosition(0, (l + o) / 2 + r, z);
                Lay(g, _a.Premultiply(_r).Multiply(_g2.MakeTranslation(0, -r, -z)));
                for (var side = 1; side >= -1; side -= 2)
                {
                    int n = WheelOf(side), at = first + (side > 0 ? 0 : 1);
                    double ran = all[n + 2];
                    if (ran == 0) continue;
                    if (!rig.tried[at]) (rig.tried[at], rig.flat[at]) = (true, FlatTyres.Deflate(group, z, side, k.pieces));
                    if (rig.flat[at] == null) continue;
                    var pivot = g.children[0];
                    var own = g.children.Find(s => s.name == $"steer:{side}");
                    g.UpdateWorldMatrix(true, false);
                    FlatTyres.Flatten(rig.flat[at], g, (side > 0 ? l : o) - all[n] + all[n + 1], (l - o) * side / (2 * track), ran, pivot.rotation.x, own?.rotation.y ?? 0, i < now.Count ? Math.Abs(now[i].speed) : 0);
                }
            }
            var bending = Bending?.Invoke(group) == true;
            if (!bending)
            {
                var c = i < now.Count ? now[i] : null;
                var says = new Says { broken = all[p + LAMPS], crack = all[p + LAMPS + 1], from = all[p + LAMPS + 2], brakes = all[p + LAMPS + 3] > 0 };
                rig.lit = BrokenLamps.Lit(group, rig.lit, says, $"{c?.dents?.Count ?? 0} {(int)(c?.glass ?? 0)}");
            }
            foreach (var (g, rest) in rig.shades) Lay(g, _a.MultiplyMatrices(_r, rest));
            for (var e = 0; e < PARTS; e++)
            {
                var n = p + 3 + e * 8;
                var state = (int)all[n];
                if (state == 0) continue;
                // (It comes off as crumpled as the car is, and that is ready a few pictures after the hit.)
                if (rig.off[e] == null && bending) continue;
                var g = rig.off[e] ??= CarPieces.TakeOff(group, e, k.pieces, end => host.Seat(k.id, end));
                g.visible = state < 3;
                if (state == 1 && e >= 6)
                {
                    // A door hangs on the car as it is drawn.
                    var side = e % 2 != 0 ? -1 : 1;
                    double[] hinge = k.pieces.hinge, middle = k.pieces.middle;
                    _e.Set(0, -side * all[n + 1], 0, "XYZ");
                    g.position.Set(side * middle[0], middle[1], middle[2]).ApplyEuler(_e);
                    g.position.Add(_v.Set(side * hinge[0], hinge[1], hinge[2])).ApplyEuler(turned);
                    g.position.Add(group.position);
                    g.quaternion.SetFromEuler(turned).Multiply(_q.SetFromEuler(_e));
                    continue;
                }
                g.position.Set(all[n + 1], all[n + 2], all[n + 3]);
                if (state == 1 && i < late.Length) g.position.Set(g.position.x + late[i].x, g.position.y + late[i].y, g.position.z + late[i].z);
                g.quaternion.Set(all[n + 4], all[n + 5], all[n + 6], all[n + 7]);
            }
        }
    }
}
