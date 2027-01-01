using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.IO;
using System.Linq;
using System.Threading.Tasks;
using Microsoft.ClearScript.JavaScript;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Loose = PaidLeave.Town.Loose;
using Path = System.IO.Path;

namespace PaidLeave
{
    /// What bridge/town.ts talks to (`hosts.town`): a place (Town/StillTown.cs, Town/LiveTown.cs), built beside the game while the
    /// script engine builds its own, and drawn from C#. A handful of calls for each place, and one or two for each picture.
    public sealed class TownHost
    {
        readonly Stage stage;
        string key;
        Task<StillTown> building;
        double ms, aniso;
        NightLook look;
        int drawn, living;
        /// What the call that goes on now added to the place.
        LiveTown extra;
        /// The meshes of what lives, in the order in which the old side counts them after those that stand still.
        readonly List<Object3D> alive = new List<Object3D>();
        readonly List<Object3D> covered = new List<Object3D>();
        int stillN;
        int[] away = Array.Empty<int>();
        Table<PieceState> pieces;

        public TownHost(Stage stage)
        {
            this.stage = stage;
            StreetModels.file = name => Path.Combine(Rules.Files, "models", name) is var p && File.Exists(p) ? File.ReadAllBytes(p) : null;
            var content = Rules.Text("content.json");
            Loose.level = id =>
            {
                foreach (var l in (List<object>)((Table<object>)Json.Read(content))["levels"])
                    if ((l as Table<object>)?["id"] as string == id) return SharedLevel.LoadLevel(l);
                return null;
            };
            // Cars and their company are still drawn from the script engine: an empty place keeps the numbering the same.
            CarView Car(Object3D into)
            {
                var g = new Group();
                into.Add(g);
                return new CarView { group = g, door = new Group(), rearDoor = new Group(), lamps = new CarViewLamps { head = new MeshToonMaterial(), tail = new MeshToonMaterial() } };
            }
            Loose.car = (_, into) => Car(into);
            Loose.ambulance = (into, _) => Car(into);
            Loose.gurney = into => Car(into);
        }

        public void Begin(string level, object time, object look, double aniso, bool knock)
        {
            var (when, tint) = (time as string, look as string);
            var now = $"{when}\n{tint}\n{aniso}\n{knock}\n{level}";
            var last = building;
            if (last?.Status == TaskStatus.RanToCompletion)
            {
                NoExtra();
                Uncover();
                stage.Roots.Remove(last.Result.group);
                stage.Roots.Remove(last.Result.live.view.root);
                stage.scene.leads = false;
                last.Result.live.Release();
                if (key == now) last.Result.Release();
            }
            (drawn, living, stillN, away, pieces) = (0, 0, 0, Array.Empty<int>(), null);
            alive.Clear();
            if (last?.Status == TaskStatus.RanToCompletion && key == now) return;
            key = now;
            this.aniso = aniso;
            this.look = tint == null ? null : Json.Read<NightLook>(tint);
            // One after the other: they share their paints.
            building = Task.Run(() =>
            {
                try { last?.Wait(); } catch (AggregateException) { }
                var clock = Stopwatch.StartNew();
                TimeOfDay.SetRenderTime(when);
                var town = new StillTown(Json.Read<Level>(level), aniso, this.look, knock);
                ms = clock.Elapsed.TotalMilliseconds;
                return town;
            });
        }

        public int Count()
        {
            try { return building.Result.pieces.Count; }
            catch (AggregateException e)
            {
                // The script engine still has all of it, so the game goes on as it was.
                UnityEngine.Debug.LogException(e.InnerException);
                return 0;
            }
        }

        public void List(object to)
        {
            if (building.Status != TaskStatus.RanToCompletion) return;
            var all = building.Result.pieces.SelectMany(p => new[] { p.index, p.inner, p.meshes, p.corners, p.sum }).ToArray();
            ((ITypedArray<double>)to).Write(all, 0, (ulong)all.Length, 0);
        }

        static int[] Numbers(object from, int n)
        {
            var all = new int[n];
            ((ITypedArray<int>)from).Read(0, (ulong)n, all, 0);
            return all;
        }

