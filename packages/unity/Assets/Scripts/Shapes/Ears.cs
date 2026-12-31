using System;
using System.Collections.Generic;

namespace PaidLeave.Shapes
{
    /// Cuts a flat outline with holes into triangles, ear by ear. After earcut 3.0.2 by Mapbox (ISC licence, see
    /// docs/asset-licenses.md), the one three.js uses, so the triangles are the same ones; its sorting of long outlines
    /// into a curve is left out: it only saves time, and nothing here is cut more than once.
    static class Ears
    {
        sealed class Node
        {
            public int I; public double X, Y; public Node Prev, Next; public bool Alone;
        }

        /// `starts`: where each hole begins in `points`. Three numbers a triangle.
        public static List<int> Cut(IReadOnlyList<P2> points, IReadOnlyList<int> starts)
        {
            var to = new List<int>();
            var outer = Ring(points, 0, starts.Count > 0 ? starts[0] : points.Count, true);
            if (outer == null || outer.Next == outer.Prev) return to;
            if (starts.Count > 0)
            {
                var holes = new List<Node>();
                for (var i = 0; i < starts.Count; i++)
                {
                    var ring = Ring(points, starts[i], i < starts.Count - 1 ? starts[i + 1] : points.Count, false);
                    if (ring == ring.Next) ring.Alone = true;
                    var left = ring;
                    for (var p = ring.Next; p != ring; p = p.Next) if (p.X < left.X || (p.X == left.X && p.Y < left.Y)) left = p;
                    // (Kept in order of x, then y, then slope; those that are alike stay as they came.)
                    var at = holes.Count;
                    while (at > 0 && Order(holes[at - 1], left) > 0) at--;
                    holes.Insert(at, left);
                }
                foreach (var h in holes) outer = Join(h, outer);
            }
            Clip(outer, to, 0);
            return to;
        }
        static double Order(Node a, Node b)
        {
            if (a.X != b.X) return a.X - b.X;
            if (a.Y != b.Y) return a.Y - b.Y;
            return (a.Next.Y - a.Y) / (a.Next.X - a.X) - (b.Next.Y - b.Y) / (b.Next.X - b.X);
        }

        static Node Ring(IReadOnlyList<P2> points, int start, int end, bool clockwise)
        {
            double sum = 0;
            for (int i = start, j = end - 1; i < end; j = i++) sum += (points[j].X - points[i].X) * (points[i].Y + points[j].Y);
            Node last = null;
            if (clockwise == sum > 0) for (var i = start; i < end; i++) last = Insert(i, points[i], last);
            else for (var i = end - 1; i >= start; i--) last = Insert(i, points[i], last);
            if (last != null && Same(last, last.Next)) { Remove(last); last = last.Next; }
            return last;
        }
        static Node Insert(int i, P2 at, Node last)
        {
            var p = new Node { I = i, X = at.X, Y = at.Y };
            if (last == null) p.Prev = p.Next = p;
            else { p.Next = last.Next; p.Prev = last; last.Next.Prev = p; last.Next = p; }
            return p;
        }
        static void Remove(Node p) { p.Next.Prev = p.Prev; p.Prev.Next = p.Next; }

        /// Takes out points that lie on another or on the line between their neighbours.
        static Node Tidy(Node start, Node end = null)
        {
            if (start == null) return null;
            end ??= start;
            var p = start;
            bool again;
            do
            {
                again = false;
                if (!p.Alone && (Same(p, p.Next) || Area(p.Prev, p, p.Next) == 0))
                {
                    Remove(p);
                    p = end = p.Prev;
                    if (p == p.Next) break;
                    again = true;
                }
                else p = p.Next;
            } while (again || p != end);
            return end;
        }

        static void Clip(Node ear, List<int> to, int pass)
        {
            if (ear == null) return;
            var stop = ear;
            while (ear.Prev != ear.Next)
            {
                Node prev = ear.Prev, next = ear.Next;
                if (IsEar(ear))
                {
                    to.Add(prev.I); to.Add(ear.I); to.Add(next.I);
                    Remove(ear);
                    ear = next.Next;
                    stop = next.Next;
                    continue;
                }
                ear = next;
                if (ear != stop) continue;
                if (pass == 0) Clip(Tidy(ear), to, 1);
                else if (pass == 1) Clip(Cure(Tidy(ear), to), to, 2);
                else Split(ear, to);
                break;
            }
        }
        static bool IsEar(Node ear)
        {
            Node a = ear.Prev, b = ear, c = ear.Next;
            if (Area(a, b, c) >= 0) return false;
            double x0 = Math.Min(a.X, Math.Min(b.X, c.X)), x1 = Math.Max(a.X, Math.Max(b.X, c.X));
            double y0 = Math.Min(a.Y, Math.Min(b.Y, c.Y)), y1 = Math.Max(a.Y, Math.Max(b.Y, c.Y));
            for (var p = c.Next; p != a; p = p.Next)
                if (p.X >= x0 && p.X <= x1 && p.Y >= y0 && p.Y <= y1 && !Same(a, p) && Inside(a.X, a.Y, b.X, b.Y, c.X, c.Y, p.X, p.Y) && Area(p.Prev, p, p.Next) >= 0)
                    return false;
            return true;
        }
        /// Two edges that cross next to each other are uncrossed.
        static Node Cure(Node start, List<int> to)
        {
            var p = start;
            do
            {
                Node a = p.Prev, b = p.Next.Next;
                if (!Same(a, b) && Cross(a, p, p.Next, b) && Sees(a, b) && Sees(b, a))
                {
                    to.Add(a.I); to.Add(p.I); to.Add(b.I);
                    Remove(p);
                    Remove(p.Next);
                    p = start = b;
                }
                p = p.Next;
            } while (p != start);
            return Tidy(p);
        }
        /// The last way out: in two, along a line that crosses nothing.
        static void Split(Node start, List<int> to)
        {
            var a = start;
            do
            {
                for (var b = a.Next.Next; b != a.Prev; b = b.Next)
                    if (a.I != b.I && Diagonal(a, b))
                    {
                        var c = Part(a, b);
                        a = Tidy(a, a.Next);
                        c = Tidy(c, c.Next);
                        Clip(a, to, 0);
                        Clip(c, to, 0);
                        return;
                    }
                a = a.Next;
            } while (a != start);
        }

