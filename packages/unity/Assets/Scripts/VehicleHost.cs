using System;
using System.Collections.Generic;
using System.Text;
using System.Threading.Tasks;
using Microsoft.ClearScript.JavaScript;
using PaidLeave.Models;
using PaidLeave.Shapes;

namespace PaidLeave
{
    /// What bridge/vehicles.ts talks to (`hosts.vehicles`): the shapes of every vehicle. Two calls for each, once.
    public sealed class VehicleHost
    {
        sealed class Made { public string Said; public float[] All; }
        readonly Dictionary<string, Lazy<Made>> made = new Dictionary<string, Lazy<Made>>();
        int asked;

        /// They are all made beside the game while it starts, so that the first car on the road holds nothing up.
        public VehicleHost()
        {
            foreach (var name in Vehicles.Names()) made[name] = new Lazy<Made>(() => Make(name));
            var all = new List<Lazy<Made>>(made.Values);
            Task.Run(() => { foreach (var m in all) _ = m.Value; });
        }

        static Made Make(string name)
        {
            var parts = Vehicles.Make(name, out var axles);
            var said = new StringBuilder();
            var n = 0;
            foreach (var key in parts.Keys) { said.Append(key).Append(' ').Append(parts[key].Count).Append('\n'); n += parts[key].Count * 8; }
            var all = new float[n + (axles?.Count ?? 0) * 2];
            n = 0;
            foreach (var key in parts.Keys)
                foreach (var l in new[] { parts[key].At, parts[key].Out, parts[key].Uv }) { l.CopyTo(all, n); n += l.Length; }
            if (axles != null)
                foreach (var a in axles) { said.Append(a.Key).Append(" axle\n"); all[n++] = (float)a.R; all[n++] = (float)a.Z; }
            return new Made { Said = said.ToString(), All = all };
        }

        /// How many numbers `name` is made of; -1: there is no such thing.
        public int Size(string name) => made.TryGetValue(name, out var m) ? m.Value.All.Length : -1;
        /// Fills `to` with the places, normals and picture places of each part, part after part, then each pair of wheels' height and z,
        /// and says which parts and wheels those are: a line each.
        public string Take(string name, object to)
        {
            var m = made[name].Value;
            ((ITypedArray<float>)to).Write(m.All, 0, (ulong)m.All.Length, 0);
            asked++;
            return m.Said;
        }
        public string Told => $"VEHICLES {asked} shapes from C#";
    }
}
