using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Sculpting;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;

namespace PaidLeave.Items
{
    using Mesh = PaidLeave.Three.Mesh;
    using Look = PaidLeave.Sculpting.Look;
    /// As `render/humanDetail.ts`.
    public static class Gear
    {
        /// Small extra blocks on officers: badge, radio, name tag, shoulder patches and a holster. The face,
        /// hair, clothes, belt, soles and hands are part of the sculpted body now (see `sculpt.ts`). None of
        /// these cast shadows, and geometry and materials are shared between people, so a crowd stays cheap.
        public sealed class DetailMounts
        {
            public Object3D hips;
            public Object3D spine;
            public Object3D neck;
            public List<Object3D> hands;
            public List<Object3D> shoulders;
            public List<Object3D> knees;
        }

        static readonly JsMap<string, BufferGeometry> geos = new JsMap<string, BufferGeometry>();

        public static BufferGeometry Box(double w, double h, double d)
        {
            var k = $"{w}|{h}|{d}";
            BufferGeometry g = geos.Get(k);
            if (g == null)
                geos.Set(k, (g = new BoxGeometry(w, h, d)));
            return g;
        }

        public static BufferGeometry Cyl(double rt, double rb, double h, int seg)
        {
            var k = $"c{rt}|{rb}|{h}|{seg}";
            BufferGeometry g = geos.Get(k);
            if (g == null)
                geos.Set(k, (g = new CylinderGeometry(rt, rb, h, seg)));
            return g;
        }

        public static BufferGeometry Tor(double r, double t)
        {
            var k = $"t{r}|{t}";
            BufferGeometry g = geos.Get(k);
            if (g == null)
                geos.Set(k, (g = new TorusGeometry(r, t, 5, 10)));
            return g;
        }

        static readonly JsMap<string, MeshToonMaterial> mats = new JsMap<string, MeshToonMaterial>();

        public static MeshToonMaterial Mat(int hex, double rough = 0.85, double metal = 0)
        {
            var k = $"{hex}|{rough}|{metal}";
            var m = mats.Get(k);
            if (m == null)
                mats.Set(k, (m = Cloths.OwnLit(Std(hex, rough, metal))));
            return m;
        }

        /// Adds the officer detail blocks (none for anyone else). Returns the meshes so the caller can hide them with the body.
        public static List<Mesh> AddHumanDetail(Look c, DetailMounts at)
        {
            var @out = new List<Mesh>();
            if (!(c.vest))
                return @out;
            double belly = Variant.For(c).belly;
            // A broader build carries its vest and belt further out, and everything pinned to them with it.
            double wide = Chunks.Width(c.build);
            Mesh Add(BufferGeometry geo, Material m, Object3D p, double x, double y, double z)
            {
                var mesh = new Mesh(geo, m);
                double k = p == at.spine || p == at.hips ? wide : 1;
                mesh.position.Set(x * k, y, z * k);
                mesh.castShadow = false;
                mesh.receiveShadow = true;
                p.Add(mesh);
                @out.Add(mesh);
                return mesh;
            }
            var dark = Mat(0x0b0b0d, 0.5);
            var leather = Mat(0x17181c, 0.4);
            var steel = Mat(0xc8ccd4, 0.3, 0.8);
            var gold = Mat(0xe8b82a, 0.35, 0.8);
            var patchBlue = Mat(0x2f5ccf, 0.8);
            var reflect = Mat(0xf2c500, 0.5);
            var grip = Mat(0x4a4e58, 0.5);
            var taser = Mat(0xf0c000, 0.6);
            double front = 0.142;
            double bz = 0.026 * (belly == 2 ? 1 : belly == 1 ? 0.5 : 0);
            // Chest: a chunky gold shield badge (wearer's left), name bar, shoulder radio with its antenna.
            Add(Cyl(0.034, 0.034, 0.012, 5), gold, at.spine, 0.115, 0.47, front + 0.004).rotation.x = Math.PI / 2;
            Add(Box(0.03, 0.03, 0.006), Mat(0xfff0b0, 0.4), at.spine, 0.115, 0.47, front + 0.011);
            Add(Box(0.1, 0.024, 0.008), steel, at.spine, -0.11, 0.47, front + 0.002);
            Add(Box(0.058, 0.1, 0.038), dark, at.spine, -0.15, 0.37, front + 0.016);
            Add(Box(0.014, 0.014, 0.01), Mat(0xd23030, 0.5), at.spine, -0.15, 0.405, front + 0.04);
            Add(Box(0.01, 0.12, 0.01), dark, at.spine, -0.165, 0.5, front + 0.004);
            Add(Box(0.012, 0.012, 0.012), dark, at.spine, -0.165, 0.565, front + 0.004);
            // Back: a reflective block-letter bar.
            for (var i = 0; i < 6; i++)
                Add(Box(0.026, 0.05, 0.008), reflect, at.spine, -0.087 + i * 0.035, 0.42, -0.142);
            Add(Box(0.22, 0.014, 0.008), reflect, at.spine, 0, 0.35, -0.142);
            // Round shoulder patches on the outer sleeves, with a gold rim.
            for (var i = 0; i < at.shoulders.Count; i++)
            {
                var sh = at.shoulders[i];
                int side = i == 0 ? 1 : -1;
                foreach (var (r, h, m, o) in new (double, double, MeshToonMaterial, double)[] { (0.04, 0.012, gold, 0.078), (0.031, 0.014, patchBlue, 0.081) })
                {
                    var p = Add(Cyl(r, r, h, 10), m, sh, side * o * PaidLeave.Sculpting.Anatomy.OfficerArms, -0.09, 0);
                    p.rotation.z = Math.PI / 2;
                }
            }
            // Duty belt (hips group; the belt is at y +0.09). Holster with a pistol grip on the right hip.
            double hx = 0.197 + 0.008 * belly;
            Add(Box(0.058, 0.15, 0.09), leather, at.hips, -hx, -0.01, 0.03 + bz * 0.5);
            Add(Box(0.04, 0.05, 0.05), grip, at.hips, -hx, 0.098, -0.002 + bz * 0.5);
            Add(Box(0.062, 0.02, 0.094), steel, at.hips, -hx, 0.068, 0.03 + bz * 0.5);
            // Magazine pouches on the front left, a yellow taser holster and a flashlight on the left hip.
            foreach (var x in new[] { 0.075, 0.125 })
                Add(Box(0.04, 0.062, 0.042), leather, at.hips, x, 0.085, 0.128 + bz);
            Add(Box(0.052, 0.1, 0.06), taser, at.hips, hx, -0.005, 0.02 + bz * 0.4);
            Add(Cyl(0.013, 0.013, 0.12, 8), dark, at.hips, hx - 0.01, -0.09, -0.04);
            // Cuffs pouch and steel cuffs at the back.
            Add(Box(0.075, 0.065, 0.03), leather, at.hips, 0.0, 0.08, -0.13 - bz * 0.2);
            foreach (var x in new[] { -0.07, -0.1 })
            {
                var ring = Add(Tor(0.02, 0.006), steel, at.hips, x, 0.075, -0.128 - bz * 0.2);
                ring.rotation.y = Math.PI / 2;
            }
            return @out;
        }
    }
}
