using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using static PaidLeave.Town.BodyFits;
using static PaidLeave.Town.ItemModels;
using static PaidLeave.Town.Materials;
using static PaidLeave.Town.PartKits;
using static PaidLeave.Town.Style;
using static PaidLeave.Town.WeaponModels;

using static PaidLeave.Items.Bits;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.Items
{
    using Filter = PaidLeave.Three.Filter;
    using Side = PaidLeave.Three.Side;

    /// As `render/carryKit.ts`.
    public static class Carried
    {
        /// What people in a call's scene hold and wear on top of their clothes (`hold` and `wear` in an
        /// incident's `stage`; the names are in docs/staging.md). Held things are built lying the way they
        /// stand on a table (up +y) and turned into the fist here; worn things are built in the space of the
        /// joint they hang from.
        public const double H = Math.PI / 2;

        /// Things in a hand, standing on their base at the origin.
        /// (Its papers lie in the hand another way than the desk's.)
        public static readonly Table<Func<Group>> HOLDS = new Table<Func<Group>>().Merge(Paperwork.PAPERWORK).Merge(Placards.PLACARDS).Merge(new Table<Func<Group>> { ["fogger"] = RiotGear.Fogger }).Merge(new Table<Func<Group>>
        {
            /// A turned table leg, held by the thin end; the top is where it broke off.
            ["tableLeg"] = () =>
                new PartKit()
                    .Tube(0x7a4e2a, (0.036, 0.022, 0.5), (0, 0.22, 0), (0, 0, 0), 8)
                    .Tube(0x8a5a32, (0.044, 0.044, 0.04), (0, 0.4, 0), (0, 0, 0), 8)
                    .Tube(0x8a5a32, (0.05, 0.05, 0.1), (0, 0.5, 0), (0, 0, 0), 4)
                    .Tube(0xc79a62, (0.004, 0.04, 0.12), (0.012, 0.6, 0), (0, 0, 0.12), 5)
                    .Tube(0xb0834e, (0.004, 0.024, 0.08), (-0.022, 0.58, 0.014), (0.1, 0, -0.2), 5)
                    .Build("hold:tableLeg"),
            ["glass"] = () =>
                new PartKit()
                    .Add(Paint(0x86aebc, 0.08), new CylinderGeometry(0.056, 0.042, 0.23, 12, 1, true), (0, 0.115, 0))
                    .Tube(0x9ab8c4, (0.043, 0.043, 0.02), (0, 0.01, 0))
                    // The last of the foam, dried on the inside.
                    .Tube(0xf4ead0, (0.051, 0.049, 0.012), (0, 0.15, 0), (0, 0, 0), 12)
                    .Build("hold:glass"),
            // Pink, with a bite's worth of icing over the edge. Lies flat in the fist and stands up in a dog's teeth.
            ["donut"] = () =>
                new PartKit()
                    .Add(Paint(0xc98a45), new TorusGeometry(0.062, 0.034, 10, 18), (0, 0.09, 0))
                    .Add(Paint(0xf07fb4), new TorusGeometry(0.062, 0.03, 10, 18).Scale(1.02, 1.02, 1), (0, 0.09, 0.009))
                    .Build("hold:donut"),
            ["cup"] = () =>
                new PartKit()
                    .Tube(0xf0ece0, (0.038, 0.028, 0.11), (0, 0.055, 0))
                    .Tube(0x5a3a22, (0.041, 0.041, 0.012), (0, 0.115, 0))
                    .Tube(0xa87848, (0.0375, 0.033, 0.05), (0, 0.06, 0))
                    .Build("hold:cup"),
            // A petrol nozzle: the fist round its grip, the trigger behind a guard, the spout ahead and down, the
            // hose hanging from the end of the grip.
            ["nozzle"] = () =>
                new PartKit()
                    .Tube(0x14161a, (0.026, 0.03, 0.13), (0, 0.02, 0), (-0.15, 0, 0), 10)
                    .Box(0x1f7a3a, (0.066, 0.06, 0.17), (0, 0.105, 0.055), (0.12, 0, 0))
                    .Box(0x2f9a4c, (0.05, 0.02, 0.12), (0, 0.142, 0.05), (0.12, 0, 0))
                    .Box(0xf0ece0, (0.068, 0.024, 0.05), (0, 0.108, 0.05), (0.12, 0, 0))
                    .Box(0xc8ccd2, (0.014, 0.075, 0.012), (0, 0.045, 0.062), (0.25, 0, 0))
                    .Box(0x14161a, (0.022, 0.014, 0.1), (0, -0.035, 0.05))
                    .Box(0x14161a, (0.022, 0.12, 0.014), (0, 0.025, 0.1))
                    .Tube(0x3a3e46, (0.026, 0.026, 0.05), (0, 0.09, 0.155), (H + 0.12, 0, 0), 10)
                    .Tube(0xb4bac2, (0.017, 0.017, 0.13), (0, 0.075, 0.225), (H + 0.2, 0, 0), 10)
                    .Tube(0xb4bac2, (0.015, 0.017, 0.12), (0, 0.028, 0.325), (H + 0.75, 0, 0), 10)
                    .Tube(0x14161a, (0.02, 0.02, 0.12), (0, -0.09, -0.02), (0.3, 0, 0), 10)
                    .Tube(0x14161a, (0.02, 0.02, 0.2), (0, -0.22, -0.095), (0.65, 0, 0), 10)
                    .Tube(0x14161a, (0.02, 0.02, 0.22), (0, -0.39, -0.13), (-0.2, 0, 0), 10)
                    .Build("hold:nozzle"),
            ["extinguisher"] = () =>
                new PartKit()
                    .Tube(0xb02a22, (0.075, 0.075, 0.36), (0, -0.16, 0), (0, 0, 0), 14)
                    .Tube(0x14161a, (0.03, 0.05, 0.07), (0, 0.05, 0))
                    .Box(0x14161a, (0.03, 0.03, 0.14), (0, 0.09, 0.03))
                    .Tube(0x14161a, (0.012, 0.012, 0.3), (0.08, -0.08, 0.03), (0.15, 0, 0), 6)
                    .Build("hold:extinguisher"),
            /// Glenn's pot plant, held by the pot.
            ["deskPlant"] = () => Bank.DeskPlant(),
            ["keys"] = () =>
                new PartKit()
                    .Box(0x1c1e26, (0.034, 0.06, 0.016), (0, 0.03, 0))
                    .Add(Shine(0xe04030, 1.2), new BoxGeometry(0.014, 0.012, 0.004), (0, 0.042, 0.009))
                    .Add(Paint(0xc8ccd2, 0.35), new TorusGeometry(0.02, 0.003, 4, 10), (0, -0.005, 0))
                    .Box(0xc9a24a, (0.012, 0.06, 0.004), (0.012, -0.045, 0), (0, 0, 0.25))
                    .Box(0xc8ccd2, (0.012, 0.055, 0.004), (-0.012, -0.042, 0.003), (0, 0, -0.3))
                    .Build("hold:keys"),
            ["towel"] = () =>
                new PartKit()
                    .Box(0xe8e4d8, (0.12, 0.06, 0.09), (0, 0.02, 0), (0.2, 0.3, 0))
                    .Box(0xd8d2c0, (0.08, 0.12, 0.03), (0.02, -0.05, 0.02), (0.1, 0, 0.2))
                    .Box(0xb02a22, (0.06, 0.02, 0.05), (-0.01, 0.045, 0), (0.2, 0.3, 0))
                    .Build("hold:towel"),
            ["chips"] = () =>
                new PartKit()
                    .Box(0xe0a020, (0.15, 0.2, 0.05), (0, 0.1, 0))
                    .Box(0xd23a2a, (0.152, 0.06, 0.052), (0, 0.11, 0))
                    .Box(0xf6e8b0, (0.15, 0.014, 0.012), (0, 0.206, 0))
                    .Box(0xf6e8b0, (0.15, 0.014, 0.012), (0, -0.004, 0))
                    .Build("hold:chips"),
            ["milk"] = () =>
                new PartKit()
                    .Box(0xf4f4f0, (0.09, 0.15, 0.09), (0, 0.075, 0))
                    .Tube(0xf4f4f0, (0.022, 0.05, 0.04), (0, 0.17, 0))
                    .Tube(0x2a5ab0, (0.024, 0.024, 0.02), (0, 0.2, 0))
                    .Box(0x2a5ab0, (0.092, 0.05, 0.092), (0, 0.07, 0))
                    .Build("hold:milk"),
            /// Barbecue tongs, lying down, tips toward +x.
            ["tongs"] = () =>
                new PartKit()
                    .Box(0xc8ccd2, (0.36, 0.01, 0.018), (0.1, 0.012, 0.022), (0, -0.1, 0))
                    .Box(0xc8ccd2, (0.36, 0.01, 0.018), (0.1, 0.012, -0.022), (0, 0.1, 0))
                    .Box(0x24262c, (0.05, 0.02, 0.03), (-0.07, 0.012, 0))
                    .Box(0x9aa0a8, (0.05, 0.03, 0.012), (0.27, 0.016, 0.036))
                    .Box(0x9aa0a8, (0.05, 0.03, 0.012), (0.27, 0.016, -0.036))
                    .Build("hold:tongs"),
            ["shotgun"] = () => LongGuns.LyingLongGun("shotgun", "hold:shotgun"),
            ["rifle"] = () => LongGuns.LyingLongGun("rifle", "hold:rifle"),
            ["lmg"] = () => LongGuns.LyingLongGun("lmg", "hold:lmg"),
            ["pinchedPistol"] = QuikFuel.PinchedPistol,
            ["boxCutter"] = Pond.BoxCutter,
            /// The phone held up on its side to take a picture (with `photo` arms).
            ["phoneUp"] = () => BuildItem("phone"),
            ["phoneEar"] = () => BuildItem("phone"),
            ["foodBagArm"] = () => Crash.CRASH_HOLDS["foodBag"](),
            // Lying along +x, like the phone: they stick out of the fist toward the reader.
            ["papers"] = () =>
                new PartKit()
                    .Box(0xf6f2e6, (0.24, 0.004, 0.17), (0.1, 0.004, 0), (0, 0.05, 0))
                    .Box(0xe8f0f6, (0.23, 0.004, 0.16), (0.11, 0.009, 0.008), (0, -0.07, 0.02))
                    .Box(0x8a8f98, (0.15, 0.002, 0.008), (0.11, 0.013, 0.03), (0, -0.07, 0.02))
                    .Box(0x8a8f98, (0.15, 0.002, 0.008), (0.11, 0.013, 0), (0, -0.07, 0.02))
                    .Box(0x8a8f98, (0.1, 0.002, 0.008), (0.09, 0.013, -0.03), (0, -0.07, 0.02))
                    .Build("hold:papers"),
            ["envelope"] = () =>
                new PartKit()
                    .Box(0xfbfaf4, (0.22, 0.008, 0.11), (0.1, 0.004, 0))
                    .Box(0xd8d4c6, (0.12, 0.002, 0.006), (0.1, 0.009, 0.02), (0, 0.5, 0))
                    .Box(0xd8d4c6, (0.12, 0.002, 0.006), (0.1, 0.009, -0.02), (0, -0.5, 0))
                    .Build("hold:envelope"),
            ["pen"] = () =>
                new PartKit()
                    .Tube(0x20304a, (0.008, 0.008, 0.13), (0, 0.02, 0))
                    .Tube(0xd8dce2, (0.008, 0.002, 0.02), (0, 0.095, 0))
                    .Build("hold:pen"),
        })
            .Merge(Oddball.ODDBALL_HOLDS).Merge(Brawl.BRAWL_HOLDS).Merge(Plaza.PLAZA_HOLDS).Merge(FireCrew.FIRE_HOLDS).Merge(Medic.MEDIC_HOLDS)
            .Merge(Crash.CRASH_HOLDS).Merge(Pump.PUMP_HOLDS).Merge(Home.HOME_HOLDS).Merge(Diaper.DIAPER_HOLDS);

        /// Every name `hold` may use.
        public static readonly List<string> HOLD_KINDS = Js.Cat(HOLDS.Keys(), ITEM_KINDS.Filter(k => k != "cuffs"));

        /// One held or put-down thing, resting on its base at the origin.
        public static Group BuildHold(string kind)
        {
            var make = HOLDS[kind];
            if (make != null)
                return make();
            return HOLD_KINDS.Has(kind) ? BuildItem(kind) : null;
        }

        /// A thing in the right hand, for a hand of `size` (hangs where held things do, HELD_AT). grips.ts says how.
        public static Group InFist(string kind, double size)
        {
            var model = BuildHold(kind);
            if (model == null)
                return null;
            var g = new Group();
            g.Add(model);
            var grip = Grips.GRIPS[kind];
            Grips.PutInHand(model, grip);
            // Everything turns and grows about the middle of the fist.
            var spot = new Group();
            spot.name = "spot";
            Grips.SpotOf(grip, spot.position);
            spot.quaternion.Copy(model.quaternion);
            g.Add(spot);
            g.UpdateMatrixWorld(true);
            Attach(spot, model);
            // The hand's own place, undoing what the held things hang from.
            g.position
                .Set(Grips.HAND_AT.Item1, Grips.HAND_AT.Item2, Grips.HAND_AT.Item3)
                .Sub(new Vector3(Grips.HELD_AT.Item1, Grips.HELD_AT.Item2, Grips.HELD_AT.Item3))
                .DivideScalar(Grips.HELD_SIZE);
            g.scale.SetScalar(size / Grips.HELD_SIZE);
            return g;
        }

        /// The pen in the left hand of somebody signing something: the right hand's, in a mirror.
        public static Group PenInLeft(double size)
        {
            var g = new Group();
            var pen = BuildHold("pen");
            Grips.PutInHand(pen, Grips.GRIPS["pen"]);
            g.Add(pen);
            g.position.Set(Grips.HAND_AT.Item1, Grips.HAND_AT.Item2, Grips.HAND_AT.Item3);
            g.scale.Set(-size, size, size);
            return g;
        }



        /// Straps over both shoulders and a bag on the back, clear of whoever's back it is. `b` is how far it had to move.
        public static (PartKit k, double b) Backpack(int hex, int dark, BodyFit fit)
        {
            var k = new PartKit();
            double b = -Shove(fit, Patch(0, 0.27, -0.155, 0.34, 0.4), (0, 0, -1));
            k.Box(hex, (0.36, 0.4, 0.17), (0, 0.27, b - 0.24));
            k.Tube(hex, (0.18, 0.18, 0.17), (0, 0.46, b - 0.24), (H, 0, 0), 12);
            k.Box(dark, (0.28, 0.17, 0.05), (0, 0.17, b - 0.34));
            k.Box(dark, (0.29, 0.02, 0.055), (0, 0.265, b - 0.34));
            k.Box(dark, (0.08, 0.03, 0.03), (0, 0.65, b - 0.21));
            foreach (var s in new[] { -1, 1 })
                FireCrew.Harness(k, fit, dark, s, 0.14, b);
            return (k, b);
        }

        public const int GOWN = 0xb7ced6;
        /// How flat the gown is from front to back.
        public const double GOWN_Z = 0.86;

        /// One cone of the gown, with the little pattern on it: radius at the top and bottom, height, middle.
        public static PartKit GownPart(double top, double low, double h, double mid, BodyFit fit)
        {
            var k = new PartKit();
            var cone = new CylinderGeometry(top, low, h, 36, 10).Scale(1, 1, GOWN_Z).Translate(0, mid, 0);
            k.Add(Paint(GOWN), Swell(fit, cone, 0.012, GOWN_MOST), (0, 0, 0));
            for (var i = 0; i < 30; i++)
            {
                double a = i * 2.4;
                double u = (i + 0.5) / 30;
                double r = low + (top - low) * u + 0.002;
                double x = Math.Sin(a) * r, y = mid - h / 2 + h * u, z = Math.Cos(a) * r * GOWN_Z;
                double @out = 1 + SwellBy(fit, (x, y, z), 0.013, GOWN_MOST) / Js.Hypot(x, z);
                k.Box(0x6d93a6, (0.022, 0.022, 0.006), (x * @out, y, z * @out), (0, a, 0.78));
            }
            return k;
        }

        /// How far it may bulge at the sides.
        public const double GOWN_MOST = 0.1;

        /// The gown from the belly to the knees: soft, laid over the legs every frame (`LAID`).
        public static Group GownSkirt(BodyFit fit)
        {
            var geo = Swell(fit, Skirt.SkirtShape(Skirt.GOWN, new Skirt.Cut { belly = 0, wide = 1 }, (1, 1)), 0.014, GOWN_MOST);
            var g = new Group();
            g.name = "wear:gown";
            var m = new Mesh(Apron.OwnFlap(geo), Paint(GOWN));
            m.castShadow = m.receiveShadow = true;
            m.name = Skirt.LAID;
            g.Add(m);
            return g;
        }

        /// What the skirt hangs from: the front of it up to the collar, and the ties.
        public static Group GownTop(BodyFit fit)
        {
            var k = GownPart(0.255, 0.315, 0.38, 0.2, fit);
            foreach (var y in new[] { 0.14, 0.34 })
            {
                double z = -0.33 + y * 0.15;
                double back = Shove(fit, Patch(0, y, z * GOWN_Z, 0.1, 0.02), (0, 0, -1), 0.016);
                k.Box(0xe6eef0, (0.1, 0.022, 0.012), (0, y, z * GOWN_Z - back), (0, 0, 0.3));
            }
            return k.Build("wear:gownTop");
        }

        public static Group Wristband()
        {
            return new PartKit()
                .Add(Paint(0xf4f4ee, 0.4), new CylinderGeometry(0.082, 0.082, 0.035, 14, 1, true), (0, 0.05, 0))
                .Box(0x3a6a9a, (0.03, 0.02, 0.004), (0, 0.05, 0.083))
                .Build("wear:wristband");
        }

        /// A laced work boot over the bare foot.
        public static Group Boot()
        {
            var k = new PartKit();
            k.Add(Paint(0x5a4028), new SphereGeometry(0.5, 12, 9).Scale(0.31, 0.26, 0.62), (0, -0.205, 0.095));
            k.Tube(0x64482e, (0.115, 0.13, 0.16), (0, -0.11, -0.01), (0, 0, 0), 12);
            k.Box(0x24201c, (0.25, 0.035, 0.58), (0, -0.287, 0.095));
            for (var i = 0; i < 3; i++)
                k.Box(0xd8c79a, (0.09, 0.01, 0.012), (0, -0.08 - i * 0.022, 0.14 + i * 0.045));
            return k.Build("wear:boot");
        }

        public static MeshBasicMaterial SteamMat() =>
            new MeshBasicMaterial { color = 0xffffff, transparent = true, opacity = 0.34, depthWrite = false, fog = true };

        static MeshBasicMaterial SteamShared;
        public const int PUFFS = 5;

        /// Light in the air: added to what is behind it. `map` fades it out.
        public static MeshBasicMaterial Glow(double opacity, Texture map) =>
            new MeshBasicMaterial { color = 0xfff2d0, map = map, transparent = true, opacity = opacity, blending = Blending.Additive, depthWrite = false, side = Side.Double, fog = false };

        /// A small grey picture made from a brightness at each (u, v).
        public static Texture Fade(double size, Func<double, double, double> f)
        {
            var px = new byte[(int)(size * size) * 4];
            for (var i = 0; i < size * size; i++)
            {
                double b = 255 * f(((i % size) + 0.5) / size, (Math.Floor(i / size) + 0.5) / size);
                px.Set(new[] { b, b, b, 255.0 }, i * 4);
            }
            var t = new DataTexture(px, size, size);
            t.magFilter = t.minFilter = Filter.Linear;
            t.needsUpdate = true;
            return t;
        }

        public static Texture BeamFade() => Fade(32, (_u, v) => v * v);

        public static Texture HaloFade() =>
            Fade(64, (u, v) =>
            {
                double r = Math.Min(1, 2 * Js.Hypot(u - 0.5, v - 0.5));
                return Math.Pow((1 - r), 2.2);
            });

        static MeshBasicMaterial LampBeam, LampGlare;
        public static readonly Vector3 S0 = new Vector3();
        public static readonly Quaternion Q0 = new Quaternion();
        /// The name of a lamp's glare, which is turned to whoever looks.
        public const string GLARE = "wear:glare", BEAM = "wear:beam";
        /// On whoever can wear one: an `Action` that is handed the camera's place.
        public const string LAMPS = "lamps";
        /// Turns the glare of a headlamp to the camera, once a picture and after the bodies stand. Its place is in the world, not on its parent.
        /// The beam gets short, and goes, as he looks up or down steeply, and near the ground: of
        /// somebody lying on his back it stood in the sky as a big grey wedge.
        public static void Glare(Object3D glare, Matrix4 camera)
        {
            Vector3 at = glare.position.Clone().ApplyMatrix4(glare.parent.matrixWorld), way = new Vector3(), scale = new Vector3();
            var turn = new Quaternion();
            glare.parent.matrixWorld.Decompose(new Vector3(), turn, scale);
            way.Set(0, 0, 1).ApplyQuaternion(turn);
            double level = Math.Min((0.8 - Math.Abs(way.y)) / 0.25, (at.y - Town.Terrain.GroundY(at.x, at.z) - 0.55) / 0.2);
            double on = Math.Max(0, way.Dot(new Vector3().SetFromMatrixPosition(camera).Sub(at).Normalize()));
            // Looked into, it was a pale shape with a sharp edge over half the picture: the glare is all there is to see then.
            level = Math.Min(Math.Min(1, level), (0.97 - on) / 0.12);
            foreach (var o in glare.parent.children)
            {
                if (o.name != BEAM) continue;
                o.visible = level > 0.02;
                if (o.visible) o.scale.SetScalar(level);
            }
            glare.matrixWorld.Compose(at, new Quaternion().SetFromRotationMatrix(camera), scale.SetScalar(0.12 + 1.5 * Math.Pow(on, 6)));
        }

        /// Where a strap goes round the head: half its width, its height and half its depth, tipped like a hat.
        public static readonly (double, double, double) HAT_BAND = (Outfits.HAT.w + 0.004, HatLine.EDGE_Y + HatLine.BAND_MID - HatLine.EDGE_DROP * HatLine.EDGE_Z, Outfits.HAT.d + 0.004);
        public static readonly (double, double, double) TIPPED = (-Math.Atan(HatLine.EDGE_DROP), 0, 0);

        public static readonly Table<Worn> WEARS = new Table<Worn>
        {
            /// A hospital gown over whatever else they have on, tied at the back (or not).
            ["gown"] = new Worn
            {
                on = "hips",
                make = GownSkirt,
            },
            ["gownTop"] = new Worn
            {
                on = "spine",
                make = GownTop,
            },
            /// The paper band a hospital puts round a wrist.
            ["wristband"] = new Worn
            {
                on = "handL",
                make = _ => Wristband(),
            },
            ["bootL"] = new Worn
            {
                on = "footL",
                make = _ => Boot(),
            },
            ["bootR"] = new Worn
            {
                on = "footR",
                make = _ => Boot(),
            },
            ["airTank"] = new Worn
            {
                on = "spine",
                make = FireCrew.AirTank,
            },
            ["neckBrace"] = new Worn
            {
                on = "neck",
                make = Oddball.NeckBrace,
            },
            ["lanyard"] = new Worn
            {
                on = "spine",
                make = Oddball.Lanyard,
            },
            ["headphones"] = new Worn
            {
                on = "spine",
                make = Crash.Headphones,
            },
            ["napkinCollar"] = new Worn
            {
                on = "spine",
                make = Anchor.NapkinCollar,
            },
            ["bikeLock"] = new Worn
            {
                on = "hips",
                make = Pump.BikeLock,
            },
            ["waistGrip"] = new Worn
            {
                on = "hips",
                make = QuikFuel.WaistGrip,
            },
            ["dyed"] = new Worn
            {
                on = "spine",
                make = Bank.Dyed,
            },
            ["backpack"] = new Worn
            {
                on = "spine",
                make = fit => Backpack(0x2c4a7a, 0x1a2c4c, fit).k.Build("wear:backpack"),
            },
            ["whiteBackpack"] = new Worn
            {
                on = "spine",
                make = fit => Backpack(0xf2f0e8, 0xb8b4a8, fit).k.Build("wear:whiteBackpack"),
            },
            /// The white one with raw steaks in it: a pink wet patch, and a drip down the side.
            ["steakBackpack"] = new Worn
            {
                on = "spine",
                make = fit =>
                {
                    var (k, b) = Backpack(0xf2f0e8, 0xb8b4a8, fit);
                    var wet = Paint(0xd8788a, 0.15);
                    k.Add(wet, new CircleGeometry(0.11, 12), (0.03, 0.36, b - 0.327), (0, Math.PI, 0));
                    k.Add(wet, new CircleGeometry(0.06, 10), (-0.08, 0.32, b - 0.3275), (0, Math.PI, 0));
                    k.Add(wet, new CircleGeometry(0.08, 10), (0.182, 0.2, b - 0.24), (0, H, 0));
                    k.Add(wet, new CircleGeometry(0.08, 10), (-0.182, 0.2, b - 0.24), (0, -H, 0));
                    return k.Build("wear:steakBackpack");
                },
            },
            /// The white one with a hot chicken in it: a spreading grease patch, and steam out of the top.
            ["chickenBackpack"] = new Worn
            {
                on = "spine",
                make = fit =>
                {
                    var (k, b) = Backpack(0xf2f0e8, 0xb8b4a8, fit);
                    var grease = Paint(0xb07a2a, 0.12);
                    k.Add(grease, new CircleGeometry(0.1, 12), (0.05, 0.36, b - 0.327), (0, Math.PI, 0));
                    k.Add(grease, new CircleGeometry(0.055, 10), (-0.06, 0.31, b - 0.3275), (0, Math.PI, 0));
                    k.Add(grease, new CircleGeometry(0.075, 10), (0.182, 0.26, b - 0.24), (0, H, 0));
                    var g = k.Build("wear:chickenBackpack");
                    SteamShared ??= SteamMat();
                    g.userData["back"] = b;
                    for (var i = 0; i < PUFFS; i++)
                    {
                        var p = new Mesh(new IcosahedronGeometry(0.06, 1), SteamShared);
                        p.castShadow = p.receiveShadow = false;
                        p.userData["puff"] = (double)i / PUFFS;
                        g.Add(p);
                    }
                    return g;
                },
                update = (g, t) =>
                {
                    foreach (var p in g.children)
                    {
                        if (!p.userData.ContainsKey("puff"))
                            continue;
                        double k = (t * 0.45 + (double)p.userData["puff"]) % 1;
                        p.position.Set(0.05 * Math.Sin(t * 1.3 + k * 9), 0.62 + k * 0.5, (double)g.userData["back"] - 0.25 - 0.07 * k);
                        p.scale.SetScalar(0.35 + 1.1 * Math.Sin(Math.PI * k));
                    }
                },
            },
            /// A headlamp that is on: strap, lamp, a beam that goes where the head goes, and a glare that fills
            /// the camera when he looks straight at it. No real light.
            ["headlamp"] = new Worn
            {
                on = "head",
                make = _ =>
                {
                    var k = new PartKit();
                    var (w, y, d) = HAT_BAND;
                    k.Add(Paint(0x1c1c20), new CylinderGeometry(0.97, 1, 0.03, 24).Scale(w, 1, d), (0, y, 0), TIPPED);
                    k.Box(0x2a2a30, (0.07, 0.05, 0.03), (0, y, d + 0.01));
                    k.Add(Shine(0xfff6dc, 3), new CircleGeometry(0.022, 12), (0, y, d + 0.026));
                    var g = k.Build("wear:headlamp");
                    LampBeam ??= Glow(0.05, BeamFade());
                    LampGlare ??= Glow(1, HaloFade());
                    var beam = new Mesh(new CylinderGeometry(0.02, 1.1, 5, 18, 1, true).Translate(0, -2.5, 0).RotateX(-H), LampBeam);
                    beam.position.Set(0, y, d + 0.02);
                    beam.rotation.x = 0.12;
                    beam.name = BEAM;
                    var glare = new Mesh(new PlaneGeometry(1, 1), LampGlare);
                    glare.position.Set(0, y, d + 0.05);
                    // Faces the camera, and grows the more squarely the lamp points at it: `Glare`, once a picture.
                    glare.name = GLARE;
                    glare.matrixWorldAutoUpdate = false;
                    foreach (var m in new[] { beam, glare })
                    {
                        m.castShadow = m.receiveShadow = false;
                        m.frustumCulled = false;
                        g.Add(m);
                    }
                    return g;
                },
            },
        }
            .Merge(Brawl.BRAWL_WEARS).Merge(ThirdTime.THIRD_TIME_WEARS).Merge(Bank.DUFFEL_WEARS).Merge(Donut.DONUT_WEARS).Merge(Diaper.DIAPER_WEARS).Merge(Inflatable.SUIT_WEARS).Merge(RiotGear.RIOT_WEARS);

        /// Every name `wear` may use.
        /// Worn on a foot: part of the sculpted leg (anatomy.ts), so it fits, bends and bleeds like a shoe.
        public static readonly Table<Feet> ON_FOOT = new Table<Feet> { ["sockL"] = new Feet { L = "sock" }, ["sandalL"] = new Feet { L = "sandal" }, ["sandalR"] = new Feet { R = "sandal" }, ["flipFlopL"] = new Feet { L = "flipflop" }, ["flipFlopR"] = new Feet { R = "flipflop" } };

        /// `bare` and `bareHead` (the hat or mask is off) in a call are no models: the body itself changes (`setBare` and `setBareHead` in humanView.ts).
        public static readonly List<string> WEAR_KINDS = Js.Cat(WEARS.Keys(), ON_FOOT.Keys());
    }
}
