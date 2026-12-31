using System;
using System.Collections;
using System.Collections.Generic;
using System.Globalization;
using System.Reflection;
using PaidLeave.Sim;

namespace PaidLeave.Core
{
    /// The state of the world for everything in C# that shows it, as long as the rules themselves run as JavaScript: bridge/worldCopy.ts
    /// sends what changed after a picture's ticks (`hosts.world`), and `Now` is the same world. Read it, never write to it: only what
    /// changed comes over, so a mistake would stay. Once the rules run in C# their own world takes its place and no view notices.
    ///
    /// Everything stays the same object for as long as it is there: a view may hold on to a person, a car or a list. With two exceptions:
    /// the two frames take turns (see `Before`), and what the rules keep as "one of several kinds" is a new object when its kind changes.
    /// Knows nothing about Unity; tools/unity/world/check.mjs holds it against the real world, tick by tick.
    public sealed class WorldCopy
    {
        /// The call, or the town between calls. A new call, the way back to the town and a co-op resync each bring another object.
        /// Null before the first.
        public World Now { get; private set; }
        /// The shift it belongs to, or null. Its `opts.incidents` (every call there could be) and the recordings of its finished calls
        /// are left out, and of `patrol` and `call` only the one that is `Now` is there.
        public Shift Shift { get; private set; }

        /// A picture lies between the last tick but one and the last: `Blend` of the way from `Before` to `Last`, as in play.ts. The rules
        /// write down for every tick how everything looks, and these are the two newest, `Now.frames`. Don't keep one: the older is
        /// written over by the next tick. In a world's very first tick both are the same.
        public double Blend { get; set; } = 1;
        public TypesFrame Before => Now == null || Now.frames.Count == 0 ? null : Now.frames[0];
        public TypesFrame Last => Now == null || Now.frames.Count == 0 ? null : Now.frames[Now.frames.Count - 1];
        /// The moment the picture shows, on the world's own clock.
        public double Time => Before == null ? 0 : Before.t + (Last.t - Before.t) * Blend;

        /// Every level and call of the content, if somebody has read it: then they don't have to come over.
        public Catalog content;

        readonly Dictionary<string, Level> levels = new Dictionary<string, Level>();
        readonly Dictionary<string, IIncident> incidents = new Dictionary<string, IIncident>();
        readonly TextInto reader = new TextInto();
        Dictionary<string, TextInto.Part> parts, shiftParts;
        TextInto.Part older, newer;
        List<SimEvent> fresh = new List<SimEvent>(), taken = new List<SimEvent>();

        /// What happened since this was last asked, oldest first. Once a picture, by whoever hands it on to the views: a picture with
        /// two ticks has the events of both, one without a tick has none. The list is good until the next time.
        public List<SimEvent> Take()
        {
            taken.Clear();
            (fresh, taken) = (taken, fresh);
            return taken;
        }

        // ---- What bridge/worldCopy.ts calls ----

        public bool Knows(string kind, string id) => kind == "level"
            ? levels.ContainsKey(id) || content?.levels[id] != null
            : incidents.ContainsKey(id) || content != null && content.incidents.Exists(i => i.id == id);

        /// The whole of another world.
        public void Start(string json)
        {
            (Now, parts, older, newer) = (null, new Dictionary<string, TextInto.Part>(), new TextInto.Part(), new TextInto.Part());
            fresh.Clear();
            var w = new World { events = new List<SimEvent>(), frames = new List<TypesFrame>() };
            Read(json, w);
            Now = w;
        }

        /// What changed since the last text.
        public void Tick(string json) => Read(json, Now ?? throw new InvalidOperationException("a tick before the first world"));

