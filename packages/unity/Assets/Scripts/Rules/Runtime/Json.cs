using System;
using System.Collections;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using System.Runtime.CompilerServices;
using System.Text;

namespace PaidLeave.Sim
{
    /// <summary>The name a field has in JSON, where C# can't use it.</summary>
    [AttributeUsage(AttributeTargets.Field)]
    public sealed class JsonNameAttribute : Attribute
    {
        public readonly string name;
        public JsonNameAttribute(string name) => this.name = name;
    }

    /// <summary>The classes something read from JSON can be.</summary>
    [AttributeUsage(AttributeTargets.Interface)]
    public sealed class OneOfAttribute : Attribute
    {
        public readonly Type[] types;
        public OneOfAttribute(params Type[] types) => this.types = types;
    }

    /// <summary>The fields of a class, in order and by their JSON name.</summary>
    public sealed class Fields
    {
        static readonly ConcurrentDictionary<Type, Fields> known = new ConcurrentDictionary<Type, Fields>();

        public readonly List<(string name, FieldInfo field)> all = new List<(string, FieldInfo)>();
        public readonly Dictionary<string, FieldInfo> byName = new Dictionary<string, FieldInfo>(StringComparer.Ordinal);

        public static Fields Of(Type t) => known.GetOrAdd(t, x => new Fields(x));

        Fields(Type t)
        {
            var line = new List<Type>();
            for (var x = t; x != null && x != typeof(object); x = x.BaseType) line.Insert(0, x);
            foreach (var x in line)
                foreach (var f in x.GetFields(BindingFlags.Public | BindingFlags.Instance | BindingFlags.DeclaredOnly))
                {
                    var name = f.GetCustomAttribute<JsonNameAttribute>()?.name ?? f.Name;
                    all.Add((name, f));
                    byName[name] = f;
                }
        }
    }

    /// <summary>Reads and writes JSON the way the browser game does, so recordings and snapshots fit both.</summary>
    public static class Json
    {
        // ---- writing

        public static string Write(object x, double indent = 0) => Write(x, indent, null);

        /// <summary>`change` sees every value first, as the second argument of JSON.stringify does.</summary>
        public static string Write(object x, double indent, Func<object, object, object> change)
        {
            var b = new StringBuilder();
            Put(b, change == null ? x : Changed(x, change), (int)indent, 0);
            return b.ToString();
        }

        static object Changed(object x, Func<object, object, object> change)
        {
            x = change(null, x);
            if (x is IList l && !(x is Array))
            {
                var all = new List<object>();
                foreach (var y in l) all.Add(Changed(y, change));
                return all;
            }
            if (!(x is ITable) && !(x is ICopy)) return x;
            var t = new Table<object>();
            foreach (var (k, v) in Named(x)) if (v != null) t[k] = Changed(v, change);
            return t;
        }

        static void Line(StringBuilder b, int indent, int deep)
        {
            if (indent > 0) b.Append('\n').Append(' ', indent * deep);
        }

        static void Put(StringBuilder b, object x, int indent, int deep)
        {
            switch (x)
            {
                case null:
                    b.Append("null");
                    return;
                case XZ at when double.IsNaN(at.x):
                    // `StageRules.STRAIGHT_AHEAD`: no place.
                    b.Append("null");
                    return;
                case string s:
                    Text(b, s);
                    return;
                case bool t:
                    b.Append(t ? "true" : "false");
                    return;
                case double d:
                    b.Append(Js.IsFinite(d) ? Js.Str(d) : "null");
                    return;
                case int i:
                    b.Append(i.ToString(CultureInfo.InvariantCulture));
                    return;
                case byte i:
                    b.Append(i.ToString(CultureInfo.InvariantCulture));
                    return;
                case ITable t:
                    // A null in a table was put there on purpose (JSON from a file).
                    Named(b, Rows(t), indent, deep, true);
                    return;
                case Array a when a.Rank == 1:
                    // How a snapshot marks a row of plain numbers.
                    b.Append(a is byte[] ? "{\"__u8\":" : "{\"__f64\":");
                    Listed(b, a, indent, deep);
                    b.Append('}');
                    return;
                case IList l:
                    Listed(b, l, indent, deep);
                    return;
                case ITuple u:
                    var parts = new List<object>();
                    for (var i = 0; i < u.Length; i++) parts.Add(u[i]);
                    Listed(b, parts, indent, deep);
                    return;
                case Delegate _:
                    b.Append("null");
                    return;
            }
            if (!(x is ICopy))
            {
                // Maps and sets have nothing a browser writes.
                b.Append("{}");
                return;
            }
            Named(b, FieldsOf(x), indent, deep);
        }

