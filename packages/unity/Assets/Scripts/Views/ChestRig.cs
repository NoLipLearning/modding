using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    using Gestures = PaidLeave.People.Gestures;
    using GestureOpts = PaidLeave.People.GestureOpts;
    using HandPose = PaidLeave.People.HandPose;
    using TaserState = PaidLeave.Items.TaserState;
    using V3 = PaidLeave.Replay.V3;

    /// The suspect's hands on your gun: how much of it you have (0..1), the kick of their last yank (1 just now, fading to 0), and the side.
    public struct GunTug { public double bar, jolt, side; }

    /// The officer's own hands and tools in the bodycam picture, plus the chest-mounted flashlight (viewmodel.ts).
    public sealed class ChestRig : PaidLeave.Core.IChest
    {
        const double VM_SCALE = 1.05;
        /// The front of a pistol's slide, where somebody else would grab it.
        static readonly Matrix4 FRONT = new Matrix4().MakeTranslation(0, 0.015, -0.1);
        static double Lerp(double a, double b, double t) => a + (b - a) * t;

        /// The bodycam-off hand: where the wrist starts and ends (camera space), and how the finger points.
        sealed class OffHand
        {
            public readonly double scale = 0.85;
            public readonly Vector3 dir, from, to;
            public readonly Quaternion qTo, qFrom;
            public OffHand()
            {
                // The way the finger points at the end: across and up from the lower left, seen from the side.
                dir = new Vector3(0.8, 0.5, 0.25).Normalize();
                // Palm down, over the button, as when you prod your own chest.
                var back = new Vector3(0, -1, 0);
                var x = new Vector3().CrossVectors(dir, back).Normalize();
                var z = new Vector3().CrossVectors(x, dir).Normalize();
                qTo = new Quaternion().SetFromRotationMatrix(new Matrix4().MakeBasis(x, dir, z));
                qFrom = qTo.Clone().Multiply(new Quaternion().SetFromEuler(new Euler(-0.7, 0.3, 0.5)));
                // Where the index fingertip sits in the pointing hand's own shape.
                var tip = new Vector3(-0.029, 0.184, 0.01).MultiplyScalar(scale).ApplyQuaternion(qTo);
                // The fingertip ends on the button: dead centre, just under the lens, a finger's width away.
                to = new Vector3(-0.006, -0.018, -0.07).Sub(tip);
                from = new Vector3(-0.42, -0.5, -0.42);
            }
        }
        static readonly OffHand OFF_HAND = new OffHand();

        /// How far (camera metres) a tool slides back from something close before it tips down instead.
        const double CLEAR_BACK = 0.08;
        /// Nearer than this (m) the beam is held to the brightness it has at this distance.
        const double BEAM_REF = 4.5;

        // The suspect's bare hands for the fight over the gun.
        static readonly HandLook BARE = new HandLook { glove = 0xb9805a, skin = 0xb9805a, guard = 0xb9805a };

        // Where each tool sits on the belt, as an offset from the drawn pose: x, y, z, pitch, yaw, roll.
        // The pistol is on the right hip, the taser across on the left, the spray front and centre.
        static readonly double[][] BELT =
        {
            new double[] { 0, 0, 0, 0, 0, 0 },
            new[] { 0.11, -0.3, 0.14, -1.05, 0.1, -0.35 },
            new[] { -0.3, -0.27, 0.12, -0.9, 0.55, 0.5 },
            new[] { -0.1, -0.3, 0.1, -0.7, 0.25, 0.3 },
            new[] { 0.2, -0.4, 0.2, -1.2, 0.3, -0.5 },
        };

        // The pistol's aimed pose: the front sight's dot sits on the crosshair and the rear sight a touch below it.
        const double SIGHT_DIST = 0.53, REAR_DROP = 0.0036;

        static ChestRig() => Gestures.Poses = k => HandPoses.POSES[k];

        readonly PerspectiveCamera camera;
        readonly Group vm = new Group();
        readonly PistolParts pistolParts;
        readonly TaserRig taserParts;
        TaserState taserNow = new TaserState { armed = true };
        double clock;
        readonly SprayRig pepperParts;
        int bursts = 3;
        readonly Group pistol, taser;
        readonly HandGrips hands;
        readonly LongGunParts longParts;
        readonly Group hand = new Group();
        readonly List<Mesh> offHand = new List<Mesh>();
        // The officer's empty hands, every joint of them: the gestures, the big hook and the shove.
        // One each side (left, right), taken by the first of those that wants it this picture.
        readonly JointedHand[] jointed;
        readonly bool[] taken = new bool[2];
        readonly Group arms = new Group();
        readonly Euler looking = new Euler();
        readonly HeldNozzle nozzle;
        readonly HeldExtinguisher bottle;
        readonly Quaternion handQ = new Quaternion();
        readonly Euler handE = new Euler();
        static readonly Quaternion NOSE_DOWN = new Quaternion().SetFromEuler(new Euler(-Math.PI / 2, 0, 0));
        /// How far the left hand is off doing something else: it lets go of the pistol for that long.
        double leftAway;
        readonly Matrix4 grabAt = new Matrix4();
        readonly Group theirHands = new Group();
        // What a gesture hand holds, one per thing and side, made the first time it is needed.
        readonly Dictionary<(string, string), Object3D> gestureProps = new Dictionary<(string, string), Object3D>();

        readonly SpotLight torch, spill;
        readonly Object3D target = new Object3D();
        readonly Vector3 lensCam = new Vector3(), tip = new Vector3(), gunDir = new Vector3(), camFwd = new Vector3(0, 0, -1);
        readonly Vector3 mountPos, mountTarget;
        readonly double aimPitch;
        readonly Vector3 aimPos;

        // Moving parts of the pistol.
        bool empty, startedEmpty;
        double slideAt;
        double? previousTick;
        double trig;
        /// Set by each shot so the slide is fully back on that very picture, whatever the rules' recoil reads.
        double slideKick;
        double dry, flashT;
        int shots;
        double kickSide = 0.6;
        readonly Vector3 magDown, magFloor;
        readonly Vector3 carry = new Vector3(), work = new Vector3();

        readonly Casings brass;
        readonly RiotGear.Inside inside;
        readonly HandMotion motion = new HandMotion();
        readonly HandSway sway = new HandSway();
        double nearDim = 1;
        double moveYaw, movePitch, moveSpeed, moveWall = double.PositiveInfinity, moveFx = 1;
        double? moveBeam;
        SwayOut swayNow;
        readonly Viewmodel pass = new Viewmodel();
        readonly double[] b = new double[20];

        public ChestRig(PerspectiveCamera camera)
        {
            this.camera = camera;
            camera.Add(vm);
            pistolParts = WeaponModels.BuildPistol();
            taserParts = new TaserRig();
            pepperParts = new SprayRig();
            pistol = pistolParts.group;
            taser = taserParts.group;
            hands = new HandGrips();
            longParts = new LongGunParts();
            vm.Add(pistol, taser, pepperParts.group, longParts.group, hands.group);
            vm.scale.SetScalar(VM_SCALE);
            // The left hand that switches the bodycam off: it comes up from the bottom-left with the index
            // finger out and puts the fingertip on the button under the lens.
            hand.visible = false;
            camera.Add(hand);
            foreach (var g in HandRig.StillHand(HandSculpt.HAND_SHAPES["point"], true))
            {
                var m = new Mesh(g, HandSculpt.HandMaterial());
                offHand.Add(m);
                hand.Add(m);
            }
            hand.Traverse(o => o.frustumCulled = false);
            jointed = new[] { new JointedHand(true), new JointedHand(false) };
            arms.scale.SetScalar(Sleeve.ARMS_SCALE);
            camera.Add(arms);
            foreach (var j in jointed)
            {
                j.group.visible = false;
                arms.Add(j.group);
            }
            nozzle = new HeldNozzle(arms);
            bottle = new HeldExtinguisher(arms);
            // The suspect's hands reach in from the front and clamp on.
            theirHands.visible = false;
            for (var i = 0; i < 2; i++)
            {
                var left = i == 0;
                var m = new Group();
                foreach (var g in HandRig.StillHand(HandSculpt.HAND_SHAPES["fist"], left))
                {
                    HandSculpt.PaintHand(g, BARE);
                    m.Add(new Mesh(g, HandSculpt.HandMaterial()));
                }
                m.Traverse(o => o.frustumCulled = false);
                // Knuckles toward us: the hands come from the side and wrap the slide and the barrel.
                m.rotation.Set(Math.PI / 2, i != 0 ? 0.5 : -0.5, i != 0 ? -0.4 : 0.4);
                m.position.Set(i != 0 ? 0.035 : -0.035, i != 0 ? -0.02 : 0.015, i != 0 ? -0.1 : -0.15);
                m.scale.SetScalar(1.1);
                theirHands.Add(m);
            }
            vm.Add(theirHands);

            // A softer falloff than physical (decay 1.25, not 2): far things stay lit as before, but a wall or
            // a person a step away no longer turns pure white.
            torch = new SpotLight(0xf2f4ff, 9, 30, 0.36, 0.55, 1.25);
            torch.castShadow = true;
            torch.shadow.bias = -0.0005;
            torch.shadow.camera.near = 0.2;
            torch.position.Set(0.08, -0.1, -0.62);
            camera.Add(torch);
            target.position.Set(0.05, -0.15, -5);
            camera.Add(target);
            torch.target = target;
            // The dim outer ring of spill around the beam, so the edges of the view aren't pitch black.
            spill = new SpotLight(0xe6ebff, 3, 16, 0.8, 1, 1.25);
            spill.position.Copy(torch.position);
            spill.target = target;
            camera.Add(spill);

            mountPos = torch.position.Clone();
            mountTarget = target.position.Clone();

            var front = pistolParts.frontSight.Clone().MultiplyScalar(VM_SCALE);
            var rear = pistolParts.rearSight.Clone().MultiplyScalar(VM_SCALE);
            var sightLen = front.DistanceTo(rear);
            aimPitch = Math.Asin(REAR_DROP / sightLen) - Math.Atan2(front.y - rear.y, rear.z - front.z);
            aimPos = new Vector3(0, 0, -SIGHT_DIST).Sub(front.Clone().ApplyEuler(new Euler(aimPitch, 0, 0)));

            var grip = WeaponModels.GRIP;
            magDown = new Vector3(0, -1, 0).ApplyEuler(new Euler(grip.tilt, 0, 0));
            magFloor = new Vector3(0, -0.06, 0.003).ApplyEuler(new Euler(grip.tilt, 0, 0)).Add(new Vector3(0, grip.y, grip.z));

            brass = new Casings(camera);
            inside = new RiotGear.Inside(camera);
        }

        double PitchNow() => looking.SetFromQuaternion(camera.quaternion, "YXZ").x;

        /// The tool has moved: the arms follow it.
        void ArmsFollow()
        {
            vm.UpdateMatrix();
            hands.Arms(vm.matrix, PitchNow());
        }

        /// Which tool is on screen and how far up it is.
        public HandMotionPose Hand() => motion.Pose();

        /// Where the view points, how fast you move, and how close a wall is: the tool sways, tucks and lowers. Call before `Set`.
        public void Moving(double yaw, double pitch, double speed, double wall, double fx, double? beam)
        {
            (moveYaw, movePitch, moveSpeed, moveWall, moveFx, moveBeam) = (yaw, pitch, speed, wall, fx, beam);
        }
        public void Moving(double yaw, double pitch, double speed, double wall, double fx) => Moving(yaw, pitch, speed, wall, fx, null);

        /// A fright (shot at, hit): the hands shake for a few seconds. 0..1.
        public void Rattle(double amount) => sway.Rattle(amount);
        /// Test only: the sway now.
        public SwayOut SwayLook() => swayNow;

        /// Skin and glove colours of the officer's hands.
        public void SetHandLook(HandLook look)
        {
            own = look;
            Paint(guarded ? GUARDED : own);
        }
        /// Riot gloves go over the whole hand.
        static readonly HandLook GUARDED = new HandLook { skin = 0x1a1c24, glove = 0x1a1c24, guard = 0x39435a, whole = true };
        HandLook own = HandSculpt.DEFAULT_HAND_LOOK;
        bool guarded;
        void Paint(HandLook look)
        {
            hands.SetLook(look);
            foreach (var m in offHand) HandSculpt.PaintHand(m.geometry, look);
            jointed[0].SetLook(look);
            jointed[1].SetLook(look);
        }

        /// Drops what is left of the last shot: the video jumped somewhere else.
        public void Settle() => trig = slideKick = flashT = 0;

        /// Whether the pistol's magazine is empty: the slide then stays locked back. Call before `Set`.
        public void PistolState(bool isEmpty) => empty = isEmpty;

        /// A round left the pistol: the trigger breaks and a spent case flips out and lands at `groundY`.
        public void Shot(double groundY)
        {
            trig = 1;
            slideKick = 1;
            flashT = 1;
            shots++;
            // Mostly up and to the right, now and then to the left, never the same twice running.
            kickSide = 0.35 + ((shots * 7919.0) % 11) / 11 - (shots % 4 == 3 ? 1.1 : 0);
            brass.Eject(pistol.LocalToWorld(work.Copy(pistolParts.port)), groundY);
        }

        /// The trigger was pulled on an empty tool: a click and a small dip.
        public void DryFire()
        {
            trig = 1;
            dry = 1;
        }

        /// What the taser is doing. Call before `Set`.
        public void TaserState(TaserState s) => taserNow = s;
        public void TaserState(bool armed, bool linked, double left) => taserNow = new TaserState { armed = armed, linked = linked, left = left };
        /// The taser's trigger sent a cycle: the arc snaps at the front.
        public void TaserFired() => taserParts.Fired();

        /// Bursts left in the pepper spray, for its gauge. Call before `Set`.
        public void SprayState(int charges) => bursts = charges;

        /// What they have on, for the gear that is seen from inside (riot gear: mask, visor, shield, and a lance instead of the can). Call before `Set`.
        public void Wearing(List<string> worn)
        {
            inside.Wear(worn);
            pepperParts.Sprayer(RiotGear.HasFogger(worn));
            var gloves = worn != null && worn.Contains("riotArms");
            if (gloves == guarded) return;
            guarded = gloves;
            Paint(guarded ? GUARDED : own);
        }

        /// Which long gun is in the hands (weapon 4).
        public void LongGunLook(string id) => longParts.Look(id);

        /// The spray's button went down.
        public void SprayPressed() => pepperParts.Pressed();

        /// Test only: how far the spray's guard is flipped up, how many gauge lights are lit, how far the button is in.
        public (double guard, double lit, double press) SprayLook() => (pepperParts.Guard, pepperParts.Lit, pepperParts.Press);
        /// Test only: the taser's readout, and whether its arc and cartridge doors show.
        public (string readout, bool arc, bool doors) TaserLook() => (taserParts.Readout, taserParts.Arcing, taserParts.Doors);
        /// Test only: how far back the slide is, and the cases in the air or on the ground.
        public (double slide, int casings, int landed) PistolLook() => (slideAt, brass.Count(), brass.Landed());

        public double SprayGuard => pepperParts.Guard;
        public bool TaserArc => taserParts.Arcing;
        public int PistolLanded => brass.Landed();

        /// Test only: where the pistol's front and rear sights are on screen, in pixels from the middle of a view `height` tall.
        public ((double x, double y) front, (double x, double y) rear) Sights(double height)
        {
            camera.UpdateMatrixWorld();
            var view = camera.matrixWorld.Clone().Invert();
            var tan = Math.Tan(Math.PI / 180 * 0.5 * camera.fov);
            (double x, double y) Px(Vector3 local)
            {
                var p = pistol.LocalToWorld(local.Clone()).ApplyMatrix4(view);
                double aspect = camera.aspect, nx = p.x / (tan * aspect) / -p.z, ny = p.y / tan / -p.z;
                return (nx * aspect * height / 2, -ny * height / 2);
            }
            return (Px(pistolParts.frontSight), Px(pistolParts.rearSight));
        }

        /// Weapon 0 = holstered, 1 = pistol, 2 = taser, 3 = pepper spray, 4 = a long gun; aim 0..1; recoil 0..1; bob from the camera rig;
        /// reload progress 0..1 (0 = not reloading). `dt`: seconds since the last picture, for drawing and switching; null (the video, the
        /// menu): the tool is simply there or not. With `tick` (the live game) the time is the rules' own.
        public void Set(int want, double a, double recoil, double bx, double by, bool flashlight, double reload = 0, double? dt = null, double? tick = null)
        {
            var frameDt = dt;
            if (tick != null)
            {
                dt = dt == 0 ? 0 : previousTick == null || tick < previousTick ? 1.0 / 30 : (tick - previousTick) / 30;
                previousTick = tick;
            }
            // A shot fired mid-draw finishes the draw: the flash must leave from the muzzle.
            var pose = dt == null || recoil > 0.3 ? motion.Snap(want) : motion.Update(want, dt.Value);
            var weapon = pose.shown;
            pistol.visible = weapon == 1;
            taser.visible = weapon == 2;
            pepperParts.group.visible = weapon == 3;
            longParts.group.visible = weapon == 4;
            vm.visible = weapon != 0;
            // Drawn: low and to the right. Aimed: the pistol comes to the middle with its sights on the
            // crosshair; the taser and spray stay lower right, out of the way.
            var gun = weapon == 1;
            var step = dt ?? 0;
            b[0] = a;
            b[1] = gun ? aimPos.x : 0.11;
            b[2] = gun ? aimPos.y : -0.08;
            b[3] = gun ? aimPos.z : -0.4;
            b[4] = bx;
            b[5] = by;
            b[6] = recoil;
            b[7] = gun ? 1 : 0;
            b[8] = kickSide;
            b[9] = aimPitch;
            b[10] = step;
            b[11] = trig;
            b[12] = dry;
            b[13] = flashT;
            b[14] = reload;
            b[15] = empty ? 1 : 0;
            b[16] = startedEmpty ? 1 : 0;
            b[17] = slideKick;
            b[18] = slideAt;
            b[19] = dt == null ? 1 : 0;
            pass.Compute(4, b);
            vm.position.Set(b[0], b[1], b[2]);
            vm.rotation.Set(b[3], b[4], b[5]);
            trig = b[6];
            dry = b[7];
            flashT = b[8];
            var rl = b[9];
            startedEmpty = b[10] != 0;
            pistolParts.mag.position.Copy(magDown).MultiplyScalar(b[11] * WeaponModels.MAG_TRAVEL);
            pistolParts.mag.visible = b[12] != 0;
            var carryW = b[13];
            carry.Copy(magFloor).Add(pistolParts.mag.position);
            slideKick = b[14];
            slideAt = b[15];
            pistolParts.slide.position.z = slideAt * WeaponModels.SLIDE_TRAVEL;
            pistolParts.trigger.rotation.x = -0.4 * trig;
            // The muzzle flash lights the hands for a picture or two.
            HandSculpt.HandMaterial().emissiveIntensity = 0.32 + flashT * 0.25;
            brass.Update(frameDt ?? 0);
            // The taser: its arc buzzes in the hand, and its reload brings a fresh cartridge up in the left hand.
            var (buzz, taserCarryW) = taserParts.Update(taserNow, weapon == 2 ? reload : 0, step);
            clock += step;
            pepperParts.Update(bursts, weapon == 3 ? a : 0, frameDt ?? 0);
            if (weapon == 2 && buzz > 0)
            {
                vm.position.x += Math.Sin(clock * 97) * 0.0012 * buzz;
                vm.position.y += Math.Sin(clock * 131) * 0.0012 * buzz;
                vm.rotation.z += Math.Sin(clock * 113) * 0.006 * buzz;
            }
            // Sway, tuck against a wall, low ready and nerves (none in the video or the menu, where there is no `dt`).
            var busy = recoil > 0.02 || reload > 0 || trig > 0 || taserNow.left > 0 || pose.up < 1;
            swayNow = sway.Update(new SwayIn { yaw = moveYaw, pitch = movePitch, speed = moveSpeed, wall = moveWall, fx = moveFx, aim = a, busy = busy }, dt ?? 0);
            // Bare hands trail a turn and ride your steps as the tools do.
            arms.position.Set(bx * 0.8, -by * 0.35, 0);
            arms.rotation.Set(swayNow.lagPitch, swayNow.lagYaw, swayNow.lagYaw * 0.5);
            vm.position.x += swayNow.x;
            vm.position.y += swayNow.y;
            vm.position.z += swayNow.z;
            vm.rotation.x += swayNow.pitch;
            vm.rotation.y += swayNow.yaw;
            vm.rotation.z += swayNow.roll;
            // Drawing and holstering: the tool travels between its place on the belt and the hand.
            var away = 1 - pose.up;
            if (away > 0)
            {
                var belt = weapon >= 0 && weapon < BELT.Length ? BELT[weapon] : BELT[0];
                vm.position.x += belt[0] * away;
                vm.position.y += belt[1] * away;
                vm.position.z += belt[2] * away;
                vm.rotation.x += belt[3] * away;
                vm.rotation.y += belt[4] * away;
                vm.rotation.z += belt[5] * away;
            }
            // The left hand comes up to support the pistol as it is aimed, and lets go to reload. A long gun always has both.
            if (weapon == 2) hands.Pose(weapon, 0, taserParts.carry, taserCarryW);
            else hands.Pose(weapon == 3 && pepperParts.Big ? 2 : weapon, (weapon == 4 ? 1 : a) * (1 - rl) * (1 - leftAway), carry, carryW);
            double off = jointed[0].group.visible ? 1 : 0;
            leftAway = dt == null ? off : leftAway + (off - leftAway) * Math.Min(1, dt.Value * 16);
            taken[0] = taken[1] = false;
            jointed[0].group.visible = jointed[1].group.visible = false;
            nozzle.group.visible = bottle.group.visible = false;
            vm.UpdateMatrix();
            // Whatever the pose, the tip never reaches the wall: this close, the whole tool comes back.
            if (weapon != 0 && moveWall < 1.5)
            {
                var local = weapon == 1 ? pistolParts.muzzle : weapon == 2 ? taserParts.muzzle : weapon == 4 ? longParts.muzzle : pepperParts.muzzle;
                var over = -tip.Copy(local).ApplyMatrix4(vm.matrix).z - (moveWall * 0.8 - 0.04);
                if (over > 0)
                {
                    // A little way back, then the tool tips down to low ready the way a real officer does up close.
                    var back = Math.Min(over, CLEAR_BACK);
                    var rest = over - back;
                    vm.position.z += back;
                    vm.position.y -= Math.Min(0.12, rest * 0.5);
                    vm.rotation.x -= Math.Min(0.75, rest * 2.2);
                    vm.UpdateMatrix();
                }
            }
            if (weapon != 0) ArmsFollow();
            // The flashlight is the pistol's weapon light while the pistol is up (otherwise the chest mount).
            // Mostly camera-forward so it still lights the scene at low ready.
            if (weapon == 1)
            {
                lensCam.Copy(pistolParts.lens).ApplyMatrix4(vm.matrix);
                gunDir.Set(0, 0, -1).ApplyQuaternion(vm.quaternion).Lerp(camFwd, 0.75).Normalize();
                torch.position.Copy(lensCam).AddScaledVector(gunDir, 0.03);
                target.position.Copy(lensCam).AddScaledVector(gunDir, 6);
            }
            else
            {
                torch.position.Copy(mountPos);
                target.position.Copy(mountTarget);
            }
            spill.position.Copy(torch.position);
            // Dimmed, never hidden: a light leaving the scene changes the light count, and every material in view would rebuild.
            // Up against a wall or a car door the beam would burn it to plain white, so it dims as you close in.
            var near = Math.Min(1, Math.Max(0.05, Math.Pow(Math.Max(0, Math.Min(moveWall, moveBeam ?? double.PositiveInfinity)) / BEAM_REF, 1.25)));
            nearDim += (near - nearDim) * (dt != null && dt.Value != 0 ? Math.Min(1, dt.Value * 8) : 1);
            torch.intensity = flashlight ? 9 * nearDim : 0;
            spill.intensity = flashlight ? 2.2 * nearDim : 0;
            torch.shadow.autoUpdate = flashlight;
            inside.Update(camera, arms.position.x + swayNow.x, arms.position.y + swayNow.y, weapon == 4 || weapon == 1 && a > 0.3 || leftAway > 0.1 || reload > 0, dt);
        }
        public void Set(int weapon, double aim, double recoil, double bobX, double bobY, bool flashlight, double reload, double? dt) =>
            Set(weapon, aim, recoil, bobX, bobY, flashlight, reload, dt, null);

        /// Bodycam-off sequence: the gun lowers, the gloved left hand reaches for the camera. Call after `Set`.
        public void CamOff(double lower, double reach, double press)
        {
            vm.position.y -= lower * 0.4;
            if (vm.visible) ArmsFollow();
            vm.visible = vm.visible && lower < 1;
            hand.visible = reach > 0.001;
            hand.scale.SetScalar(OFF_HAND.scale);
            // The wrist comes up from low on the left; the finger swings round to point at the lens, and
            // the push carries the fingertip the last couple of centimetres onto the button.
            var k = Math.Min(1, reach + press * 0.12);
            hand.position.LerpVectors(OFF_HAND.from, OFF_HAND.to, k).AddScaledVector(OFF_HAND.dir, press * 0.016);
            hand.quaternion.Copy(OFF_HAND.qFrom).Slerp(OFF_HAND.qTo, reach);
        }

        /// A camera beside it all: no hands of his own in front of it. Call after everything else.
        public void NoHands() { foreach (var h in jointed) h.group.visible = false; }

        double punchU = double.MaxValue;
        bool inRun;
        static int Side(string side) => side == "L" ? 0 : 1;

        /// The big hook, `u` seconds after its wind-up started (negative = none); `side`: "L" or "R". Call after `Set`. Returns a camera roll.
        public double Punch(double u, string side, string blow = null)
        {
            // His hands were still up from the punch before this one.
            if (u >= 0 && u < punchU) inRun = punchU < 1.2;
            else if (u < 0) inRun = false;
            punchU = u < 0 ? double.MaxValue : u;
            var f = blow == null ? HandPunch.Fist(u, side) : HandPunch.Blow(u, side, blow, inRun);
            if (blow != null && HandPunch.Other(u, side, blow, inRun) is { visible: true } o)
            {
                var n = 1 - Side(side);
                if (!taken[n])
                {
                    handQ.SetFromEuler(handE.Set(o.rx, o.ry, o.rz)).Multiply(NOSE_DOWN);
                    jointed[n].Pose(o.x, o.y, o.z, handQ, HandPoses.POSES["fist"], PitchNow());
                    jointed[n].group.visible = taken[n] = true;
                }
            }
            if (!f.visible) return 0;
            // Knuckles forward.
            handQ.SetFromEuler(handE.Set(f.rx, f.ry, f.rz)).Multiply(NOSE_DOWN);
            var k = Side(side);
            jointed[k].Pose(f.x, f.y, f.z, handQ, HandPoses.POSES["fist"], PitchNow());
            jointed[k].group.visible = taken[k] = true;
            return f.roll;
        }

        /// Both hands shove forward, `u` seconds after the shove (negative = none). Call after `Set`.
        public void Shove(double u)
        {
            var (reach, visible) = HandPunch.Shove(u);
            if (!visible) return;
            for (var k = 0; k < 2; k++)
            {
                if (taken[k]) continue;
                double flip = k == 1 ? 1 : -1;
                jointed[k].Pose(0.2 * flip, Lerp(-0.6, -0.2, reach), Lerp(-0.3, -0.52, reach),
                    handQ.SetFromEuler(handE.Set(0.15, Math.PI - 0.25 * flip, 0)), HandPoses.POSES["press"], PitchNow());
                jointed[k].group.visible = taken[k] = true;
            }
        }

        /// The arm gestures (door, radio, cuffs, point...). Call after `Set`; an empty list hides what they held.
        public void Gesture(IReadOnlyList<HandPose> poses)
        {
            foreach (var p in gestureProps.Values) p.visible = false;
            for (var i = 0; i < poses.Count; i++)
            {
                var h = poses[i];
                var k = Side(h.side);
                if (taken[k]) continue;
                var j = jointed[k];
                j.Pose(h.x, h.y, h.z, handQ.Set(h.q[0], h.q[1], h.q[2], h.q[3]), h.fingers, PitchNow());
                j.group.visible = true;
                if (!string.IsNullOrEmpty(h.holds)) GestureProp(h.holds, h.side).visible = true;
            }
        }

        Object3D GestureProp(string kind, string side)
        {
            if (gestureProps.TryGetValue((kind, side), out var p)) return p;
            p = HandProps.HandProp(kind, side);
            gestureProps[(kind, side)] = p;
            jointed[Side(side)].hand.Add(p);
            return p;
        }

        static List<HandPose> Held(string gesture) => Gestures.GestureLook(gesture, 0, new GestureOpts { k = 0.6 });

        /// The fire hose in both hands (`load`: how hard it fights them; `on`: the water runs). Call after `Set`.
        public void Hose(bool held, double load, bool on, double t)
        {
            if (!held) return;
            nozzle.Set(load, on, t);
            // The hands stay on it as it swings.
            var poses = Held("hose");
            foreach (var p in poses)
            {
                var (x, y) = nozzle.HandShift(load, on, t, p.z);
                p.x += x;
                p.y += y;
            }
            Gesture(poses);
        }
        /// The same with the water shut, as the video has it.
        public void Hose(bool held, double load, double t) => Hose(held, load, false, t);

        /// The fire extinguisher in both hands; `spraying`: its lever is down. Call after `Set`.
        public void Extinguisher(bool held, bool spraying, double t)
        {
            if (!held) return;
            bottle.Set(spraying, t);
            var (x, y) = HeldExtinguisher.Shake(spraying, t);
            var poses = Held("extinguisher");
            foreach (var p in poses)
            {
                p.x += x;
                p.y += y;
            }
            Gesture(poses);
        }

        /// The fight for the gun: the suspect's two bare hands clamp onto the tool and it is wrenched about. Call after `Set`; null
        /// hides their hands.
        public void Tug(GunTug? tug)
        {
            theirHands.visible = tug != null && vm.visible;
            if (tug == null || !vm.visible) return;
            var t = tug.Value;
            // Losing drags the tool out toward them; winning hauls it back to your chest.
            var @out = 1 - Math.Max(0, Math.Min(1, t.bar));
            vm.position.z -= @out * 0.12 - 0.03;
            vm.position.y += @out * 0.03;
            // Always wrestling a little; each yank wrenches it hard to one side and up.
            var w = 0.6 + @out * 0.6;
            vm.position.x += Math.Sin(clock * 23) * 0.007 * w + t.jolt * t.side * 0.06;
            vm.position.y += Math.Sin(clock * 29) * 0.005 * w + t.jolt * 0.02;
            vm.rotation.z += Math.Sin(clock * 17) * 0.06 * w + t.jolt * t.side * 0.45;
            vm.rotation.x += Math.Sin(clock * 13) * 0.04 * w + t.jolt * 0.2;
            vm.rotation.y += t.jolt * t.side * 0.25;
            ArmsFollow();
        }

        /// The same fight, worked out elsewhere: moves the gun, and says where the front of it is now (null: no gun or taser out).
        public Matrix4 Pulled(IReadOnlyList<double> o)
        {
            if (!vm.visible || !(pistol.visible || taser.visible)) return null;
            vm.position.x += o[2];
            vm.position.y += o[1];
            vm.position.z -= o[0];
            vm.rotation.x += o[4];
            vm.rotation.y -= o[5];
            vm.rotation.z -= o[3];
            ArmsFollow();
            camera.UpdateMatrixWorld(true);
            return grabAt.Copy((pistol.visible ? pistol : taser).matrixWorld).Multiply(FRONT);
        }

        /// Where the front of the tool in the hand is, in the world.
        public Vector3 MuzzleWorld()
        {
            camera.UpdateMatrixWorld();
            if (bottle.group.visible) return bottle.Mouth();
            return pistol.visible ? pistol.LocalToWorld(pistolParts.muzzle.Clone())
                : pepperParts.group.visible ? pepperParts.group.LocalToWorld(pepperParts.muzzle.Clone())
                : longParts.group.visible ? longParts.group.LocalToWorld(longParts.muzzle.Clone())
                : taser.LocalToWorld(taserParts.muzzle.Clone());
        }
        V3 PaidLeave.Replay.IChestRig.MuzzleWorld()
        {
            var p = MuzzleWorld();
            return new V3(p.x, p.y, p.z);
        }

        public void SetShadowMapSize(double size) => torch.shadow.mapSize.Set(size, size);
    }
}
