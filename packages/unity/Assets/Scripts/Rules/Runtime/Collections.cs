using System;
using System.Collections;
using System.Collections.Generic;
using System.Runtime.CompilerServices;

namespace PaidLeave.Sim
{
    /// <summary>
    /// A dictionary that keeps the order things were put in, and that can be changed while it is being walked:
    /// what is added is still walked, what is removed is skipped. The rules lean on both.
    /// </summary>
    public class Ordered<K, V>
    {
        struct Row
        {
            public K key;
            public V value;
            public bool live;
        }

        readonly Dictionary<K, int> at;
        Row[] rows = new Row[4];
        int used;
        int walkers;
        /// <summary>Where the row of "nothing" is: a set can hold that too, a Dictionary can't.</summary>
        int nothing = -1;

        protected Ordered(IEqualityComparer<K> same = null) => at = new Dictionary<K, int>(same);

        public int Count => at.Count + (nothing >= 0 ? 1 : 0);

        bool Where(K key, out int i)
        {
            if (key != null) return at.TryGetValue(key, out i);
            i = nothing;
            return i >= 0;
        }

        protected bool TryFind(K key, out V value)
        {
            if (Where(key, out var i))
            {
                value = rows[i].value;
                return true;
            }
            value = default;
            return false;
        }

        public bool Has(K key) => Where(key, out _);

        protected void Store(K key, V value)
        {
            if (Where(key, out var i))
            {
                rows[i].value = value;
                return;
            }
            if (used == rows.Length)
            {
                if (walkers == 0 && at.Count < used / 2) Tidy();
                else Array.Resize(ref rows, used * 2);
            }
            if (key == null) nothing = used;
            else at.Add(key, used);
            rows[used++] = new Row { key = key, value = value, live = true };
        }

        /// <summary>Makes room for so many at once.</summary>
        protected void Room(int many)
        {
            if (many > rows.Length) Array.Resize(ref rows, many);
            at.EnsureCapacity(many);
        }

        protected bool Drop(K key)
        {
            if (!Where(key, out var i)) return false;
            if (key == null) nothing = -1;
            else at.Remove(key);
            rows[i] = default;
            return true;
        }

        public void Clear()
        {
            at.Clear();
            nothing = -1;
            Array.Clear(rows, 0, used);
            if (walkers == 0) used = 0;
        }

        void Tidy()
        {
            var to = 0;
            for (var i = 0; i < used; i++)
            {
                if (!rows[i].live) continue;
                if (to != i) rows[to] = rows[i];
                if (rows[to].key == null) nothing = to;
                else at[rows[to].key] = to;
                to++;
            }
            Array.Clear(rows, to, used - to);
            used = to;
        }

        public struct Walk : IEnumerator<(K, V)>
        {
            Ordered<K, V> of;
            int i;

            internal Walk(Ordered<K, V> of)
            {
                this.of = of;
                i = -1;
                of.walkers++;
            }

            public (K, V) Current => (of.rows[i].key, of.rows[i].value);
            object IEnumerator.Current => Current;

            public bool MoveNext()
            {
                while (++i < of.used) if (of.rows[i].live) return true;
                return false;
            }

            public void Reset() => i = -1;

            public void Dispose()
            {
                if (of == null) return;
                of.walkers--;
                of = null;
            }
        }

        protected Walk Rows() => new Walk(this);
    }

    sealed class Exactly : IEqualityComparer<double>
    {
        // Two zeros and two not-a-numbers are the same key.
        public bool Equals(double a, double b) => a == b || (double.IsNaN(a) && double.IsNaN(b));
        public int GetHashCode(double a) => a == 0 ? 0 : a.GetHashCode();
        internal static IEqualityComparer<K> For<K>() =>
            typeof(K) == typeof(double) ? (IEqualityComparer<K>)(object)new Exactly()
            : typeof(K) == typeof(string) ? (IEqualityComparer<K>)(object)StringComparer.Ordinal
            : null;
    }

    /// <summary>Things looked up by a key, in the order they were added. A missing one is null.</summary>
    public sealed class JsMap<K, V> : Ordered<K, V>, IEnumerable<(K, V)>
    {
        public JsMap() : base(Exactly.For<K>()) { }

        public JsMap(IEnumerable<(K, V)> from) : this()
        {
            if (from != null) foreach (var (k, v) in from) Store(k, v);
        }

        public V Get(K key) => TryFind(key, out var v) ? v : default;

        public JsMap<K, V> Set(K key, V value)
        {
            Store(key, value);
            return this;
        }

        public bool Delete(K key) => Drop(key);
        public Walk GetEnumerator() => Rows();
        IEnumerator<(K, V)> IEnumerable<(K, V)>.GetEnumerator() => Rows();
        IEnumerator IEnumerable.GetEnumerator() => Rows();

        public IEnumerable<K> Keys()
        {
            foreach (var (k, _) in this) yield return k;
        }

