using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Flamess;
using static PaidLeave.Town.PartKits;

namespace PaidLeave.Town
{
    public sealed class Seat
    {
        public double x;
        public double y;
        public double z;
        public double h;
    }

    public sealed class FireDraw
    {
        public Group group;
        public Action<double, double, double, List<Cut>> draw;
    }

    public static partial class FireKit
    {
        /// Fire, for anyone and anything in a call. `flames` and `smoulder` are worn (somebody is alight, or
        /// has just been put out); `groundFire` is a piece: burning petrol on the ground. The flames always
        /// point up whichever way the body lies. All of it is a function of the time, so co-op players and the incident video see the
        /// same fire. No lights are added.
        internal static double Rnd(double i, double k)
        {
            double v = V8.Sin(i * 91.7 + k * 233.1) * 43758.5453;
            return v - Math.Floor(v);
        }
        internal static double Cycle(double v) => ((v % 1) + 1) % 1;
        internal static Material smokeMat = null;
        /// Flames burning on these seats, with smoke going up from the middle to `top`.
        public static FireDraw Fire(string name, List<Seat> seats, double top, double puffs)
        {
            var group = new Group();
            group.name = name;
            var body = Flames($"{name}:flames", seats);
            group.Add(body.group);
            smokeMat ??= new MeshBasicMaterial { color = 0x2c2a2a, transparent = true, opacity = 0.3, depthWrite = false };
            var clouds = new InstancedMesh(new IcosahedronGeometry(1, 2), smokeMat, puffs);
            clouds.frustumCulled = false;
            clouds.renderOrder = 3;
            group.Add(clouds);
            var at = new Vector3();
            var q = new Quaternion();
            var s = new Vector3();
            var mat4 = new Matrix4();
            void Draw(double t, double size, double thick, List<Cut> cuts = null)
            {
                group.visible = size > 0.01 || thick > 0.01;
                body.draw(t, size, cuts, group);
                clouds.visible = thick > 0.01;
                for (var i = 0; i < puffs; i++)
                {
                    // Each puff swells as it goes up, then thins out to nothing.
                    double k = Cycle(t * 0.42 + i / puffs);
                    double r = (0.1 + k * 0.42) * Math.Min(1, (1 - k) * 2.6) * Math.Min(1, k * 8) * (0.4 + 0.6 * thick);
                    at.Set((Rnd(i, 5) - 0.5) * 0.3 + k * 0.5 + 0.08 * Math.Sin(t * 2 + i), top * (0.35 + k * 1.9), (Rnd(i, 6) - 0.5) * 0.3);
                    clouds.SetMatrixAt(i, mat4.Compose(at, q.Identity(), s.SetScalar(Math.Max(1e-4, r))));
                }
                clouds.instanceMatrix.needsUpdate = true;
            }
            Draw(0, 1, 1);
            return new FireDraw { group = group, draw = Draw };
        }
        /// Flames round a chest and up the back, in the body's own space; `up` keeps them pointing at the sky.
        internal static Group OnBody(string name, double size, double smoke, double puffs)
        {
            var seats = Js.From(24, (_, i) =>
                {
                    double a = i * 2.4;
                    double r = 0.27 + 0.07 * Rnd(i, 3);
                    // From the thighs to the shoulders, taller towards the top.
                    return new Seat { x = Math.Cos(a) * r, y = -0.42 + 0.72 * (i / 24), z = Math.Sin(a) * r, h = 0.42 + 0.2 * Rnd(i, 4) + 0.2 * (i / 24) };
            });
            var f = Fire(name, seats, 0.45, puffs);
            var root = new Group();
            root.name = name;
            root.Add(f.group);
            root.userData["fire"] = (Action<double>)(t =>
            {
                // The body may be on its side or face down: turn the fire back upright round its middle.
                root.parent?.GetWorldQuaternion(f.group.quaternion).Invert();
                f.draw(t, size, smoke, null);
            });
            return root;
        }
        internal static void Burn(Group g, double t) => (g.userData.Get("fire") as Action<double>)(t);
        public static readonly FIREWEARS FIRE_WEARS = new FIREWEARS {
            // Alight.
            flames = new FireKitFlames { on = "spine", make = () => OnBody("wear:flames", 1, 1, 6), update = Burn },
            // Nearly out: a few small tongues and a lot of smoke.
            flamesLow = new FireKitFlames { on = "spine", make = () => OnBody("wear:flamesLow", 0.45, 1, 7), update = Burn },
            // Just been put out.
            smoulder = new FireKitFlames { on = "spine", make = () => OnBody("wear:smoulder", 0, 0.55, 5), update = Burn } };
        /// How long a ground fire takes to catch, and to die down once it is `out` (seconds).
        internal static readonly double CATCH_S = 0.35;
        public static readonly double DIE_S = 2.5;
        public static readonly Table<Func<Table<object>, SetView>> FIRE_PIECES = new Table<Func<Table<object>, SetView>> {
            // Burning petrol on the ground, `w` by `d` metres. Set to `out` it dies down and leaves a scorch mark.
            ["groundFire"] = p =>
            {
                double w = p["w"] is double ? (double)p["w"] : 1.6;
                double d = p["d"] is double ? (double)p["d"] : 1.2;
                double n = Math.Min(34, Math.Max(8, Js.Round(w * d * 9)));
                var seats = Js.From(n, (_, i) =>
                    {
                        double a = i * 2.4;
                        double r = Math.Sqrt((i + 0.5) / n);
                        return new Seat { x = Math.Cos(a) * r * (w / 2), y = 0, z = Math.Sin(a) * r * (d / 2), h = (0.35 + 0.45 * Rnd(i, 4)) * (1.15 - r * 0.6) };
                });
                var f = Fire("set:groundFire:flames", seats, 0.7, 7);
                var k = new PartKit();
                k.Add(Paint(0x17120f, 0.02), new CircleGeometry(0.5, 18).Scale(w * 1.15, d * 1.15, 1), (0, 0.012, 0), (-Math.PI / 2, 0, 0));
                var group = k.Build("set:groundFire", false);
                group.Add(f.group);
                return new SetView { group = group, update = (set, since, t) =>
                    {
                        if (set == "out")
                        {
                            double left = Math.Max(0, 1 - since / DIE_S);
                            f.draw(t, left, Math.Max(0, 1 - since / (DIE_S * 3)), null);
                            return;
                        }
                        // It goes up with a whoomp: higher than it then burns.
                        double lit = set == null ? 1 : Math.Min(1, since / CATCH_S);
                        double whoomp = set == null ? 0 : 0.9 * Math.Max(0, 1 - Math.Abs(since - 0.3) / 0.5);
                        // Beaten down to half of it by somebody with an extinguisher.
                        if (set == "low")
                        {
                            f.draw(t, 1 - 0.55 * Math.Min(1, since / 0.6), 0.5, null);
                            return;
                        }
                        f.draw(t, lit + whoomp, lit, null);
                    } };
            } };
    }

    public sealed class FireKitFlames
    {
        public string on;
        public Func<Group> make;
        public Action<Group, double> update;
    }

    public sealed class FIREWEARS
    {
        /// Alight.
        public FireKitFlames flames;
        /// Nearly out: a few small tongues and a lot of smoke.
        public FireKitFlames flamesLow;
        /// Just been put out.
        public FireKitFlames smoulder;
    }

}