        public void Take(object which, int n)
        {
            var town = building.Result;
            stillN += town.Take(Numbers(which, n));
            drawn += n;
            if (!stage.Roots.Contains(town.group)) stage.Roots.Add(town.group);
        }
        /// Only these are out of the picture, counted through what stands still first and then what lives.
        public void Hide(object which, int n)
        {
            var all = Numbers(which, n);
            building.Result.Hide(all.Where(i => i < stillN));
            Uncover();
            away = all.Where(i => i >= stillN).Select(i => i - stillN).ToArray();
            Cover();
        }
        void Uncover() { foreach (var o in covered) o.visible = true; covered.Clear(); }
        void Cover() { foreach (var i in away) if (alive[i].visible) { alive[i].visible = false; covered.Add(alive[i]); } }
        /// Whether the place is in this picture, and whether its sky, its haze and the light on people come from here.
        public void Show(bool on, bool leads)
        {
            var town = building.Result;
            town.group.visible = town.live.view.root.visible = on;
            stage.scene.leads = leads;
        }

        // ---- What lives ----

        LiveTown Living(bool added) => added ? extra : building.Result.live;

        /// How many numbers `What` writes: three for each thing (LiveTown.what).
        public int Whats(bool added) => building.Status == TaskStatus.RanToCompletion ? Living(added).what.Length : 0;
        public void What(bool added, object to) { var all = Living(added).what; ((ITypedArray<double>)to).Write(all, 0, (ulong)all.Length, 0); }

        /// These are drawn from C# from now on; `Show` comes right after it.
        public void Live(bool added, object which, int n)
        {
            var town = building.Result;
            alive.AddRange(Living(added).Take(Numbers(which, n)));
            living += n;
            if (added) return;
            var (root, scene) = (town.live.view.root, town.live.view.scene);
            if (!stage.Roots.Contains(root)) stage.Roots.Add(root);
            stage.scene.fog = scene.fog;
            stage.scene.background = scene.background as Three.Color;
        }

        /// A call brings its own things to the place that stands: lamps, and what is put down.
        public void Extra(string props, string lights)
        {
            NoExtra();
            var town = building.Result;
            var at = town.live.view;
            extra = new LiveTown(new LevelView(town.level, aniso, at.scene, look, new Additions
            {
                props = Json.Read<List<Prop>>(props), lights = Json.Read<List<Sim.Light>>(lights), parent = at.root, lamps = at.lamps,
            }));
        }
        /// The call is over.
        public void NoExtra()
        {
            if (extra == null) return;
            // Its meshes were counted last.
            Uncover();
            away = Array.Empty<int>();
            var gone = new HashSet<Object3D>();
            extra.view.root.Traverse(o => gone.Add(o));
            alive.RemoveAll(gone.Contains);
            extra.view.Dispose();
            extra = null;
        }

        readonly double[] said = new double[8];
        /// One picture: 0 the clock of what goes by itself (NaN: nobody said), 1 the clock of the acts, 2 how far the shift is (NaN: no shift),
        /// 3 the light on people, 4 to 6 where it is seen from, 7 the real time in ms. `acts`: what they did to the pieces, only when it changed.
        public void Frame(object numbers, object acts)
        {
            ((ITypedArray<double>)numbers).Read(0, 8, said, 0);
            var live = building.Result.live.view;
            Uncover();
            if (acts is string s) pieces = Json.Read<Table<PieceState>>(s);
            if (!double.IsNaN(said[0]))
            {
                live.Update(said[0]);
                extra?.view.Update(said[0]);
                live.ShiftAt(double.IsNaN(said[2]) ? (double?)null : said[2]);
            }
            if (!double.IsNaN(said[1]))
            {
                live.ApplyPieces(pieces, said[1]);
                extra?.view.ApplyPieces(pieces, said[1]);
            }
            PersonPaint.BodyLight = said[3];
            live.BeforeDraw(new Three.Vector3(said[4], said[5], said[6]), said[7]);
            Cover();
        }

        double[] rows = new double[LiveTown.Row * 64];
        /// What the call moved since the last picture (LiveTown.Move).
        public void Move(bool added, object from, int n)
        {
            if (rows.Length < n * LiveTown.Row) rows = new double[n * LiveTown.Row * 2];
            ((ITypedArray<double>)from).Read(0, (ulong)(n * LiveTown.Row), rows, 0);
            Uncover();
            Living(added).Move(rows, n);
            Cover();
        }
        public void Wedge(int door, bool there) => building.Result.live.Wedge(door, there);

        public string Told => building == null ? "TOWN none" : $"TOWN {drawn} of {(building.Status == TaskStatus.RanToCompletion ? building.Result.pieces.Count : 0)} still things and {living} living ones from C#, built in {ms:0} ms";
    }
}