        static Node Join(Node hole, Node outer)
        {
            var bridge = Bridge(hole, outer);
            if (bridge == null) return outer;
            var back = Part(bridge, hole);
            Tidy(back, back.Next);
            return Tidy(bridge, bridge.Next);
        }
        static Node Bridge(Node hole, Node outer)
        {
            var p = outer;
            double hx = hole.X, hy = hole.Y, qx = double.NegativeInfinity;
            Node m = null;
            if (Same(hole, p)) return p;
            do
            {
                if (Same(hole, p.Next)) return p.Next;
                if (hy <= p.Y && hy >= p.Next.Y && p.Next.Y != p.Y)
                {
                    var x = p.X + (hy - p.Y) * (p.Next.X - p.X) / (p.Next.Y - p.Y);
                    if (x <= hx && x > qx)
                    {
                        qx = x;
                        m = p.X < p.Next.X ? p : p.Next;
                        if (x == hx) return m;
                    }
                }
                p = p.Next;
            } while (p != outer);
            if (m == null) return null;
            var stop = m;
            double mx = m.X, my = m.Y, least = double.PositiveInfinity;
            p = m;
            do
            {
                if (hx >= p.X && p.X >= mx && hx != p.X && Inside(hy < my ? hx : qx, hy, mx, my, hy < my ? qx : hx, hy, p.X, p.Y))
                {
                    var tan = Math.Abs(hy - p.Y) / (hx - p.X);
                    if (Sees(p, hole) && (tan < least || (tan == least && (p.X > m.X || (p.X == m.X && Area(m.Prev, m, p.Prev) < 0 && Area(p.Next, m, m.Next) < 0)))))
                    {
                        m = p;
                        least = tan;
                    }
                }
                p = p.Next;
            } while (p != stop);
            return m;
        }
        static Node Part(Node a, Node b)
        {
            Node a2 = new Node { I = a.I, X = a.X, Y = a.Y }, b2 = new Node { I = b.I, X = b.X, Y = b.Y }, an = a.Next, bp = b.Prev;
            a.Next = b; b.Prev = a;
            a2.Next = an; an.Prev = a2;
            b2.Next = a2; a2.Prev = b2;
            bp.Next = b2; b2.Prev = bp;
            return b2;
        }

        static double Area(Node p, Node q, Node r) => (q.Y - p.Y) * (r.X - q.X) - (q.X - p.X) * (r.Y - q.Y);
        static bool Same(Node a, Node b) => a.X == b.X && a.Y == b.Y;
        static bool Inside(double ax, double ay, double bx, double by, double cx, double cy, double px, double py) =>
            (cx - px) * (ay - py) >= (ax - px) * (cy - py) && (ax - px) * (by - py) >= (bx - px) * (ay - py) && (bx - px) * (cy - py) >= (cx - px) * (by - py);
        static bool Diagonal(Node a, Node b) =>
            a.Next.I != b.I && a.Prev.I != b.I && !Crosses(a, b)
            && ((Sees(a, b) && Sees(b, a) && Middle(a, b) && (Area(a.Prev, a, b.Prev) != 0 || Area(a, b.Prev, b) != 0))
                || (Same(a, b) && Area(a.Prev, a, a.Next) > 0 && Area(b.Prev, b, b.Next) > 0));
        static bool Cross(Node p1, Node q1, Node p2, Node q2)
        {
            int o1 = Math.Sign(Area(p1, q1, p2)), o2 = Math.Sign(Area(p1, q1, q2)), o3 = Math.Sign(Area(p2, q2, p1)), o4 = Math.Sign(Area(p2, q2, q1));
            return (o1 != o2 && o3 != o4) || (o1 == 0 && On(p1, p2, q1)) || (o2 == 0 && On(p1, q2, q1)) || (o3 == 0 && On(p2, p1, q2)) || (o4 == 0 && On(p2, q1, q2));
        }
        static bool On(Node p, Node q, Node r) => q.X <= Math.Max(p.X, r.X) && q.X >= Math.Min(p.X, r.X) && q.Y <= Math.Max(p.Y, r.Y) && q.Y >= Math.Min(p.Y, r.Y);
        static bool Crosses(Node a, Node b)
        {
            var p = a;
            do
            {
                if (p.I != a.I && p.Next.I != a.I && p.I != b.I && p.Next.I != b.I && Cross(p, p.Next, a, b)) return true;
                p = p.Next;
            } while (p != a);
            return false;
        }
        static bool Sees(Node a, Node b) =>
            Area(a.Prev, a, a.Next) < 0 ? Area(a, b, a.Next) >= 0 && Area(a, a.Prev, b) >= 0 : Area(a, b, a.Prev) < 0 || Area(a, a.Next, b) < 0;
        static bool Middle(Node a, Node b)
        {
            var p = a;
            var inside = false;
            double px = (a.X + b.X) / 2, py = (a.Y + b.Y) / 2;
            do
            {
                if (p.Y > py != p.Next.Y > py && p.Next.Y != p.Y && px < (p.Next.X - p.X) * (py - p.Y) / (p.Next.Y - p.Y) + p.X) inside = !inside;
                p = p.Next;
            } while (p != a);
            return inside;
        }
    }
}