        void Read(string json, World w)
        {
            Level level = null;
            var (added, onCall, hasShift, past) = (false, false, false, 0);
            reader.Open(json);
            while (reader.Next(out var key))
                switch (key)
                {
                    case "level": level = Known(levels, id => content?.levels[id], x => x.id); break;
                    case "added": added = reader.True(); break;
                    case "site": w.site = reader.New<Site>(); break;
                    case "incident": w.incident = Known(incidents, id => content?.incidents.Find(i => i.id == id), x => x.id); break;
                    case "past": past = (int)reader.Number(); break;
                    case "newShift": if (reader.True()) (Shift, shiftParts) = (null, new Dictionary<string, TextInto.Part>()); break;
                    case "shiftOpts": Shift = new Shift { opts = reader.New<ShiftOpts>() }; break;
                    case "world": reader.Changes(w, parts); break;
                    case "rng":
                        var dice = reader.New<List<double>>();
                        (w.rng, w.rngFx) = (Dice(w.rng, dice[0]), Dice(w.rngFx, dice[1]));
                        break;
                    case "frames": while (reader.More()) Frame(w); break;
                    case "from":
                        var from = (int)reader.Number();
                        if (from < w.events.Count) w.events.RemoveRange(from, w.events.Count - from);
                        break;
                    case "events":
                        while (reader.More())
                        {
                            var e = reader.New<SimEvent>();
                            w.events.Add(e);
                            if (w.events.Count > past) fresh.Add(e);
                        }
                        break;
                    case "shift": reader.Changes(Shift, shiftParts); hasShift = true; break;
                    case "shiftRng": Shift.rng = Dice(Shift.rng, reader.Number()); break;
                    case "onCall": onCall = reader.True(); break;
                    case "blend": Blend = reader.Number(); break;
                    default: throw new FormatException($"what is \"{key}\" in the world's text?");
                }
            // Between ticks it is always the first one (types.ts).
            w.officer = w.officers[0];
            if (level != null) w.level = added ? SharedLevel.SiteLevel(level, w.site) : level;
            if (!hasShift) return;
            if (level != null) Shift.level = level;
            (Shift.call, Shift.patrol) = onCall ? (w, null) : ((World)null, w);
        }

        /// By its id if it is known, else all of it: then it is known from now on.
        T Known<T>(Dictionary<string, T> known, Func<string, T> inContent, Func<T, string> idOf) where T : class
        {
            if (reader.IsText())
            {
                var id = reader.New<string>();
                return known.TryGetValue(id, out var x) ? x : inContent(id) ?? throw new KeyNotFoundException(id);
            }
            var all = reader.New<T>();
            return known[idOf(all)] = all;
        }

        static Rng Dice(Rng had, double at)
        {
            had ??= RngRules.CreateRng(0);
            had.SetState(at);
            return had;
        }

        /// The older of the two becomes the newest.
        void Frame(World w)
        {
            (older, newer) = (newer, older);
            var f = reader.Whole<TypesFrame>(newer);
            w.frames.Clear();
            if (older.made is TypesFrame before) w.frames.Add(before);
            w.frames.Add(f);
        }
    }

    /// Reads JSON into objects that are there already, and touches only what changed. For every value it knows where in the last text it
    /// stood: if the same letters are there again, nothing is read at all. So a tick makes little to throw away, which counts at 30 a
    /// second. The classes are found by their fields as `Json` in the rules does it, and whatever is rare is left to `Json`.
    sealed class TextInto
    {
        /// Where one value stood in the text of the thing it is part of, and what was made of it.
        sealed class Spot
        {
            /// The name of a field, or the `id` of one in a list.
            public string key;
            public int from, length;
            public object made;
            public Place place;
            /// Of an object, a table or a list, in the order they were written.
            public List<Spot> parts;
        }

        /// Something with a text of its own from one tick to the next.
        public sealed class Part
        {
            public object made;
            internal char[] text = Array.Empty<char>();
            internal object spot;
        }

        enum Kind { Number, Truth, Text, Thing, OneOf, List, Table, NumberList, Numbers, Bytes, Other }

        sealed class Place
        {
            public FieldInfo field;
            public Shape shape;
        }

        sealed class Shape
        {
            public Type type;
            public Kind kind;
            /// It can't be null: a number that is null in the text is one JSON has no word for.
            public bool always;
            /// Two in a list with the same `id` are the same one, wherever they stand.
            public bool ids;
            public Shape of;
            public MethodInfo clear;
            Dictionary<string, Place> places;

