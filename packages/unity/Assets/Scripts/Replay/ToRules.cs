using System;
using System.Collections;
using System.Collections.Generic;
using System.Reflection;
using System.Runtime.CompilerServices;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// A moment or an event of the video as the rules write it (PaidLeave.Sim), which is what draws people and things. The same names on
    /// both sides, so everything goes over by its name, without a text in between.
    public sealed class ToRules
    {
        // ---- What is asked again and again ----

        Frame lastFrame;
        Sim.TypesFrame frame;
        /// The last one is remembered: a picture asks for the same one several times.
        public Sim.TypesFrame Frame(Frame f)
        {
            if (f == null) return null;
            if (lastFrame != f) (lastFrame, frame) = (f, Sim.Json.To<Sim.TypesFrame>(Raw(f)));
            return frame;
        }

        readonly ConditionalWeakTable<Ev, Sim.SimEvent> events = new ConditionalWeakTable<Ev, Sim.SimEvent>();
        public Sim.SimEvent Event(Ev e) => e == null ? null : events.GetValue(e, x => Sim.Json.To<Sim.SimEvent>(Raw(x)));

        IReadOnlyList<Ev> lastEvents;
        List<Sim.SimEvent> all;
        public List<Sim.SimEvent> Events(IReadOnlyList<Ev> of)
        {
            if (lastEvents == of && all.Count == of.Count) return all;
            lastEvents = of;
            all = new List<Sim.SimEvent>(of.Count);
            foreach (var e in of) all.Add(Event(e));
            return all;
        }

        // ---- By name ----

        static readonly Dictionary<Type, (string name, FieldInfo field)[]> known = new Dictionary<Type, (string, FieldInfo)[]>();
        static (string name, FieldInfo field)[] FieldsOf(Type t)
        {
            lock (known)
            {
                if (known.TryGetValue(t, out var have)) return have;
                var some = new List<(string, FieldInfo)>();
                foreach (var f in t.GetFields(BindingFlags.Public | BindingFlags.Instance))
                    if (f.Name != nameof(Piece.rest) && f.GetCustomAttribute<JsonIgnoreAttribute>() == null)
                        some.Add((f.GetCustomAttribute<JsonPropertyAttribute>()?.PropertyName ?? f.Name, f));
                return known[t] = some.ToArray();
            }
        }

        /// Tables, lists, texts, numbers, true or false and null, which is what `Sim.Json.To` makes the rules' classes of.
        public static object Raw(object x)
        {
            switch (x)
            {
                case null: return null;
                case string _: case bool _: case double _: return x;
                case V3 v: return new Sim.Vec3 { x = v.x, y = v.y, z = v.z };
                case JToken j: return Raw(j);
                case Piece p:
                {
                    var t = new Sim.Table<object>();
                    foreach (var (name, field) in FieldsOf(p.GetType()))
                        if (field.GetValue(p) is { } v) t[name] = Raw(v);
                    if (p.rest != null) foreach (var o in p.rest) t[o.Key] = Raw(o.Value);
                    return t;
                }
                case IDictionary<string, double> d:
                {
                    var t = new Sim.Table<object>();
                    foreach (var o in d) t[o.Key] = o.Value;
                    return t;
                }
                case double[] row: return new List<double>(row);
                case IList l:
                {
                    var some = new List<object>(l.Count);
                    foreach (var v in l) some.Add(Raw(v));
                    return some;
                }
                default: return Convert.ToDouble(x, System.Globalization.CultureInfo.InvariantCulture);
            }
        }
        static object Raw(JToken j)
        {
            switch (j)
            {
                case JObject o:
                {
                    var t = new Sim.Table<object>();
                    foreach (var p in o) t[p.Key] = Raw(p.Value);
                    return t;
                }
                case JArray a:
                {
                    var some = new List<object>(a.Count);
                    foreach (var v in a) some.Add(Raw(v));
                    return some;
                }
            }
            switch (j.Type)
            {
                case JTokenType.Null: case JTokenType.Undefined: return null;
                case JTokenType.Boolean: return (bool)j;
                case JTokenType.Integer: case JTokenType.Float: return (double)j;
                default: return (string)j;
            }
        }
    }
}