        static IEnumerable<(string, object)> Rows(ITable t)
        {
            foreach (var k in t.Keys()) yield return (k, t.Read(k));
        }

        public static IEnumerable<(string, object)> FieldsOf(object x)
        {
            foreach (var (name, f) in Fields.Of(x.GetType()).all) yield return (name, f.GetValue(x));
        }

        static void Listed(StringBuilder b, IList l, int indent, int deep)
        {
            b.Append('[');
            for (var i = 0; i < l.Count; i++)
            {
                if (i > 0) b.Append(',');
                Line(b, indent, deep + 1);
                Put(b, l[i], indent, deep + 1);
            }
            if (l.Count > 0) Line(b, indent, deep);
            b.Append(']');
        }

        static void Named(StringBuilder b, IEnumerable<(string, object)> rows, int indent, int deep, bool nulls = false)
        {
            b.Append('{');
            var any = false;
            foreach (var (k, v) in rows)
            {
                if ((v == null && !nulls) || v is Delegate) continue;
                if (any) b.Append(',');
                any = true;
                Line(b, indent, deep + 1);
                Text(b, k);
                b.Append(indent > 0 ? ": " : ":");
                Put(b, v, indent, deep + 1);
            }
            if (any) Line(b, indent, deep);
            b.Append('}');
        }

        static void Text(StringBuilder b, string s)
        {
            b.Append('"');
            foreach (var c in s)
                switch (c)
                {
                    case '"': b.Append("\\\""); break;
                    case '\\': b.Append("\\\\"); break;
                    case '\n': b.Append("\\n"); break;
                    case '\r': b.Append("\\r"); break;
                    case '\t': b.Append("\\t"); break;
                    case '\b': b.Append("\\b"); break;
                    case '\f': b.Append("\\f"); break;
                    default:
                        if (c < ' ') b.Append("\\u").Append(((int)c).ToString("x4", CultureInfo.InvariantCulture));
                        else b.Append(c);
                        break;
                }
            b.Append('"');
        }

        // ---- reading

        /// <summary>Tables, lists, text, numbers, true or false and null.</summary>
        public static object Read(string text)
        {
            var i = 0;
            var x = Value(text, ref i);
            Skip(text, ref i);
            if (i < text.Length) throw Wrong(text, i);
            return x;
        }

        public static T Read<T>(string text) => To<T>(Read(text));

        static Exception Wrong(string s, int i) => new Exception($"JSON goes wrong at letter {i} of {s.Length}");

        static void Skip(string s, ref int i)
        {
            while (i < s.Length && (s[i] == ' ' || s[i] == '\n' || s[i] == '\r' || s[i] == '\t')) i++;
        }

        static object Value(string s, ref int i)
        {
            Skip(s, ref i);
            if (i >= s.Length) throw Wrong(s, i);
            switch (s[i])
            {
                case '{':
                    var t = new Table<object>();
                    i++;
                    Skip(s, ref i);
                    if (i < s.Length && s[i] == '}')
                    {
                        i++;
                        return t;
                    }
                    while (true)
                    {
                        Skip(s, ref i);
                        if (i >= s.Length || s[i] != '"') throw Wrong(s, i);
                        var k = Quoted(s, ref i);
                        Skip(s, ref i);
                        if (i >= s.Length || s[i++] != ':') throw Wrong(s, i);
                        t[k] = Value(s, ref i);
                        Skip(s, ref i);
                        if (i >= s.Length) throw Wrong(s, i);
                        if (s[i++] == '}') return t;
                        if (s[i - 1] != ',') throw Wrong(s, i);
                    }
                case '[':
                    var l = new List<object>();
                    i++;
                    Skip(s, ref i);
                    if (i < s.Length && s[i] == ']')
                    {
                        i++;
                        return l;
                    }
                    while (true)
                    {
                        l.Add(Value(s, ref i));
                        Skip(s, ref i);
                        if (i >= s.Length) throw Wrong(s, i);
                        if (s[i++] == ']') return l;
                        if (s[i - 1] != ',') throw Wrong(s, i);
                    }
                case '"':
                    return Quoted(s, ref i);
                case 't' when string.CompareOrdinal(s, i, "true", 0, 4) == 0:
                    i += 4;
                    return true;
                case 'f' when string.CompareOrdinal(s, i, "false", 0, 5) == 0:
                    i += 5;
                    return false;
                case 'n' when string.CompareOrdinal(s, i, "null", 0, 4) == 0:
                    i += 4;
                    return null;
            }
            var from = i;
            while (i < s.Length && (char.IsDigit(s[i]) || s[i] == '-' || s[i] == '+' || s[i] == '.' || s[i] == 'e' || s[i] == 'E')) i++;
            if (i == from) throw Wrong(s, i);
            return double.Parse(s.Substring(from, i - from), NumberStyles.Float, CultureInfo.InvariantCulture);
        }

