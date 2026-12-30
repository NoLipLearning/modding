namespace NativeSim;

public record Panel(Vec3 A, Vec3 B);
public record Capsule(Vec3 A, Vec3 B, double R, string Zone, bool Rim = false);
public record Glass(int[] Mine, double? Metal);
public record Hill(double X, double Z, double Rx, double Rz, double H);
public record Camera(Vec3 Pos, double Yaw, double Pitch, bool Alive = true, bool Lying = false, double Lean = 0, bool Seated = false, double Perch = 0, bool Crouch = false);

// Each frame supplies geometry, active door segments, skeletal transforms and unported car/terrain queries.
public sealed class Sight(ColliderGrid grid, Panel[] doors)
{
    public Func<Vec3, Vec3, double, Glass?>? ThroughGlass;
    public Func<Vec3, double>? TerrainHeight;
    public Func<Vec3, double>? Drop;
    public Hill[] Hills = [];
    static double Axis(Vec3 p, int i) => i == 0 ? p.X : i == 1 ? p.Y : p.Z;
    public static (double T, Vec3 N)? RayBox(Vec3 o, Vec3 d, Box box)
    {
        double near = double.NegativeInfinity, far = double.PositiveInfinity;
        Vec3 normal = default;
        for (int i = 0; i < 3; i++)
        {
            double p = Axis(o, i), v = Axis(d, i), c = Axis(box.Center, i), h = Axis(box.Half, i);
            if (Math.Abs(v) < 1e-12) { if (p < c - h || p > c + h) return null; continue; }
            double a = (c - h - p) / v, b = (c + h - p) / v, sign = -1;
            if (a > b) { (a, b) = (b, a); sign = 1; }
            if (a > near) { near = a; normal = i == 0 ? new(sign, 0, 0) : i == 1 ? new(0, sign, 0) : new(0, 0, sign); }
            far = Math.Min(far, b);
            if (near > far) return null;
        }
        return near >= 0 ? (near, normal) : null;
    }
    static double PanelDistance(Vec3 o, Vec3 d, Panel panel)
    {
        var (a, b) = panel;
        var edge = b - a;
        double length = a.Distance2D(b);
        if (length < 1e-9) return -1;
        double nx = -edge.Z / length, nz = edge.X / length, den = d.X * nx + d.Z * nz;
        if (Math.Abs(den) < 1e-9) return -1;
        double t = ((a.X - o.X) * nx + (a.Z - o.Z) * nz) / den;
        var p = o + d * t;
        if (t < 0 || p.Y < 0 || p.Y > 2.05) return -1;
        double k = ((p.X - a.X) * edge.X + (p.Z - a.Z) * edge.Z) / (edge.X * edge.X + edge.Z * edge.Z);
        return k < 0 || k > 1 ? -1 : t;
    }
    public static double RayCapsule(Vec3 o, Vec3 d, Capsule v)
    {
        var ba = v.B - v.A; var oa = o - v.A;
        double baba = ba.Dot(ba), bard = ba.Dot(d), baoa = ba.Dot(oa);
        double a = baba - bard * bard, b = baba * d.Dot(oa) - baoa * bard, c = baba * oa.Dot(oa) - baoa * baoa - v.R * v.R * baba;
        double h = b * b - a * c;
        if (h >= 0 && a > 1e-9)
        {
            double t = (-b - Math.Sqrt(h)) / a, y = baoa + t * bard;
            if (y > 0 && y < baba && t >= 0) return t;
        }
        for (int i = 0; i < 2; i++)
        {
            var oc = o - (i == 0 ? v.A : v.B);
            double bb = d.Dot(oc), hh = bb * bb - (oc.Dot(oc) - v.R * v.R);
            if (hh >= 0 && -bb - Math.Sqrt(hh) >= 0) return -bb - Math.Sqrt(hh);
        }
        return -1;
    }
    public bool WallBetween(Vec3 o, Vec3 to)
    {
        double len = (to - o).Length;
        var d = (to - o).Normalize();
        return len >= 1e-6 && grid.Any(o, d, len, i => RayBox(o, d, grid.Boxes[i]) is { } hit && hit.T < len - .05);
    }
    public bool Line(Vec3 o, Vec3 to, bool glass = false)
    {
        if ((HasTerrain || Hills.Length > 0) && TerrainHeight == null) throw new InvalidOperationException("Missing recorded height query");
        double len = (to - o).Length, limit = len - .05, best = double.PositiveInfinity;
        if (len < 1e-6) return true;
        var d = (to - o).Normalize();
        var cars = glass ? ThroughGlass?.Invoke(o, d, len) : null;
        if (cars?.Metal < limit) return false;
        if (grid.Any(o, d, len, i =>
        {
            if (cars?.Mine.Contains(i) == true) return false;
            var t = RayBox(o, d, grid.Boxes[i])?.T;
            if (t <= len && t < best) best = t.Value;
            return best < limit;
        })) return false;
        foreach (var door in doors)
        {
            double t = PanelDistance(o, d, door);
            if (t >= 0 && t <= len && t < best) best = t;
            if (best < limit) return false;
        }
        double March(double start, double end)
        {
            double Over(double t) { var p = o + d * t; return p.Y - TerrainHeight!(p); }
            if (Over(start) < 0) return -1;
            for (double lo = start; lo < end; lo += .25)
            {
                double a = lo, b = Math.Min(end, lo + .25);
                if (Over(b) >= 0) continue;
                for (int i = 0; i < 12; i++) { double mid = (a + b) / 2; if (Over(mid) >= 0) a = mid; else b = mid; }
                return a;
            }
            return -1;
        }
        if (TerrainHeight != null && HasTerrain)
        {
            double t = March(0, Math.Min(len, best)); if (t >= 0) best = t;
        }
        else if (d.Y < -1e-9)
        {
            double t = -o.Y / d.Y, drop = Drop?.Invoke(o + d * t) ?? 0;
            if (drop != 0) t = (drop - o.Y) / d.Y;
            if (t >= 0 && t <= len && t < best) best = t;
        }
        if (best < limit) return false;
        if (Hills.Length == 0) return true;
        double top = Hills.Sum(k => k.H), max = Math.Min(len, best);
        if (Math.Min(o.Y, o.Y + d.Y * max) > top + 1e-6) return true;
        foreach (var k in Hills)
        {
            double a = 0, b = max;
            for (int j = 0; j < 3 && a < b; j++)
            {
                int i = j == 0 ? 0 : 3 - j;
                double p = Axis(o, i), v = Axis(d, i), lo = i == 0 ? k.X - k.Rx : i == 2 ? k.Z - k.Rz : -.01, hi = i == 0 ? k.X + k.Rx : i == 2 ? k.Z + k.Rz : top;
                if (Math.Abs(v) < 1e-9) { if (p < lo || p > hi) b = -1; continue; }
                double u = (lo - p) / v, w = (hi - p) / v;
                a = Math.Max(a, Math.Min(u, w)); b = Math.Min(b, Math.Max(u, w));
            }
            if (a >= b) continue;
            double t = March(a, b); if (t >= 0) max = t;
        }
        return max >= limit;
    }
    public bool HasTerrain;
    public bool Clear(Vec3 o, Vec3 to) => Line(o, to) || Line(o, to, true);
    public bool SeesSuspect(Vec3 eye, Body body) => new[] { "head", "chest", "hand" }.Any(part => Clear(eye, body.Part(part)))
        || body.Volumes.Any(v => Clear(eye, (v.A + v.B) * .5));
    public bool CameraSees(Vec3 eye, Body body, string part)
    {
        foreach (var p in body.Spots(part))
        {
            var delta = p - eye;
            if (part == "hand" && delta.Length >= 1e-6 && body.Volumes.Any(v => !v.Rim && (v.Zone == "head" || v.Zone == "torso") &&
                RayCapsule(eye, delta.Normalize(), v) is double t && t >= 0 && t < delta.Length - .05)) continue;
            if (Clear(eye, p)) return true;
        }
        return false;
    }
    public bool BodycamSees(Camera o, Body body, string part)
    {
        if (!o.Alive || o.Lying) return false;
        double sy = V8.sin(o.Yaw), cy = V8.cos(o.Yaw), sp = V8.sin(o.Pitch), cp = V8.cos(o.Pitch), lean = o.Lean * .38;
        Vec3 eye = new(o.Pos.X + cy * lean - sy * .18, o.Pos.Y + (o.Seated ? 1.22 + o.Perch : o.Crouch ? .92 : 1.35), o.Pos.Z - sy * lean - cy * .18);
        var (x, y, z) = body.Part(part) - eye;
        double flat = -x * sy - z * cy, ahead = flat * cp + y * sp, tall = V8.tan(37 * Math.PI / 180) * .88, wide = tall * 16 / 9;
        return ahead >= .15 && ahead <= 30 && Math.Abs(x * cy - z * sy) <= ahead * wide && Math.Abs(y * cp - flat * sp) <= ahead * tall && CameraSees(eye, body, part);
    }
}

public record Body(Capsule[] Volumes, Func<Vec3, Vec3> HandPoint)
{
    public Vec3 Part(string part)
    {
        if (part == "hand") return HandPoint(new(0, -.08, .03));
        var v = Volumes.First(v => v.Zone == (part == "head" ? "head" : "torso"));
        return (v.A + v.B) * .5;
    }
    public IEnumerable<Vec3> Spots(string part)
    {
        var p = Part(part); yield return p;
        if (part == "head") foreach (double k in new[] { .2, -.2 })
            {
                yield return p with { X = p.X + k }; yield return p with { Y = p.Y + k }; yield return p with { Z = p.Z + k };
            }
        if (part == "hand")
        {
            yield return HandPoint(new(0, -.2, .04)); yield return HandPoint(new(0, -.1, .16)); yield return HandPoint(new(0, -.02, 0));
        }
    }
}
