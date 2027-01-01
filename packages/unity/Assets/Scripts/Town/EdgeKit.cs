using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Shape = PaidLeave.Three.Shape;
using static PaidLeave.Town.SignKit;
using static PaidLeave.Town.StreetKit;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.TimeOfDay;

namespace PaidLeave.Town
{
    public sealed class EdgeView
    {
        /// Blinks the crossing and barricade lights and sways the light on the water. `t` is seconds.
        public Action<double> update;
    }

    public static partial class EdgeKit
    {
        internal static readonly Table<double> FACING = new Table<double> { ["n"] = Math.PI, ["s"] = 0, ["e"] = -Math.PI / 2, ["w"] = Math.PI / 2 };
        /// The top of the planks of the boardwalk and the pier: just over the ground, where feet are.
        internal static readonly double PLANKS = 0.012;
        internal static readonly Table<double> WATER = new Table<double> { ["day"] = 0x2f6f7a, ["dusk"] = 0x3a4660, ["night"] = 0x0e1c2a };
        /// Why the town stops (render only): the harbor, the rail line, the ridge and the road-end
        /// barricades. Collision for anything inside the bounds lives in the level's `solids`.
        public static EdgeView BuildEdges(Level level, Object3D root, Batch into = null)
        {
            var edges = level.edges ?? new List<LevelEdges>();
            // Drawn into the caller's batch when given (it flushes), else into our own.
            var b = into ?? new Batch();
            var rand = SharedDecor.SeededRng($"{level.id}:edges");
            double lit = LitLevel();
            var time = RenderTime() ?? "night";
            var roads = (level.surfaces ?? new List<LevelSurfaces>()).Filter(s => s.kind == "road").Map(s => s.area);
            var bounds = level.bounds;
            var wood = ToonUnique(new ToonOpts { color = 0x8a6c4a, raw = true });
            var woodDark = ToonUnique(new ToonOpts { color = 0x4e3c28, raw = true });
            var white = Toon(0xf4f1ea);
            var steel = Toon(0x8f949c);
            var rust = Toon(0x6a4a3a);
            var gravel = Toon(0x5c574f);
            var sleeper = Toon(0x4a3a2c);
            var concrete = Toon(0x9a968e);
            var pine = new List<MeshToonMaterial> { Toon(0x1d3a26), Toon(0x22422a), Toon(0x1a3324) };
            var hill = ToonUnique(new ToonOpts { color = 0x1f3a1d, raw = true });
            var meadow = ToonUnique(new ToonOpts { color = 0x3c5a2c, raw = true });
            var stripes = ToonUnique(new ToonOpts { map = StripeTexture(0xe0782a, 0xf4f1ea, 6), color = 0xffffff, raw = true });
            var gateArm = ToonUnique(new ToonOpts { map = StripeTexture(0xc8352a, 0xf4f1ea, 10), color = 0xffffff, raw = true });
            var blinkers = new List<Blinker>();
            var blinkCache = new JsMap<string, MeshToonMaterial>();
            // One material per colour and beat, so every light that blinks together is one draw.
            MeshToonMaterial Blinker(double color, double phase, double rate)
            {
                var key = $"{Js.Str(color)}:{Js.Str(phase)}:{Js.Str(rate)}";
                var had = blinkCache.Get(key);
                if (had != null)
                    return had;
                var mat = ToonUnique(new ToonOpts { color = 0x2a1a10, emissive = color, emissiveIntensity = 2, raw = true });
                blinkers.Push(new Blinker { mat = mat, phase = phase, rate = rate });
                blinkCache.Set(key, mat);
                return mat;
            }
            MeshBasicMaterial Pool(double color, double opacity)
            {
                var m = new MeshBasicMaterial { color = color, transparent = true, opacity = opacity, depthWrite = false, blending = Blending.Additive,
                    polygonOffset = true, polygonOffsetFactor = -4, polygonOffsetUnits = -4 };
                // Drawn after the planks and the water it lies on.
                m.userData["order"] = 2;
                return m;
            }
            var globe = ToonUnique(new ToonOpts { color = 0xfff0d8, emissive = 0xffd9a0, emissiveIntensity = 2.4 });
            var lampPool = Pool(0xffc78a, 0.32);
            var streaks = Pool(0xffc070, 0.4);
            var extra = new List<Mesh>();
            void Sign(string text, double glow, double w, double h, BatchFrame f, double x, double y)
            {
                var m = SignFaces(0.12, h, w, new MeshBasicMaterial { map = SignTexture(text, glow, w / h), fog = true }, Toon(0x1a1b22));
                var mesh = new Mesh(new BoxGeometry(0.12, h, w), m);
                double c = Math.Cos(f.ry);
                double s = Math.Sin(f.ry);
                mesh.position.Set(f.x + x * c, f.y + y, f.z - x * s);
                mesh.rotation.y = f.ry;
                mesh.castShadow = true;
                extra.Push(mesh);
            }
            void Disc(Material m, double x, double z, double r, double y = 0.03) => b.Add(m, new CircleGeometry(r, 18), x, y, z, new AddOptions { rx = -Math.PI / 2 });
            foreach (var e in edges)
            {
                var a = e.area;
                switch (e.kind)
                {
                    case "water":
                    if (a != null)
                        Water(a);
                    break;
                    case "rail":
                    if (a != null)
                        Rail(a);
                    break;
                    case "ridge":
                    if (a != null)
                        Ridge(a);
                    break;
                    case "hills":
                    if (a != null)
                        Hills(a, e.facing ?? "e");
                    break;
                    case "boardwalk":
                    if (a != null)
                        Boardwalk(a);
                    break;
                    case "pier":
                    if (a != null)
                        Pier(a);
                    break;
                    case "barricade":
                    if (e.at != null)
                        Barricade(e);
                    break;
                    case "boat":
                    if (e.at != null)
                        Boat(e);
                    break;
                    case "wagon":
                    if (a != null)
                        Wagon(a);
                    break;
                }
            }
            void Water(IAabb a)
            {
                var m = new Mesh(new PlaneGeometry(a.maxX - a.minX, a.maxZ - a.minZ),
                    ToonUnique(new ToonOpts { color = WATER[time], raw = true, polygonOffset = true, polygonOffsetFactor = -2, polygonOffsetUnits = -2 }));
                m.rotation.x = -Math.PI / 2;
                m.position.Set((a.minX + a.maxX) / 2, SharedTerrain.SEA, (a.minZ + a.maxZ) / 2);
                m.receiveShadow = true;
                m.name = "water";
                extra.Push(m);
                // The bank down to it, all the way along the shore.
                b.Box(concrete, 0.3, 1.6, a.maxZ - a.minZ, a.minX - 0.14, -0.82, (a.minZ + a.maxZ) / 2);
            }
            // Gravel bed, sleepers and two rails; crossings where a road meets it, a fence on the town side.
            void Rail(IAabb a)
            {
                var alongZ = a.maxZ - a.minZ > a.maxX - a.minX;
                if (!alongZ)
                    return;
                double cx = (a.minX + a.maxX) / 2;
                var crossings = roads.Filter(r => r.minX < a.maxX && r.maxX > a.minX);
                bool OnRoad(double z) => crossings.Some(r => z > r.minZ - 0.4 && z < r.maxZ + 0.4);
                // The bed, broken where roads cross it so the road stays flat.
                double z0 = a.minZ;
                var cuts = new List<IAabb>(crossings).Sorted((p, q) => p.minZ - q.minZ);
                foreach (var r in cuts.Cat(new Aabb { minZ = a.maxZ, maxZ = a.maxZ }))
                {
                    double z1 = Math.Min(r.minZ, a.maxZ);
                    if (z1 - z0 > 0.5)
                        b.Box(gravel, a.maxX - a.minX, 0.16, z1 - z0, cx, 0.08, (z0 + z1) / 2);
                    z0 = Math.Max(z0, r.maxZ);
                }
                for (double z = a.minZ + 0.35; z < a.maxZ; z += 0.7)
                {
                    if (!OnRoad(z))
                        b.Box(sleeper, 2.6, 0.1, 0.24, cx, 0.2, z);
                }
                foreach (var dx in new List<double> { -0.72, 0.72 })
                    b.Box(steel, 0.08, 0.1, a.maxZ - a.minZ, cx + dx, 0.27, (a.minZ + a.maxZ) / 2);
                // Fence on the town side inside the bounds, open at each crossing.
                double fx = a.maxX;
                var runs = new List<(double, double)>();
                double f0 = Math.Max(a.minZ, bounds.minZ);
                foreach (var r in cuts)
                {
                    double gap0 = r.minZ - 3;
                    if (gap0 > f0)
                        runs.Push((f0, gap0));
                    f0 = Math.Max(f0, r.maxZ + 3);
                }
                double top = Math.Min(a.maxZ, bounds.maxZ);
                if (top > f0)
                    runs.Push((f0, top));
                foreach (var (s, t) in runs)
                    AddChainLink(b, new BatchFrame { x = fx, y = 0, z = 0, ry = 0 }, s, t);
                // Crossings: planks over the rails, crossbucks with red lights and the gate arms down.
                foreach (var r in crossings)
                {
                    double mid = (r.minZ + r.maxZ) / 2;
                    double w = r.maxZ - r.minZ;
                    b.Box(woodDark, 2.6, 0.04, w, cx, 0.02, mid);
                    foreach (var side in new List<double> { -1, 1 })
                    {
                        double pz = side < 0 ? r.minZ - 0.8 : r.maxZ + 0.8;
                        double px = a.maxX + 1.2;
                        b.Box(white, 0.16, 3.6, 0.16, px, 1.8, pz);
                        b.Box(white, 0.08, 0.22, 1.6, px + 0.06, 3.3, pz, null, 0.7);
                        b.Box(white, 0.08, 0.22, 1.6, px + 0.06, 3.3, pz, null, -0.7);
                        b.Box(Toon(0x1a1b22), 0.2, 0.36, 1.1, px, 2.55, pz);
                        foreach (var (i, dz) in new List<double> { -0.36, 0.36 }.Entries())
                            b.Add(Blinker(0xff2a1a, i * 0.5, 1.1), new SphereGeometry(0.13, 10, 8), px + 0.14, 2.55, pz + dz);
                        // The arm across the lane that leaves town is down; the other one is stuck up, so there is
                        // a gap a car could drive round through (and the man at the crossing won't).
                        double len = w / 2 - 0.3;
                        // A mesh of its own: on the call at the crossing one that moves takes its place.
                        if (side < 0)
                        {
                            var arm = new Mesh(new BoxGeometry(0.1, 0.12, len), gateArm);
                            arm.name = "laneArm";
                            arm.position.Set(px, 1.05, pz + len / 2 + 0.2);
                            extra.Push(arm);
                        }
                        else
                            b.Add(gateArm, new BoxGeometry(0.1, len, 0.12), px, 1.05 + len / 2, pz);
                    }
                }
            }
            // Rolling ground drawn over an area, `height` metres high at each point, in squares of about `cell` metres.
            void Land(IAabb a, double cell, Func<double, double, double> height, Material mat = null)
            {
                mat ??= hill;
                double w = a.maxX - a.minX;
                double d = a.maxZ - a.minZ;
                var g = new PlaneGeometry(w, d, Math.Ceiling(w / cell), Math.Ceiling(d / cell)).RotateX(-Math.PI / 2);
                g.Translate((a.minX + a.maxX) / 2, 0, (a.minZ + a.maxZ) / 2);
                var p = g.attributes["position"];
                for (var i = 0; i < p.count; i++)
                    p.SetY(i, height(p.GetX(i), p.GetZ(i)));
                g.ComputeVertexNormals();
                var m = new Mesh(g, mat);
                m.receiveShadow = true;
                extra.Push(m);
            }
            // Grassy hills with a few trees: flat at the edge facing the town, and where a road runs out into them.
            void Hills(IAabb a, string facing)
            {
                var dice = SharedDecor.SeededRng($"{level.id}:hills:{Js.Str(a.minX)}:{Js.Str(a.minZ)}");
                var along = facing == "e" || facing == "w";
                var (from, to, deep) = along ? new List<double> { a.minZ, a.maxZ, a.maxX - a.minX } : new List<double> { a.minX, a.maxX, a.maxZ - a.minZ };
                double Ease(double v)
                {
                    double k = Math.Min(1, Math.Max(0, v));
                    return k * k * (3 - 2 * k);
                }
                double Into(double x, double z) => facing == "e" ? a.maxX - x : facing == "w" ? x - a.minX : facing == "n" ? a.maxZ - z : z - a.minZ;
                var gaps = roads.Filter(r => r.minX < a.maxX && r.maxX > a.minX && r.minZ < a.maxZ && r.maxZ > a.minZ).Map(r => (along ? (r.minZ, r.maxZ) : (r.minX, r.maxX)));
                double Height(double x, double z)
                {
                    double i = Into(x, z);
                    double s = along ? z : x;
                    double roll = 0.62 + 0.26 * Math.Sin(s * 0.043 + 0.8) + 0.2 * Math.Sin(s * 0.083 + i * 0.05 + 2);
                    double y = deep * 0.19 * Ease(i / (deep * 0.8)) * roll + 1.6 * Ease(i / 14) * (1 + Math.Sin(s * 0.14 + i * 0.11));
                    y *= Ease((s - from) / 26) * Ease((to - s) / 26);
                    foreach (var (lo, hi) in gaps)
                        y *= Math.Max(Ease(Math.Max(lo - 2 - s, s - hi - 2) / 18), Ease((i - 14) / 40));
                    return y;
                }
                Land(a, 5, Height, meadow);
                for (double n = Js.Round(((to - from) * deep) / 330); n > 0; n--)
                {
                    double i = deep * (0.16 + 0.8 * dice());
                    double s = from + (to - from) * dice();
                    var (x, z) = along ? new List<double> { facing == "e" ? a.maxX - i : a.minX + i, s } : new List<double> { s, facing == "n" ? a.maxZ - i : a.minZ + i };
                    double size = 0.9 + dice() * 0.7;
                    var m = pine[(int)Math.Floor(dice() * pine.Count)];
                    double turn = dice() * 3;
                    double y = Height(x, z);
                    if (gaps.Some(a_ =>
                        {
                            var (lo, hi) = a_;
                            return s > lo - 4 && s < hi + 4;
                    }))
                    continue;
                    b.Add(sleeper, new CylinderGeometry(0.2 * size, 0.3 * size, 1.8 * size, 5), x, y + 0.7 * size, z);
                    for (var k = 0; k < 3; k++)
                        b.Add(m, new ConeGeometry((2 - k * 0.5) * size, 2.4 * size, 6), x, y + (2 + k * 1.4) * size, z, new AddOptions { ry = turn + k });
                }
            }
            // A rising dark slope with rows of pines on it.
            void Ridge(IAabb a)
            {
                var north = a.minZ > 0;
                // Higher and lower along its length, with dips in the crest, so it reads as hills and not as a ramp.
                double Height(double x, double into2)
                {
                    double swell = 0.9 + 0.4 * Math.Sin(x * 0.041 + (north ? 0.6 : 2.1)) + 0.17 * Math.Sin(x * 0.097 + 1.3);
                    return Math.Max(0, into2 * Math.Tan(0.32) * swell + Math.Sin(x * 0.16 + into2 * 0.3) * Math.Min(0.7, into2 * 0.05));
                }
                double Foot(double z) => (north ? z - a.minZ : a.maxZ - z);
                Land(new Aabb { minX = a.minX, maxX = a.maxX, minZ = north ? a.minZ : a.minZ - 3, maxZ = north ? a.maxZ + 3 : a.maxZ }, 6, (x, z) => Height(x, Foot(z)));
                var rail = edges.Filter(e => e.kind == "rail" && e.area != null).Map(e => e.area);
                for (double z = a.minZ + 5; z < a.maxZ; z += 3.6)
                {
                    for (double x_ = a.minX + rand() * 3; x_ < a.maxX; x_ += 3 + rand() * 2.2)
                    {
                        var x = x_;
                        if (rail.Some(r => x > r.minX - 2 && x < r.maxX + 2))
                            continue;
                        // Keep the road ends open for a few rows so the barricades read.
                        if (z < a.minZ + 16 && roads.Some(r => x > r.minX - 3 && x < r.maxX + 3))
                            continue;
                        double into2 = north ? z - a.minZ : a.maxZ - z;
                        double y = Height(x, into2);
                        double s = 0.85 + rand() * 0.55 + into2 * 0.03;
                        var m = pine[(int)Math.Floor(rand() * pine.Count)];
                        b.Add(sleeper, new CylinderGeometry(0.2 * s, 0.3 * s, 1.6 * s, 5), x, y + 0.8 * s, z);
                        for (var i = 0; i < 3; i++)
                            b.Add(m, new ConeGeometry((2 - i * 0.5) * s, 2.4 * s, 6), x, y + (2 + i * 1.4) * s, z, new AddOptions { ry = rand() * 3 });
                    }
                }
            }
            // Planks, a white rail on the water side, globe lamps, benches and two coin telescopes.
            void Boardwalk(IAabb a)
            {
                double w = a.maxX - a.minX;
                double len = a.maxZ - a.minZ;
                double cz = (a.minZ + a.maxZ) / 2;
                // (The top of the planks is where people's feet are. It was 14 cm higher, and everybody stood sunk in it.)
                b.Box(wood, w, 0.14, len, (a.minX + a.maxX) / 2, PLANKS - 0.07, cz);
                for (double z = a.minZ + 1.2; z < a.maxZ; z += 1.2)
                    b.Box(woodDark, w, 0.02, 0.05, (a.minX + a.maxX) / 2, PLANKS - 0.005, z);
                // The quay face down to the water.
                b.Box(woodDark, 0.3, 1.6, len, a.maxX + 0.15, -0.8, cz);
                var piers = edges.Filter(e => e.kind == "pier" && e.area != null).Map(e => e.area);
                bool Gap(double z) => piers.Some(p => z > p.minZ - 0.2 && z < p.maxZ + 0.2);
                double rx = a.maxX - 0.1;
                for (double z = a.minZ; z <= a.maxZ; z += 2)
                {
                    if (!Gap(z))
                        b.Box(white, 0.12, 1.22, 0.12, rx, 0.61, z);
                }
                double? s0 = null;
                for (double z = a.minZ; z <= a.maxZ + 0.01; z += 0.5)
                {
                    var open = !Gap(z) && z < a.maxZ;
                    if (open && s0 == null)
                        s0 = z;
                    if ((!open || z >= a.maxZ) && s0 != null)
                    {
                        double e = Math.Min(z, a.maxZ);
                        if (e - s0.Value > 0.4)
                        {
                            foreach (var y in new List<double> { 1.18, 0.7 })
                                b.Box(white, 0.08, 0.08, e - s0.Value, rx, y, (s0.Value + e) / 2);
                        }
                        s0 = null;
                    }
                }
                // Globe lamps every 25 m, with a fake pool on the planks and a streak on the water.
                for (double z = a.minZ + 12; z < a.maxZ; z += 25)
                {
                    if (Gap(z))
                        continue;
                    double lx = a.minX + 0.6;
                    b.Box(Toon(0x2a2d33), 0.12, 3.6, 0.12, lx, 1.8, z);
                    b.Add(globe, new SphereGeometry(0.32, 12, 10), lx, 3.8, z);
                    Disc(lampPool, lx + 1, z, 3.2, PLANKS + 0.015);
                    b.Add(streaks, new PlaneGeometry(1.1, 14), a.maxX + 8, SharedTerrain.SEA + 0.03, z, new AddOptions { rx = -Math.PI / 2 });
                }
                // Benches facing the water every 20 m, and two coin telescopes.
                for (double z = a.minZ + 6; z < a.maxZ; z += 20)
                {
                    if (Gap(z))
                        continue;
                    var f = new BatchFrame { x = a.maxX - 1.4, y = PLANKS, z = z, ry = 0 };
                    b.Box(wood, 0.5, 0.06, 1.8, 0, 0.45, 0, f);
                    b.Box(wood, 0.06, 0.45, 1.8, -0.25, 0.72, 0, f);
                    foreach (var dz in new List<double> { -0.75, 0.75 })
                        b.Box(Toon(0x2a2d33), 0.45, 0.45, 0.06, 0, 0.22, dz, f);
                }
                foreach (var z in new List<double> { cz - len * 0.22, cz + len * 0.28 })
                {
                    if (Gap(z))
                        continue;
                    double x = a.maxX - 0.8;
                    b.Box(Toon(0x2a2d33), 0.14, 1.22, 0.14, x, 0.61, z);
                    b.Add(Toon(0x2f7fd0), new CylinderGeometry(0.16, 0.13, 0.6, 10), x + 0.1, 1.35, z, new AddOptions { rz = Math.PI / 2 });
                }
            }
            // A deck on posts out over the water, railed both sides.
            void Pier(IAabb a)
            {
                double cx = (a.minX + a.maxX) / 2;
                double cz = (a.minZ + a.maxZ) / 2;
                double len = a.maxX - a.minX;
                b.Box(wood, len, 0.14, a.maxZ - a.minZ, cx, PLANKS - 0.07, cz);
                for (double x = a.minX + 0.6; x < a.maxX; x += 1.2)
                    b.Box(woodDark, 0.05, 0.02, a.maxZ - a.minZ, x, PLANKS - 0.005, cz);
                for (double x = a.minX + 2; x <= a.maxX; x += 3)
                {
                    foreach (var z in new List<double> { a.minZ + 0.2, a.maxZ - 0.2 })
                    {
                        b.Add(woodDark, new CylinderGeometry(0.14, 0.14, 1.9, 7), x, -0.8, z);
                        b.Box(white, 0.1, 1.22, 0.1, x, 0.61, z);
                    }
                }
                foreach (var z in new List<double> { a.minZ + 0.2, a.maxZ - 0.2 })
                {
                    foreach (var y in new List<double> { 1.18, 0.7 })
                        b.Box(white, len, 0.07, 0.07, cx, y, z);
                }
                // A lamp at the end.
                b.Box(Toon(0x2a2d33), 0.12, 3.4, 0.12, a.maxX - 0.6, 1.7, a.maxZ - 0.4);
                b.Add(ToonUnique(new ToonOpts { color = 0xfff0d8, emissive = 0xffd9a0, emissiveIntensity = 2.4 }), new SphereGeometry(0.3, 12, 10), a.maxX - 0.6, 3.6, a.maxZ - 0.4);
                Disc(lampPool, a.maxX - 1.4, cz, 2.6, PLANKS + 0.015);
            }
            void Barricade(LevelEdges e)
            {
                var at = e.at;
                var f = new BatchFrame { x = at.x, y = 0, z = at.z, ry = FACING[e.facing ?? "s"] };
                var style = e.style ?? "closed";
                if (style == "blocks")
                {
                    // Concrete jersey blocks across the road and a mattress someone dumped.
                    foreach (var dx in new List<double> { -3.3, -1.1, 1.1, 3.3 })
                    {
                        b.Box(concrete, 2, 0.5, 0.7, dx, 0.25, 0, f);
                        b.Box(concrete, 2, 0.4, 0.35, dx, 0.7, 0, f);
                    }
                    b.Add(ToonUnique(new ToonOpts { map = StripeTexture(0xd8d0c0, 0xa8b8c8, 8), color = 0xffffff, raw = true }), new BoxGeometry(1.5, 0.22, 2), 1.6,
                        0.13, -1.6, new AddOptions { frame = f, rx = 0.04, ry = 0.4 });
                    return;
                }
                // Two sawhorses with striped boards, amber blinkers, and a board saying why.
                foreach (var dx in new List<double> { -2.2, 2.2 })
                {
                    foreach (var y in new List<double> { 0.55, 1.05 })
                        b.Add(stripes, new BoxGeometry(3.2, 0.26, 0.06), dx, y, 0, new AddOptions { frame = f });
                    foreach (var ex in new List<double> { -1.4, 1.4 })
                    {
                        b.Box(white, 0.08, 1.2, 0.08, dx + ex, 0.6, 0.25, f);
                        b.Box(white, 0.08, 1.2, 0.08, dx + ex, 0.6, -0.25, f);
                    }
                    b.Add(Blinker(0xffa020, dx > 0 ? 0.5 : 0, 0.8), new SphereGeometry(0.12, 10, 8), dx - 1.3, 1.35, 0, new AddOptions { frame = f });
                }
                if (Js.Truthy(e.text))
                {
                    foreach (var ex in new List<double> { -1.6, 1.6 })
                        b.Box(Toon(0x2a2d33), 0.1, 2.6, 0.1, ex, 1.3, -0.6, f);
                    Sign(e.text, 0xffb040, 3.8, 0.9, Js.With(f.Copy(), it => { it.ry = f.ry + Math.PI / 2; }), 0.6, 2.2);
                }
                if (style == "gravel")
                    b.Add(gravel, new ConeGeometry(2.4, 1.4, 7), 1.2, 0.7, 3.5, new AddOptions { frame = f, ry = 0.3 });
            }
            // A parked freight wagon on the rails, long side along z.
            void Wagon(IAabb a)
            {
                double cx = (a.minX + a.maxX) / 2;
                double cz = (a.minZ + a.maxZ) / 2;
                double w = a.maxX - a.minX;
                double len = a.maxZ - a.minZ;
                var body = Toon(rand() < 0.5 ? 0x7a3a2a : 0x2f5a6a);
                b.Box(body, w, 2.9, len, cx, 2.35, cz);
                for (double z = a.minZ + 1; z < a.maxZ; z += 1.4)
                    b.Box(rust, w + 0.04, 2.7, 0.08, cx, 2.35, z);
                b.Box(Toon(0x1e1f24), w * 0.9, 0.35, len - 1, cx, 0.7, cz);
                foreach (var z in new List<double> { a.minZ + 1.6, a.maxZ - 1.6 })
                {
                    foreach (var dz in new List<double> { -0.6, 0.6 })
                    {
                        foreach (var dx in new List<double> { -0.72, 0.72 })
                            b.Add(Toon(0x1e1f24), new CylinderGeometry(0.42, 0.42, 0.14, 12), cx + dx, 0.62, z + dz, new AddOptions { rz = Math.PI / 2 });
                    }
                }
                // A sliding door on each side.
                foreach (var side in new List<double> { -1, 1 })
                    b.Box(rust, 0.06, 2.4, 3, cx + side * (w / 2 + 0.03), 2.2, cz);
            }
            void Boat(LevelEdges e)
            {
                var at = e.at;
                var f = new BatchFrame { x = at.x, y = SharedTerrain.SEA, z = at.z, ry = FACING[e.facing ?? "e"] };
                var style = e.style ?? "row";
                if (style == "fishing")
                {
                    b.Box(Toon(0xc8352a), 2.4, 1, 6.5, 0, 0.1, 0, f);
                    var bow = new Shape(new List<Vector2> { new Vector2(-1.2, 0), new Vector2(1.2, 0), new Vector2(0, 1.6) });
                    var wedge = new ExtrudeGeometry(bow, new ExtrudeOptions { depth = 1, bevelEnabled = false }).RotateX(Math.PI / 2);
                    b.Add(Toon(0xc8352a), wedge, 0, 0.6, 3.25, new AddOptions { frame = f });
                    b.Box(white, 1.8, 1.4, 2, 0, 1.3, -0.8, f);
                    b.Box(Toon(0x2a3a4a), 1.82, 0.4, 1.4, 0, 1.6, -0.4, f);
                    b.Box(steel, 0.08, 3.2, 0.08, 0, 2.2, 1.6, f);
                }
                else if (style == "sunk")
                {
                    b.Add(Toon(0xf4f1ea), new BoxGeometry(1.8, 0.8, 5), 0, -0.05, 0, new AddOptions { frame = f, rx = -0.25, rz = 0.2 });
                    b.Add(Toon(0x2f7fd0), new BoxGeometry(1.82, 0.2, 5.02), 0, 0.2, 0, new AddOptions { frame = f, rx = -0.25, rz = 0.2 });
                    b.Box(steel, 0.06, 1.4, 0.06, 0.4, 1, -1.2, f);
                    Sign("FOR SALE", 0xffe080, 1.2, 0.5, Js.With(f.Copy(), it => { it.ry = f.ry + Math.PI / 2; }), 1.2, 1.6);
                }
                else
                {
                    b.Box(Toon(0x2f7fd0), 1.2, 0.45, 3.2, 0, 0.12, 0, f);
                    b.Box(wood, 1.1, 0.06, 0.25, 0, 0.32, 0.3, f);
                    b.Add(wood, new BoxGeometry(0.06, 0.06, 2.4), 0.9, 0.36, 0, new AddOptions { frame = f, ry = 0.3 });
                }
            }
            if (into == null)
                b.Flush(root, true);
            foreach (var m in extra)
                root.Add(m);
            return new EdgeView { update = t =>
                {
                    double k = 0.8 + 2.2 * lit;
                    foreach (var each_ in blinkers)
                    {
                        var mat = each_.mat;
                        var phase = each_.phase;
                        var rate = each_.rate;
                        mat.emissiveIntensity = ((t * rate + phase) % 1 < 0.5 ? 1 : 0.04) * k;
                    }
                    streaks.opacity = 0.4 * lit * (0.75 + 0.25 * Math.Sin(t * 0.9));
                } };
        }
    }

    public sealed class WATER
    {
        public double day;
        public double dusk;
        public double night;
    }

    public sealed class Blinker
    {
        public MeshToonMaterial mat;
        public double phase;
        public double rate;
    }

    public sealed class EdgeKitThing
    {
        public double? minX;
        public double? maxX;
        public double minZ;
        public double maxZ;
    }

    public sealed class Rail
    {
        public double minZ;
        public double maxZ;
    }

    public sealed class EdgeKitInto
    {
        public double e;
        public double w;
        public double n;
        public double s;
    }

}
