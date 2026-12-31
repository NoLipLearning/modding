using System;
using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    /// Where the round is at one moment of a freeze, and the camera that goes round it.
    public sealed class BulletPose
    {
        public V3 eye, look;
        public double fov;
        public V3 tip, end, forward, right, up;
        /// How far it has flown (0 to 1), and how much of the time after the hit has gone (0 to 1).
        public double flight, after, distance;
        public bool pellet, rifle;
    }

    /// The bullet of the reconstruction (client/src/video/bulletCam.ts).
    public static class BulletCam
    {
        public const double Launch = 0.65, Contact = 0.73;
        static double Unit(double n) => Math.Min(1, Math.Max(0, n));
        static double Ease(double x) { x = Unit(x); return x * x * (3 - 2 * x); }
        static bool There(JToken t) => t != null && t.Type != JTokenType.Null && !(t.Type == JTokenType.Boolean && !(bool)t);
        static V3 Place(JToken p) => new V3((double)p["x"], (double)p["y"], (double)p["z"]);

        /// `shot`: the recorded `shot` event. Nothing is added up over time: a seek gives exactly the same tip and camera.
        /// Null when this shot has no flight to show.
        public static BulletPose At(Ev shot, double elapsed, double hold)
        {
            if (shot == null || shot.by != "officer" || There(shot.Other("critter")) || !There(shot.Other("hit")) || elapsed < Launch || hold <= Launch) return null;
            var hit = shot.Other("hit");
            var kind = (string)hit["kind"];
            if (kind != "driver" && kind != "civilian") return null;
            V3 start = Place(shot.Other("from")), end = Place(hit["p"]);
            var forward = end - start;
            var distance = forward.Length();
            if (double.IsNaN(distance) || double.IsInfinity(distance) || distance < 1.3) return null;
            forward = forward.Unit();
            var right = new V3(-forward.z, 0, forward.x);
            if (V3.Dot(right, right) < 1e-6) right = new V3(1, 0, 0);
            right = right.Unit();
            var up = V3.Cross(right, forward);
            var u = Unit((elapsed - Launch) / (hold - Launch));
            var flight = Unit(u / Contact);
            var after = Unit((u - Contact) / (1 - Contact));
            // The rules' shot starts at eye level. Emerge beyond the recorded weapon.
            var skip = Math.Min(0.52, 1.04 / distance);
            var tip = V3.Lerp(start, end, skip + (1 - skip) * flight);
            var arc = Math.PI * (0.04 + 0.92 * Ease(flight));
            var pull = Ease((flight - 0.72) / 0.28);
            var radius = 0.205 + 0.76 * (1 - Ease(flight / 0.23)) + 0.51 * pull + 0.3 * Ease(after);
            var back = 0.64 + 1.6 * Math.Sin(arc) + 0.57 * pull + 0.6 * after;
            var offset = (right * Math.Cos(arc) + up * (Math.Sin(arc) + 0.17) + forward * -back).Unit() * radius;
            return new BulletPose
            {
                eye = tip + offset, look = tip + forward * (-0.025 * (1 - pull)) + up * (0.025 * after), fov = 31 + 6 * pull + 3 * Ease(after),
                tip = tip, end = end, forward = forward, right = right, up = up, flight = flight, after = after, distance = distance,
                pellet = shot.OtherText("gun") == "shotgun", rifle = shot.OtherText("gun") == "rifle",
            };
        }

        /// Takes the recorded shot out of the queue of what is still to happen, at contact, once per playback.
        public static Ev TakeImpact(List<Ev> queue, Ev shot, BulletPose pose)
        {
            if (pose.flight < 1) return null;
            var i = queue.FindIndex(e => e.type == "shot" && e.t == shot.t && e.by == shot.by && (e.oi ?? 0) == (shot.oi ?? 0));
            if (i < 0) return null;
            var e = queue[i];
            queue.RemoveAt(i);
            return e;
        }
    }

    /// One thing to draw, in its parent's space. `args` are the numbers of the three.js shape of that name.
    public sealed class Prop
    {
        public enum Shape { Group, Lathe, Sphere, Torus, Box, Cylinder }
        public string name = "";
        public Shape shape;
        public double[] args = new double[0];
        /// The outline a lathe turns round y: radius and height.
        public double[][] outline;
        public Paint paint;
        public V3 at, size = new V3(1, 1, 1);
        public Quat turn = Quat.None;
        public bool visible = true;
        public readonly List<Prop> parts = new List<Prop>();

        /// `lit`: it takes the light of the scene; otherwise it is this colour everywhere.
        public sealed class Paint
        {
            public bool lit, seeThrough, writesDepth = true;
            public int colour, glow;
            public double metal, rough = 1, opacity = 1;
        }
    }

    /// The round and its wake as plain data: build `root` once, then lay `Update`'s places, turns and `visible` over it.
    /// Local +z is the path; the tapered nose ends at exactly z = 0.
    public sealed class BulletProps
    {
        static readonly double[][] Profile =
        {
            new[] { 0, -0.065 }, new[] { 0.011, -0.065 }, new[] { 0.012, -0.061 }, new[] { 0.012, -0.024 }, new[] { 0.01, -0.013 }, new[] { 0.006, -0.004 }, new[] { 0.0, 0 },
        };
        public readonly Prop root = new Prop { name = "Incident reconstruction" };
        readonly Prop round = new Prop(), trim = new Prop(), wake = new Prop(), slug, ball;

        public BulletProps()
        {
            var copper = new Prop.Paint { lit = true, colour = 0xe89444, glow = 0x602402, metal = 0.32, rough = 0.29 };
            slug = new Prop { shape = Prop.Shape.Lathe, outline = Profile, args = new[] { 32.0 }, paint = copper, turn = Quat.XYZ(Math.PI / 2, 0, 0) };
            ball = new Prop { shape = Prop.Shape.Sphere, args = new[] { 0.011, 20, 12 }, paint = copper, at = new V3(0, 0, -0.011) };
            root.parts.Add(round);
            round.parts.AddRange(new[] { slug, ball, trim });
            foreach (var z in new[] { -0.061, -0.054, -0.038 })
                trim.parts.Add(new Prop { shape = Prop.Shape.Torus, args = new[] { 0.012, 0.00085, 6, 28 }, paint = new Prop.Paint { colour = z == -0.054 ? 0x623417 : 0xffce70 }, at = new V3(0, 0, z) });
            // A rotating copper highlight gives the spin a visible reference.
            trim.parts.Add(new Prop { shape = Prop.Shape.Box, args = new[] { 0.002, 0.0008, 0.032 }, paint = new Prop.Paint { colour = 0xffdf96 }, at = new V3(0, 0.012, -0.041) });
            root.parts.Add(wake);
            var haze = new Prop.Paint { colour = 0xffdd91, seeThrough = true, opacity = 0.23, writesDepth = false };
            for (var i = 0; i < 5; i++)
            {
                var a = 2 * Math.PI * i / 5;
                wake.parts.Add(new Prop
                {
                    shape = Prop.Shape.Cylinder, args = new[] { 0.00065, 0.00005, 0.28, 5 }, paint = haze, turn = Quat.XYZ(-Math.PI / 2, 0, 0),
                    at = new V3(0.014 * Math.Cos(a), 0.014 * Math.Sin(a), 0.21 + i * 0.024),
                });
            }
        }

        public void Update(BulletPose p)
        {
            root.at = p.tip;
            root.turn = Quat.Axes(p.right, p.up, p.forward * -1);
            // Positive local z points back toward the shooter.
            round.turn = Quat.XYZ(0, Math.PI, p.flight * Math.PI * 11);
            var s = p.rifle ? 1.13 : 1;
            round.size = new V3(s, s, s);
            round.visible = wake.visible = p.flight < 1;
            slug.visible = trim.visible = !p.pellet;
            ball.visible = p.pellet;
            wake.turn = Quat.XYZ(0, 0, p.flight * 4);
            wake.size.z = p.pellet ? 0.48 : 1;
        }
    }
}