            static readonly Dictionary<Type, Shape> known = new Dictionary<Type, Shape>();
            public static Shape Of(Type t)
            {
                if (known.TryGetValue(t, out var s)) return s;
                known[t] = s = new Shape { type = t };
                var plain = Nullable.GetUnderlyingType(t);
                s.always = plain == null;
                plain ??= t;
                if (plain == typeof(double)) s.kind = Kind.Number;
                else if (plain == typeof(bool)) s.kind = Kind.Truth;
                else if (plain == typeof(string)) s.kind = Kind.Text;
                else if (plain == typeof(double[])) s.kind = Kind.Numbers;
                else if (plain == typeof(byte[])) s.kind = Kind.Bytes;
                else if (plain == typeof(List<double>)) s.kind = Kind.NumberList;
                else if (plain.IsGenericType && plain.GetGenericTypeDefinition() == typeof(List<>)) (s.kind, s.of) = (Kind.List, Of(plain.GetGenericArguments()[0]));
                else if (plain.IsGenericType && plain.GetGenericTypeDefinition() == typeof(Table<>)) (s.kind, s.of, s.clear) = (Kind.Table, Of(plain.GetGenericArguments()[0]), plain.GetMethod("Clear"));
                else if (plain.IsInterface && typeof(ICopy).IsAssignableFrom(plain)) s.kind = Kind.OneOf;
                else if (plain.IsClass && typeof(ICopy).IsAssignableFrom(plain) && plain.GetConstructor(Type.EmptyTypes) != null) s.kind = Kind.Thing;
                else s.kind = Kind.Other;
                s.ids = s.kind == Kind.Thing && Fields.Of(plain).byName.TryGetValue("id", out var id) && id.FieldType == typeof(string);
                return s;
            }

            /// Null for a name the class has no place for.
            public Place At(string name)
            {
                places ??= new Dictionary<string, Place>();
                if (!places.TryGetValue(name, out var p))
                    places[name] = p = Fields.Of(type).byName.TryGetValue(name, out var f) ? new Place { field = f, shape = Of(f.FieldType) } : null;
                return p;
            }
        }

        static readonly object Yes = true, No = false;
        string s;
        int i;
        /// The last text of the part that is being read.
        char[] old;
        readonly List<double> row = new List<double>();

        // ---- The outside of a text ----

        public void Open(string json)
        {
            (s, i) = (json, 0);
            Must('{');
        }
        public bool Next(out string key)
        {
            key = null;
            if (s[i] == ',') i++;
            if (s[i] == '}') return false;
            key = Name();
            return true;
        }
        /// Goes into a list, and through it.
        public bool More()
        {
            if (s[i] == '[' || s[i] == ',') i++;
            if (s[i] != ']') return true;
            i++;
            return false;
        }
        public bool IsText() => s[i] == '"';
        public bool True() => ReferenceEquals(Truth(), Yes);
        public double Number() => Figure();
        /// One that nobody has yet.
        public T New<T>() => (T)Value(Shape.Of(typeof(T)), null, null, 0);
        public T Whole<T>(Part p) => (T)Take(Shape.Of(typeof(T)), p);

        /// Those fields of `x` that are in the text; the others stay as they are.
        public void Changes(object x, Dictionary<string, Part> parts)
        {
            var shape = Shape.Of(x.GetType());
            Must('{');
            while (Next(out var name))
            {
                var place = shape.At(name);
                if (place == null) { Skip(); continue; }
                if (!parts.TryGetValue(name, out var p)) parts[name] = p = new Part();
                place.field.SetValue(x, Take(place.shape, p));
            }
            i++;
        }

        object Take(Shape shape, Part p)
        {
            var spot = (Spot)(p.spot ??= new Spot());
            var from = i;
            old = p.text;
            p.made = Value(shape, p.made, spot, 0);
            var length = i - from;
            if (p.text.Length < length) p.text = new char[length + length / 4];
            s.CopyTo(from, p.text, 0, length);
            return p.made;
        }

        // ---- Values ----

