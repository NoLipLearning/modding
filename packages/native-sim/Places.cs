using System.Text.RegularExpressions;
namespace NativeSim;
public record Building(Bounds Area, string Facing, double? Door, string? Sign);
public record Prop(string Kind, Vec3 Pos, double Turn, string Model, double Width);
public record Route(string Id, Vec3[] Points);

public sealed class Places(Navigation nav, Bounds[] solids)
{
    static (Vec3 Point, double Distance) Nearest(Vec3[] pts, Vec3 p)
    {
        Vec3 best = pts[0]; double dist = double.PositiveInfinity;
        for (int i = 0; i < pts.Length; i++)
        {
            var a = pts[i]; var d = pts[(i + 1) % pts.Length] - a;
            double len = d.X * d.X + d.Z * d.Z;
            double k = len == 0 ? 0 : Js.Clamp(((p.X - a.X) * d.X + (p.Z - a.Z) * d.Z) / len, 0, 1);
            var at = a + d * k; double distance = p.Distance2D(at);
            if (distance < dist) { best = at; dist = distance; }
        }
        return (best, dist);
    }
    bool Blocked(Vec3 p) => solids.Any(s => p.X > s.MinX - .25 && p.X < s.MaxX + .25 && p.Z > s.MinZ - .25 && p.Z < s.MaxZ + .25);
    public bool Clear(Vec3 a, Vec3 b, double stop = 0)
    {
        double len = a.Distance2D(b), steps = Math.Ceiling(Math.Max(0, len - stop) / .4);
        for (int i = 0; i <= steps; i++)
        {
            double k = len == 0 ? 0 : Math.Min(len - stop, i * .4) / len;
            if (Blocked(a + (b - a) * k)) return false;
        }
        return true;
    }
    Route Detour(Route route)
    {
        var pts = route.Points; var result = new List<Vec3>();
        for (int i = 0; i < pts.Length; i++)
        {
            var a = pts[i]; var b = pts[(i + 1) % pts.Length]; result.Add(a);
            double x0 = Math.Min(a.X, b.X) - .01, x1 = Math.Max(a.X, b.X) + .01, z0 = Math.Min(a.Z, b.Z) - .01, z1 = Math.Max(a.Z, b.Z) + .01;
            var near = solids.Where(s => x1 > s.MinX && x0 < s.MaxX && z1 > s.MinZ && z0 < s.MaxZ).ToArray();
            int n = (int)Math.Ceiling(a.Distance2D(b) / .1);
            for (int k = 0; k <= n && near.Length > 0; k++)
            {
                double x = a.X + (b.X - a.X) * k / Math.Max(n, 1), z = a.Z + (b.Z - a.Z) * k / Math.Max(n, 1);
                if (!near.Any(s => x > s.MinX && x < s.MaxX && z > s.MinZ && z < s.MaxZ)) continue;
                var path = nav.FindPath(a, b);
                if (path != null) result.AddRange(path.SkipLast(1)); break;
            }
        }
        return route with { Points = result.ToArray() };
    }
    public Dictionary<string, Place[]> Build(Building[] buildings, Prop[] props, Route[] routes)
    {
        var all = new List<Place>();
        void Add(Vec3 spot, Vec3 look, string[] needs, string[] acts, double[] dwell, bool through = false, Vec3? wall = null, Vec3? facing = null)
        => all.Add(new(all.Count, needs, spot, default, look, acts, dwell, through, wall, facing));
        foreach (var b in buildings)
        {
            if (b.Door is not double d) continue;
            var a = b.Area;
            Vec3 look = b.Facing switch { "n" => new(d, 0, a.MaxZ), "s" => new(d, 0, a.MinZ), "e" => new(a.MaxX, 0, d), _ => new(a.MinX, 0, d) };
            Vec3 dir = b.Facing switch { "n" => new(0, 0, 1), "s" => new(0, 0, -1), "e" => new(1, 0, 0), _ => new(-1, 0, 0) };
            var spot = look + dir;
            bool food = Regex.IsMatch(b.Sign ?? "", "DONUT|BURGER|PIZZA|DINER|CAFE|COFFEE|TACO|DELI|FOOD|GRILL|BAKERY|WINGS|NOODLE", RegexOptions.IgnoreCase | RegexOptions.CultureInvariant);
            var (lo, hi) = dir.X != 0 ? (a.MinZ, a.MaxZ) : (a.MinX, a.MaxX);
            Vec3? wall = null;
            foreach (double s in new[] { 1.7, -1.7 })
            {
                if (d + s <= lo + .5 || d + s >= hi - .5) continue;
                var at = look + dir * .34 + (dir.X != 0 ? new Vec3(0, 0, s) : new Vec3(s, 0, 0));
                if (Clear(spot, at)) { wall = at; break; }
            }
            Add(spot, look, food ? ["hunger", "errand"] : ["errand"], food ? ["browse", "wait"] : ["browse", "browse", "smoke"], food ? [8, 16] : [6, 14], false, wall, wall + dir * 6);
        }
        var walks = routes.Select(Detour).ToArray();
        var points = walks.SelectMany(w => w.Points).ToArray();
        foreach (var p in props)
        {
            var at = p.Pos with { Y = 0 }; double sin = V8.sin(p.Turn), cos = V8.cos(p.Turn);
            Vec3 By(double x) => new(at.X + x * cos - sin, 0, at.Z - x * sin - cos);
            Vec3 On(double d) => new(at.X + sin * d, 0, at.Z + cos * d);
            if (p.Kind == "house" && points.Length > 0) Add(By(p.Width / 2 + 1.95), By(p.Width / 2), ["home"], ["wait", "phone", "smoke"], [5, 10]);
            if (p.Kind != "prop") continue;
            var near = points.Length > 0 ? Nearest(points, at).Point : at;
            var delta = near - at; double distance = at.Distance2D(near);
            var stand = distance < .01 ? at : new Vec3(at.X + delta.X / distance * 1.1, 0, at.Z + delta.Z / distance * 1.1);
            switch (p.Model)
            {
                case "bench": Add(On(0), On(6), ["rest", "social"], ["sit"], [14, 35], true); break;
                case "picnic_table": Add(On(delta.X * sin + delta.Z * cos < 0 ? -.76 : .76), at, ["rest", "social"], ["sit"], [15, 35], true); break;
                case "bus_stop": Add(at, near, ["rest", "social"], ["phone", "phone", "smoke", "wait"], [10, 25], true); Add(On(-.33), On(6), ["rest"], ["sit"], [14, 30], true); break;
                case "atm": Add(stand, at, ["errand"], ["browse"], [5, 9]); break;
                case "vending": Add(stand, at, ["hunger", "errand"], ["browse"], [5, 9]); break;
                case "payphone": Add(stand, at, ["errand", "social"], ["phone"], [8, 18]); break;
                case "news_box": Add(stand, at, ["errand"], ["browse"], [5, 10]); break;
            }
        }
        var byWalk = new Dictionary<string, Place[]>();
        foreach (var route in walks)
        {
            var options = new List<Place>();
            foreach (var p in all)
            {
                var (anchor, d) = Nearest(route.Points, p.Spot);
                if (d > 13 || !p.Through && Blocked(p.Spot) || !Clear(anchor, p.Spot, p.Through ? 1 : 0)) continue;
                options.Add(p with { Anchor = anchor });
            }
            byWalk[route.Id] = options.ToArray();
        }
        return byWalk;
    }
}
