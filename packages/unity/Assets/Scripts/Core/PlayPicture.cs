using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Online;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using R = PaidLeave.Replay;
using S = PaidLeave.GameSound;
using V3 = PaidLeave.GameSound.V3;

namespace PaidLeave.Core
{
    // One picture of the call, in order: the steps of the rules, what happened, the camera, the sounds around it, the hands, the picture
    // itself and the display on top.
    public sealed partial class Play
    {
        DrivingHands steering;
        readonly F.Project project;
        readonly R.Officer ownSeen = new R.Officer();
        readonly R.TumbleCam tumble = new R.TumbleCam(Town.Terrain.GroundY);
        readonly R.Lens lens = new R.Lens();
        /// How hard the powder is working on screen (eases in and out).
        double trip;
        /// How far the camera has gone over onto the ground (0 standing, 1 lying), where it rests and how far it rolls.
        double fallK;
        const double DownCamY = 0.3, DownCamRoll = 1.25;
        readonly Quaternion camJolt = new Quaternion(0, 0, 0, 1);
        readonly Euler camEuler = new Euler(0, 0, 0, "XYZ"), camLook = new Euler(0, 0, 0, "YXZ");
        readonly Vector3 fwd = new Vector3(0, 0, 0), up = new Vector3(0, 0, 0);
        readonly List<IncidentSwarmTargets> noTargets = new List<IncidentSwarmTargets>();
        readonly List<S.Car> heardCars = new List<S.Car>(), landingCars = new List<S.Car>();
        readonly List<S.Falling> falling = new List<S.Falling>();
        readonly WeakMap<Level, S.Ground> grounds = new WeakMap<Level, S.Ground>();
        (List<Prop> of, List<S.Piece> all) pieces;

        void Turned(PerspectiveCamera cam, double x, double y, double z) => cam.quaternion.Multiply(camJolt.SetFromEuler(camEuler.Set(x, y, z)));

        /// Your own bodycam on a co-op call: the officer as the server last stepped them, moved on through the inputs it hasn't used yet so
        /// walking and looking answer at once.
        OfficerFrame OwnFrame(TypesFrame f)
        {
            var was = net.Me == 0 ? f.officer : f.others.At(net.Me - 1) ?? f.officer;
            if (!(net.Predicted() is SimOfficer guess)) return was;
            var p = guess.Of;
            return new OfficerFrame(was)
            {
                pos = p.pos, vel = p.vel, yaw = p.yaw, pitch = p.pitch, crouch = p.crouch, lean = p.lean, aimBlend = p.aimBlend, weapon = p.alive ? p.weapon : 0, fl = p.fl,
            };
        }

        /// This picture is the first of another place: its display has to be painted with it. (It is painted beside the game and comes a picture late, which
        /// nobody sees but here: the goals and the key hints of the old place lay over the new one.)
        public bool Cut;

        /// One picture, `dt` seconds after the last. True when the call (or the shift) is over and the review should show.
        public bool Frame(double dt)
        {
            Cut = false;
            // On a co-op shift the ticks arrive from the server: catch up if a call started or ended.
            if (shift != null && net != null) Follow();
            if (world == null) return false;
            if (!Input.Paused) Input.Tick(dt);
            using (Timed.Of("microphone"))
            {
                voice?.Want(d.settings.VoiceCommands && !d.settings.MicMode && !Input.Paused && world.officer.alive);
                mic?.Update(dt);
            }
            using (Timed.Of("voices: made ready ahead")) if (!Input.Paused) warmSpeech.Warm(world, d.sound?.Clips);
            var held = net == null && Input.Paused;
            double alpha;
            using (Timed.Of("rules")) alpha = Frozen ? 1 : loop.Advance(dt, held);
            var w = world;
            using (Timed.Of("shift"))
            {
                if (shift != null) OnShift(w, held);
                else carRadio?.Stop();
            }
            // Back in the street after a call its last frames are from before that call, somewhere else in town: nothing is drawn or blended with those.
            var n = w.frames.Count;
            var news = n == 0 || w.frames[n - 1] == before ? 0 : n == 1 || w.frames[n - 2] == before ? 1 : 2;
            if (arriving && news == 0)
            {
                // (Unity forgets people and cars after every picture: they are handed over once more.)
                if (lastPost != null) d.renderer?.Render(d.views.Scene, d.views.Camera, lastPost, 0);
                return shift.ended;
            }
            if (arriving)
            {
                Arrive(w);
                Cut = true;
            }
            NewEvents(w);
            MoveSpeakers(w.t);
            // On a co-op call ticks come from the server, so blend by the time since the last one.
            var k = net != null ? Math.Min(1, net.SinceTick() / (Types.DT * 1000)) : alpha;
            var t = news == 2 ? w.frames[n - 2].t + k * Types.DT : w.t;
            var f = news == 2 ? PlayFrames.FrameAt(w.frames, t) : news == 1 ? w.frames[n - 1] : null;
            using (Timed.Of("camera and the rest of play")) if (f != null) Picture(w, f, t, dt, held);
            damage = Math.Max(0, damage - dt * 0.6);
            foreach (var m in hitMarks) m.Age += dt;
            if (hitMarks.Count > 0 && hitMarks[0].Age > F.HitDir.HitMarkS) hitMarks.RemoveAll(m => m.Age > F.HitDir.HitMarkS);
            flash.Update(dt);
            // Hides once per call; after that Tab is in charge.
            if (helpAutoHide && w.t > 12) helpAutoHide = Input.ShowHelp = false;
            return shift != null ? shift.ended : WorldRules.IsFinished(w);
        }