        /// Reads what stands at `i`. `had` is what was there before and is used again if it can be; `was` is how it was written, at `at`
        /// in the old text, or null for something that comes only once.
        object Value(Shape shape, object had, Spot was, int at)
        {
            if (s[i] == 'n')
            {
                i += 4;
                if (was != null) was.parts = null;
                // Only Infinity is written like that ("never": `cues` of a pursuit).
                if (shape.kind == Kind.Number && shape.always) return double.PositiveInfinity;
                return shape.kind == Kind.Truth && shape.always ? No : null;
            }
            switch (shape.kind)
            {
                case Kind.Number when s[i] == '-' || s[i] <= '9' && s[i] >= '0': return Figure();
                case Kind.Truth when s[i] == 't' || s[i] == 'f': return Truth();
                case Kind.Text when s[i] == '"': return Quoted();
                case Kind.Thing when s[i] == '{':
                    had ??= Activator.CreateInstance(shape.type);
                    Thing(shape, had, was, at, false);
                    return had;
                case Kind.OneOf when s[i] == '{': return OneOf(shape, had, was, at);
                case Kind.List when s[i] == '[': return List(shape, (IList)had, was, at);
                case Kind.Table when s[i] == '{': return Table(shape, (ITable)had, was, at);
                case Kind.NumberList when s[i] == '[':
                    Row();
                    var list = had as List<double> ?? new List<double>(row.Count);
                    list.Clear();
                    list.AddRange(row);
                    return list;
                case Kind.Numbers when s[i] == '[':
                    Row();
                    if (!(had is double[] all) || all.Length != row.Count) all = new double[row.Count];
                    row.CopyTo(all);
                    return all;
                case Kind.Bytes when s[i] == '[':
                    Row();
                    if (!(had is byte[] bytes) || bytes.Length != row.Count) bytes = new byte[row.Count];
                    for (var k = 0; k < bytes.Length; k++) bytes[k] = (byte)row[k];
                    return bytes;
            }
            if (was != null) was.parts = null;
            return Rare(shape.type);
        }

        object Rare(Type t)
        {
            var from = i;
            Skip();
            return Json.To(t, Json.Read(s.Substring(from, i - from)));
        }

        /// Is this value written as it was? Then it is passed over.
        bool Same(Spot spot, int at, int start)
        {
            var (n, from) = (spot.length, at + spot.from);
            if (n == 0 || i + n >= s.Length || from + n > old.Length) return false;
            if (old[from] != s[i] || !new ReadOnlySpan<char>(old, from, n).SequenceEqual(s.AsSpan(i, n))) return false;
            // (12 is not the 12 of 123.)
            if (s[i + n] != ',' && s[i + n] != '}' && s[i + n] != ']') return false;
            spot.from = i - start;
            i += n;
            return true;
        }

        /// The value of `spot`, and whether something else has to be written into what it is part of.
        bool Read(Shape shape, Spot spot, int at, int start)
        {
            if (Same(spot, at, start)) return false;
            var from = i;
            var now = Value(shape, spot.made, spot, at + spot.from);
            var other = spot.length == 0 || shape.kind <= Kind.Text || !ReferenceEquals(now, spot.made);
            (spot.from, spot.length) = (from - start, i - from);
            spot.made = now;
            return other;
        }

        /// False if `strict` and it has other fields than before: then it may be of another kind.
        bool Thing(Shape shape, object x, Spot was, int at, bool strict)
        {
            var start = i++;
            var parts = was == null ? null : was.parts ??= new List<Spot>();
            for (var k = 0; ; k++)
            {
                if (s[i] == ',') i++;
                if (s[i] == '}')
                {
                    i++;
                    if (parts == null || k == parts.Count) return true;
                    if (strict) return false;
                    for (var j = k; j < parts.Count; j++) if (parts[j].place != null) Empty(x, parts[j].place);
                    parts.RemoveRange(k, parts.Count - k);
                    return true;
                }
                if (parts == null)
                {
                    var place = shape.At(Name());
                    if (place == null) Skip();
                    else place.field.SetValue(x, Value(place.shape, null, null, 0));
                    continue;
                }
                if (!Expected(parts, k))
                {
                    if (strict) return false;
                    var name = Name();
                    if (!Bring(parts, k, name)) parts.Insert(k, new Spot { key = name, place = shape.At(name) });
                }
                var spot = parts[k];
                if (spot.place == null) { Skip(); continue; }
                if (strict && s[i] == 'n' != (old[at + spot.from] == 'n')) return false;
                if (Read(spot.place.shape, spot, at, start)) Write(x, spot);
            }
        }

