using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Spent cases (casings.ts): a small pool, thrown up and to the right of the camera, bouncing once or twice where they land.
    /// How they fly is `SmallEffects`' sum.
    public sealed class Casings
    {
        const int MAX = 8, W = 16;
        const double CASING_LIFE = 4;

        sealed class Casing
        {
            public Mesh mesh;
            public readonly Vector3 vel = new Vector3(), spin = new Vector3();
            public double ground, age, hops;
        }

        readonly Object3D camera;
        readonly List<Casing> casings = new List<Casing>(MAX);
        int landed;
        readonly BufferGeometry casingGeo = new CapsuleGeometry(0.0055, 0.016, 2, 6);
        readonly Material casingMat = Style.Toon(0xc9a23a, new ToonOpts { raw = true, emissive = 0xc9a23a, emissiveIntensity = 0.4 });
        readonly Vector3 camRight = new Vector3(), camUp = new Vector3(), camBack = new Vector3();
        readonly SmallEffects pass = new SmallEffects();
        readonly double[] a = new double[3 + MAX * W];

        public Casings(Object3D camera) => this.camera = camera;

        static double Spread(double n) => 1 + (Js.Random() - 0.5) * n;

        /// A spent case flips out of the ejection port (a world position) and lands at `groundY`.
        public void Eject(Vector3 port, double groundY)
        {
            Casing c = null;
            for (var i = 0; i < casings.Count && c == null; i++)
                if (!casings[i].mesh.visible) c = casings[i];
            if (c == null)
            {
                if (casings.Count < MAX)
                {
                    c = new Casing { mesh = new Mesh(casingGeo, casingMat) { visible = false } };
                    casings.Add(c);
                }
                else
                {
                    c = casings[0];
                    for (var i = 1; i < casings.Count; i++)
                        if (casings[i].age > c.age) c = casings[i];
                }
            }
            var scene = camera;
            while (scene.parent != null) scene = scene.parent;
            if (c.mesh.parent != scene) scene.Add(c.mesh);
            c.mesh.position.Copy(port);
            var m = camera.matrixWorld.elements;
            camRight.Set(m[0], m[1], m[2]);
            camUp.Set(m[4], m[5], m[6]);
            camBack.Set(m[8], m[9], m[10]);
            c.vel.Copy(camRight).MultiplyScalar(1.5 * Spread(0.5));
            c.vel.AddScaledVector(camUp, 1.7 * Spread(0.4));
            c.vel.AddScaledVector(camBack, 0.5 * Spread(1));
            var sx = 14 * Spread(1);
            var sy = 9 * Spread(1);
            var sz = 20 * Spread(1);
            c.spin.Set(sx, sy, sz);
            c.ground = groundY + 0.006;
            c.age = 0;
            c.hops = 0;
            c.mesh.visible = true;
        }

        public void Update(double dt)
        {
            if (casings.Count == 0) return;
            (a[0], a[1], a[2]) = (dt, CASING_LIFE, casings.Count);
            var j = 3;
            foreach (var c in casings)
            {
                var p = c.mesh.position;
                var r = c.mesh.rotation;
                (a[j], a[j + 1], a[j + 2]) = (p.x, p.y, p.z);
                (a[j + 3], a[j + 4], a[j + 5]) = (c.vel.x, c.vel.y, c.vel.z);
                (a[j + 6], a[j + 7], a[j + 8]) = (c.spin.x, c.spin.y, c.spin.z);
                (a[j + 9], a[j + 10], a[j + 11]) = (r.x, r.y, r.z);
                (a[j + 12], a[j + 13], a[j + 14], a[j + 15]) = (c.ground, c.age, c.hops, c.mesh.visible ? 1 : 0);
                j += W;
            }
            pass.Compute(1, a);
            j = 3;
            foreach (var c in casings)
            {
                c.mesh.position.Set(a[j], a[j + 1], a[j + 2]);
                c.vel.Set(a[j + 3], a[j + 4], a[j + 5]);
                c.spin.Set(a[j + 6], a[j + 7], a[j + 8]);
                c.mesh.rotation.Set(a[j + 9], a[j + 10], a[j + 11]);
                c.age = a[j + 13];
                if (c.hops == 0 && a[j + 14] != 0) landed++;
                c.hops = a[j + 14];
                c.mesh.visible = a[j + 15] != 0;
                j += W;
            }
        }

        /// Cases in the air or on the ground.
        public int Count()
        {
            var n = 0;
            foreach (var c in casings)
                if (c.mesh.visible) n++;
            return n;
        }
        /// How many cases have hit the ground so far (each counts once, on its first bounce).
        public int Landed() => landed;
    }
}
