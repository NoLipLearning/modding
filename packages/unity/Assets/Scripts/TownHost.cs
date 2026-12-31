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
    /// What bridge/town.ts talks to (`hosts.town`): the still part of a place (Town/StillTown.cs), built beside the game while the
    /// script engine builds its own, and drawn from C#. A handful of calls for each place.
    public sealed class TownHost
    {
        readonly Stage stage;
        string key;
        Task<StillTown> building;
        double ms;
        int drawn;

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
                stage.Roots.Remove(last.Result.group);
                if (key == now) { last.Result.Release(); return; }
            }
            key = now;
            drawn = 0;
            // One after the other: they share their paints.
            building = Task.Run(() =>
            {
                try { last?.Wait(); } catch (AggregateException) { }
                var clock = Stopwatch.StartNew();
                TimeOfDay.SetRenderTime(when);
                var town = new StillTown(Json.Read<Level>(level), aniso, tint == null ? null : Json.Read<NightLook>(tint), knock);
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
            town.Take(Numbers(which, n));
            drawn += n;
            if (!stage.Roots.Contains(town.group)) stage.Roots.Add(town.group);
        }
        public void Hide(object which, int n) => building.Result.Hide(Numbers(which, n));
        public void Show(bool on) => building.Result.group.visible = on;

        public string Told => building == null ? "TOWN none" : $"TOWN {drawn} of {(building.Status == TaskStatus.RanToCompletion ? building.Result.pieces.Count : 0)} still things from C#, built in {ms:0} ms";
    }
}