        static string Quoted(string s, ref int i)
        {
            var from = ++i;
            while (i < s.Length && s[i] != '"' && s[i] != '\\') i++;
            if (i < s.Length && s[i] == '"') return s.Substring(from, i++ - from);
            var b = new StringBuilder(s, from, i - from, Math.Max(16, i - from + 16));
            while (true)
            {
                if (i >= s.Length) throw Wrong(s, i);
                var c = s[i++];
                if (c == '"') return b.ToString();
                if (c != '\\')
                {
                    b.Append(c);
                    continue;
                }
                if (i >= s.Length) throw Wrong(s, i);
                c = s[i++];
                switch (c)
                {
                    case 'n': b.Append('\n'); break;
                    case 't': b.Append('\t'); break;
                    case 'r': b.Append('\r'); break;
                    case 'b': b.Append('\b'); break;
                    case 'f': b.Append('\f'); break;
                    case 'u':
                        b.Append((char)int.Parse(s.Substring(i, 4), NumberStyles.HexNumber, CultureInfo.InvariantCulture));
                        i += 4;
                        break;
                    default: b.Append(c); break;
                }
            }
        }

        // ---- into the classes of the rules

        public static T To<T>(object raw) => (T)To(typeof(T), raw);

        public static object To(Type t, object raw)
        {
            if (raw == null) return null;
            if (t.IsInstanceOfType(raw) && (t != typeof(object) || !(raw is ITable))) return raw;
            if (t == typeof(object)) return raw;
            var inner = Nullable.GetUnderlyingType(t);
            if (inner != null) return To(inner, raw);
            if (t == typeof(string)) return Js.Str(raw);
            if (t.IsPrimitive) return raw;
            if (t.IsGenericType)
            {
                var kind = t.GetGenericTypeDefinition();
                var args = t.GetGenericArguments();
                if (kind == typeof(List<>))
                {
                    var list = (IList)Activator.CreateInstance(t);
                    if (raw is IList from) foreach (var x in from) list.Add(To(args[0], x));
                    else list.Add(To(args[0], raw));
                    return list;
                }
                if (kind == typeof(Table<>))
                {
                    var table = (ITable)Activator.CreateInstance(t);
                    foreach (var (k, v) in Named(raw)) table.Write(k, To(args[0], v));
                    return table;
                }
                if (kind.FullName.StartsWith("System.ValueTuple", StringComparison.Ordinal))
                {
                    var from = (IList)raw;
                    var parts = new object[args.Length];
                    for (var i = 0; i < parts.Length; i++) parts[i] = i < from.Count ? To(args[i], from[i]) : null;
                    return Activator.CreateInstance(t, parts);
                }
                return null;
            }
            if (t.IsArray) return Numbers(t.GetElementType(), raw);
            if (typeof(Delegate).IsAssignableFrom(t)) return null;
            var named = new List<(string, object)>(Named(raw));
            if (t.IsInterface) t = Fitting(t, named);
            var o = Activator.CreateInstance(t);
            var fields = Fields.Of(t).byName;
            foreach (var (k, v) in named)
                if (v != null && fields.TryGetValue(k, out var f)) f.SetValue(o, To(f.FieldType, v));
                else if (k == "gaze" && raw is ITable && fields.TryGetValue(k, out var eyes)) eyes.SetValue(o, StageRules.STRAIGHT_AHEAD);
            if (o is SimEvent e) Settle(e);
            return o;
        }

        /// <summary>Places and hits an event holds under a name that can also be a word or a number: of the classes the live game puts there.</summary>
        static void Settle(SimEvent e)
        {
            if (e.hit is ITable hit && hit.Has("kind")) e.hit = To<Hit>(hit);
            e.from = Spot(e.from);
            e.to = Spot(e.to);
            e.a = Spot(e.a);
            e.n = Spot(e.n);
            e.who = Spot(e.who);
            e.by = Spot(e.by);
            e.car = Spot(e.car);
        }
        static object Spot(object x) =>
            !(x is ITable t) || !t.Has("x") || !t.Has("z") ? x : t.Has("y") ? To<Vec3>(t) : (object)To<XZ>(t);

