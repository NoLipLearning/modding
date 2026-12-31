using System;

namespace PaidLeave.Sculpting
{
    /// How far each point of a block of space is from a body part, and what it is made of. Points sit at o + (i, j, k) * cell.
    public sealed class Grid
    {
        public int nx, ny, nz;
        public double ox, oy, oz, cell;
        /// Index (j * nz + k) * nx + i.
        public float[] d;
        public byte[] slot;

        public Grid(int nx, int ny, int nz, double ox, double oy, double oz, double cell)
        {
            (this.nx, this.ny, this.nz, this.ox, this.oy, this.oz, this.cell) = (nx, ny, nz, ox, oy, oz, cell);
            d = new float[nx * ny * nz];
            slot = new byte[d.Length];
        }
        public Grid Copy()
        {
            var g = (Grid)MemberwiseClone();
            g.d = (float[])d.Clone();
            g.slot = (byte[])slot.Clone();
            return g;
        }

        /// The distance at a spot between the points. Outside the grid counts as empty.
        public double At(double x, double y, double z)
        {
            double fx = (x - ox) / cell, fy = (y - oy) / cell, fz = (z - oz) / cell;
            // (Below the grid first: a cast rounds toward zero.)
            if (fx < 0 || fy < 0 || fz < 0) return 1;
            int i = (int)fx, j = (int)fy, k = (int)fz;
            if (i >= nx - 1 || j >= ny - 1 || k >= nz - 1) return 1;
            double tx = fx - i, ty = fy - j, tz = fz - k;
            int n = (j * nz + k) * nx + i, m = n + nx, up = n + nx * nz, um = up + nx;
            double a = d[n] + ((double)d[n + 1] - d[n]) * tx, b = d[m] + ((double)d[m + 1] - d[m]) * tx;
            double c = d[up] + ((double)d[up + 1] - d[up]) * tx, e = d[um] + ((double)d[um + 1] - d[um]) * tx;
            double low = a + (b - a) * tz, high = c + (e - c) * tz;
            return low + (high - low) * ty;
        }
    }

    public sealed class Mesh
    {
        /// `slots`, three a corner: material A, material B and how much of B.
        public float[] position, normal, slots;
        public uint[] index;
        public int Corners => position.Length / 3;
    }

    /// Naive surface nets over a grid (mesher.ts).
    public static class Mesher
    {
        static readonly int[] ea = { 0, 2, 4, 6, 0, 1, 4, 5, 0, 1, 2, 3 }, eb = { 1, 3, 5, 7, 2, 3, 6, 7, 4, 5, 6, 7 };
        [ThreadStatic] static int[] corners;
        [ThreadStatic] static float[] found, kinds;
        [ThreadStatic] static uint[] tris;