        static void Empty(object x, Place p) => p.field.SetValue(x, p.shape.always && p.field.FieldType.IsValueType ? Activator.CreateInstance(p.field.FieldType) : null);

        static void Write(object x, Spot spot)
        {
            // Where everything is and goes, by far the most of what changes: the short way.
            if (x is XZ to && spot.made is double d && spot.key.Length == 1)
                switch (spot.key[0])
                {
                    case 'x': to.x = d; return;
                    case 'z': to.z = d; return;
                    case 'y' when to is Vec3 up: up.y = d; return;
                }
            spot.place.field.SetValue(x, spot.made);
        }

        /// Does the name that comes next stand at `k`, as last time? Then `i` is behind it.
        bool Expected(List<Spot> parts, int k)
        {
            if (k >= parts.Count) return false;
            var key = parts[k].key;
            var n = key.Length;
            if (i + n + 2 >= s.Length || s[i + n + 1] != '"' || s[i + n + 2] != ':' || string.CompareOrdinal(s, i + 1, key, 0, n) != 0) return false;
            i += n + 3;
            return true;
        }

        /// Moves the one with this name up to `k`. Those it passes are gone, or come later.
        static bool Bring(List<Spot> parts, int k, string key)
        {
            for (var j = k; j < parts.Count; j++)
            {
                if (parts[j].key != key) continue;
                var spot = parts[j];
                parts.RemoveAt(j);
                parts.Insert(k, spot);
                return true;
            }
            return false;
        }

        object OneOf(Shape shape, object had, Spot was, int at)
        {
            var from = i;
            if (was == null) return Rare(shape.type);
            if (had != null && was.parts != null && Thing(Shape.Of(had.GetType()), had, was, at, true)) return had;
            i = from;
            var x = Rare(shape.type);
            if (x == null) return null;
            // Once more over the same letters, to know where everything stands. What it made is filled again and not replaced.
            i = from;
            was.parts = null;
            Learn(x, was);
            return x;
        }

        /// Fills something new, which has nothing in common with the old text.
        void Learn(object x, Spot was)
        {
            var text = old;
            old = Array.Empty<char>();
            Thing(Shape.Of(x.GetType()), x, was, 0, false);
            old = text;
        }

        object List(Shape shape, IList had, Spot was, int at)
        {
            var list = had ?? (IList)Activator.CreateInstance(shape.type);
            var start = i++;
            var parts = was == null ? null : was.parts ??= new List<Spot>();
            if (parts == null || parts.Count != list.Count) { list.Clear(); parts?.Clear(); }
            for (var k = 0; ; k++)
            {
                if (s[i] == ',') i++;
                if (s[i] == ']')
                {
                    i++;
                    if (parts != null) parts.RemoveRange(k, parts.Count - k);
                    while (list.Count > k) list.RemoveAt(list.Count - 1);
                    return list;
                }
                if (parts == null) { list.Add(Value(shape.of, null, null, 0)); continue; }
                if (k < parts.Count && Same(parts[k], at, start)) continue;
                var id = shape.of.ids && s[i] == '{' ? IdHere() : null;
                if (k == parts.Count || parts[k].key != id)
                {
                    var j = id == null ? -1 : parts.FindIndex(k, p => p.key == id);
                    if (j >= 0)
                    {
                        var (spot, x) = (parts[j], list[j]);
                        parts.RemoveAt(j); list.RemoveAt(j);
                        parts.Insert(k, spot); list.Insert(k, x);
                    }
                    else { parts.Insert(k, new Spot { key = id }); list.Insert(k, shape.of.type.IsValueType ? Activator.CreateInstance(shape.of.type) : null); }
                }
                if (Read(shape.of, parts[k], at, start)) list[k] = parts[k].made;
            }
        }

