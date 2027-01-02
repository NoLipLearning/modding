// Was render/aidScene.ts.
using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.People
{
    /// The wound to dress: on which limb, where, and which way it faces there.
    public sealed class AidSpot { public Object3D pivot; public Vector3 local, normal; }

    /// What "Render aid" looks like: a med bag lands beside the patient, the officer's gloved hands press a pad onto the wound, and a taped
    /// dressing stays on the body afterwards. Picture only: the rules mark the patient as helped the moment the key is pressed.
    public sealed class AidScene
    {
        /// Seconds: bag lands, pad goes on, hands leave.
        const double T_BAG = 0.45, T_PAD = 1.1, T_DONE = 4.4;
        public const double Seconds = 5;
        static readonly Vector3 FORWARD = new Vector3(0, 0, 1);

        readonly Object3D scene;
        readonly Group bag = new Group(), lid = new Group(), pad = new Group();
        readonly Mesh soak;
        readonly Mesh[] tapes = new Mesh[2];
        readonly (Group g, Mesh fore)[] arms = new (Group, Mesh)[2];
        double t;
        bool live;
        AidSpot spot;
        readonly Vector3 bagAt = new Vector3(), wound = new Vector3(), facing = new Vector3(), tmp = new Vector3();

        public AidScene(Object3D scene)
        {
            this.scene = scene;
            Material red = Style.Toon(0xc41a1a), white = Style.Toon(0xf2f0ea), dark = Style.Toon(0x16181c);
            var glove = Style.ToonUnique(new ToonOpts { color = 0x3f74d6, raw = true });
            var sleeve = Style.ToonUnique(new ToonOpts { color = 0x27375f, raw = true });
            var stain = new MeshBasicMaterial { color = 0x8a0606 };
            static Mesh Box(double x, double y, double z, Material m, double px, double py, double pz)
            {
                var b = new Mesh(new BoxGeometry(x, y, z), m);
                b.position.Set(px, py, pz);
                return b;
            }

            // The med bag: a red duffel with a white cross, a carry strap and a lid that flips open.
            lid.position.Set(0, 0.2, -0.11);
            lid.Add(Box(0.36, 0.025, 0.22, red, 0, 0.012, 0.11), Box(0.13, 0.006, 0.04, white, 0, 0.028, 0.11), Box(0.04, 0.006, 0.13, white, 0, 0.028, 0.11));
            var strap = new Mesh(new TorusGeometry(0.09, 0.012, 5, 10, Math.PI), dark);
            strap.position.Set(0, 0.2, 0);
            bag.Add(Box(0.36, 0.2, 0.22, red, 0, 0.1, 0), lid, Box(0.11, 0.035, 0.006, white, 0, 0.1, 0.113), Box(0.035, 0.11, 0.006, white, 0, 0.1, 0.113), strap);
            foreach (var x in new[] { -0.09, 0, 0.09 })
            {
                var r = new Mesh(new CylinderGeometry(0.03, 0.03, 0.06, 8), white);
                r.position.Set(x, 0.2, 0.02);
                bag.Add(r);
            }
            bag.Traverse(o => o.castShadow = true);
            bag.visible = false;
            scene.Add(bag);

            // The dressing: a pad that soaks through a little, with two strips of tape once it is on.
            soak = new Mesh(new CircleGeometry(0.045, 12), stain);
            soak.position.z = 0.016;
            pad.Add(Box(0.15, 0.15, 0.03, white, 0, 0, 0), soak);
            for (var i = 0; i < 2; i++)
            {
                pad.Add(tapes[i] = Box(0.26, 0.035, 0.008, white, 0, 0, 0.016));
                tapes[i].rotation.z = i == 0 ? 0.5 : -0.5;
            }
            pad.visible = false;
            scene.Add(pad);

            // The officer's arms: sleeves from under the camera to two gloved hands on the pad.
            for (var i = 0; i < 2; i++)
            {
                var g = new Group();
                var fore = new Mesh(new CylinderGeometry(0.036 * PaidLeave.Sculpting.Anatomy.OfficerWrists, 0.05 * PaidLeave.Sculpting.Anatomy.OfficerArms, 1, 8), sleeve);
                fore.rotation.x = Math.PI / 2;
                fore.position.z = 0.5;
                var hand = new Mesh(new SphereGeometry(0.075, 10, 8), glove);
                hand.scale.Set(1.15, 0.7, 1.5);
                g.Add(fore, hand);
                g.visible = false;
                scene.Add(g);
                arms[i] = (g, fore);
            }
        }

        static double Smooth(double x, double a, double b)
        {
            var k = Math.Max(0, Math.Min(1, (x - a) / (b - a)));
            return k * k * (3 - 2 * k);
        }

        /// Where the wound is right now and which way it faces, in the world.
        void Locate()
        {
            if (spot == null) return;
            spot.pivot.LocalToWorld(wound.Copy(spot.local));
            facing.Copy(spot.normal).TransformDirection(spot.pivot.matrixWorld);
            // A wound facing the floor cannot be reached: dress the side that faces up instead.
            if (facing.y < -0.2) facing.Set(0, 1, 0);
        }

        void Finish()
        {
            live = false;
            t = 0;
            foreach (var a in arms) a.g.visible = false;
            lid.rotation.x = -1.9;
            bag.position.Copy(bagAt);
            if (spot == null) return;
            // Taped on: from here it rides the limb it is on.
            Locate();
            pad.position.Copy(wound).AddScaledVector(facing, 0.03);
            pad.quaternion.SetFromUnitVectors(FORWARD, facing);
            pad.UpdateWorldMatrix(true, false);
            var on = spot.pivot.matrixWorld.Clone().Invert();
            if (pad.parent != null) on.Multiply(pad.parent.matrixWorld);
            pad.ApplyMatrix4(on);
            spot.pivot.Add(pad);
            pad.UpdateWorldMatrix(false, true);
            foreach (var x in tapes) x.visible = true;
            soak.scale.SetScalar(1);
        }

        /// `s` is the wound to dress (or null: the chest of `body`). With `animate` false it jumps to the end.
        public void Start(AidSpot s, Object3D body, Vector3 eye, bool animate)
        {
            Reset();
            body.UpdateWorldMatrix(true, true);
            spot = s ?? new AidSpot { pivot = body, local = new Vector3(0, 0.3, 0.12), normal = new Vector3(0, 0, 1) };
            Locate();
            // The bag sits on the ground beside the patient, on the officer's side.
            tmp.Copy(eye ?? wound).Sub(wound).SetY(0);
            if (tmp.LengthSq() < 0.01) tmp.Set(0, 0, 1);
            tmp.Normalize();
            bagAt.Set(wound.x + tmp.x * 0.35 - tmp.z * 0.45, 0, wound.z + tmp.z * 0.35 + tmp.x * 0.45);
            bagAt.y = Terrain.GroundY(bagAt.x, bagAt.z);
            bag.rotation.y = Math.Atan2(tmp.x, tmp.z) + 0.5;
            bag.visible = pad.visible = true;
            foreach (var x in tapes) x.visible = false;
            soak.scale.SetScalar(0.01);
            live = true;
            t = 0;
            if (!animate) Finish();
        }

        public void Update(double dt, Vector3 eye)
        {
            if (!live) return;
            t += dt;
            Locate();
            // Walked off mid-dressing: it is finished without the hands.
            if (t >= T_DONE || eye != null && eye.DistanceTo(wound) > 3.2) { Finish(); return; }
            // 1. The bag drops in, bounces once, and the lid flips open.
            var k = Math.Min(1, t / T_BAG);
            bag.position.Set(bagAt.x, bagAt.y + (1 - k) * (1 - k) * 0.7 + Math.Abs(Math.Sin(k * 6.3)) * 0.05 * (1 - k), bagAt.z);
            lid.rotation.x = -1.9 * Smooth(t, T_BAG, T_BAG + 0.3);
            // 2. The pad comes out of the bag and onto the wound.
            var p = Smooth(t, T_BAG + 0.2, T_PAD);
            var press = t > T_PAD ? Math.Max(0, Math.Sin((t - T_PAD) * 7)) * 0.012 : 0;
            tmp.Copy(wound).AddScaledVector(facing, 0.03 - press);
            pad.position.Set(bagAt.x, bagAt.y + 0.25, bagAt.z).Lerp(tmp, p);
            pad.position.y += Math.Sin(p * Math.PI) * 0.18;
            pad.quaternion.SetFromUnitVectors(FORWARD, facing);
            pad.visible = t > T_BAG + 0.2;
            soak.scale.SetScalar(Math.Max(0.01, Smooth(t, T_PAD + 0.4, T_DONE)));
            // 3. Both hands on it, pushing down, then away.
            var leave = Smooth(t, T_DONE - 0.5, T_DONE);
            for (var i = 0; i < 2; i++)
            {
                var (g, fore) = arms[i];
                g.visible = eye != null && t > T_BAG + 0.1;
                if (eye == null) continue;
                var sideways = tmp.Copy(facing).Cross(new Vector3(0, 1, 0.01)).Normalize();
                var from = new Vector3(eye.x, eye.y - 0.5, eye.z).AddScaledVector(sideways, i != 0 ? 0.3 : -0.3);
                var to = pad.position.Clone().AddScaledVector(facing, 0.04).AddScaledVector(sideways, i != 0 ? 0.07 : -0.07).Lerp(from, leave * 0.7);
                var len = Math.Max(0.05, from.DistanceTo(to));
                g.position.Copy(to);
                g.quaternion.SetFromUnitVectors(FORWARD, from.Sub(to).Normalize());
                fore.scale.Set(1, len, 1);
                fore.position.z = len / 2;
            }
        }

        public void Reset()
        {
            live = false;
            t = 0;
            spot = null;
            bag.visible = pad.visible = false;
            scene.Add(pad);
            // Taken off the limb of the last one, whose size it had taken on.
            pad.scale.SetScalar(1);
            foreach (var a in arms) a.g.visible = false;
        }
        /// Things left on show (the bag and the dressing).
        public int Count => (bag.visible ? 1 : 0) + (pad.visible ? 1 : 0);
        /// 0 when idle, otherwise seconds into the animation.
        public double Time => live ? t : 0;
    }
}
