namespace NativeSim;

public record Box(Vec3 Center, Vec3 Half);
public sealed class ColliderGrid
{
    const double Pad = .01, Cell = 6;
    readonly List<int> big = [];
    readonly Dictionary<(int, int), List<int>> cells = new();
    readonly double x0 = double.PositiveInfinity, z0 = double.PositiveInfinity;
    readonly int nx, nz;
    public readonly Box[] Boxes;
    static int Index(double x, double min) => (int)Math.Floor((x - min) / Cell);
    public ColliderGrid(Box[] boxes)
    {
        Boxes = boxes;
        var small = new List<int>();
        double xmax = double.NegativeInfinity, zmax = xmax;
        for (int i = 0; i < boxes.Length; i++)
        {
            var (c, h) = boxes[i];
            if ((Math.Ceiling(2 * h.X / Cell) + 1) * (Math.Ceiling(2 * h.Z / Cell) + 1) > 400) { big.Add(i); continue; }
            small.Add(i);
            x0 = Math.Min(x0, c.X - h.X - Pad); z0 = Math.Min(z0, c.Z - h.Z - Pad);
            xmax = Math.Max(xmax, c.X + h.X + Pad); zmax = Math.Max(zmax, c.Z + h.Z + Pad);
        }
        if (small.Count == 0) return;
        nx = Index(xmax, x0) + 1; nz = Index(zmax, z0) + 1;
        foreach (int i in small)
        {
            var (c, h) = boxes[i];
            for (int x = Index(c.X - h.X - Pad, x0); x <= Index(c.X + h.X + Pad, x0); x++)
                for (int z = Index(c.Z - h.Z - Pad, z0); z <= Index(c.Z + h.Z + Pad, z0); z++)
                {
                    if (!cells.TryGetValue((x, z), out var list)) cells[(x, z)] = list = [];
                    list.Add(i);
                }
        }
    }
    public bool Any(Vec3 o, Vec3 d, double max, Func<int, bool> stop)
    {
        foreach (int i in big) if (stop(i)) return true;
        if (nx == 0) return false;
        (double, double) Clip(double p, double v, double lo, double hi)
        {
            if (Math.Abs(v) < 1e-12) return p >= lo && p <= hi ? (0, max) : (1, 0);
            double a = (lo - p) / v, b = (hi - p) / v;
            return (Math.Max(0, Math.Min(a, b)), Math.Min(max, Math.Max(a, b)));
        }
        var (start, end) = Clip(o.X, d.X, x0 - Pad, x0 + nx * Cell + Pad);
        var (near, far) = Clip(o.Z, d.Z, z0 - Pad, z0 + nz * Cell + Pad);
        start = Math.Max(start, near); end = Math.Min(end, far);
        if (start > end) return false;
        int X(double x) => Math.Clamp(Index(x, x0), 0, nx - 1);
        int Z(double z) => Math.Clamp(Index(z, z0), 0, nz - 1);
        double xa = o.X + d.X * start, xb = o.X + d.X * end;
        for (int x = X(Math.Min(xa, xb) - Pad); x <= X(Math.Max(xa, xb) + Pad); x++)
        {
            double lo = x0 + x * Cell;
            var (a, b) = Clip(o.X, d.X, lo - Pad, lo + Cell + Pad);
            a = Math.Max(start, a); b = Math.Min(end, b);
            if (a > b) continue;
            double za = o.Z + d.Z * a, zb = o.Z + d.Z * b;
            for (int z = Z(Math.Min(za, zb) - Pad); z <= Z(Math.Max(za, zb) + Pad); z++)
                if (cells.TryGetValue((x, z), out var list)) foreach (int i in list) if (stop(i)) return true;
        }
        return false;
    }
    public int[] NearRay(Vec3 o, Vec3 d, double max)
    {
        var found = new SortedSet<int>();
        Any(o, d, max, i => { found.Add(i); return false; });
        return [.. found];
    }
    public void EachOver(Bounds b, Action<int> visit)
    {
        foreach (int i in big) visit(i);
        if (nx == 0) return;
        for (int x = Math.Max(0, Index(b.MinX - Pad, x0)); x <= Math.Min(nx - 1, Index(b.MaxX + Pad, x0)); x++)
            for (int z = Math.Max(0, Index(b.MinZ - Pad, z0)); z <= Math.Min(nz - 1, Index(b.MaxZ + Pad, z0)); z++)
                if (cells.TryGetValue((x, z), out var list)) foreach (int i in list) visit(i);
    }
    public static IEnumerable<Bounds> NearPoint(Bounds[] solids, double x, double z, double reach)
    {
        double i = Math.Floor(x / Cell), j = Math.Floor(z / Cell), pad = reach + Pad;
        return solids.Where(s => s.MaxX + pad >= i * Cell && s.MinX - pad <= (i + 1) * Cell && s.MaxZ + pad >= j * Cell && s.MinZ - pad <= (j + 1) * Cell);
    }
}