        void OnShift(World w, bool held)
        {
            for (; radioSeen < shift.radio.Count; radioSeen++) VoiceShiftLine(shift.radio[radioSeen], w.officer.pos);
            // A few things a picture when there is time for it: the way may be short.
            var since = System.Diagnostics.Stopwatch.StartNew();
            do PrewarmCall(); while (shift.call == null && shapeQueue.Count + warmQueue.Count > 0 && since.Elapsed.TotalMilliseconds < 4);
            // A call just accepted: the "on your way" sting.
            var taken = 0;
            foreach (var c in shift.calls) if (c.acceptedAt != null) taken++;
            if (taken > acceptedSeen) Sfx?.Sting("callAccepted");
            acceptedSeen = taken;
            var car = ShiftRules.ShiftWorld(shift).cars.Find(c => c.seats.Contains(Me));
            carRadio?.Update(shift.seed, shift.t, car?.radio == true, held);
            // The horn, only while sitting in a car.
            if (Input.TakeHorn() && car != null) Sfx?.CarHorn();
        }

        /// Whom the officer had hold of last, in which call, and until when his eyes follow him.
        World clinchIn;
        int clinchOf;
        double clinchTo = -1;
        /// Where those eyes are now. (Not read back from the officer: he turns once per step of the rules, and there are more pictures than that.)
        double clinchYaw, clinchPitch;
        (double yaw, double pitch)? ScuffleLook(World w, double dt)
        {
            if (w != clinchIn) (clinchIn, clinchTo) = (w, -1);
            var g = w.scuffle;
            if (w.t >= clinchTo && Me < w.officers.Count) (clinchYaw, clinchPitch) = (w.officers[Me].yaw, w.officers[Me].pitch);
            if (g != null && g.oi == Me && (g.kind == "tackle" || g.kind == "slip")) (clinchOf, clinchTo) = ((int)g.si, w.t + 0.5);
            if (w.t >= clinchTo || Me >= w.officers.Count) return null;
            var (o, him) = (w.officers[Me], clinchOf == 0 ? w.driver : Suspects.SuspectAt(w, clinchOf));
            if (!o.alive || him == null) return null;
            double dx = him.pos.x - o.pos.x, dz = him.pos.z - o.pos.z, far = V8.Hypot(dx, dz);
            if (far < 0.05) return null;
            var down = him.ragdoll != null || him.state == "prone" || him.state == "struggling";
            var ease = Math.Min(1, dt * (g?.kind == "slip" ? 16 : 9));
            var pitch = down ? -Math.Atan2(1.15, Math.Max(0.6, far)) : -0.3;
            clinchYaw += SharedMath.WrapAngle(Math.Atan2(-dx, -dz) - clinchYaw) * ease;
            clinchPitch += (pitch - clinchPitch) * ease * 0.6;
            return (clinchYaw, clinchPitch);
        }
        /// How the last picture was treated.
        R.PostParams lastPost;
        readonly DoorKickView doorKickView = new DoorKickView();
        void Picture(World w, TypesFrame f, double t, double dt, bool held)
        {
            var (views, cam, camFx, still) = (d.views, d.views.Camera, d.settings.CamFx, Input.Paused ? 0 : dt);
            var high = Trip.Tripping(w);
            if (w.incident.trip != null && !high && !w.mission.ended && w.opts.patrol != true && w.tick % 6 == 0)
                views.PrewarmBig(new[] { views.Driver }.Concat(views.Extras).Concat(views.Civilians).Where(h => h != null).Select(h => h.Look()).ToList());
            views.SetBig(high);
            views.Wearer(Me);
            LineUp(w);
            bool missing;
            using (Timed.Of("a call begins: who was not ready")) missing = views.MakeNext(f, net != null ? OwnFrame(f) : f.officer);
            using (Timed.Of("people and cars")) views.ApplyFrame(f);
            if (f.critters?.up != null) Moments?.RaccoonChatter(f.critters.up, f.t, P(f.officer.pos));
            using (Timed.Of("swarm drones")) views.ApplySwarm(f, w.incident.swarm?.targets ?? noTargets);
            views.Strips?.SetGhost(Spikes.StripGhost(w, Me));
            var own = net != null ? OwnFrame(f) : f.officer;
            // Other players, and the backup officer once he's on the call.
            if (net != null || w.officers.Count > 1)
            {
                views.SetTeammates(w.officers.Select((o, i) => Recorder.OfficerName(o, i)).ToList(), watching >= 0 ? watching : Me,
                    w.opts.act != null ? w.officers.Select((_, i) => Costume(w, i)).ToList() : null);
                views.ApplyTeammates(f);
                for (int kicker = 0; kicker < views.Teammates.Count && kicker < w.officers.Count; kicker++)
                    DoorKickView.Pose(w, kicker, views.Teammates[kicker], PlayCams.FrameOf(f, kicker));
            }
            var r = rig.Update(PlayCams.Seen(own, ownSeen), still, camFx, PlayCams.RideOf(f, own));
            // The first wave is a long way off: the picture closes in on it, and turns that way by itself.
            var zoom = own.alive && own.lying != true ? PlayCams.SwarmZoom(f, r.pos) : null;
            if (zoom is { } z)
            {
                var o = w.officer;
                var ease = Math.Min(1, dt * 3.2) * z.k;
                Input.Face(o.yaw + SharedMath.WrapAngle(z.yaw - o.yaw) * ease, o.pitch + (z.pitch - o.pitch) * ease);
            }
            // Hold of somebody for a takedown: the officer keeps his eyes on him, round every turn, and down to where he lands or off to where he runs.
            if (zoom == null && !Input.Paused && ScuffleLook(w, dt) is { } at) Input.Face(at.yaw, at.pitch);
            // The sprint kick widens the view a touch (plan 16 Track M); the setting is the base.
            var wide = d.settings.Fov + (R.SwarmCam.ZoomFov - d.settings.Fov) * (zoom?.k ?? 0);
            var fov = Js.Round((wide + r.fovKick) * 10) / 10;
            if (cam.fov != fov)
            {
                cam.fov = fov;
                cam.UpdateProjectionMatrix();
            }
            cam.position.Set(r.pos.x, r.pos.y, r.pos.z);
            cam.quaternion.Set(r.quat.x, r.quat.y, r.quat.z, r.quat.w);
            // Down: the camera drops to the ground and lies on its side. You can still look around.
            var lying = own.lying == true || !own.alive && fallK > 0.5;
            fallK += ((lying ? 1 : 0) - fallK) * Math.Min(1, dt * 5);
            if (fallK > 0.002)
            {
                cam.position.y += (DownCamY - cam.position.y) * fallK;
                Turned(cam, 0, 0, DownCamRoll * fallK);
            }
            var limp = lying && own.body != null ? own.body.ToArray() : null;
            if (limp == null) tumble.Apply(lens, null, f.t, camFx);
            else
            {
                tumble.Apply(PlayCams.Take(cam, lens), limp, f.t, camFx);
                PlayCams.Put(lens, cam);
            }
            // Hands on somebody's wrists: down behind them, close enough to reach.
            var meIdx = net != null ? net.Me : w.officers.IndexOf(w.officer);
            if (own.alive && own.seated != true) d.holds?.Lens(meIdx, cam, f);
            // Out for the call: the bodycam feed switches to a partner's (plan O4). A click moves on.
            watching = PlayCams.IsOut(own) && !w.mission.ended ? PlayCams.WatchTarget(f, meIdx, watching, watchStep) : -1;
            watchStep = 0;
            var mate = watching >= 0 ? PlayCams.FrameOf(f, watching) : null;
            if (mate != null)
            {
                var e = PlayCams.PartnerEye(mate);
                cam.position.Set(e.x, e.y, e.z);
                cam.quaternion.SetFromEuler(camLook.Set(mate.pitch, mate.yaw, 0, "YXZ"));
                fallK = 0;
            }
            // The goggles are on: the picture is the drone's, everybody their own.
            var drone = f.fpv != null && FpvRules.FpvPilot(f.fpv, Me) ? FpvRules.FpvOf(f.fpv, Me) : null;
            // While it flies itself the mouse follows along, so the player starts out looking where it looks.
            if (drone?.phase == "tour") Input.Face(drone.yaw, drone.pitch);
            else if (fpvWas && f.fpv == null) Input.Face(own.yaw);
            if (drone != null)
            {
                // In the air the picture turns with the mouse at once. The drone itself is slower, and looked as if it did not listen (Eric, Jan 2).
                var look = drone.phase == "fly" && steered && Autopilot == null && CrewInput == null && !Input.Paused ? Input.Looks : ((double, double)?)null;
                PlayCams.FpvCamera(cam, drone, f, camFx, look);
                fallK = 0;
            }
            var flown = drone != null && drone.phase != "open" ? Me : -1;
            // The call opens outside, on the building, and comes up over the wall to the officer.
            var flyIn = f.swarm?.phase == "open" && mate == null ? Math.Min(1, f.t / Js.Or(w.incident.swarm?.open, 1)) : (double?)null;
            if (flyIn is { } far) PlayCams.SwarmOpen(cam, far);
            var outside = Outside?.Invoke(f);
            var (dresser, dressed) = (false, false);
            if (outside == null && watching < 0 && drone == null && flyIn == null && (outside = suitUp.See(w, own, cam, still, out dresser)) != null) dressed = true;
            dressing = dressed;
            if (outside is { } film)
            {
                var lens = new R.Lens { pos = new R.V3(film.at.x, film.at.y, film.at.z) };
                lens.LookAt(new R.V3(film.look.x, film.look.y, film.look.z));
                lens.fov = film.fov;
                PlayCams.Put(lens, cam);
                fallK = 0;
            }
            // Whoever plays is a person standing by the car (or on the roof), seen from out there.
            if (views.Officer is { } me)
            {
                var filmed = outside != null && (dressed ? dresser : OutsideMe);
                me.Root.visible = flyIn != null ? flyIn < 0.93 : drone != null || filmed;
                if (drone != null || flyIn != null || filmed)
                {
                    me.Root.position.Set(own.pos.x, own.pos.y, own.pos.z);
                    // (All of it: a fall leaves the whole body tilted.)
                    me.Root.rotation.Set(0, own.yaw + Math.PI, 0);
                    using (Timed.Of("the officer, seen from outside")) views.DrawOfficer(me, Me, own, f, false);
                    DoorKickView.Pose(w, Me, me, own);
                }
            }
            if (f.fpv != null || fpvWas) views.ApplyFpv(f, flown);
            fpvWas = f.fpv != null;
            using (Timed.Of("things of the scene")) views.SceneProps?.Apply(w.incident, w.events, w.t);
            // The officer switches the bodycam off by hand at the end of a cleared / escaped call.
            var cu = R.CamOff.Clock(w.mission.ended, w.mission.endReason, w.mission.endAt, t);
            var camOff = cu >= 0 ? R.CamOff.Look(cu) : (R.CamOffLook?)null;
            if (camOff is { } off) Turned(cam, off.pitch, 0, off.roll);
            using (Timed.Of("sound")) Around(w, f, cam, held, flown);
            using (Timed.Of("hands and tools")) HandsAndTools(w, f, own, r, cam, dt, still, camOff, meIdx, outside != null || drone != null || flyIn != null || zoom is { } zz && zz.k > 0.12, mate == null && drone == null && outside == null);
            doorKickView.Show(w, meIdx, cam, mate == null && drone == null && outside == null &&
                flyIn == null && camOff == null && !(zoom is { } scope && scope.k > .12) &&
                PaidLeave.People.OfficerPosing.Up(own));
            using (Timed.Of("mist")) d.mist?.Update(still, cam.position);
            if (!Input.Paused)
            {
                var since = w.trip?.hitAt is { } hitAt ? w.t - hitAt : double.NegativeInfinity;
                // Hits hard, settles over a few seconds, then comes in slow waves until the call is over.
                var to = !high ? 0 : 0.7 + 0.12 * Math.Sin(since * 0.5) + 0.75 * Math.Exp(-Math.Max(0, since) / 2.2);
                trip += (to - trip) * (1 - Math.Exp(-dt * (to > trip ? 9 : 1.6)));
                if (trip < 0.004) trip = 0;
            }
            Sfx?.TripHum(Input.Paused ? 0 : trip);
            var prevPhase = stepPhase;
            stepPhase += V8.Hypot(w.officer.vel.x, w.officer.vel.z) * dt * 2.3;
            if (Math.Floor(prevPhase / Math.PI) != Math.Floor(stepPhase / Math.PI)) using (Timed.Of("sound")) Sfx?.Step(SharedLevel.SurfaceAt(w.level, w.officer.pos.x, w.officer.pos.z));
            using (Timed.Of("sound")) Moments?.Cars(P(w.officer.pos), PlaySounds.Cars(w.cars, heardCars), held);
            // Driving turns the bodycam with the car.
            var seat = VehicleRules.SeatOf(w, w.officers.IndexOf(w.officer))?.car;
            if (seat != null && !double.IsNaN(lastCarYaw)) Input.Kick(0, SharedMath.WrapAngle(seat.yaw - lastCarYaw));
            // Just sat down: look out of the windshield, as the rules have the officer do.
            else if (seat != null) Input.Face(VehicleRules.SeatYaw(seat));
            lastCarYaw = seat?.yaw ?? double.NaN;
            using (Timed.Of("the town's lights")) views.Level?.Strobe(w.t);
            using (Timed.Of("the time of day")) views.Level?.ShiftAt(shift == null ? (double?)null : shift.opts.freeRoam == true ? shift.t / 3600 % 1 : shift.t / shift.length);
            using (Timed.Of("wounds")) d.gore?.Update(still);
            views.Flashes?.Update(dt);
            if (warmNext)
            {
                using var timed = Timed.Of("a new place made ready");
                // A new place (plan W15): build every shader it needs now, while the screen is still changing over, so none is built the
                // first time the player turns to look at something.
                warmNext = false;
                views.ReadyForAnything();
                d.renderer?.Compile(views.Scene, cam);
                d.renderer?.WarmShadows();
            }
            var muck = MuckRules.MuckAt(w.events, Me, w.t);
            lastPost = new R.PostParams
            {
                damage = drone != null || outside != null ? 0 : damage,
                angVel = r.angVel * camFx,
                rollShutter = r.rollShutter * camFx,
                fx = camFx,
                flash = flash.Now,
                drops = d.gore?.Lens,
                trip = trip,
                muck = muck == null ? null : new R.PostParams.Muck { what = muck.what, k = muck.k },
                smoke = PlayCams.SmokeSeen(w.frames[w.frames.Count - 1], cam),
                wet = Math.Max(0, 1 - Math.Max(0, w.t - wetAt) / S.Scenery.WetSeconds),
                fade = missing || camOff?.black == true || SceneRules.SceneDark(w) ? 1
                    : w.officer.alive || mate != null || outside != null ? 0 : Math.Min(w.officer.down != null ? 0.25 : 0.7, w.officer.deathT / 5),
            };
            d.renderer?.Render(views.Scene, cam, lastPost, dt);
            if (outside != null && !dressed) return;
            using (Timed.Of("display: what it says")) Display(w, f, own, cam, dt, camOff, drone, flyIn != null, mate != null);
        }

