using System;
using System.Collections.Generic;
using PaidLeave.People;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Everything one person has on and in their hands, hung from their bones (the clothes' half of `createHumanView`): badge and belt, outfit, hat
    /// and glasses, what a call hands them or puts on them, a gun or a knife, cuffs. The body under it belongs to whoever draws the person.
    public sealed class Dressed
    {
        /// How far outside a part of the body (`Bones.Names`) a spot is, in that joint's space; negative inside.
        public delegate double Depth(string part, Vector3 at);
        /// A woman's hands are a size smaller.
        const double WomansHand = 0.86;
        const double Gravity = 9.8;

        readonly Bones bones;
        readonly Depth depth;
        readonly Gear.DetailMounts mounts;
        readonly List<Mesh> gear;
        readonly Dictionary<Object3D, (double w, double h)> fitted = new Dictionary<Object3D, (double, double)>();
        readonly Dictionary<Mesh, Vector3> torn = new Dictionary<Mesh, Vector3>();
        readonly Bags.BagHold bag = new Bags.BagHold();
        readonly WornCuffs cuffs;
        /// Both hands.
        public bool Cuffed { get; private set; }
        Outfits.Wear wear;
        Look look;
        Variant variant;
        bool glasses, shown = true;
        string wearing;

        /// What their back is doing.
        public Object3D Spine => bones.spine;
        public readonly Carry carry;
        /// The weapon in `bones.gun`.
        public readonly MateTools tools;
        /// What a call puts on somebody changes the body itself: other feet, or hair pressed under a strap. Make it again, then `SetLook`.
        public Action<Feet, bool> OnBody;

        /// A hat or glasses in the air or on the ground.
        sealed class Flying { public Object3D obj; public Vector3 v, spin; public double last; }
        readonly List<Flying> flying = new List<Flying>();

        public Dressed(Bones bones, Look look, bool glasses, Depth depth)
        {
            (this.bones, this.look, this.glasses, this.depth, variant) = (bones, look, glasses, depth, Variant.For(look));
            mounts = new Gear.DetailMounts
            {
                hips = bones.hips, spine = bones.spine, neck = bones.head,
                hands = new List<Object3D> { bones.L.hand, bones.R.hand }, shoulders = new List<Object3D> { bones.L.sh, bones.R.sh },
                knees = new List<Object3D> { bones.LL.knee, bones.RL.knee },
            };
            gear = Gear.AddHumanDetail(look, mounts);
            wear = Outfits.AddWear(look, mounts, glasses);
            wearing = Key();
            carry = new Carry(bones.held, On, (f, s) => OnBody?.Invoke(f, s), FitOf, () => HandSize);
            tools = new MateTools(bones.gun);
            bones.knife.Add(Carried.InFist("knife", HandSize));
            cuffs = new WornCuffs(bones.root, new[] { bones.L.el, bones.R.el }, Rig.ForeArm * 1.17);
            FitTrunk();
            FitHead();
        }

        public double HandSize => look.woman && !look.vest ? WomansHand : 1;
        string Key() => $"{look.outfitName}|{look.build}|{look.hat}|{glasses}|{look.top}|{look.woman}|{look.hairdo}|{variant.hairName}";

        Object3D On(string on)
        {
            switch (on)
            {
                case "spine": return bones.spine;
                case "neck": return bones.neck;
                case "head": return bones.brow;
                case "hips": return bones.hips;
                case "handL": return bones.L.hand;
                case "armL": return bones.L.sh;
                case "armR": return bones.R.sh;
                case "foreL": return bones.L.el;
                case "foreR": return bones.R.el;
                case "thighL": return bones.LL.hip;
                case "thighR": return bones.RL.hip;
                case "footL": case "shinL": return bones.LL.knee;
                case "footR": case "shinR": return bones.RL.knee;
                default: throw new ArgumentException("nothing is worn on " + on);
            }
        }

        /// How far a spot is outside the trunk and the neck, standing straight: what worn things lie on.
        public BodyFit FitOf(string on)
        {
            var leg = on == "thighL" ? "hipL" : on == "thighR" ? "hipR" : on == "shinL" ? "kneeL" : on == "shinR" ? "kneeR" : null;
            if (leg != null) return new BodyFit { depth = p => depth(leg, p) };
            if (on == "head")
            {
                // (Hair and all; the head's own group is as big as their hat.)
                double wide = bones.head.scale.x * bones.brow.scale.x, tall = bones.head.scale.y * bones.brow.scale.y, deep = bones.head.scale.z * bones.brow.scale.z;
                var skull = new Vector3();
                return new BodyFit { depth = p => depth("neck", skull.Set(p.x * wide, p.y * tall, p.z * deep)) };
            }
            double up;
            if (on == "spine") up = 0;
            else if (on == "hips") up = Rig.SpineY;
            else if (on == "neck") up = -Rig.NeckY;
            else return BodyFits.NO_BODY;
            var q = new Vector3();
            return new BodyFit
            {
                depth = p => Math.Min(depth("spine", q.Set(p.x, p.y - up, p.z)),
                    Math.Min(depth("hips", q.Set(p.x, p.y - up + Rig.SpineY, p.z)), depth("neck", q.Set(p.x, p.y - up - Rig.NeckY, p.z)))),
            };
        }

        // ---- The look ----

        /// Badges, pockets and belts were placed on the slim trunk: pushes them out with the wide one. (What a call puts on is made to fit.)
        void FitTrunk()
        {
            foreach (var (joint, part) in new[] { (bones.spine, Segment.Kind.Spine), (bones.hips, Segment.Kind.Hips) })
            {
                var k = Chunks.Of(part, variant.big);
                foreach (var all in new[] { gear, wear.meshes })
                    foreach (var m in all)
                    {
                        if (m.parent != joint) continue;
                        // What it was last fitted for: a big head's trunk is a little wider or slimmer.
                        var was = fitted.TryGetValue(m, out var f) ? f : (w: 1.0, h: 1.0);
                        double w = k.w / was.w, h = k.h / was.h;
                        if (w == 1 && h == 1) continue;
                        fitted[m] = k;
                        m.position.Set(m.position.x * w, m.position.y * h, m.position.z * w);
                        m.scale.Set(m.scale.x * w, m.scale.y * h, m.scale.z * w);
                        // Shot off for now: the size it comes back at has to fit too.
                        if (torn.TryGetValue(m, out var whole)) whole.Set(whole.x * w, whole.y * h, whole.z * w);
                    }
            }
        }

        /// Hats sit on the crown they have; glasses stay with the eyes, which a big head has in the same place.
        void FitHead()
        {
            var (w, h) = Chunks.Of(Segment.Kind.Neck, variant.big);
            bones.head.scale.Set(w, h, w);
            double size = Outfits.HatSize(variant.hairName);
            bones.brow.scale.Set(size, 1, size);
            foreach (var l in wear.loose)
            {
                if (l.obj.parent != l.home) continue;
                if (l.what == "hat") Outfits.ShapeHat(l.obj, variant.big);
                else if (variant.big != BigKind.none)
                {
                    l.obj.scale.Set(1.12, 1.12, 1.3);
                    l.obj.position.Set(0, -0.02, 0.012);
                }
                else
                {
                    l.obj.scale.Set(1, 1, 1);
                    l.obj.position.Set(0, 0, 0);
                }
            }
        }

        /// Another look, or the same one on another body. `reshaped`: the body under it has another shape, so what lies on it is made again.
        /// `stayOff`: a hat that was knocked off stays where it lies.
        public void SetLook(Look next, bool withGlasses, bool reshaped, bool stayOff = false)
        {
            (look, glasses, variant) = (next, withGlasses, Variant.For(next));
            if (stayOff ? Key() != wearing && flying.Count == 0 : Key() != wearing || flying.Count != 0) Rewear();
            FitTrunk();
            FitHead();
            if (reshaped) carry.Refit();
        }

        void Rewear()
        {
            var old = wear;
            foreach (var m in old.meshes) { m.RemoveFromParent(); fitted.Remove(m); torn.Remove(m); }
            foreach (var l in old.loose) l.obj.RemoveFromParent();
            flying.Clear();
            wear = Outfits.AddWear(look, mounts, glasses);
            wearing = Key();
            foreach (var m in wear.meshes) m.visible = shown;
            // The holes go with them.
            var (from, to) = (old.meshes.FindAll(Cloths.IsCloth), wear.meshes.FindAll(Cloths.IsCloth));
            for (var i = 0; i < Math.Min(from.Count, to.Count); i++)
                LooseCloth.CopyHoles(from[i], to[i]);
        }

        /// Shows or hides the clothes together with the body.
        public void Show(bool on)
        {
            shown = on;
            foreach (var m in gear) m.visible = on;
            foreach (var m in wear.meshes) m.visible = on;
        }
        /// The hat is off (`bareHead` in a call).
        public void BareHead(bool on) { foreach (var l in wear.loose) if (l.what == "hat") l.obj.visible = !on; }
        /// The hat, while it is on the head: it counts for the height of somebody in a car.
        public IEnumerable<Object3D> Hats { get { foreach (var l in wear.loose) if (l.what == "hat" && l.obj.parent == l.home) yield return l.obj; } }
        public void SetCuffs(bool on, (char first, bool both)? half = null)
        {
            Cuffed = on && half == null;
            cuffs.Set(on, half);
            // The arms have moved since this picture's own update.
            if (half != null) cuffs.Update();
        }

        // ---- Hits ----

        /// Knocks a hat ("hat"), the glasses, or "all" off: they fly on their own and stay where they land. False: nothing came off.
        public bool KnockOff(double t, double dx, double dz, string what = "hat")
        {
            var scene = bones.root.parent;
            if (scene == null) return false;
            var any = false;
            double l = Js.Or(Js.Hypot(dx, dz), 1);
            foreach (var item in wear.loose)
            {
                if (item.obj.parent != item.home || (what != "all" && item.what != what)) continue;
                Bits.Attach(scene, item.obj); // keeps where it is in the world
                double kick = item.what == "hat" ? 2.6 : 1.6;
                flying.Add(new Flying
                {
                    obj = item.obj, last = t,
                    v = new Vector3(dx / l * kick, 2.2, dz / l * kick),
                    spin = new Vector3(6 * (dz < 0 ? -1 : 1), 3, -5 * (dx < 0 ? -1 : 1)),
                });
                any = true;
            }
            return any;
        }

        /// Anything stiff worn over a hole (a name tag, a tie) is shot off with it, or it would float over the wound. `near`: how near counts (m).
        public void Tear(Joint part, Vector3 local, double radius, double near)
        {
            var world = bones[part].LocalToWorld(local.Clone());
            var p = new Vector3();
            foreach (var m in wear.meshes)
            {
                if (Cloths.IsCloth(m) || torn.ContainsKey(m)) continue;
                m.geometry.ComputeBoundingBox();
                var box = m.geometry.boundingBox;
                m.WorldToLocal(p.Copy(world));
                double x = Math.Max(0, Math.Max(box.min.x - p.x, p.x - box.max.x)), y = Math.Max(0, Math.Max(box.min.y - p.y, p.y - box.max.y)), z = Math.Max(0, Math.Max(box.min.z - p.z, p.z - box.max.z));
                if (Math.Sqrt(x * x + y * y + z * z) * Rig.Scale > Math.Max(radius * 0.9, near)) continue;
                torn[m] = m.scale.Clone();
                m.scale.SetScalar(1e-4);
            }
        }

        /// A round goes through the loose cloth (a robe's skirt, an apron, a hat): a hole `rin` metres wide going in and `rout` going out.
        public void Pierce(Vector3 at, Vector3 dir, double rin, double rout)
        {
            var way = dir.Clone().Normalize();
            foreach (var m in wear.meshes) if (Cloths.IsCloth(m)) LooseCloth.Pierce(m, at, way, rin, rout);
        }

        /// Whole again: holes shut, what was shot off back, hat and glasses on.
        public void Heal()
        {
            foreach (var m in wear.meshes) LooseCloth.Mend(m);
            foreach (var (m, size) in Pairs()) m.scale.Copy(size);
            torn.Clear();
            foreach (var l in wear.loose)
            {
                if (l.obj.parent == l.home) continue;
                l.home.Add(l.obj);
                l.obj.position.Set(0, 0, 0);
                l.obj.rotation.Set(0, 0, 0);
                l.obj.scale.Set(1, 1, 1);
            }
            flying.Clear();
        }
        IEnumerable<(Mesh, Vector3)> Pairs() { foreach (var p in torn) yield return (p.Key, p.Value); }

        // ---- Every picture ----

        /// Carries a bag in the hand clear of the body, once the pose is on the bones. `raised`: how far the pose has the arm up in front, 0 to 1.
        /// `floor`: how high the ground is at x, z. `wall`: how deep a spot is in a wall, or null with none near. True: there is one, and the arm moved.
        public bool ClearBag(double t, double raised, Func<double, double, double> floor, Func<Vector3, double> wall)
        {
            var hung = bones.gun.visible || bones.knife.visible ? null : carry.Hanging;
            if (hung != null)
            {
                bones.R.sh.UpdateWorldMatrix(true, false);
                double up = bones.R.sh.matrixWorld.elements[13] - bones.hips.GetWorldPosition(new Vector3()).y;
                if (up > 0.15)
                {
                    Bags.ClearBag(bones.R, hung.spot, hung.Shell, n => bones[Bones.Named(n)], bones.root, (n, p) => depth(n, p), floor, wall, hung.rest, bag, t, raised, hung.Hugged);
                    return true;
                }
            }
            LetGo();
            return false;
        }
        /// They lie or fall: a bag just hangs.
        public void LetGo() { bag.t = -1; bag.carrier = null; }
        /// Somebody else has already made room for the bag (`Poser`): how its carrier stands to it, for the way it swings. Null: nobody carries one.
        public void CarriedBy(Vector3 forward, Vector3 away) => bag.carrier = forward == null ? null : new Carrier { forward = forward, away = away };

        /// How much a leg may move before the cloth over it is laid anew: more for somebody far away.
        public double Loose = 0.004;
        bool tucked;

        /// Once a picture, after the pose. `busy`: the left hand has something else to do (they fall, or drive). `floor`: how high the ground is at x, z.
        /// Back: the left hand has hold of what the right one holds.
        public bool Update(double t, bool busy, Func<double, double, double> floor)
        {
            cuffs.Update();
            if (bones.smoke.visible && bones.smoke.children.Count == 0) bones.smoke.Add(Smokes.Cigarette());
            // Out of the picture only their shadow shows it: every fourth picture will do.
            if (++waited < 4 && Views.Unseen.Is(bones.root, bones.neck)) Views.Unseen.LeaveOut(bones.root, bones.neck, drape ??= Drape);
            else Drape();
            var two = busy || bones.gun.visible || bones.knife.visible ? null : carry.InBoth;
            var both = two != null && SecondHand.Take(bones.L, two.kind, two.spot, HandSize) > 0.5;
            carry.Phone(bones.phone.visible);
            carry.Update(t, bag.carrier);
            foreach (var f in flying) Fly(f, t, floor);
            return both;
        }

        int waited;
        Action drape;
        /// Everything that hangs over the legs, laid round them as they are now.
        void Drape()
        {
            waited = 0;
            // In a blow-up suit anything hanging over the legs is tucked up: a lifted knee would push it out through the front.
            bool was = tucked;
            tucked = carry.Suited;
            if (wear.flap != null)
            {
                if (was || tucked) wear.flap.visible = !tucked;
                if (!tucked) Apron.DrapeFlap(wear.flap, bones.legs, Loose / 2);
            }
            if (wear.skirts != null) foreach (var m in wear.skirts)
            {
                if (was || tucked) m.visible = !tucked;
                if (!tucked) Skirt.DrapeSkirt(m, bones.legs, Loose);
            }
            // Put on over the rest later (a gown).
            foreach (var g in carry.Worn)
                if (g.parent == bones.hips && g.children.Count != 0 && g.children[0].name == Skirt.LAID) Skirt.DrapeSkirt((Mesh)g.children[0], bones.legs, Loose);
        }

        static void Fly(Flying f, double t, Func<double, double, double> floor)
        {
            double dt = Math.Min(Math.Max(t - f.last, 0), 0.1);
            f.last = t;
            var (at, turn) = (f.obj.position, f.obj.rotation);
            double low = floor(at.x, at.z) + 0.03;
            if (dt == 0 || at.y <= low) return;
            f.v.y -= Gravity * dt;
            at.AddScaledVector(f.v, dt);
            turn.Set(turn.x + f.spin.x * dt, turn.y + f.spin.y * dt, turn.z + f.spin.z * dt);
            if (at.y > low) return;
            // Landed: flat on the ground, where it fell.
            at.y = low;
            turn.x = Math.Floor(turn.x / Math.PI + 0.5) * Math.PI;
            turn.z = 0;
        }

        /// Turns a headlamp's glare to the camera (its place in the world), once a picture for each camera.
        public void Glare(Matrix4 camera)
        {
            foreach (var g in carry.Worn)
                foreach (var c in g.children)
                    if (c.name == "wear:glare") Carried.Glare(c, camera);
        }
    }
}