        public IEnumerable<V> Values()
        {
            foreach (var (_, v) in this) yield return v;
        }

        public void ForAll(Action<V, K> act)
        {
            foreach (var (k, v) in this) act(v, k);
        }

        public void ForAll(Action<V> act)
        {
            foreach (var (_, v) in this) act(v);
        }
    }

    /// <summary>A set that keeps the order things were added in.</summary>
    public sealed class JsSet<T> : Ordered<T, bool>, IEnumerable<T>
    {
        public JsSet() : base(Exactly.For<T>()) { }

        public JsSet(IEnumerable<T> from) : this()
        {
            if (from != null) foreach (var x in from) Store(x, true);
        }

        public JsSet<T> Add(T x)
        {
            Store(x, true);
            return this;
        }

        public bool Delete(T x) => Drop(x);

        public IEnumerator<T> GetEnumerator()
        {
            using (var rows = Rows()) while (rows.MoveNext()) yield return rows.Current.Item1;
        }

        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
        public IEnumerable<T> Items() => this;

        public void ForAll(Action<T> act)
        {
            foreach (var x in this) act(x);
        }
    }

    public interface ITable : IEnumerable
    {
        int Count { get; }
        object Read(string key);
        void Write(string key, object value);
        bool Has(string key);
        List<string> Keys();
        ITable Empty();
    }

    /// <summary>
    /// Values by name, in the order they were added (names that are whole numbers come first, smallest first).
    /// A missing one is null.
    /// </summary>
    public sealed class Table<V> : Ordered<string, V>, IEnumerable<(string, V)>, ITable
    {
        bool numbered;

        public Table() : base(StringComparer.Ordinal) { }

        public Table(IEnumerable<(string, V)> from) : this()
        {
            if (from != null) foreach (var (k, v) in from) this[k] = v;
        }

        public Table(Table<V> from) : this()
        {
            if (from == null) return;
            Room(from.Count);
            if (from.numbered) { Merge(from); return; }
            using (var rows = from.Rows()) while (rows.MoveNext()) Store(rows.Current.Item1, rows.Current.Item2);
        }

        public V this[string key]
        {
            get => TryFind(key, out var v) ? v : default;
            set
            {
                if (!numbered && IsPlace(key)) numbered = true;
                Store(key, value);
            }
        }

        public V this[double key]
        {
            get => this[Js.Str(key)];
            set => this[Js.Str(key)] = value;
        }

        static bool IsPlace(string k)
        {
            if (string.IsNullOrEmpty(k) || k.Length > 10 || (k[0] == '0' && k.Length > 1)) return false;
            foreach (var c in k) if (c < '0' || c > '9') return false;
            return true;
        }

        public bool Remove(string key) => Drop(key);
        public bool Remove(double key) => Drop(Js.Str(key));

        /// <summary>What there is now: adding to the table while walking this is fine, and changes nothing here.</summary>
        public List<(string, V)> Entries()
        {
            var all = new List<(string, V)>(Count);
            using (var rows = Rows()) while (rows.MoveNext()) all.Add(rows.Current);
            if (!numbered) return all;
            var first = all.FindAll(x => IsPlace(x.Item1));
            first.Sort((a, b) => long.Parse(a.Item1).CompareTo(long.Parse(b.Item1)));
            first.AddRange(all.FindAll(x => !IsPlace(x.Item1)));
            return first;
        }

        public IEnumerator<(string, V)> GetEnumerator() => Entries().GetEnumerator();
        IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
        public List<string> Keys() => Entries().ConvertAll(x => x.Item1);
        public List<V> Values() => Entries().ConvertAll(x => x.Item2);

        public Table<V> Merge(IEnumerable<(string, V)> from)
        {
            if (from != null) foreach (var (k, v) in from) this[k] = v;
            return this;
        }

        public Table<V> Without(params string[] keys)
        {
            var t = new Table<V>(this);
            foreach (var k in keys) t.Remove(k);
            return t;
        }

        public Table<W> With<W>(Func<V, W> to)
        {
            var t = new Table<W>();
            foreach (var (k, v) in this) t[k] = to(v);
            return t;
        }

        object ITable.Read(string key) => this[key];
        void ITable.Write(string key, object value) => this[key] = (V)value;
        ITable ITable.Empty() => new Table<V>();
    }

    /// <summary>Something remembered about an object for as long as the object is there.</summary>
    public sealed class WeakMap<K, V> where K : class
    {
        sealed class Box
        {
            public V value;
        }

        readonly ConditionalWeakTable<K, Box> all = new ConditionalWeakTable<K, Box>();

        public V Get(K key) => key != null && all.TryGetValue(key, out var b) ? b.value : default;
        public bool Has(K key) => key != null && all.TryGetValue(key, out _);

        public WeakMap<K, V> Set(K key, V value)
        {
            all.GetOrCreateValue(key).value = value;
            return this;
        }

        public bool Delete(K key) => all.Remove(key);
    }
}