        /// Everything that goes on sounding around the officer.
        void Around(World w, TypesFrame f, PerspectiveCamera cam, bool held, int flown)
        {
            if (d.sound == null) return;
            fwd.Set(0, 0, -1).ApplyQuaternion(cam.quaternion);
            up.Set(0, 1, 0).ApplyQuaternion(cam.quaternion);
            var ear = PlaySounds.P(cam.position);
            d.sound.Acoustics.Tick(ears.Of(w), ear);
            Sfx.SetListener(ear, PlaySounds.P(fwd), PlaySounds.P(up));
            var props = w.site?.adds?.props;
            if (pieces.of != props) pieces = (props, PlaySounds.Pieces(props));
            var state = pieces.all == null ? null : PlaySounds.StateOf(w.pieces);
            scenery.Music(S.Scenery.Speaker(pieces.all), state, ear, held);
            Sfx.HoldAlarms(held);
            scenery.Pieces(pieces.all, state, w.t);
            scenery.Fires(PlaySounds.Fires(f));
            if (PlaySounds.Fleet(f) is { } fleet) scenery.Fleet(fleet);
            if (PlaySounds.Fpv(f) is { } racer) scenery.Fpv(racer, flown);
            if (PlaySounds.Swarm(f) is { } swarm) scenery.Swarm(swarm, ear);
            var last = w.frames[w.frames.Count - 1];
            var ground = grounds.Get(w.level);
            if (ground == null) grounds.Set(w.level, ground = PlaySounds.GroundOf(w.level));
            scenery.Falls(last.t, PlaySounds.Down(last, falling), ground, PlaySounds.Cars(last.cars, landingCars));
        }

