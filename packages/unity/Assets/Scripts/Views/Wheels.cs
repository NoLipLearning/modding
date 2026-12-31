using System;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// Turns and steers the wheels of one car, one piece per axle (`axle:F` in `road:F`, as `CarParts.HangAxles` hangs them).
    public sealed class Wheels
    {
        /// Anything further than this between two pictures (m) is a car put somewhere else, not one that drove.
        const double JUMP = 4;
        /// Front wheels turned less than this (rad) look straight.
        const double STEERS = 0.03;
        /// The most they turn (rad): any further and they come out through the wings.
        const double LOCK = 0.42;
        public const double BASE = 2.8;

        readonly List<Object3D> turning = new List<Object3D>();
        readonly Object3D front;
        Group[] sides;

        public Wheels(Object3D car)
        {
            foreach (var road in car.children)
                if (road.name.StartsWith("road:", StringComparison.Ordinal) && road.children.Count > 0) turning.Add(road.children[0]);
            foreach (var pivot in turning)
                if (front == null || pivot.position.z > front.position.z) front = pivot;
        }

        /// Turns them by the metres driven, the front ones steered by `steer` (rad).
        public void Roll(double metres, double steer = 0)
        {
            // (A pivot stands at its wheels' radius.)
            foreach (var pivot in turning) pivot.rotation.x = (pivot.rotation.x + metres / pivot.position.y) % (Math.PI * 2);
            if (front == null || sides == null && Math.Abs(steer) < STEERS) return;
            // Only a car that takes a bend pays for front wheels of their own.
            sides ??= Apart(front);
            foreach (var s in sides) s.rotation.Set(front.rotation.x, steer, 0);
        }

        /// How far the front wheels are turned for a car that drove `metres` and swung round by `swung` (rad). A car that stands keeps
        /// its wheels as they were.
        public static double Steered(double was, double metres, double swung, double @base = BASE)
        {
            if (Math.Abs(metres) < 0.004) return was;
            var round = Math.Atan2(Math.Sin(swung), Math.Cos(swung));
            var to = Math.Max(-LOCK, Math.Min(LOCK, Math.Atan(@base * round / metres)));
            return was + (to - was) * (1 - Math.Exp(-Math.Abs(metres) / 0.6));
        }

        /// How far a car drove, forwards (or backwards, below zero), since it was at `was`.
        public static double Drove(double wasX, double wasZ, double x, double z, double yaw)
        {
            double dx = x - wasX, dz = z - wasZ;
            return Math.Sqrt(dx * dx + dz * dz) > JUMP ? 0 : dx * Math.Sin(yaw) + dz * Math.Cos(yaw);
        }

        static readonly ConditionalWeakTable<BufferGeometry, BufferGeometry[]> halves = new ConditionalWeakTable<BufferGeometry, BufferGeometry[]>();

        /// A pair of wheels built as one shape, as a left and a right one (kept: every car of a type shares them).
        static BufferGeometry[] Halved(BufferGeometry geo)
        {
            if (halves.TryGetValue(geo, out var had)) return had;
            var flat = geo.index != null ? geo.ToNonIndexed() : geo;
            var pos = flat.GetAttribute("position");
            var mine = new[] { new List<int>(), new List<int>() };
            for (var i = 0; i + 2 < pos.count; i += 3)
            {
                var list = mine[pos.GetX(i) + pos.GetX(i + 1) + pos.GetX(i + 2) < 0 ? 0 : 1];
                list.Add(i);
                list.Add(i + 1);
                list.Add(i + 2);
            }
            var made = new BufferGeometry[2];
            for (var side = 0; side < 2; side++)
            {
                var list = mine[side];
                var g = new BufferGeometry();
                foreach (var pair in flat.attributes)
                {
                    var a = pair.Value;
                    var to = new float[list.Count * a.itemSize];
                    for (var i = 0; i < list.Count; i++) Array.Copy(a.array, list[i] * a.itemSize, to, i * a.itemSize, a.itemSize);
                    g.SetAttribute(pair.Key, new BufferAttribute(to, a.itemSize));
                }
                made[side] = g;
            }
            halves.Add(geo, made);
            return made;
        }

        static void Meshes(Object3D o, List<Mesh> into)
        {
            if (o is Mesh m) into.Add(m);
            foreach (var c in o.children) Meshes(c, into);
        }

        /// Takes the front axle apart: each wheel turns about its own middle. The pair it was is hidden.
        static Group[] Apart(Object3D pivot)
        {
            var parts = pivot.children[0];
            var reach = new Box3();
            var meshes = new List<Mesh>();
            Meshes(parts, meshes);
            foreach (var m in meshes)
            {
                m.geometry.ComputeBoundingBox();
                reach.Union(m.geometry.boundingBox);
            }
            var far = reach.max.x - 0.13;
            var made = new Group[2];
            for (var k = 0; k < 2; k++)
            {
                var side = k == 0 ? -1 : 1;
                var g = new Group { name = $"steer:{side}" };
                g.position.Set(side * far, pivot.position.y, pivot.position.z);
                g.rotation.order = "YXZ";
                foreach (var m in meshes)
                {
                    var half = Halved(m.geometry)[k];
                    if (half.GetAttribute("position").count == 0) continue;
                    var wheel = new Mesh(half, m.material) { materials = m.materials, name = m.name, castShadow = m.castShadow, receiveShadow = m.receiveShadow };
                    wheel.position.Set(-side * far, -pivot.position.y, -pivot.position.z);
                    foreach (var pair in m.userData) wheel.userData[pair.Key] = pair.Value;
                    g.Add(wheel);
                }
                pivot.parent.Add(g);
                made[k] = g;
            }
            parts.visible = false;
            return made;
        }
    }
}