        public static Mesh Make(Grid g)
        {
            int nx = g.nx, ny = g.ny, nz = g.nz, up = nx * nz;
            var d = g.d;
            var slot = g.slot;
            double cell = g.cell;
            if (corners == null || corners.Length < d.Length) corners = new int[d.Length];
            var vid = corners;
            var pos = found ??= new float[30000];
            var slots = kinds ??= new float[30000];
            var ind = tris ??= new uint[60000];
            int n3 = 0, ni = 0;
            var off = new int[8];
            for (int c = 0; c < 8; c++) off[c] = (c & 1) + ((c >> 1) & 1) * up + (c >> 2) * nx;
            var vals = new double[8];
            var count = new int[256];
            var seen = new int[12];

            for (int j = 0; j < ny - 1; j++)
                for (int k = 0; k < nz - 1; k++)
                {
                    int row = (j * nz + k) * nx;
                    // The four points at the low side of a cell are the ones at the high side of the last.
                    int was = (d[row] < 0 ? 1 : 0) + (d[row + up] < 0 ? 1 : 0) + (d[row + nx] < 0 ? 1 : 0) + (d[row + up + nx] < 0 ? 1 : 0);
                    for (int i = 0; i < nx - 1; i++)
                    {
                        int at = row + i, e1 = at + 1;
                        vid[at] = -1;
                        int now = (d[e1] < 0 ? 1 : 0) + (d[e1 + up] < 0 ? 1 : 0) + (d[e1 + nx] < 0 ? 1 : 0) + (d[e1 + up + nx] < 0 ? 1 : 0);
                        int inside = was + now;
                        was = now;
                        if (inside == 0 || inside == 8) continue;
                        for (int c = 0; c < 8; c++) vals[c] = d[at + off[c]];
                        double sx = 0, sy = 0, sz = 0;
                        int cnt = 0, kindsHere = 0;
                        for (int e = 0; e < 12; e++)
                        {
                            int a = ea[e], b = eb[e];
                            double va = vals[a], vb = vals[b];
                            if (va < 0 == vb < 0) continue;
                            double t = va / (va - vb);
                            // Each edge runs along one axis, the first four along x, then y, then z.
                            sx += e < 4 ? t : a & 1;
                            sy += e >= 4 && e < 8 ? t : (a >> 1) & 1;
                            sz += e >= 8 ? t : a >> 2;
                            cnt++;
                            int s = slot[at + off[va < 0 ? a : b]];
                            if (count[s]++ == 0) seen[kindsHere++] = s;
                        }
                        // The two most common materials among the crossings, and how far to blend toward the second.
                        int sa = seen[0], sb = sa;
                        for (int q = 0; q < kindsHere; q++) if (count[seen[q]] > count[sa]) sa = seen[q];
                        // (As the browser: `sb` starts as the first one seen, also when that is not the most common.)
                        for (int q = 0; q < kindsHere; q++) if (seen[q] != sa && (sb == sa || count[seen[q]] > count[sb])) sb = seen[q];
                        double wb = sb == sa ? 0 : count[sb] / (double)(count[sa] + count[sb]);
                        for (int q = 0; q < kindsHere; q++) count[seen[q]] = 0;
                        if (n3 + 3 > pos.Length)
                        {
                            Array.Resize(ref pos, pos.Length * 2);
                            Array.Resize(ref slots, slots.Length * 2);
                            (found, kinds) = (pos, slots);
                        }
                        vid[at] = n3 / 3;
                        pos[n3] = (float)(g.ox + (i + sx / cnt) * cell);
                        pos[n3 + 1] = (float)(g.oy + (j + sy / cnt) * cell);
                        pos[n3 + 2] = (float)(g.oz + (k + sz / cnt) * cell);
                        slots[n3] = sa;
                        slots[n3 + 1] = sb;
                        slots[n3 + 2] = (float)wb;
                        n3 += 3;
                    }
                }

            for (int j = 1; j < ny - 1; j++)
                for (int k = 1; k < nz - 1; k++)
                {
                    int row = (j * nz + k) * nx;
                    bool next = d[row + 1] < 0;
                    for (int i = 1; i < nx - 1; i++)
                    {
                        int here = row + i;
                        bool a = next, px = d[here + 1] < 0, py = d[here + up] < 0, pz = d[here + nx] < 0;
                        next = px;
                        if (a == px && a == py && a == pz) continue;
                        if (ni + 18 > ind.Length)
                        {
                            Array.Resize(ref ind, ind.Length * 2);
                            tris = ind;
                        }
                        int v2 = vid[here];
                        if (a != px) Quad(ind, ref ni, vid[here - up - nx], vid[here - nx], v2, vid[here - up], a);
                        if (a != py) Quad(ind, ref ni, vid[here - 1 - nx], vid[here - 1], v2, vid[here - nx], a);
                        if (a != pz) Quad(ind, ref ni, vid[here - 1 - up], vid[here - up], v2, vid[here - 1], a);
                    }
                }

            var mesh = new Mesh { position = new float[n3], slots = new float[n3], index = new uint[ni], normal = new float[n3] };
            Array.Copy(pos, mesh.position, n3);
            Array.Copy(slots, mesh.slots, n3);
            Array.Copy(ind, mesh.index, ni);
            Normals(mesh);
            return mesh;
        }

        static void Quad(uint[] ind, ref int n, int v0, int v1, int v2, int v3, bool flip)
        {
            if (v0 < 0 || v1 < 0 || v2 < 0 || v3 < 0) return;
            ind[n] = ind[n + 3] = (uint)v0;
            (ind[n + 1], ind[n + 2], ind[n + 4], ind[n + 5]) = flip ? ((uint)v1, (uint)v2, (uint)v2, (uint)v3) : ((uint)v2, (uint)v1, (uint)v3, (uint)v2);
            n += 6;
        }

        static void Normals(Mesh m)
        {
            var (p, q, index) = (m.position, m.normal, m.index);
            for (int t = 0; t < index.Length; t += 3)
            {
                int a = (int)index[t] * 3, b = (int)index[t + 1] * 3, c = (int)index[t + 2] * 3;
                double ax = p[a], ay = p[a + 1], az = p[a + 2];
                double ux = p[b] - ax, uy = p[b + 1] - ay, uz = p[b + 2] - az;
                double vx = p[c] - ax, vy = p[c + 1] - ay, vz = p[c + 2] - az;
                double x = uy * vz - uz * vy, y = uz * vx - ux * vz, z = ux * vy - uy * vx;
                Add(q, a, x, y, z);
                Add(q, b, x, y, z);
                Add(q, c, x, y, z);
            }
            for (int i = 0; i < q.Length; i += 3)
            {
                double l = Sums.Hypot(q[i], q[i + 1], q[i + 2]);
                if (l == 0) continue;
                q[i] = (float)(q[i] / l);
                q[i + 1] = (float)(q[i + 1] / l);
                q[i + 2] = (float)(q[i + 2] / l);
            }
        }
        static void Add(float[] q, int at, double x, double y, double z)
        {
            q[at] = (float)(q[at] + x);
            q[at + 1] = (float)(q[at + 1] + y);
            q[at + 2] = (float)(q[at + 2] + z);
        }
    }
}