        /// The tool in the hand and everything else the arms do, then the wires and the sounds of the tools. `away`: the weapon is out of
        /// sight whatever the hands do. `there`: the picture is the officer's own.
        void HandsAndTools(World w, TypesFrame f, OfficerFrame own, R.RigOut r, PerspectiveCamera cam, double dt, double still, R.CamOffLook? camOff, int meIdx, bool away, bool there)
        {
            var (o, chest) = (w.officer, d.chest);
            var rd = o.reloadUntil - w.t;
            var rt = own.weapon == 2 ? w.equipment.taser.reloadTime : w.equipment.pistol.reloadTime;
            var reload = rd > 0 ? 1 - rd / rt : 0;
            bool seated = PaidLeave.Models.SteeringGrip.On && own.seated == true;
            var weapon = PaidLeave.Models.SteeringGrip.Tool(own.alive, seated, (int)own.weapon);
            var ride = seated && own.alive && there && !away ? VehicleRules.SeatOf(w, meIdx) : null;
            var driving = ride != null && ride.seat == 0 && ride.car.police ? ride.car : null;
            var cabin = driving == null ? null : (d.views as ViewsLink)?.PatrolAt(driving.pos.x, driving.pos.z);
            if (cabin != null) steering ??= new DrivingHands();
            steering?.Show(cabin, driving?.steer ?? 0, driving, w.t);
            chest?.PistolState(o.ammo == 0);
            var left = tasers.Before(w);
            if (chest != null)
            {
                Raycast.HoldStill();
                chest.Moving(o.yaw, o.pitch, V8.Hypot(o.vel.x, o.vel.z),
                    own.alive && own.weapon != 0 ? PlayCams.ToolClearance(w, cam.position, cam.quaternion) : double.PositiveInfinity,
                    own.alive && own.fl && own.seated != true ? PlayCams.BeamClearance(w, cam.position, cam.quaternion) : double.PositiveInfinity, d.settings.CamFx);
                Raycast.Move();
                chest.Wearing(own.alive && own.seated != true && there ? own.wear : null);
                chest.SprayState((int)o.pepper);
                chest.LongGunLook(o.longGun?.id);
                chest.Set(weapon, own.aimBlend, own.recoil, r.bobX * 0.6, r.bobY, own.fl && own.seated != true, reload, still, w.tick);
                if (camOff is { } off) chest.CamOff(off.lower, off.reach, off.press);
                chest.Punch(fistAt is { } fist ? w.t - fist.t : -1, fistAt?.hand ?? "R", fistAt?.blow);
                chest.Shove(shoveAt >= 0 ? w.t - shoveAt : -1);
                var g = w.grab;
                var tugging = g != null && g.phase == "struggle" && g.oi == w.officers.IndexOf(o);
                var pulled = own.alive && own.seated != true && there ? d.holds?.Pull(meIdx, f) : null;
                if (pulled != null && chest.Pulled(pulled) is { } at) d.holds.Grabbed(at);
                chest.Tug(tugging && pulled == null ? (g.bar, yankAt >= 0 ? Math.Max(0, 1 - (w.t - yankAt) / 0.3) : 0, yankSide) : ((double, double, double)?)null);
            }
            // Picking the dropped gun up off the ground: it vanishes while we stand over it.
            var gg = w.groundGun;
            if (gunSeen && !gg.visible && FarFlat(gg.pos.x, gg.pos.z, own.pos.x, own.pos.z) < 2.2) StartGesture("pickUp", w.t);
            gunSeen = gg.visible;
            var hands = HandsNow(w, own);
            if (chest != null)
            {
                chest.Gesture(hands);
                chest.Hose(Input.Paused ? null : o.hose, w.t);
                chest.Extinguisher(o.ext != null && !Input.Paused ? o.ext.on == true : (bool?)null, w.t);
            }
            ShowBulge(w);
            ShowProps(w);
            // Both hands are on the patient: the weapon is out of sight until the dressing is on.
            if (seated || d.gore?.Aiding() == true || away) chest?.CamOff(1, 0, 0);
            if (seated || Outside != null || dressing) chest?.NoHands();
            tasers.After(w, still);
            cues?.Update(new S.ToolState
            {
                weapon = weapon, reload = reload, empty = o.ammo == 0, left = left, lying = tasers.Wires?.Lying ?? 0, surface = SharedLevel.SurfaceAt(w.level, o.pos.x, o.pos.z),
                guard = chest?.SprayGuard > 0.5, arc = chest?.TaserArc == true, landed = chest?.PistolLanded ?? 0,
            }, Input.Paused);
            for (var i = 0; i < w.officers.Count; i++)
            {
                var m = w.officers[i];
                while (mateTool.Count <= i) mateTool.Add(null);
                var was = mateTool[i];
                double has = m.alive ? m.weapon : 0;
                mateTool[i] = has;
                if (m == o || was == null || was == has || Input.Paused || d.sound == null) continue;
                var belt = P(m.pos, m.pos.y + 1.1);
                if (has != 0) d.sound.Tools.Draw(belt);
                else d.sound.Tools.Holster(belt);
            }
        }

