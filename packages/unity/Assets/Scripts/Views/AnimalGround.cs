using System;
using System.Collections.Generic;
using PaidLeave.Animals;

namespace PaidLeave.Views
{
    using CarSolid = PaidLeave.Sim.CarSolid;
    using Level = PaidLeave.Sim.Level;
    using SharedInterior = PaidLeave.Sim.SharedInterior;
    using SimEvent = PaidLeave.Sim.SimEvent;
    using Terrain = PaidLeave.Town.Terrain;

    /// The ground, the walls and the cars as the animals' bodies feel them (render/animalHost.ts).
    public sealed class AnimalGround
    {
        const int Square = 6;
        const double Near = 1.5;
        public readonly Ground ground = new Ground();
        readonly Func<Level> level;
        readonly Func<IReadOnlyList<CarSolid>> cars;
        Level hills, walled;
        double[] traffic = new double[64];

        /// `level`: the level whose walls stand (null: none). `cars`: the cars of this picture as `setCarsAt` in offWalls makes them (null: none).
        public AnimalGround(Func<Level> level = null, Func<IReadOnlyList<CarSolid>> cars = null) => (this.level, this.cars) = (level, cars);

        /// The ground, when it is another level's; the walls only once something falls near them. Then the cars.
        public void Send(bool falls)
        {
            var l = Terrain.level;
            if (l != hills)
            {
                hills = l;
                SendLevel(l);
            }
            var w = level?.Invoke();
            if (falls && w != walled)
            {
                walled = w;
                SendWalls(w);
            }
            SendCars(falls);
        }

        void SendLevel(Level l)
        {
            var a = new List<double>();
            if (l == null) a.Add(0);
            else
            {
                a.Add(1);
                a.Add(l.roof != null ? 1 : 0);
                var r = l.roof?.area;
                if (r != null) { a.Add(r.minX); a.Add(r.maxX); a.Add(r.minZ); a.Add(r.maxZ); }
                else { a.Add(0); a.Add(0); a.Add(0); a.Add(0); }
                a.Add(l.roof?.drop ?? 0);
                Edges(a, l, "water");
                Edges(a, l, "pier");
                a.Add(l.hills?.Count ?? 0);
                if (l.hills != null)
                    foreach (var k in l.hills) { a.Add(k.x); a.Add(k.z); a.Add(k.rx); a.Add(k.rz); a.Add(k.h); }
                var t = l.terrain;
                a.Add(t != null ? t.heights[0].Count : 0);
                a.Add(t != null ? t.heights.Count : 0);
                a.Add(t?.at.x ?? 0);
                a.Add(t?.at.z ?? 0);
                a.Add(t?.cell ?? 1);
                if (t != null)
                    foreach (var row in t.heights) a.AddRange(row);
            }
            ground.Level(a.ToArray(), 0);
        }

        static void Edges(List<double> a, Level l, string kind)
        {
            var at = a.Count;
            a.Add(0);
            if (l.edges == null) return;
            foreach (var e in l.edges)
            {
                if (e.kind != kind || e.area == null) continue;
                a[at]++;
                a.Add(e.area.minX); a.Add(e.area.maxX); a.Add(e.area.minZ); a.Add(e.area.maxZ);
            }
        }

        /// The level's boxes by the squares of ground near them; cars and window panes are left out.
        void SendWalls(Level l)
        {
            var boxes = new List<double>();
            var keys = new List<long>();
            var squares = new Dictionary<long, List<int>>();
            var count = 0;
            if (l != null)
                foreach (var c in SharedInterior.LevelGeometry(l).colliders)
                {
                    if (c.tag == "car") continue;
                    double x = c.center.x, z = c.center.z, hx = c.half.x, hz = c.half.z;
                    for (var i = (long)Math.Floor((x - hx - Near) / Square); i <= (long)Math.Floor((x + hx + Near) / Square); i++)
                        for (var j = (long)Math.Floor((z - hz - Near) / Square); j <= (long)Math.Floor((z + hz + Near) / Square); j++)
                        {
                            var key = i * 4096 + j;
                            if (!squares.TryGetValue(key, out var here))
                            {
                                squares[key] = here = new List<int>();
                                keys.Add(key);
                            }
                            here.Add(count);
                        }
                    boxes.Add(x); boxes.Add(c.center.y); boxes.Add(z); boxes.Add(hx); boxes.Add(c.half.y); boxes.Add(hz);
                    count++;
                }
            var a = new List<double> { count };
            a.AddRange(boxes);
            a.Add(keys.Count);
            foreach (var key in keys)
            {
                var here = squares[key];
                a.Add(key);
                a.Add(here.Count);
                foreach (var n in here) a.Add(n);
            }
            ground.Walls(a.ToArray(), 0);
        }

        void SendCars(bool falls)
        {
            var list = falls ? cars?.Invoke() : null;
            var many = list?.Count ?? 0;
            var size = 1;
            for (var k = 0; k < many; k++) size += 8 + list[k].line.Count * 2;
            if (traffic.Length < size) traffic = new double[size * 2];
            var i = 0;
            traffic[i++] = many;
            for (var k = 0; k < many; k++)
            {
                var c = list[k];
                traffic[i++] = c.x; traffic[i++] = c.z; traffic[i++] = c.yaw; traffic[i++] = c.speed;
                traffic[i++] = c.low; traffic[i++] = c.high; traffic[i++] = c.@long; traffic[i++] = c.line.Count;
                for (var n = 0; n < c.line.Count; n++)
                {
                    traffic[i++] = c.line[n][0];
                    traffic[i++] = c.line[n][1];
                }
            }
            ground.Traffic(traffic, 0);
        }

        /// A `k9Hit` or a `critterHit` as the bodies take it.
        public static Hurt HurtOf(SimEvent e)
        {
            var dir = (PaidLeave.Sim.Vec3)e.dir;
            return new Hurt
            {
                t = e.t, p = new V3(e.p.x, e.p.y, e.p.z), dir = new V3(dir.x, dir.y, dir.z),
                by = (Blow)Array.IndexOf(Blows, e.by as string), part = (PaidLeave.Animals.Part)Array.IndexOf(Parts, e.part ?? "body"),
                dead = e.dead == true, body = e.body == true,
            };
        }
        /// In the order of the enums `Blow` and `Part`.
        static readonly string[] Blows = { "gun", "shotgun", "rifle", "beanbag", "taser", "punch", "car" };
        static readonly string[] Parts = { "head", "body", "tail", "leg0", "leg1", "leg2", "leg3" };
    }
}
