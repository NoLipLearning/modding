namespace NativeSim;

public static partial class V8
{
    public static double Hypot(double x, double y) => Norm(x, y, 0, false);
    public static double Hypot(double x, double y, double z) => Norm(x, y, z, true);
    static double Norm(double x, double y, double z, bool three)
    {
        x = Math.Abs(x); y = Math.Abs(y); z = Math.Abs(z);
        if (double.IsInfinity(x) || double.IsInfinity(y) || double.IsInfinity(z)) return double.PositiveInfinity;
        double m = Math.Max(x, Math.Max(y, z));
        if (m == 0) return 0;
        x /= m; y /= m; z /= m;
        double a = x * x, b = y * y, c = z * z;
        double sum = a + b;
        double compensation = sum - a - b;
        return Math.Sqrt(three ? sum + (c - compensation) : sum) * m;
    }
}

public sealed class Rng(uint seed)
{
    public uint State { get; set; } = seed;
    public double Next()
    {
        unchecked
        {
            State += 0x6d2b79f5;
            uint t = State;
            t = (t ^ (t >> 15)) * (t | 1);
            t ^= t + (t ^ (t >> 7)) * (t | 61);
            return (t ^ (t >> 14)) / 4294967296d;
        }
    }
    public double Range(double a, double b) => a + Next() * (b - a);
    public T Pick<T>(IReadOnlyList<T> items)
    {
        int index = (int)(Next() * items.Count);
        if (items.Count == 0) throw new InvalidOperationException("pick from empty list");
        return items[index];
    }
}

public sealed class Clock
{
    public const double Dt = 1d / 30;
    public int Tick { get; private set; }
    public double Time { get; private set; }
    public void Advance() { Time += Dt; Tick++; }
}

public readonly record struct Vec3(double X, double Y, double Z)
{
    public static Vec3 operator +(Vec3 a, Vec3 b) => new(a.X + b.X, a.Y + b.Y, a.Z + b.Z);
    public static Vec3 operator -(Vec3 a, Vec3 b) => new(a.X - b.X, a.Y - b.Y, a.Z - b.Z);
    public static Vec3 operator *(Vec3 a, double s) => new(a.X * s, a.Y * s, a.Z * s);
    public double Dot(Vec3 b) => X * b.X + Y * b.Y + Z * b.Z;
    public double Length => V8.Hypot(X, Y, Z);
    public double Distance2D(Vec3 b) => V8.Hypot(X - b.X, Z - b.Z);
    public Vec3 Normalize()
    {
        double l = Length;
        if (l == 0 || double.IsNaN(l)) l = 1;
        return new(X / l, Y / l, Z / l);
    }
}

public static class Js
{
    public static double Clamp(double x, double a, double b) => Math.Max(a, Math.Min(b, x));
    public static double Lerp(double a, double b, double t) => a + (b - a) * t;
    public static double Damp(double a, double b, double lambda, double dt) => Lerp(a, b, 1 - V8.exp(-lambda * dt));
    public static double WrapAngle(double r)
    {
        while (r > Math.PI) r -= Math.PI * 2;
        while (r < -Math.PI) r += Math.PI * 2;
        return r;
    }
    public static double Round(double x)
    {
        if (x == 0 || !double.IsFinite(x)) return x;
        if (x < 0 && x >= -0.5) return -0d;
        double floor = Math.Floor(x);
        return x - floor < 0.5 ? floor : floor + 1;
    }
    public static IEnumerable<string> Sort(IEnumerable<string> items) => items.Order(StringComparer.Ordinal);
    public static IEnumerable<T> Sort<T>(IEnumerable<T> items, Func<T, T, double> compare) =>
        items.Order(Comparer<T>.Create((a, b) => { double d = compare(a, b); return d < 0 ? -1 : d > 0 ? 1 : 0; }));
}

// Use scalar keys or identity-based reference types. Removal leaves a tombstone
// so live iterators see insertions, including a removed key added back at the end.
public sealed class JsMap<K, V> where K : notnull
{
    readonly Dictionary<K, int> indices = new();
    readonly List<(K Key, V Value)?> entries = new();
    public int Count => indices.Count;
    public void Set(K key, V value)
    {
        if (indices.TryGetValue(key, out var i)) entries[i] = (key, value);
        else { indices.Add(key, entries.Count); entries.Add((key, value)); }
    }
    public bool Has(K key) => indices.ContainsKey(key);
    public V Get(K key) => entries[indices[key]]!.Value.Value;
    public bool Delete(K key)
    {
        if (!indices.Remove(key, out var i)) return false;
        entries[i] = null;
        return true;
    }
    public IEnumerable<(K Key, V Value)> Items()
    {
        for (int i = 0; i < entries.Count; i++) if (entries[i] is { } item) yield return item;
    }
}

public sealed class JsSet<K> where K : notnull
{
    readonly JsMap<K, bool> map = new();
    public void Add(K key) => map.Set(key, true);
    public bool Has(K key) => map.Has(key);
    public bool Delete(K key) => map.Delete(key);
    public IEnumerable<K> Items() => map.Items().Select(p => p.Key);
}