        // ---- The display ----

        readonly F.Book book = new F.Book();
        F.Sheet sheet;
        double[] shown = Array.Empty<double>();
        /// How many of the words are over already, and whether the list began anew since.
        int told;
        bool anew = true;
        /// Every word that is up on the display, a line each.
        public string DisplayReads()
        {
            var all = new List<string>();
            for (var i = 0; i < shown.Length; i += 2 + (int)shown[i + 1]) if ((int)shown[i] == (int)F.Order.fillText) all.Add(book.List[(int)shown[i + 2]]);
            return string.Join("\n", all);
        }
        /// How many orders the last drawing took.
        public int DisplayOrders => shown.Length;
        /// Somebody else painted on the display since (a menu): the next picture goes over whole.
        public void DisplayAgain() => (shown, anew) = (Array.Empty<double>(), true);

        void Display(World w, TypesFrame f, OfficerFrame own, PerspectiveCamera cam, double dt, R.CamOffLook? camOff, FpvFrame drone, bool flyIn, bool watch)
        {
            var (o, set) = (w.officer, d.settings);
            // Key hints and the use outline: only while you are actually playing.
            var wheelUp = wheel.Open || wheel.Gear.Open;
            var idle = Input.Paused || wheelUp || camOff != null || !o.alive;
            var facts = PlayFacts.Hud(w, shift, set.BodyLanguageHints);
            hint = hints?.Update(PlayFacts.Hints(w, facts.InView), dt, keyMap, Input.ShowNotes, idle || facts.Tutorial != null || shift?.opts.mods?.Contains("manual") == true);
            target = set.UseOutlines && !idle ? F.Outline.UseTarget(PlayFacts.Outline(w)) : null;
            cam.UpdateMatrixWorld();
            var places = PlayFacts.Waypoint(w, shift);
            lostFor = F.Waypoint.IsLost(places) ? lostFor + dt : 0;
            // A new player's first three shifts always show the marker, whatever the setting (plan W12).
            var wp = idle ? null : (set.Waypoints || shift?.opts.early == true || shift?.opts.firstShift == true ? F.Waypoint.WaypointFor(places) : null) ?? F.Waypoint.HelpWaypoint(places, lostFor);
            F.HudState.Way way = null;
            // The march comes to you.
            if (wp != null && !Protest.On(w))
            {
                double dx = wp.Pos.X - o.pos.x, dz = wp.Pos.Z - o.pos.z;
                var side = dx * Math.Cos(o.yaw) - dz * Math.Sin(o.yaw) < 0 ? -1 : 1;
                var ahead = -dx * Math.Sin(o.yaw) - dz * Math.Cos(o.yaw) > 0;
                var at = project(new F.Vec3(wp.Pos.X, 1.8, wp.Pos.Z));
                way = new F.HudState.Way { Wp = wp, Spot = F.Waypoint.WaypointScreen(at, !ahead, side), Side = side, Dist = V8.Hypot(dx, dz) };
            }
            F.Scale.SetTextScale(set.TextScale);
            var eye = new F.Vec3(cam.position.x, cam.position.y, cam.position.z);
            var there = f.swarm != null && !watch && !Input.Paused ? PlayFacts.Sky(w, f, new Vec3 { x = eye.X, y = eye.Y, z = eye.Z }) : null;
            var sky = there != null ? F.SwarmHud.See(there, eye, own.yaw, project, set.CamFx) : null;
            var marks = drone != null ? PlayFacts.DroneMarks(w, f.fpv, Me) : null;
            var state = new F.HudState
            {
                Lens = new F.Lens(cam.fov, set.CamFx),
                Swarm = sky != null,
                FlyIn = flyIn && !Input.Paused,
                Fpv = drone == null ? null : new F.HudState.Drone
                {
                    F = PlayFacts.Drone(drone), Since = drone.phase == "fly" ? w.t - drone.at : -1, Marks = F.FpvMarks.Of(marks, project), Mates = F.FpvMarks.FpvMates(marks, project),
                },
                Hint = hint != null,
                Outline = target != null ? F.Outline.ScreenBox(target, project) : null,
                Faces = wheel.Quick.Lines.Count > 0 ? KeptFree(w, F.OffFaces.FacesOnScreen(HeadsSeen(), eye, project)) : (IReadOnlyList<F.Box>)Array.Empty<F.Box>(),
                Waypoint = way,
                Captions = captions,
                Hits = hitMarks,
                ShowHelp = Input.ShowHelp,
                ShowNotes = Input.ShowNotes,
                CueHints = set.BodyLanguageHints,
                Paused = Input.Paused,
                CamOff = camOff is { } off ? new F.HudState.Off { Black = off.black, Glitch = off.glitch, Rec = off.rec } : null,
                Dark = SceneRules.SceneDark(w),
                Watching = watch ? Recorder.OfficerName(w.officers[watching], watching) : null,
                Wheel = true, WheelOpen = wheel.Open, GearOpen = wheel.Gear.Open,
                CaptionPx = Js.Round(F.Settings.CaptionPx(set.CaptionSize) * set.TextScale),
                Keys = keyMap,
                Mic = set.MicMode && mic != null ? OnScreen(mic.Hud()) : null,
                Voice = set.VoiceCommands && !set.MicMode && voice != null ? new F.HudState.Voices
                {
                    Listening = voice.Listening, Blocked = voice.Blocked, Heard = heard is { } h && now() - h.at < 2500 ? h.text : null, Ok = heard?.ok == true,
                } : null,
            };
            DrawDisplay(w, facts, state, sky);
        }

