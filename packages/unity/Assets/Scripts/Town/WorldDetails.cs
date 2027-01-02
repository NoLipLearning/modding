using System;
using System.Collections;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.GroundKit;
using static PaidLeave.Town.HouseKit;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.StreetKit;
using static PaidLeave.Town.StreetProps;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.Terrain;
using static PaidLeave.Town.TimeOfDay;
using static PaidLeave.Town.TownStreets;
using static PaidLeave.Town.WorldTex;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    /// Night-time dressing for a level: street furniture and yard props (from `decorateLevel`'s
    /// `decor` props), window and porch-light variety on houses, curbs, and wear on the ground
    /// (cracks, patches, oil, puddles, leaves, litter). Everything repeated is merged by material, so
    /// the whole pass is a couple of dozen draw calls.
    public sealed class WorldDetail
    {
        /// Flickers porch lights and TV windows. `t` is mission time in seconds.
        public Action<double> update;
    }

    public static partial class WorldDetails
    {
        /// The windows in the front wall of a walk-in house, from its middle: where, and how big.
        public static List<FrontWindow> FrontWindows(Level level, XZ at, double w, double d)
        {
            return SharedInterior.LevelGeometry(level).glass.Filter(g => g.half.x < 0.02 && Math.Abs(g.center.x - at.x - w / 2) < 0.4 && Math.Abs(g.center.z - at.z) < d / 2).Map(g => (new FrontWindow { wz = g.center.z - at.z,
                wy = g.center.y, wide = g.half.z * 2, high = g.half.y * 2 }));
        }
        internal static CanvasTexture CanvasTex(double w, double h, Action<Pen> paint)
        {
            var c = new Page();
            c.width = w;
            c.height = h;
            paint(c.GetContext());
            var t = new CanvasTexture(c);
            t.srgb = true;
            return t;
        }
        internal static CanvasTexture Blob(string rgb, bool soft) => CanvasTex(128, 128, x =>
            {
                var g = x.CreateRadialGradient(64, 64, 2, 64, 64, 62);
                g.AddColorStop(0, $"rgba({rgb},1)");
                g.AddColorStop(soft ? 0.25 : 0.7, $"rgba({rgb},{(Js.Str(soft ? 0.5 : 0.9))})");
                g.AddColorStop(1, $"rgba({rgb},0)");
                x.fillStyle = g;
                x.FillRect(0, 0, 128, 128);
        });
        internal static CanvasTexture CrackTex()
        {
            var r = SharedDecor.SeededRng("cracks");
            return CanvasTex(256, 256, x =>
                {
                    x.strokeStyle = "rgba(4,4,6,.85)";
                    x.lineCap = "round";
                    void Branch(double px, double py, double ang, double n, double w)
                    {
                        x.lineWidth = w;
                        x.BeginPath();
                        x.MoveTo(px, py);
                        for (var i = 0; i < n; i++)
                        {
                            ang += (r() - 0.5) * 1.1;
                            px += Math.Cos(ang) * (12 + r() * 16);
                            py += Math.Sin(ang) * (12 + r() * 16);
                            x.LineTo(px, py);
                            if (r() < 0.22 && n > 3)
                                Branch(px, py, ang + (r() - 0.5) * 2, n - 3, w * 0.6);
                        }
                        x.Stroke();
                    }
                    Branch(20, 128, 0, 10, 2.4);
                    Branch(236, 100, Math.PI, 6, 1.6);
            });
        }
        internal static CanvasTexture SignTex(string text, string bg, string fg, double w = 256, double h = 64, bool octagon = false)
        {
            return CanvasTex(w, h, x =>
                {
                    x.fillStyle = bg;
                    x.FillRect(0, 0, w, h);
                    x.strokeStyle = fg;
                    x.lineWidth = 4;
                    if (octagon)
                    {
                        x.BeginPath();
                        for (var i = 0; i < 8; i++)
                        {
                            double a = ((i + 0.5) * Math.PI) / 4;
                            x.LineTo(w / 2 + Math.Cos(a) * w * 0.45, h / 2 + Math.Sin(a) * h * 0.45);
                        }
                        x.ClosePath();
                        x.lineWidth = 5;
                        x.Stroke();
                    }
                    else
                        x.StrokeRect(3, 3, w - 6, h - 6);
                    x.fillStyle = fg;
                    x.font = $"bold {(octagon ? 40 : 34)}px sans-serif";
                    x.textAlign = "center";
                    x.textBaseline = "middle";
                    x.FillText(text, w / 2, h / 2 + 2);
            });
        }
        internal static double Hash(double a, double b, double c = 0)
        {
            double s = V8.Sin(a * 127.1 + b * 311.7 + c * 74.7) * 43758.5453;
            return s - Math.Floor(s);
        }
        public static WorldDetail BuildWorldDetail(Level level, Object3D root, double maxAniso, Batch into = null)
        {
            var @out = new Group();
            @out.name = "worldDetail";
            root.Add(@out);
            // Solid pieces join the caller's batch when given (it flushes), so shared materials draw once.
            var solid = into ?? new Batch();
            var scatter = new Scatter();
            var decals = new Batch();
            var glows = new Batch();
            var rand = SharedDecor.SeededRng($"{level.id}:detail");
            var metal = Std(0x3d4046, 0.55, 0.6);
            var wood = Std(0x3b2d20, 0.9);
            var flickerMats = new List<Material>();
            var flickerGlow = new List<Material>();
            // --- Materials shared by the whole pass --------------------------------------------------
            var cache = new JsMap<string, MeshToonMaterial>();
            // One material per look, so repeated props merge into a single draw call.
            MeshToonMaterial M(double c, double rough = 0.7, double metal2 = 0)
            {
                var key = $"{Js.Str(c)}:{Js.Str(rough)}:{Js.Str(metal2)}";
                var v = cache.Get(key);
                if (v == null)
                    cache.Set(key, (v = Std(c, rough, metal2)));
                return v;
            }
            var hedgeMat = Std(0x17301a, 1);
            var nameMats = new JsMap<string, MeshToonMaterial>();
            MeshToonMaterial Plate(string key, string text, string bg, string fg, double w = 256, double h = 64, bool oct = false)
            {
                var m = nameMats.Get(key);
                if (m == null)
                    nameMats.Set(key, (m = ToonUnique(new ToonOpts { map = SignTex(text, bg, fg, w, h, oct), roughness = 0.5 })));
                return m;
            }
            if (level.id == "neighborhood")
                AddTownStreets(solid, (a, b, c, d, e, f) => Plate(a, b, c, d, e, f));
            var stopMat = Plate("stop", "STOP", "#a31616", "#f2efe8", 128, 128, true);
            var glowTex = Blob("255,190,110", true);
            var glowOn = new MeshBasicMaterial { map = glowTex, transparent = true, opacity = 0.38, blending = Blending.Additive, depthWrite = false };
            var glowFlick = glowOn.Clone();
            flickerGlow.Push(glowFlick);
            var bulbOn = ToonUnique(new ToonOpts { color = 0x222018, emissive = 0xffc27a, emissiveIntensity = 3.2 });
            var bulbFlick = bulbOn.Clone();
            SetFlat(bulbFlick, true);
            var bulbOff = Std(0x2a2a28, 0.6);
            flickerMats.Push(bulbFlick);
            // --- Decor props: furniture, yards ---------------------------------------------------------
            var poles = new JsMap<string, List<WorldDetailThing>>();
            foreach (var p in level.props)
            {
                if (p.kind != "decor")
                    continue;
                var prm = (p.@params ?? new Table<object>());
                var f = new BatchFrame { x = p.pos.x, y = 0, z = p.pos.z, ry = p.rotY ?? 0 };
                switch (prm["type"])
                {
                    case "bin":
                    AddBin(Loose.street?.Invoke("bin", f, @out) ?? solid, f, Js.Number(prm["color"]), Js.Truthy(prm["recycle"]));
                    break;
                    case "mailbox":
                    AddMailbox(Loose.street?.Invoke("mailbox", f, @out) ?? solid, f, Js.Number(prm["color"]));
                    break;
                    case "pole":
                    {
                        solid.Add(wood, new CylinderGeometry(0.11, 0.15, 8.6, 8), 0, 4.3, 0, new AddOptions { frame = f });
                        solid.Box(wood, 2.0, 0.11, 0.11, 0, 8.1, 0, f);
                        solid.Box(wood, 1.2, 0.09, 0.09, 0, 7.0, 0, f);
                        foreach (var sx in new List<double> { -0.8, 0, 0.8 })
                            solid.Box(metal, 0.07, 0.14, 0.07, sx, 8.22, 0, f);
                        if (Hash(p.pos.x, p.pos.z, 2) < 0.4)
                            solid.Add(metal, new CylinderGeometry(0.28, 0.28, 0.7, 10), 0.35, 7.4, 0, new AddOptions { frame = f });
                        var line = Js.Str(prm["line"]);
                        var arr = poles.Get(line) ?? new List<WorldDetailThing>();
                        arr.Push(new WorldDetailThing { i = Js.Number(prm["i"]), f = f });
                        poles.Set(line, arr);
                        break;
                    }
                    case "sign":
                    {
                        solid.Add(metal, new CylinderGeometry(0.035, 0.035, 2.8, 6), 0, 1.4, 0, new AddOptions { frame = f });
                        var kind = prm["sign"];
                        if (Equals(kind, "stop"))
                        {
                            // Turned by where its corners start, not by turning it: that turns the word too.
                            var geo = new CircleGeometry(0.4, 8, Math.PI / 8);
                            solid.Add(stopMat, geo, 0, 2.35, 0.06, new AddOptions { frame = f });
                            solid.Add(metal, new CircleGeometry(0.4, 8).RotateZ(Math.PI / 8).RotateY(Math.PI), 0, 2.35, 0.055, new AddOptions { frame = f });
                        }
                        else if (Equals(kind, "bus"))
                        {
                            var m = Plate("bus", "BUS", "#1b4f9a", "#f2efe8", 128, 128);
                            solid.Add(m, new PlaneGeometry(0.5, 0.5), 0, 2.4, 0.05, new AddOptions { frame = f });
                            solid.Add(m, new PlaneGeometry(0.5, 0.5), 0, 2.4, -0.05, new AddOptions { frame = f, ry = Math.PI });
                        }
                        else
                        {
                            var names = Js.As<string>((IEnumerable)prm["names"]);
                            names.ForEach((n, k) =>
                                {
                                    var m = Plate(n, n.ToUpperInvariant(), "#1f5a3a", "#eceae0");
                                    double ry = k * (Math.PI / 2);
                                    solid.Add(m, new PlaneGeometry(1.0, 0.25), 0, 2.62 - k * 0.3, 0.045, new AddOptions { frame = f, ry = ry });
                                    solid.Add(m, new PlaneGeometry(1.0, 0.25), 0, 2.62 - k * 0.3, -0.045, new AddOptions { frame = f, ry = ry + Math.PI });
                            });
                        }
                        break;
                    }
                    case "bench":
                    {
                        for (var k = 0; k < 3; k++)
                            solid.Box(wood, 1.8, 0.04, 0.12, 0, 0.45, -0.12 + k * 0.14, f);
                        for (var k = 0; k < 3; k++)
                            solid.Box(wood, 1.8, 0.1, 0.03, 0, 0.62 + k * 0.14, -0.26, f);
                        foreach (var sx in new List<double> { -0.8, 0.8 })
                        {
                            solid.Box(metal, 0.05, 0.45, 0.5, sx, 0.22, 0, f);
                            solid.Box(metal, 0.05, 0.5, 0.05, sx, 0.7, -0.26, f);
                        }
                        break;
                    }
                    case "hedge":
                    {
                        double len = Js.Number(prm["len"]);
                        if (Equals(prm["style"], "picket"))
                        {
                            double k = Hash(p.pos.x, p.pos.z, 5);
                            if (k < 0.35)
                                AddChainLink(solid, f, -len / 2, len / 2);
                            else
                                scatter.Fence(f, -len / 2, len / 2, k < 0.7 ? 0xe8e4d8 : 0xb8c8d8, solid);
                        }
                        else
                        {
                            solid.Box(hedgeMat, 0.6, 0.8, len, 0, 0.4, 0, f);
                            solid.Add(hedgeMat, new BoxGeometry(0.46, 0.3, len * 0.96), 0, 0.92, 0, new AddOptions { frame = f, rz = 0 });
                            for (double z = -len / 2 + 0.5; z < len / 2 - 0.2; z += 0.9)
                                solid.Add(hedgeMat, new IcosahedronGeometry(0.34, 0), 0, 1.02, z, new AddOptions { frame = f });
                        }
                        break;
                    }
                    case "planter":
                    AddPlanter(Loose.street?.Invoke("planter", f, @out) ?? solid, f, Hash(p.pos.x, p.pos.z, 3));
                    break;
                    case "bike":
                    {
                        var tyre = M(0x0d0d0f, 0.9);
                        foreach (var sx in new List<double> { -0.42, 0.42 })
                            solid.Add(tyre, new TorusGeometry(0.22, 0.02, 5, 14), sx, 0.04, 0, new AddOptions { frame = f, rx = Math.PI / 2 });
                        var paint = M(Js.Number(prm["color"]), 0.5, 0.3);
                        solid.Box(paint, 0.85, 0.035, 0.035, 0, 0.1, 0, f);
                        solid.Box(paint, 0.03, 0.03, 0.4, 0.44, 0.13, 0, f);
                        solid.Box(M(0x111111, 0.8), 0.14, 0.03, 0.08, -0.3, 0.14, 0, f);
                        break;
                    }
                }
            }
            // Sagging wires between neighbouring poles: three on the crossarm, one telephone line below.
            var wirePts = new List<double>();
            Vector3 ToWorld(BatchFrame f, double lx, double y) => new Vector3(f.x + lx * Math.Cos(f.ry), y, f.z - lx * Math.Sin(f.ry));
            foreach (var list in poles.Values())
            {
                list.Sorted((a, b) => a.i - b.i);
                for (var k = 0; k + 1 < list.Count; k++)
                {
                    var a = list[k];
                    var b = list[k + 1];
                    if (Js.Hypot(a.f.x - b.f.x, a.f.z - b.f.z) > 55)
                        continue;
                    foreach (var (lx, y, sag) in new List<(double, double, double)> { (-0.8, 8.22, 0.7), (0, 8.22, 0.8), (0.8, 8.22, 0.7), (0.5, 7.05, 1.0) })
                    {
                        var p0 = ToWorld(a.f, lx, y);
                        var p1 = ToWorld(b.f, lx, y);
                        var prev = p0;
                        for (var s = 1; s <= 8; s++)
                        {
                            double u = (double)s / 8;
                            var q = p0.Clone().Lerp(p1, u);
                            q.y -= sag * 4 * u * (1 - u);
                            wirePts.Push(prev.x, prev.y, prev.z, q.x, q.y, q.z);
                            prev = q;
                        }
                    }
                }
            }
            if (wirePts.Count != 0)
            {
                var g = new BufferGeometry();
                g.SetAttribute("position", new Float32BufferAttribute(wirePts, 3));
                @out.Add(new LineSegments(g, new LineBasicMaterial { color = 0x050507 }));
            }
            // --- Houses: window frames, blinds and curtains, lit / dark / TV windows, porch light ------
            var blindTex = CanvasTex(16, 32, x =>
                {
                    x.ClearRect(0, 0, 16, 32);
                    x.fillStyle = "#cbbd9c";
                    for (var y = 0; y < 32; y += 4)
                        x.FillRect(0, y, 16, 3);
            });
            var blindMat = ToonUnique(new ToonOpts { map = blindTex, alphaTest = 0.5, roughness = 0.9, side = Side.Double });
            var curtainMats = new List<Material> { Std(0x6b3a3a, 1), Std(0x3a4f6b, 1), Std(0x7a7048, 1) };
            var darkGlass = ToonUnique(new ToonOpts { color = 0x080b10, raw = true,
                // Not mirror-like: the light bar's red and blue used to flash off every dark pane on the street.
                roughness = 0.6, metalness = 0.1, emissive = 0x05080c, emissiveIntensity = 0.6 });
            var trim = Std(0x1d1a17, 0.9);
            var warmWin = ToonUnique(new ToonOpts { color = 0x111111, emissive = 0xffc27a, emissiveIntensity = 2 });
            var tvWin = ToonUnique(new ToonOpts { color = 0x111111, emissive = 0x6a99ff, emissiveIntensity = 2 });
            flickerMats.Push(tvWin);
            var houseCtx = new HouseCtx { solid = solid, glows = glows, glass = new Table<Material> { ["warm"] = warmWin, ["tv"] = tvWin, ["dark"] = darkGlass },
                blind = blindMat, curtains = curtainMats, bulb = new Bulb { on = bulbOn, flick = bulbFlick, off = bulbOff },
                glow = new HouseKitGlow { on = glowOn, flick = glowFlick } };
            var slab = Toon(0xb4b2ac, new ToonOpts { map = SlabTex() });
            // Foundation bushes beside the porch and a driveway slab under the parked car.
            void YardDressing(double hx0, double hz0, double w, double d)
            {
                double fx = hx0 + w / 2;
                for (double z = -d / 2 + 0.9; z < d / 2 - 0.5; z += 1.25 + Hash(hx0, z) * 0.5)
                {
                    if (z > -2.7 && z < 0.8)
                        continue;
                    scatter.Bush(fx + 0.6, hz0 + z, 0.8 + Hash(z, hx0) * 0.5, BUSH[(int)Math.Floor(Hash(hx0, hz0, z) * BUSH.Count)]);
                }
                var car = level.props.Find(c => c.kind == "car" && Math.Abs(c.pos.x - (fx + 3.3)) < 0.1 && Math.Abs(c.pos.z - (hz0 + 3.2)) < 0.1);
                if (car != null)
                    solid.Add(slab, MetreBox(2.9, 0.03, 6.8), car.pos.x, 0.016, car.pos.z);
            }
            foreach (var p in level.props)
            {
                if (p.kind != "house")
                    continue;
                var prm = Js.Read<WorldDetailPrm>(p.@params);
                if (prm.inside != true && Js.Truthy(p.rotY))
                {
                    // A house turned to face its street: built at the origin, then turned and moved into place.
                    var own = Js.With(houseCtx.Copy(), it => { it.solid = new Batch(); it.glows = new Batch(); });
                    AddHouse(own, new HouseSpec { x = 0, y = 0, z = 0, w = prm.w, d = prm.d, windows = prm.windows, seed = p.pos, look = prm.look, open = prm.open });
                    var m = new Matrix4().MakeRotationY(p.rotY ?? 0).SetPosition(p.pos.x, p.pos.y, p.pos.z);
                    own.solid.MoveInto(solid, m);
                    own.glows.MoveInto(glows, m);
                    continue;
                }
                if (prm.inside != true)
                {
                    AddHouse(houseCtx, new HouseSpec { x = p.pos.x, y = p.pos.y, z = p.pos.z, w = prm.w, d = prm.d, windows = prm.windows, look = prm.look, open = prm.open });
                    YardDressing(p.pos.x, p.pos.z, prm.w, prm.d);
                    continue;
                }
                var f = new BatchFrame { x = p.pos.x, y = p.pos.y, z = p.pos.z, ry = 0 };
                double fx = prm.w / 2;
                // Round the holes that are really in the front wall: frames at fixed spots hung beside them.
                foreach (var (idx, w) in FrontWindows(level, p.pos, prm.w, prm.d).Entries())
                {
                    double frameDepth = fx + 0.035;
                    var wz = w.wz;
                    var wy = w.wy;
                    var wide = w.wide;
                    var high = w.high;
                    foreach (var sz in new List<double> { -1, 1 })
                        solid.Box(trim, 0.05, high + 0.08, 0.07, frameDepth, wy, wz + (sz * wide) / 2, f);
                    foreach (var sy in new List<double> { -1, 1 })
                        solid.Box(trim, 0.05, 0.07, wide + 0.07, frameDepth, wy + (sy * high) / 2, wz, f);
                    double dressing = Hash(p.pos.x, p.pos.z, idx + 9);
                    if (dressing < 0.4)
                    {
                        // Blind pulled part-way down.
                        double drop = high * (0.35 + Hash(p.pos.z, p.pos.x, idx) * 0.5);
                        solid.Add(blindMat, new PlaneGeometry(wide, drop), fx + 0.03, wy + high / 2 - drop / 2, wz, new AddOptions { frame = f, ry = Math.PI / 2 });
                    }
                    else if (dressing < 0.75)
                    {
                        var cm = curtainMats[(int)Math.Floor(Hash(idx, p.pos.x) * curtainMats.Count)];
                        double cloth = wide * 0.27;
                        foreach (var sz in new List<double> { -1, 1 })
                            solid.Box(cm, 0.03, high, cloth, fx + 0.03, wy, wz + (sz * (wide - cloth)) / 2, f);
                    }
                }
                // Door step and porch light over the door (z = -1): on, flickering, or dead.
                double doorZ = -1;
                solid.Box(M(0x555552, 0.9), 0.5, 0.12, 1.4, fx + 0.25, -0.045, doorZ, f);
                double state = Hash(p.pos.x, p.pos.z, 77);
                var bulb = state < 0.55 ? bulbOn : state < 0.75 ? bulbFlick : bulbOff;
                solid.Box(bulb, 0.12, 0.16, 0.12, fx + 0.1, 2.45, doorZ, f);
                if (bulb != bulbOff)
                {
                    var gm = bulb == bulbOn ? glowOn : glowFlick;
                    glows.Add(gm, new PlaneGeometry(2.8, 2.8), fx + 0.04, 2.2, doorZ, new AddOptions { frame = f, ry = Math.PI / 2 });
                    glows.Add(gm, new PlaneGeometry(4.2, 3.4), fx + 1.9, 0.03, doorZ, new AddOptions { frame = f, rx = -Math.PI / 2 });
                }
            }
            // --- Ground wear ---------------------------------------------------------------------------
            var surfaces = level.surfaces ?? new List<LevelSurfaces>();
            var roads = surfaces.Filter(s => s.kind == "road").Map(s => s.area);
            var strips = surfaces.Filter(s => s.kind == "concrete" || s.kind == "gravel").Map(s => s.area);
            var curb = Std(0x6d6d6a, 0.9);
            void Flat(Material mat, double w, double d, double x, double z, double ry, double y = 0.013) => decals.Add(mat, new PlaneGeometry(w, d), x, y, z,
                new AddOptions { rx = -Math.PI / 2, ry = ry });
            var cracks = ToonUnique(new ToonOpts { map = CrackTex(), transparent = true, roughness = 1, depthWrite = false, polygonOffset = true, polygonOffsetFactor = -2 });
            var patch = ToonUnique(new ToonOpts { color = 0x0c0c0e, roughness = 0.6, polygonOffset = true, polygonOffsetFactor = -2 });
            var oil = ToonUnique(new ToonOpts { map = Blob("3,3,6", true), raw = true, transparent = true, opacity = 0.18, roughness = 0.25, depthWrite = false,
                polygonOffset = true, polygonOffsetFactor = -3 });
            var puddle = ToonUnique(new ToonOpts { map = Blob("14,22,34", false), raw = true, transparent = true, opacity = 0.25, roughness = 0.03, metalness = 0.55,
                depthWrite = false, polygonOffset = true, polygonOffsetFactor = -4 });
            foreach (var a in roads)
            {
                double w = a.maxX - a.minX;
                double d = a.maxZ - a.minZ;
                var alongZ = d >= w;
                double len = Math.Max(w, d);
                double wide = Math.Min(w, d);
                XZ Spot(bool edge = false)
                {
                    double t = (alongZ ? a.minZ : a.minX) + rand() * len;
                    // Puddles and oil collect along the gutters; cracks and patches are anywhere.
                    double s = edge ? (rand() < 0.5 ? -1 : 1) * (wide / 2 - 0.4 - rand() * 1.2) : (rand() - 0.5) * wide * 0.92;
                    double c = (alongZ ? (a.minX + a.maxX) / 2 : (a.minZ + a.maxZ) / 2) + s;
                    return alongZ ? new XZ { x = c, z = t } : new XZ { x = t, z = c };
                }
                double N(double per) => Js.Round(len / per);
                for (var i = 0; i < N(7); i++)
                {
                    var p = Spot();
                    Flat(cracks, 2.6, 2.6, p.x, p.z, rand() * Math.PI * 2);
                }
                for (var i = 0; i < N(18); i++)
                {
                    var p = Spot();
                    Flat(patch, 0.7 + rand() * 1.6, 0.6 + rand() * 1.2, p.x, p.z, alongZ ? 0 : Math.PI / 2, 0.011);
                }
                for (var i = 0; i < N(14); i++)
                {
                    var p = Spot();
                    double r = 0.5 + rand() * 0.7;
                    Flat(oil, r * 1.4, r * 0.45, p.x, p.z, rand() * 3);
                }
                for (var i = 0; i < N(16); i++)
                {
                    var p = Spot(true);
                    double r = 0.8 + rand() * 1.6;
                    Flat(puddle, r * 1.5, r, p.x, p.z, rand() * 3, 0.0145);
                }
            }
            // Curbs along every sidewalk that meets a road, broken at the cross streets.
            double curbH = KERB;
            var bays = SharedDecor.ServiceAprons(level);
            foreach (var a in strips)
            {
                double w = a.maxX - a.minX;
                double d = a.maxZ - a.minZ;
                var alongZ = d >= w;
                if (Math.Max(w, d) < 30)
                    continue;
                foreach (var r in roads)
                {
                    double side = alongZ ? Math.Abs(r.maxX - a.minX) < 0.3 ? -1 : Math.Abs(r.minX - a.maxX) < 0.3 ? 1 : 0 : Math.Abs(r.maxZ - a.minZ) < 0.3 ? -1 : Math.Abs(r.minZ - a.maxZ) < 0.3 ? 1 : 0;
                    if (side == 0)
                        continue;
                    double lo = alongZ ? a.minZ : a.minX;
                    double hi = alongZ ? a.maxZ : a.maxX;
                    var cuts = roads.Filter(c => c != r && (alongZ ? c.maxX > a.minX && c.minX < a.maxX : c.maxZ > a.minZ && c.minZ < a.maxZ)).Map(c => alongZ ? (c.minZ, c.maxZ) : (c.minX, c.maxX));
                    if (alongZ && side == 1)
                        cuts.AddRange(bays.Filter(b => b.maxX == r.minX).Map(b => (b.minZ, b.maxZ)));
                    cuts = cuts.Sorted((p, q) => p.Item1 - q.Item1);
                    double cur = lo;
                    void Emit(double from, double to)
                    {
                        if (to - from < 0.5)
                            return;
                        double edge = alongZ ? (side < 0 ? a.minX : a.maxX) : side < 0 ? a.minZ : a.maxZ;
                        double c = edge - side * 0.1;
                        double mid = (from + to) / 2;
                        KerbAt(alongZ ? c : mid, alongZ ? mid : c, alongZ ? 0.2 : to - from, alongZ ? to - from : 0.2);
                        if (alongZ)
                            solid.Box(curb, 0.2, curbH, to - from, c, curbH / 2, (from + to) / 2);
                        else
                            solid.Box(curb, to - from, curbH, 0.2, (from + to) / 2, curbH / 2, c);
                    }
                    foreach (var (c0, c1) in cuts)
                    {
                        Emit(cur, Math.Min(c0, hi));
                        cur = Math.Max(cur, c1);
                    }
                    Emit(cur, hi);
                }
            }
            // Things people left on the sidewalk: bottles and cans mostly, now and then a wallet, a baggie or a lost phone.
            var things = new List<string> { "bottle", "bottle", "can", "can", "can", "bottle", "baggie", "wallet", "licence", "phone" };
            var shop = SharedInterior.FuelShop(level);
            var dropped = new List<StreetPropsPart>();
            foreach (var a in strips)
            {
                double w = a.maxX - a.minX;
                double d = a.maxZ - a.minZ;
                double n = Math.Min(24, Js.Round((w * d) / 45));
                for (var i = 0; i < n; i++)
                {
                    var k = things[(int)Math.Floor(rand() * things.Count)];
                    double x = a.minX + 0.3 + rand() * Math.Max(0.1, w - 0.6);
                    double z = a.minZ + 0.3 + rand() * Math.Max(0.1, d - 0.6);
                    double ry = rand() * Math.PI * 2;
                    var tip = (k == "bottle" || k == "can") && rand() < 0.5;
                    // Consume every random draw before filtering, including the tilt.
                    if (shop?.Contains(x, z, .3) == true) continue;
                    var put = new Matrix4().MakeRotationFromEuler(new Euler(0, ry, tip ? Math.PI / 2 : 0, "YXZ")).SetPosition(x, tip ? 0.034 : 0.012, z);
                    foreach (var part in ItemParts(k))
                        dropped.Push(new StreetPropsPart { mat = part.mat, geo = part.geo.ApplyMatrix4(put) });
                }
            }
            GlueLitter(dropped, @out);
            // Leaves and litter: one instanced quad mesh scattered over sidewalks and gutters.
            var spots = new List<WorldDetailSpot>();
            foreach (var a in strips)
            {
                double w = a.maxX - a.minX;
                double d = a.maxZ - a.minZ;
                double n = Math.Min(500, Js.Round((w * d) / 3.5));
                for (var i = 0; i < n; i++)
                    spots.Push(new WorldDetailSpot { x = a.minX + rand() * w, z = a.minZ + rand() * d, kind = rand() < 0.88 ? 0 : 1 });
            }
            int visible = spots.Count;
            if (shop is QuikFuel floor)
                foreach (var spot in spots)
                    if (floor.Contains(spot.x, spot.z, .16)) visible--;
            if (visible > 0)
            {
                var inst = new InstancedMesh(new PlaneGeometry(1, 1).RotateX(-Math.PI / 2), ToonUnique(new ToonOpts { roughness = 1, side = Side.Double }), visible);
                var leafCols = new List<double> { 0x4a3418, 0x6b4318, 0x3a2a14, 0x55511c, 0x2d3a18 };
                var litterCols = new List<double> { 0xb8b4a8, 0x8a2a24, 0x2a4a7a, 0x9a9a92 };
                var m = new Matrix4();
                var q = new Quaternion();
                var col = new Color();
                int index = 0;
                spots.ForEach((s, _) =>
                    {
                        var lit = s.kind == 1;
                        double size = lit ? 0.1 + rand() * 0.12 : 0.1 + rand() * 0.08;
                        q.SetFromAxisAngle(new Vector3(0, 1, 0), rand() * Math.PI * 2);
                        // Keep the same three draws for each spot outside the store.
                        double tint = rand();
                        if (shop?.Contains(s.x, s.z, .16) == true) return;
                        int i = index++;
                        m.Compose(new Vector3(s.x, 0.016, s.z), q, new Vector3(size * (lit ? 1.2 : 1), 1, size * (lit ? 0.8 : 0.65)));
                        inst.SetMatrixAt(i, m);
                        List<double> cs = lit ? litterCols : leafCols;
                        inst.SetColorAt(i, col.SetHex(cs[(int)Math.Floor(tint * cs.Count)]));
                });
                inst.receiveShadow = true;
                @out.Add(inst);
            }
            scatter.Flush(@out);
            if (into == null)
                solid.Flush(@out, true, BUILT_UP);
            decals.Flush(@out, false);
            glows.Flush(@out, false);
            foreach (var o in @out.children)
            {
                if (o is Mesh m && m.material is MeshBasicMaterial)
                    o.renderOrder = 2;
            }
            double lit2 = LitLevel();
            // Porch lamps that don't flicker are off by day too (they glared at two in the afternoon).
            bulbOn.emissiveIntensity *= lit2;
            glowOn.opacity *= lit2;
            return new WorldDetail { update = t =>
                {
                    double on = (Math.Sin(t * 31) * Math.Sin(t * 7.3) > -0.25 ? 1 : 0.08) * lit2;
                    // A TV behind a window: a soft glow that drifts and now and then steps as the picture cuts.
                    // It used to swing from nearly black to full several times a second, every TV window in town
                    // at once, which read as the patrol car's lights glitching the houses (playtest, Dec 7).
                    double cut = V8.Sin(Math.Floor(t * 0.9) * 12.9898) * 43758.5453;
                    double tv = 1.55 + Math.Sin(t * 1.7) * 0.2 + Math.Sin(t * 4.3) * 0.1 + (cut - Math.Floor(cut) - 0.5) * 0.35;
                    foreach (var m in flickerMats)
                        m.emissiveIntensity = m.emissive.b > 0.8 ? tv * lit2 : 3.2 * on;
                    foreach (var m in flickerGlow)
                        m.opacity = 0.38 * on;
                } };
        }
    }

    public sealed class FrontWindow
    {
        public double wz;
        public double wy;
        public double wide;
        public double high;
    }

    public sealed class WorldDetailThing
    {
        public double i;
        public BatchFrame f;
    }

    public sealed class WorldDetailPrm
    {
        public double w;
        public double d;
        public List<(double, double, double, bool)> windows;
        public bool? inside;
        public bool? open;
        public string look;
    }

    public sealed class WorldDetailSpot
    {
        public double x;
        public double z;
        public double kind;
    }

}