        static object Numbers(Type el, object raw)
        {
            var all = new List<object>();
            if (raw is Table<object> marked) raw = marked["__f64"] ?? marked["__u8"] ?? raw;
            if (raw is IList l) foreach (var x in l) all.Add(x);
            else foreach (var (_, v) in Named(raw)) all.Add(v);
            var row = Array.CreateInstance(el, all.Count);
            for (var i = 0; i < all.Count; i++) row.SetValue(Convert.ChangeType(all[i] ?? double.NaN, el, CultureInfo.InvariantCulture), i);
            return row;
        }

        static IEnumerable<(string, object)> Named(object x) =>
            x is ITable t ? Rows(t) : x is ICopy ? FieldsOf(x) : throw new Exception($"{Js.Str(x)} has no fields");

        /// <summary>Which class has a place for everything that was written down, and is not missing much.</summary>
        static Type Fitting(Type t, List<(string, object)> named)
        {
            var can = t.GetCustomAttribute<OneOfAttribute>()?.types;
            if (can == null || can.Length == 0) throw new Exception($"nothing says what {t.Name} can be");
            Type best = null;
            var most = double.NegativeInfinity;
            foreach (var c in can)
            {
                var fields = Fields.Of(c).byName;
                double fit = 0;
                foreach (var (k, v) in named) if (v != null) fit += fields.ContainsKey(k) ? 0 : -100;
                foreach (var f in fields)
                    if (f.Value.FieldType.IsValueType && Nullable.GetUnderlyingType(f.Value.FieldType) == null
                        && !named.Exists(x => x.Item1 == f.Key && x.Item2 != null))
                        fit -= 10;
                fit -= fields.Count * 0.01;
                if (fit <= most) continue;
                most = fit;
                best = c;
            }
            return best;
        }
    }

    public static partial class Js
    {
        public static bool HasField(object x, string name)
        {
            if (x == null) return false;
            if (x is ITable t) return t.Has(name);
            return Fields.Of(x.GetType()).byName.TryGetValue(name, out var f) && f.GetValue(x) != null;
        }

        public static object GetField(this ICopy x, string name) =>
            Fields.Of(x.GetType()).byName.TryGetValue(name, out var f) ? f.GetValue(x) : null;

        public static void SetField(this ICopy x, string name, object value) =>
            Fields.Of(x.GetType()).byName[name].SetValue(x, value);

        public static void NoField(string type, string name) => throw new Exception($"a {type} has no {name}");

        public static List<(string, V)> Entries<V>(object x)
        {
            var all = new List<(string, V)>();
            foreach (var (k, v) in x is ITable t ? t.Keys().ConvertAll(k => (k, t.Read(k))) : Json.FieldsOf(x))
                if (v != null) all.Add((k, (V)v));
            return all;
        }

        public static List<string> Keys(object x) => x == null ? new List<string>() : x is ITable t ? t.Keys() : Entries<object>(x).ConvertAll(e => e.Item1);
        public static List<V> Values<V>(object x) => Entries<V>(x).ConvertAll(e => e.Item2);

        /// <summary>The fields of something as a table of its own.</summary>
        public static Table<V> ToTable<V>(object x) => x == null ? null : new Table<V>(Entries<V>(x));

        /// <summary>A table read as something with fields.</summary>
        public static T FromTable<T>(object x) => x == null ? default : Json.To<T>(x);

        public static Table<V> TableOf<V>(object x) => x is Table<V> t ? t : x == null ? null : Json.To<Table<V>>(x);
        public static List<V> ListOf<V>(object x) => x is List<V> l ? l : x == null ? null : Json.To<List<V>>(x);

        /// <summary>A second one of something and of everything in it.</summary>
        public static T DeepCopy<T>(T x) => (T)Deep(x);

        static object Deep(object x)
        {
            switch (x)
            {
                case null:
                case string _:
                case Delegate _:
                    return x;
                case ITable t:
                    var table = t.Empty();
                    foreach (var k in t.Keys()) table.Write(k, Deep(t.Read(k)));
                    return table;
                case Array a:
                    return a.Clone();
                case IList l:
                    var list = (IList)Activator.CreateInstance(l.GetType());
                    foreach (var y in l) list.Add(Deep(y));
                    return list;
                case ICopy c:
                    var o = c.Copy();
                    foreach (var (_, f) in Fields.Of(o.GetType()).all)
                        if (!f.FieldType.IsValueType && f.FieldType != typeof(string)) f.SetValue(o, Deep(f.GetValue(o)));
                    return o;
                default:
                    return x;
            }
        }
    }
}
