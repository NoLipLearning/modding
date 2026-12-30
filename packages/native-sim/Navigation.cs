namespace NativeSim;

public readonly record struct Bounds(double MinX, double MaxX, double MinZ, double MaxZ);

public sealed class Navigation
{
    readonly Bounds b;
    readonly int w, h;
    readonly bool[] free;
    readonly int[] area, came, seen, closed;
    readonly double[] cost;
    readonly PriorityQueue<int, (double, int)> heap = new();
    int stamp;
    const double Cell = .25, Clear = .3;

    public Navigation(Bounds bounds, Bounds[] solids)
    {
        b = bounds;
        w = (int)Math.Ceiling((b.MaxX - b.MinX) / Cell);
        h = (int)Math.Ceiling((b.MaxZ - b.MinZ) / Cell);
        int n = w * h;
        free = new bool[n]; area = new int[n]; came = new int[n]; seen = new int[n]; closed = new int[n]; cost = new double[n];
        for (int k = 0; k < n; k++)
        {
            var p = Centre(k);
            free[k] = p.X >= b.MinX + Clear && p.X <= b.MaxX - Clear && p.Z >= b.MinZ + Clear && p.Z <= b.MaxZ - Clear;
        }
        foreach (var s in solids)
        {
            int x0 = Math.Max(0, (int)Math.Floor((s.MinX - Clear - b.MinX) / Cell - .5));
            int x1 = Math.Min(w - 1, (int)Math.Ceiling((s.MaxX + Clear - b.MinX) / Cell - .5));
            int z0 = Math.Max(0, (int)Math.Floor((s.MinZ - Clear - b.MinZ) / Cell - .5));
            int z1 = Math.Min(h - 1, (int)Math.Ceiling((s.MaxZ + Clear - b.MinZ) / Cell - .5));
            for (int z = z0; z <= z1; z++) for (int x = x0; x <= x1; x++)
                {
                    int k = z * w + x;
                    var p = Centre(k);
                    if (p.X > s.MinX - Clear && p.X < s.MaxX + Clear && p.Z > s.MinZ - Clear && p.Z < s.MaxZ + Clear) free[k] = false;
                }
        }
        var stack = new Stack<int>();
        int id = 0;
        Span<int> neighbors = stackalloc int[8];
        for (int i = 0; i < n; i++)
        {
            if (!free[i] || area[i] != 0) continue;
            stack.Push(i); area[i] = ++id;
            while (stack.TryPop(out int k))
            {
                int count = Neighbors(k, neighbors);
                foreach (int next in neighbors[..count]) if (area[next] == 0) { area[next] = id; stack.Push(next); }
            }
        }
    }
    int Neighbors(int k, Span<int> output)
    {
        int count = 0, x = k % w, z = k / w;
        for (int j = Math.Max(0, z - 1); j <= Math.Min(h - 1, z + 1); j++)
            for (int i = Math.Max(0, x - 1); i <= Math.Min(w - 1, x + 1); i++)
            {
                int n = j * w + i;
                if (k != n && free[n] && free[z * w + i] && free[j * w + x]) output[count++] = n;
            }
        return count;
    }
    Vec3 Centre(int k) => new(b.MinX + (k % w + .5) * Cell, 0, b.MinZ + (k / w + .5) * Cell);
    int CellOf(Vec3 p) => Math.Clamp((int)Math.Floor((p.Z - b.MinZ) / Cell), 0, h - 1) * w + Math.Clamp((int)Math.Floor((p.X - b.MinX) / Cell), 0, w - 1);
    int Nearest(Vec3 p)
    {
        int k = CellOf(p);
        for (int r = 0; r < 12; r++) for (int j = -r; j <= r; j++) for (int i = -r; i <= r; i++)
                {
                    if (Math.Max(Math.Abs(i), Math.Abs(j)) != r) continue;
                    int x = k % w + i, z = k / w + j;
                    if (x >= 0 && x < w && z >= 0 && z < h && free[z * w + x]) return z * w + x;
                }
        return -1;
    }
    public Vec3 ClearSpot(Vec3 p)
    {
        if (free[CellOf(p)]) return p;
        int k = Nearest(p);
        return k < 0 ? p : Centre(k) with { Y = p.Y };
    }
    public bool Walkable(Vec3 a, Vec3 target)
    {
        int n = (int)Math.Ceiling(a.Distance2D(target) / (Cell / 2));
        for (int k = 0; k <= n; k++) if (!free[CellOf(a + (target - a) * (n == 0 ? 0 : (double)k / n))]) return false;
        return true;
    }
    public List<Vec3>? FindPath(Vec3 origin, Vec3 target)
    {
        int start = Nearest(origin), goal = Nearest(target);
        if (start < 0 || goal < 0 || area[start] != area[goal]) return null;
        stamp++;
        double Estimate(int k)
        {
            int x = Math.Abs(k % w - goal % w), z = Math.Abs(k / w - goal / w);
            return Math.Max(x, z) + (Math.Sqrt(2) - 1) * Math.Min(x, z);
        }
        heap.Clear();
        int order = 0;
        seen[start] = stamp; cost[start] = 0; came[start] = -1;
        heap.Enqueue(start, (Estimate(start), order++));
        Span<int> neighbors = stackalloc int[8];
        while (heap.TryDequeue(out int k, out _))
        {
            if (k == goal) break;
            if (closed[k] == stamp) continue;
            closed[k] = stamp;
            int count = Neighbors(k, neighbors);
            foreach (int n in neighbors[..count])
            {
                if (closed[n] == stamp) continue;
                double g = cost[k] + (k % w != n % w && k / w != n / w ? Math.Sqrt(2) : 1);
                if (seen[n] == stamp && g >= cost[n]) continue;
                seen[n] = stamp; cost[n] = g; came[n] = k;
                heap.Enqueue(n, (g + Estimate(n), order++));
            }
        }
        if (seen[goal] != stamp) return null;
        var points = new List<Vec3> { free[CellOf(target)] ? target with { Y = 0 } : Centre(goal) };
        for (int k = came[goal]; k != -1 && k != start; k = came[k]) points.Add(Centre(k));
        points.Reverse();
        var result = new List<Vec3>();
        for (int i = 0; i < points.Count;)
        {
            int good = i, bad = points.Count;
            for (int step = 1; good + step < points.Count; step *= 2)
            {
                if (!Walkable(origin, points[good + step])) { bad = good + step; break; }
                good += step;
            }
            while (bad - good > 1)
            {
                int mid = (good + bad) >> 1;
                if (Walkable(origin, points[mid])) good = mid; else bad = mid;
            }
            origin = points[good]; result.Add(origin); i = good + 1;
        }
        return result;
    }
}
