using System;
using System.Collections;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>One reason why something read from a file is not what it should be.</summary>
    public sealed class Problem
    {
        public string path;
        public string message;
    }

    /// <summary>What was read, or why it doesn't fit.</summary>
    public sealed class Checked<T>
    {
        public bool success;
        public T data;
        public Unfit error;
    }

    /// <summary>
    /// What a file of `content/` must look like. Checks what was read, fills in what may be left out, and
    /// leaves out what nobody knows.
    /// </summary>
    public abstract class Schema
    {
        /// <summary>Something that may be left out.</summary>
        public virtual bool Optional => false;

        /// <summary>Gives the checked value; adds to `wrong` when it does not fit.</summary>
        public abstract object Check(object x, string path, List<Problem> wrong);

        protected static object No(List<Problem> wrong, string path, string message)
        {
            wrong.Add(new Problem { path = path, message = message });
            return null;
        }

        protected static string Kind(object x) =>
            x == null ? "undefined" : Js.IsList(x) ? "array" : x is double d && double.IsNaN(d) ? "NaN" : Js.TypeOf(x);

        protected static object Expected(List<Problem> wrong, string path, string what, object x) =>
            No(wrong, path, $"Invalid input: expected {what}, received {Kind(x)}");

        protected static string Under(string path, string name) => path.Length > 0 ? path + "." + name : name;
    }

    public static partial class Schemas
    {
        // ---- what a schema is made of

        sealed class Words : Schema
        {
            public double least = double.NaN, most = double.NaN;
            public Pattern like;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                if (!(x is string s)) return Expected(wrong, path, "string", x);
                if (s.Length < least) No(wrong, path, $"Too small: expected string to have >={Js.Str(least)} characters");
                if (s.Length > most) No(wrong, path, $"Too big: expected string to have <={Js.Str(most)} characters");
                if (like != null && !like.IsMatch(s)) No(wrong, path, $"Invalid string: must match pattern /{like}/");
                return s;
            }
        }

        sealed class Amount : Schema
        {
            public bool whole;
            public double from = double.NaN, to = double.NaN, over = double.NaN, under = double.NaN;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                if (!(x is double n) || !Js.IsFinite(n)) return Expected(wrong, path, "number", x);
                if (whole && Math.Floor(n) != n) No(wrong, path, "Invalid input: expected int, received number");
                if (n < from) No(wrong, path, $"Too small: expected number to be >={Js.Str(from)}");
                if (n <= over) No(wrong, path, $"Too small: expected number to be >{Js.Str(over)}");
                if (n > to) No(wrong, path, $"Too big: expected number to be <={Js.Str(to)}");
                if (n >= under) No(wrong, path, $"Too big: expected number to be <{Js.Str(under)}");
                return x;
            }
        }

        sealed class YesNo : Schema
        {
            public override object Check(object x, string path, List<Problem> wrong) =>
                x is bool ? x : Expected(wrong, path, "boolean", x);
        }

        sealed class Anything : Schema
        {
            public override bool Optional => true;
            public override object Check(object x, string path, List<Problem> wrong) => x;
        }

        sealed class Choice : Schema
        {
            public object[] can;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                foreach (var y in can) if (Js.Same(x, y)) return x;
                var names = new List<string>();
                foreach (var y in can) names.Add(y is string s ? "\"" + s + "\"" : Js.Str(y));
                return No(wrong, path, can.Length == 1
                    ? $"Invalid input: expected {names[0]}"
                    : $"Invalid option: expected one of {string.Join("|", names)}");
            }
        }

        sealed class Maybe : Schema
        {
            public Schema of;
            public object otherwise;
            public override bool Optional => true;

            public override object Check(object x, string path, List<Problem> wrong) =>
                x == null ? Js.DeepCopy(otherwise) : of.Check(x, path, wrong);
        }

        /// <summary>Something that may be `null` on purpose: "" here, because C# has only one kind of nothing.</summary>
        sealed class OrNothing : Schema
        {
            public Schema of;
            public override object Check(object x, string path, List<Problem> wrong) => x == null || x is "" ? "" : of.Check(x, path, wrong);
        }

        /// <summary>A schema that mentions itself.</summary>
        sealed class Again : Schema
        {
            public Func<Schema> of;
            public override object Check(object x, string path, List<Problem> wrong) => of().Check(x, path, wrong);
        }

        sealed class Cleaned : Schema
        {
            public Schema of;
            public Func<string, string> how;

            public override object Check(object x, string path, List<Problem> wrong) =>
                of.Check(x, path, wrong) is string s ? how(s) : null;
        }

        sealed class Row : Schema
        {
            public Schema of;
            public double least = double.NaN, most = double.NaN;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                if (!(x is IList l)) return Expected(wrong, path, "array", x);
                if (l.Count < least) No(wrong, path, $"Too small: expected array to have >={Js.Str(least)} items");
                if (l.Count > most) No(wrong, path, $"Too big: expected array to have <={Js.Str(most)} items");
                var all = new List<object>(l.Count);
                for (var i = 0; i < l.Count; i++) all.Add(of.Check(l[i], Under(path, i.ToString()), wrong));
                return all;
            }
        }

        sealed class Places : Schema
        {
            public Schema[] of;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                if (!(x is IList l)) return Expected(wrong, path, "tuple", x);
                if (l.Count > of.Length) No(wrong, path, $"Too big: expected array to have <={of.Length} items");
                var all = new List<object>();
                for (var i = 0; i < of.Length; i++)
                    all.Add(of[i].Check(i < l.Count ? l[i] : null, Under(path, i.ToString()), wrong));
                return all;
            }
        }

        sealed class Named : Schema
        {
            public (string name, Schema of)[] parts;
            public bool strict, loose;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                var from = AsTable(x);
                if (from == null) return Expected(wrong, path, "object", x);
                var to = new Table<object>();
                foreach (var (name, of) in parts)
                {
                    var y = from[name];
                    if (y == null && of is Maybe m)
                    {
                        if (m.of is OrNothing && from.Has(name)) to[name] = "";
                        if (m.otherwise == null) continue;
                    }
                    if ((y = of.Check(y, Under(path, name), wrong)) != null) to[name] = y;
                }
                if (!strict && !loose) return to;
                foreach (var k in from.Keys())
                {
                    if ((from[k] == null && !loose) || Array.Exists(parts, p => p.name == k)) continue;
                    if (loose) to[k] = from[k];
                    else No(wrong, path, $"Unrecognized key: \"{k}\"");
                }
                return to;
            }
        }

        sealed class Lookup : Schema
        {
            public Schema key, of;
            public bool all;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                var from = AsTable(x);
                if (from == null) return Expected(wrong, path, "record", x);
                var to = new Table<object>();
                if (all && key is Choice c)
                {
                    foreach (var k in c.can) to[(string)k] = of.Check(from[(string)k], Under(path, (string)k), wrong);
                    foreach (var k in from.Keys())
                        if (from[k] != null && Array.IndexOf(c.can, k) < 0) No(wrong, path, $"Unrecognized key: \"{k}\"");
                    return to;
                }
                foreach (var k in from.Keys())
                {
                    if (from[k] == null) continue;
                    var no = new List<Problem>();
                    key.Check(k, "", no);
                    if (no.Count > 0) No(wrong, Under(path, k), "Invalid key in record");
                    else to[k] = of.Check(from[k], Under(path, k), wrong);
                }
                return to;
            }
        }

        sealed class Either : Schema
        {
            public Schema[] of;
            public string by;

            public override bool Optional => Array.Exists(of, x => x.Optional);

            public override object Check(object x, string path, List<Problem> wrong)
            {
                if (by != null)
                {
                    var from = AsTable(x);
                    if (from == null) return Expected(wrong, path, "object", x);
                    foreach (var s in of)
                    {
                        var no = new List<Problem>();
                        Tag(s, by).Check(from[by], "", no);
                        if (no.Count == 0) return s.Check(x, path, wrong);
                    }
                    return No(wrong, Under(path, by), "Invalid input");
                }
                foreach (var s in of)
                {
                    var no = new List<Problem>();
                    var y = s.Check(x, path, no);
                    if (no.Count == 0) return y;
                }
                return No(wrong, path, "Invalid input");
            }

            static Schema Tag(Schema s, string name)
            {
                while (!(s is Named)) s = s is Must m ? m.of : s is Sound f ? f.of : s is Maybe y ? y.of : throw new Exception("no " + name);
                return Array.Find(((Named)s).parts, p => p.name == name).of;
            }
        }

        sealed class Both : Schema
        {
            public Schema a, b;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                object p = a.Check(x, path, wrong), q = b.Check(x, path, wrong);
                if (!(p is Table<object> to) || !(q is Table<object> more)) return p;
                foreach (var k in more.Keys()) if (to[k] == null) to[k] = more[k];
                return to;
            }
        }

        /// <summary>A check that can find more than one thing wrong.</summary>
        sealed class Sound : Schema
        {
            public Schema of;
            public Func<object, List<string>> faults;
            public override bool Optional => of.Optional;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                var before = wrong.Count;
                var y = of.Check(x, path, wrong);
                if (wrong.Count == before && y != null) foreach (var m in faults(y)) No(wrong, path, m);
                return y;
            }
        }

        sealed class Must : Schema
        {
            public Schema of;
            public Func<object, bool> ok;
            public string message;
            public override bool Optional => of.Optional;

            public override object Check(object x, string path, List<Problem> wrong)
            {
                var before = wrong.Count;
                var y = of.Check(x, path, wrong);
                if (wrong.Count == before && y != null && !ok(y)) No(wrong, path, message);
                return y;
            }
        }

        static Table<object> AsTable(object x) =>
            x is Table<object> t ? t : x is ICopy || x is ITable ? Js.ToTable<object>(x) : null;

        // ---- short names to write them with

        static Schema Text(double least = double.NaN, double most = double.NaN, string like = null) =>
            new Words { least = least, most = most, like = like == null ? null : Js.Re(like, "") };

        static Schema Number(double from = double.NaN, double to = double.NaN, double over = double.NaN, double under = double.NaN) =>
            new Amount { from = from, to = to, over = over, under = under };

        static Schema Whole(double from = double.NaN, double to = double.NaN, double over = double.NaN, double under = double.NaN) =>
            new Amount { whole = true, from = from, to = to, over = over, under = under };

        static Schema Bool() => new YesNo();
        static Schema Any() => new Anything();
        static Schema OneOf(params object[] can) => new Choice { can = Array.ConvertAll(can, x => x is int i ? (double)i : x) };
        static Schema Opt(Schema of) => new Maybe { of = of };

        /// <summary>What it is when it is left out, as JSON.</summary>
        static Schema Default(Schema of, string otherwise) => new Maybe { of = of, otherwise = Json.Read(otherwise) };

        static Schema List(Schema of, double least = double.NaN, double most = double.NaN) =>
            new Row { of = of, least = least, most = most };

        static Schema Tuple(params Schema[] of) => new Places { of = of };
        static Schema Object(params (string, Schema)[] parts) => new Named { parts = parts };
        static Schema Strict(params (string, Schema)[] parts) => new Named { parts = parts, strict = true };
        static Schema Loose(params (string, Schema)[] parts) => new Named { parts = parts, loose = true };
        static Schema Record(Schema key, Schema of) => new Lookup { key = key, of = of, all = true };
        static Schema Partial(Schema key, Schema of) => new Lookup { key = key, of = of };
        static Schema Union(params Schema[] of) => new Either { of = of };
        static Schema By(string by, params Schema[] of) => new Either { of = of, by = by };
        static Schema And(Schema a, Schema b) => new Both { a = a, b = b };

        static Schema OrNone(Schema of) => new OrNothing { of = of };
        static Schema Later(Func<Schema> of) => new Again { of = of };
        static Schema Clean(Schema of, Func<string, string> how) => new Cleaned { of = of, how = how };

        static Schema Faults<T>(Schema of, Func<T, List<string>> faults) =>
            new Sound { of = of, faults = x => faults(Json.To<T>(x)) };

        static Schema Check<T>(Schema of, Func<T, bool> ok, string message) =>
            new Must { of = of, ok = x => ok(Json.To<T>(x)), message = message };

        // ---- using them

        public static T Parse<T>(Schema schema, object x)
        {
            var r = SafeParse<T>(schema, x);
            if (r.success) return r.data;
            var lines = new List<string>();
            foreach (var p in r.error.issues) lines.Add($"{p.path}: {p.message}");
            throw new Exception(string.Join("\n", lines));
        }

        public static Checked<T> SafeParse<T>(Schema schema, object x)
        {
            var wrong = new List<Problem>();
            var y = schema.Check(x, "", wrong);
            if (wrong.Count == 0) return new Checked<T> { success = true, data = Json.To<T>(y) };
            var issues = wrong.ConvertAll(p => new UnfitIssues { path = p.path, message = p.message });
            return new Checked<T> { error = new Unfit { issues = issues } };
        }
    }
}