        static F.MicHud OnScreen(Talk.MicHud m) => m == null ? null : new F.MicHud
        {
            Problem = m.problem, Loading = m.loading != null, Thinking = m.thinking, Holding = m.holding, What = m.what, Quiet = m.quiet, Reported = m.reported,
            Level = m.level, Text = m.text, Chip = m.chip, Menu = m.labels, Sel = m.sel,
        };
        /// The readout on the back of the taser in your hand is kept free of the talk list as a face is.
        static IReadOnlyList<F.Box> KeptFree(World w, List<F.Box> faces)
        {
            if (w.officer.weapon == 2) faces.Add(new F.Box(770, 445, 858, 510));
            return faces;
        }
        IEnumerable<F.HeadSeen> HeadsSeen()
        {
            foreach (var h in d.views.People())
            {
                if (h == null || !h.Root.visible || h.Head == null) continue;
                h.Head.UpdateWorldMatrix(true, false);
                yield return new F.HeadSeen { Visible = true, X = h.Root.position.x, Z = h.Root.position.z, Head = h.Head.matrixWorld.elements };
            }
        }

        /// Draws it all on the sheet, and hands the sheet over when it isn't the one from the last picture (as Front/PlayDisplay.cs does for
        /// the old script).
        void DrawDisplay(World w, F.HudFacts facts, F.HudState state, F.SwarmHud sky)
        {
            sheet ??= new F.Sheet(book) { Width = F.Draw.W, Height = F.Draw.H };
            // Clocks and fading colours make new words all the time.
            var full = book.List.Count > 4000;
            if (full)
            {
                book.Empty();
                (told, anew) = (0, true);
            }
            var lines = NoLines ? new F.QuickFacts { Lines = Array.Empty<F.QuickLine>(), Also = Array.Empty<F.QuickLine>() } : PlayFacts.Quick(w, wheel.Quick.Lines);
            F.Hud.DrawQuick = (pen, bottom, key, high, faces, left) => F.Quick.DrawQuick(pen, lines, wheel.Quick, bottom, key, high, faces, left);
            F.Hud.DrawWheel = pen => F.Wheel.DrawWheel(pen, Orders(), wheel);
            F.Hud.DrawWheelTip = (pen, key, top) => F.Wheel.DrawWheelTip(pen, Orders(), wheel, key, top);
            F.Hud.DrawGear = (pen, key) => F.GearWheel.DrawGear(pen, PlayFacts.Gear(w), wheel.Gear, key);
            F.Hud.DrawGearTip = F.GearWheel.DrawGearTip;
            F.Hud.DrawSwarmHud = pen => F.SwarmHud.DrawSwarmHud(pen, sky);
            F.Hud.DrawHint = (pen, y) => F.Hints.DrawHint(pen, hint, y);
            sheet.Pen.ClearRect(0, 0, sheet.Width, sheet.Height);
            using (Timed.Of("display: laying it out")) F.Hud.DrawPlayHud(sheet.Pen, facts, state);
            if (!full && Same(sheet.Orders)) return;
            shown = sheet.Orders.ToArray();
            var fresh = anew;
            if (fresh) (told, anew) = (0, false);
            d.show?.Invoke(shown, string.Join("\u0001", book.List.Skip(told)), fresh);
            told = book.List.Count;
        }
        bool Same(List<double> orders)
        {
            if (orders.Count != shown.Length) return false;
            for (var i = 0; i < shown.Length; i++) if (orders[i] != shown[i]) return false;
            return true;
        }
    }
}