        /// The `id` of the object that starts here.
        string IdHere()
        {
            var from = i++;
            string id = null;
            while (id == null && Next(out var name))
                if (name == "id" && s[i] == '"') id = Quoted();
                else Skip();
            i = from;
            return id;
        }

        object Table(Shape shape, ITable had, Spot was, int at)
        {
            var table = had ?? (ITable)Activator.CreateInstance(shape.type);
            var start = i++;
            var parts = was == null ? null : was.parts ??= new List<Spot>();
            // The order counts too: with one gone or moved it is filled anew, with what was in it.
            var moved = false;
            for (var k = 0; ; k++)
            {
                if (s[i] == ',') i++;
                if (s[i] == '}')
                {
                    i++;
                    if (parts == null || k == parts.Count && !moved) return table;
                    parts.RemoveRange(k, parts.Count - k);
                    shape.clear.Invoke(table, null);
                    foreach (var p in parts) table.Write(p.key, p.made);
                    return table;
                }
                if (parts == null) { var name = Name(); table.Write(name, Value(shape.of, null, null, 0)); continue; }
                if (!Expected(parts, k))
                {
                    var name = Name();
                    moved |= k < parts.Count;
                    if (!Bring(parts, k, name)) parts.Insert(k, new Spot { key = name });
                }
                if (Read(shape.of, parts[k], at, start)) table.Write(parts[k].key, parts[k].made);
            }
        }

        // ---- Letters ----

        void Must(char c)
        {
            if (s[i] != c) throw new FormatException($"{c} was wanted at letter {i} of the world's text, not {s[i]}");
            i++;
        }

        string Name()
        {
            var name = Quoted();
            Must(':');
            return name;
        }

        object Truth()
        {
            var yes = s[i] == 't';
            i += yes ? 4 : 5;
            return yes ? Yes : No;
        }

        string Quoted()
        {
            var from = i;
            Must('"');
            while (s[i] != '"' && s[i] != '\\') i++;
            if (s[i] == '"') return s.Substring(from + 1, i++ - from - 1);
            i = from;
            Skip();
            return (string)Json.Read(s.Substring(from, i - from));
        }

        void Row()
        {
            row.Clear();
            while (More())
                if (s[i] == 'n') { i += 4; row.Add(double.NaN); }
                else row.Add(Figure());
        }

        static readonly double[] Tens = { 1, 1e1, 1e2, 1e3, 1e4, 1e5, 1e6, 1e7, 1e8, 1e9, 1e10, 1e11, 1e12, 1e13, 1e14, 1e15, 1e16, 1e17, 1e18, 1e19, 1e20, 1e21, 1e22 };
        double Figure()
        {
            var from = i;
            var minus = s[i] == '-';
            if (minus) i++;
            var (all, digits, after, plain) = (0L, 0, 0, true);
            for (; ; i++)
            {
                var c = s[i];
                if (c >= '0' && c <= '9') { if (digits < 18) all = all * 10 + (c - '0'); if (all > 0) digits++; if (after > 0) after++; }
                else if (c == '.') after = 1;
                else if (c == 'e' || c == 'E' || c == '+' || c == '-') plain = false;
                else break;
            }
            // Up to 2^53 and with few enough decimals one division gives the very number; the rest goes the long way.
            if (plain && digits <= 18 && all <= 1L << 53 && after <= 23) { var x = after > 1 ? all / Tens[after - 1] : all; return minus ? -x : x; }
            return double.Parse(s.AsSpan(from, i - from), NumberStyles.Float, CultureInfo.InvariantCulture);
        }

        /// Past one value, whatever it is.
        void Skip()
        {
            var deep = 0;
            do
            {
                var c = s[i];
                if (c == '"') { for (i++; s[i] != '"'; i++) if (s[i] == '\\') i++; i++; }
                else if (c == '{' || c == '[') { deep++; i++; }
                else if (c == '}' || c == ']') { deep--; i++; }
                else if (c == ',' || c == ':') i++;
                else while (s[i] != ',' && s[i] != '}' && s[i] != ']') i++;
            }
            while (deep > 0);
        }
    }
}
