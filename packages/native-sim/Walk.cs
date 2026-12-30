namespace NativeSim;

public sealed class Walk(Bounds bounds, Bounds[] solids)
{
    public WalkDoor[] Doors = [];
    public Action<int, Vec3>? Opened;
    public Func<Vec3, double>? Height;
    public Vec3 Resolve(Vec3 p, double r, double doorRadius, bool barge = false)
    {
        for (int i = 0; i < Doors.Length; i++) if (Doors[i].TryOpen(p)) Opened?.Invoke(i, p);
        double x = p.X, z = p.Z;
        foreach (var s in solids)
        {
            double nx = Js.Clamp(x, s.MinX, s.MaxX), nz = Js.Clamp(z, s.MinZ, s.MaxZ);
            double dx = x - nx, dz = z - nz, d2 = dx * dx + dz * dz;
            if (d2 >= r * r) continue;
            if (d2 > 1e-8) { double d = Math.Sqrt(d2); x = nx + dx / d * r; z = nz + dz / d * r; }
            else
            {
                double l = x - s.MinX, right = s.MaxX - x, b = z - s.MinZ, f = s.MaxZ - z;
                double min = Math.Min(Math.Min(l, right), Math.Min(b, f));
                if (min == l) x = s.MinX - r; else if (min == right) x = s.MaxX + r; else if (min == b) z = s.MinZ - r; else z = s.MaxZ + r;
            }
        }
        p = new(Js.Clamp(x, bounds.MinX, bounds.MaxX), p.Y, Js.Clamp(z, bounds.MinZ, bounds.MaxZ));
        foreach (var door in Doors) p = door.Resolve(p, doorRadius, barge); return p;
    }
    public (double Yaw, bool Arrived) Step(ref Vec3 pos, List<Vec3> path, double speed, double radius, bool barge = false)
    {
        if (path.Count == 0) return (0, true);
        var next = path[0]; var delta = next - pos;
        double d = next.Distance2D(pos), len = speed * Clock.Dt;
        if (d <= len) { pos = next with { Y = pos.Y }; path.RemoveAt(0); }
        else pos = new(pos.X + delta.X / d * len, pos.Y, pos.Z + delta.Z / d * len);
        pos = Resolve(pos, radius, radius, barge);
        pos = pos with { Y = Height?.Invoke(pos) ?? 0 };
        return (V8.atan2(delta.X, delta.Z), path.Count == 0);
    }
}

public sealed class WalkDoor(Panel panel, bool gate, bool locked, bool open, bool off = false)
{
    public bool Open = open;
    public bool Peek;
    public Panel? Visible => gate || off ? null : panel;
    Vec3 Closest(Vec3 p)
    {
        var (a, b) = panel;
        var ab = b - a;
        double len = ab.X * ab.X + ab.Z * ab.Z;
        double t = Js.Clamp(((p.X - a.X) * ab.X + (p.Z - a.Z) * ab.Z) / (len == 0 ? 1 : len), 0, 1);
        return new(a.X + ab.X * t, 0, a.Z + ab.Z * t);
    }
    public bool TryOpen(Vec3 p)
    {
        if (Open || locked || gate || off || p.Distance2D(Closest(p)) >= .7) return false;
        Open = true; Peek = false; return true;
    }
    public Vec3 Resolve(Vec3 p, double r, bool barge)
    {
        if (off || barge && Open) return p;
        var c = Closest(p);
        double d = p.Distance2D(c), min = r + .05;
        if (d >= min) return p;
        double dx = p.X - c.X, dz = p.Z - c.Z;
        if (d < 1e-6)
        {
            dx = -(panel.B.Z - panel.A.Z); dz = panel.B.X - panel.A.X;
            d = V8.Hypot(dx, dz); if (d == 0) d = 1;
        }
        return new(c.X + dx / d * min, p.Y, c.Z + dz / d * min);
    }
}
