using PaidLeave.Front;
using System;
using System.Collections.Generic;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    public sealed partial class VideoPlayer
    {
        readonly IVideoPicture picture;
        readonly Func<SceneThing, ICutaway> cutaways;
        ICutaway cutaway;
        SceneThing cutRoot;
        /// When (in orbit time) the cutaway last looked for walls.
        double cutAt = -1;
        /// Where the bodycam lies while its officer is down, worked out when they fall.
        readonly TumbleCam tumble;
        FallShot fallen;
        /// The security shot worked out for each cut (null: no clear view there, stay on the bodycam).
        readonly Dictionary<int, FixedShot> secShots = new Dictionary<int, FixedShot>();
        /// The camera of the last picture: body, dash, sec or dog.
        string shotNow = "body";
        /// The one camera; a picture starts from what the last one left (its width).
        public readonly Lens Cam3D = new Lens { fov = 74, aspect = 16.0 / 9, near = 0.03, far = 400 };
        bool faceBlurred;

        /// Points on a body (to the side, height, forward) the 3D reconstruction keeps in clear view.
        static readonly V3[] BodySamples =
        {
            new V3(0, 0.4, 0), new V3(0, 1.0, 0), new V3(0, 1.65, 0), new V3(0.35, 1.1, 0), new V3(-0.35, 1.1, 0), new V3(0, 1.1, 0.35), new V3(0, 1.1, -0.35),
        };
        readonly V3[] focus = new V3[BodySamples.Length * 2 + 1];

        /// The security shot for this moment, when the director cut to one and the camera sees it all.
        FixedShot SecurityAt(Frame f, Officer fo)
        {
            if (Bare) return null;
            if (OutNow() is { } down) return down.Look(this);
            if (call.securityTag == null || plan.secCuts == null) return null;
            var i = plan.secCuts.FindIndex(c => Within(c, t));
            if (i < 0) return null;
            var own = ReplayLens.Place != null;
            var key = own ? i * 1024 + camIdx : i;
            if (secShots.TryGetValue(key, out var known)) return known;
            if (own && Frames.At(rec.frames, plan.secCuts[i][0]) is Frame first)
            {
                // Anchor a fixed mount at the cut, even when the first picture asked for is halfway through.
                f = first;
                fo = CamOf(first);
            }
            return secShots[key] = FixedCams.PlaceSecurityCam(scene.Street, new[] { fo.pos.At(1.2), fo.pos.At(1.7), f.driver.pos.At(1.2), f.driver.pos.At(1.7) });
        }

        /// A stretch in which the officer with the camera stays down. His lens shows the floor, or the back of whoever stands in front of
        /// it, so after a moment the picture goes to a camera under the ceiling.
        sealed class OutCold
        {
            const double Sinks = 2.6, Short = 7;
            public double from, to;
            public Officer at;
            public Frame seen;
            bool looked;
            FixedShot shot;
            /// Somebody tased or winded is up again before it is worth it.
            public bool Holds(double t) => t >= from + Sinks && t <= to && to - from > Short;
            public FixedShot Look(VideoPlayer p)
            {
                if (looked) return shot;
                looked = true;
                V3 him = at.pos.At(0.5), you = seen.driver.pos.At(1.2);
                var near = Num.Hypot(him.x - you.x, him.z - you.z) < 9;
                return shot = (near ? FixedCams.PlaceSecurityCam(p.scene.Street, new[] { him, you }) : null) ?? FixedCams.PlaceSecurityCam(p.scene.Street, new[] { him });
            }
        }
        readonly Dictionary<int, List<OutCold>> outs = new Dictionary<int, List<OutCold>>();
        /// The stretch the video is in, when it is time for the other camera. Whoever asked for the bodycam keeps it.
        OutCold OutNow()
        {
            if (angle == "body") return null;
            if (!outs.TryGetValue(camIdx, out var all))
            {
                outs[camIdx] = all = new List<OutCold>();
                OutCold now = null;
                foreach (var f in rec.frames)
                {
                    var o = CamOf(f);
                    if (o.alive || o.seated == true) { now = null; continue; }
                    if (now == null) all.Add(now = new OutCold { from = f.t });
                    now.to = f.t;
                    // (Where he has come to rest, a moment after the fall.)
                    if (f.t <= now.from + 2.6 || now.at == null) (now.at, now.seen) = (o, f);
                }
                if (now != null) now.to = double.MaxValue;
            }
            return all.Find(x => x.Holds(t));
        }
        /// How long the picture has come from that other camera.
        double ceiling;
        const double Ceiling = 5;
        /// Where the video goes on once that view has been seen, when he stays down to the end: just before the next still, shot or words of the
        /// narrator, or at the end. Not for a viewer who chose this officer's camera while others were there.
        double? Onwards(double dt)
        {
            if (Bare || t >= plan.duration - 0.5 || DashActive || DogActive || !(OutNow() is { } down)) { ceiling = 0; return null; }
            if (down.Look(this) != null && (ceiling += dt) < Ceiling) return null;
            if (down.to < double.MaxValue || sound.Now < narrating || rec.officers != null && !autoCam) return null;
            var next = plan.duration - 0.01;
            if (fi < plan.freezes.Count) next = Math.Min(next, plan.freezes[fi].t - 0.7);
            if (vi < plan.voiceovers.Count) next = Math.Min(next, plan.voiceovers[vi].t - 0.7);
            if (plan.shots?.Find(s => s.t > t) is { } bang) next = Math.Min(next, bang.t - 0.7);
            return next > t + 0.3 ? next : (double?)null;
        }

        // Blood lands on the glass of one camera, and stays there when the picture changes to another.
        readonly string[] dropOn = new string[BodycamPass.LensDrops];
        readonly float[] dropAge = new float[BodycamPass.LensDrops], dropsHere = new float[BodycamPass.LensDrops * 4];
        string glass = "";
        float[] DropsOn(string now)
        {
            var all = picture.LensDrops;
            if (all == null) return null;
            for (var i = 0; i < dropOn.Length; i++)
            {
                var age = all[i * 4 + 3];
                // (It fell before this picture, so on the camera of the one before.)
                if (age >= 0 && (dropOn[i] == null || age < dropAge[i])) dropOn[i] = glass;
                if (age < 0) dropOn[i] = null;
                dropAge[i] = age;
                for (var k = 0; k < 4; k++) dropsHere[i * 4 + k] = k == 3 && dropOn[i] != now ? -1 : all[i * 4 + k];
            }
            glass = now;
            return dropsHere;
        }

        /// How far round the reconstruction's camera is: 0 to 1.
        double OrbitU => (orbitT - 1.5) / Math.Max(0.1, (frozen?.hold ?? 5.5) - 1.5);

        /// The 3D reconstruction: round the line between who fired and who was hit.
        void OrbitCamera(V3 origin, V3 impact, double y)
        {
            var u = Math.Min(1, OrbitU);
            var ease = (1 - Math.Cos(Math.PI * u)) / 2;
            double dx = origin.x - impact.x, dz = origin.z - impact.z, cx = (origin.x + impact.x) / 2, cz = (origin.z + impact.z) / 2;
            var rad = Math.Max(4.75, Num.Hypot(dx, dz) * 0.85 + 1.4) - 0.54 * Math.Sin(Math.PI * u);
            var ang = Math.Atan2(dx, dz) - (26 + 111 * ease) * Math.PI / 180;
            Cam3D.pos = new V3(cx + Math.Sin(ang) * rad, y + 1.86 + 0.86 * ease, cz + Math.Cos(ang) * rad);
            Cam3D.LookAt(new V3(cx, (origin.y + impact.y) / 2 - 0.28, cz));
        }

        /// The picture of this moment.
        public void Render(double dt)
        {
            if (plan == null || rec == null || review == null) return;
            if (show != null && show.el < FromRules.ReelCardS)
            {
                RenderCard(show);
                return;
            }
            RenderFootage(dt);
        }
        void RenderFootage(double dt)
        {
            FollowCut();
            var cam = Cam3D;
            var reconstruction = phase == "play" ? frozen?.orbit : null;
            var shot = reconstruction?.shot;
            var raw = Frames.At(rec.frames, frozen?.orbit?.shot?.t ?? t);
            var f = raw != null && shot != null ? Frames.AtShot(raw) : raw;
            var flight = BulletCam.At(shot, orbitT, frozen?.hold ?? 0);
            var orbit = flight != null || reconstruction != null && orbitT >= 1.5;
            picture.Bullet(null);
            var shooter = f == null ? null : shot?.oi > 0 ? Other(f, shot.oi.Value) : f.officer;
            var suspect = f == null ? null : shot?.si > 0 ? Extra(f, shot.si.Value) : f.driver;
            var origin = shot?.Place("from") ?? shooter?.pos;
            var impact = HitPoint(shot) ?? suspect?.pos;
            double? lensFov = null;
            double rideFov = 0;
            CamOffLook? camOff = null;
            var secOn = false;
            var playing = phase == "play";
            var ownLens = ReplayLens.Place;
            var onDog = reconstruction == null && playing && DogActive;
            var mount = onDog && ownLens != null ? DogCam.Mount(rec.frames, t) : null;
            var dogShot = onDog && ownLens == null ? DogCam.Shot(rec.frames, t) : null;
            var dog = mount != null || dogShot != null;
            var dashOn = !dog && reconstruction == null && playing && DashActive;
            var fo = f != null ? CamOf(f) : null;
            var speed = Pace(t);
            var live = playing && frozen == null && !paused;
            // While they flew, the footage is each one's own drone's.
            var drone = reconstruction == null && !dog && !dashOn && playing && FromRules.FpvPilot(f?.fpv, camIdx) ? FromRules.FpvOf(f.fpv, camIdx) : null;
            var inDrone = drone != null && (string)drone["phase"] != "open";
            var dark = reconstruction == null && !dashOn && !dog && FromRules.DarkAt(rec.events, t);
            if (f != null)
            {
                // The camera wasn't on anything: the official footage shows everyone as they are.
                picture.People(f, reconstruction != null ? (int?)null : camIdx, rec.events, t);
                if (live) sound.Chatter(f);
                if (live) sound.Swarm(f, scene.CameraPos);
                var r = rig.Update(fo, 0);
                if (fo.seated == true) rideFov = Num.Round(r.fovKick * 10) / 10;
                cam.pos = r.pos;
                cam.turn = r.quat;
                var cu = CamOff.ClockAt(rec.events, t);
                if (cu >= 0 && !dashOn && !dog) camOff = CamOff.Look(cu);
                if (camOff is CamOffLook c) cam.turn = cam.turn * Quat.XYZ(c.pitch, 0, c.roll);
                // The sound stays on the bodycam, even while the picture goes round.
                sound.Listener(cam.pos, cam.turn * new V3(0, 0, -1), cam.turn * new V3(0, 1, 0));
                sound.Music(live && !dark ? call.props.Find(p => p.model == "speaker") : null, f, cam.pos);
                sound.Cars(f, !live || dark);
                if (live && !dark)
                {
                    sound.Pieces(call, f);
                    sound.Fires(f);
                    sound.Fleet(f);
                    sound.Fpv(f, inDrone ? camIdx : -1);
                    sound.Falls(f);
                }
                tools.Pose(fo, camIdx, t, r.bobX * 0.6, r.bobY, live ? dt * speed : 0);
                if (camOff != null) picture.SwitchOff(camOff.Value);
                var sec = reconstruction == null && !dashOn && !dog && drone == null && playing ? SecurityAt(f, fo) : null;
                var wide = orbit || dashOn || dog || sec != null || drone != null;
                var down = !fo.alive || fo.lying == true;
                if (ownLens != null)
                {
                    fallen = down ? FixedCams.Fall(fo.pos.x, fo.pos.z, fo.yaw) : null;
                    lensFov = ownLens(new ShotInput
                    {
                        cam = cam, level = scene.Room, f = f, frames = rec.frames, camOf = CamOf, t = shot?.t ?? t, screen = sec, dog = mount,
                        dash = dashOn ? new ShotInput.Dash { at = dash.Value.pos, yaw = dash.Value.yaw } : null, drone = drone, camOff = camOff, bullet = flight,
                        orbit = flight == null && orbit && origin != null && impact != null ? new ShotInput.Orbit { origin = origin.Value, impact = impact.Value, u = OrbitU } : null,
                    });
                }
                else
                {
                    if (sec != null) { cam.pos = sec.pos; cam.LookAt(sec.look); }
                    // The fall cam: the officer is down, so the bodycam lies on its side where they fell.
                    fallen = !down ? null : fallen ?? FixedCams.Fall(fo.pos.x, fo.pos.z, fo.yaw);
                    var worn = !orbit && !dashOn && !dog && sec == null;
                    if (fallen != null && worn) { cam.pos = fallen.pos; cam.turn = fallen.Turn; }
                    if (worn) tumble.Apply(cam, down ? fo.body : null, t);
                    if (drone != null) FpvCam.Camera(cam, drone, t, 1, FpvCam.CrewSpots(f));
                    if (dogShot is DogShot k9) { cam.pos = new V3(k9.x, k9.y, k9.z); cam.turn = Quat.YXZ(k9.pitch, k9.yaw, k9.roll); afterDog = true; }
                    if (dashOn)
                    {
                        // Fixed at the windshield, looking down the hood, wider than the bodycam.
                        var (at, yaw) = dash.Value;
                        cam.pos = new V3(at.x + Math.Sin(yaw) * 0.95, at.y + 1.28, at.z + Math.Cos(yaw) * 0.95);
                        cam.turn = Dash(-0.03, yaw + Math.PI);
                    }
                    if (flight != null) { cam.pos = flight.eye; cam.LookAt(flight.look); lensFov = flight.fov; }
                    else if (orbit && origin != null && impact != null) OrbitCamera(origin.Value, impact.Value, shooter?.pos.y ?? 0);
                }
                secOn = sec != null;
                picture.Drones(f, inDrone ? camIdx : -1);
                if (dog) picture.HideDog();
                if (wide)
                {
                    picture.NoHands(fo.fl);
                    picture.WearerBody(new V3(fo.pos.x, fo.pos.y + (fo.perch ?? 0), fo.pos.z), fo.yaw + Math.PI, fo == f.officer ? 0 : 1 + (f.others?.IndexOf(fo) ?? -1), fo, f);
                }
                else
                {
                    picture.HideWearer();
                    var hose = f.fireCrew?.held?.Find(h => h.oi == camIdx);
                    if (hose != null) picture.Hose(hose, f.t);
                    if (fo.bottle == true) picture.Bottle(f.t);
                }
            }
            if (flight != null && f != null) picture.Bullet(flight);
            picture.Strobe(t);
            if (flight != null && flight.flight == 1) Impact(shot, flight);
            scene.UpdateGore(live ? dt * speed : 0);
            if (f != null) tools.Update(f, camIdx, t, live ? dt * speed : 0, !orbit && !dashOn && !dog && !secOn && drone == null && fallen == null);
            picture.Flashes(dt);
            var fov = lensFov ?? (drone != null ? cam.fov : orbit ? 51 : dashOn || dog ? 100 : secOn ? 88 : 74 + rideFov);
            cam.fov = fov;
            if (cutaway == null || orbit && f != null && cutRoot != scene.Street) cutaway = cutaways(cutRoot = scene.Street);
            if (orbit && f != null) ClearView(cam.pos, origin ?? fo.pos, impact ?? f.driver.pos, origin != null && impact != null, flight);
            var bodycam = !dashOn && !dog && !secOn;
            picture.Show(cam, new PostParams
            {
                damage = Damage, angVel = TurnSpeed(), rollShutter = 0,
                flash = flight != null ? flight.flight == 1 ? 0.26 * Math.Exp(-flight.after * 28) : 0.35 * Math.Exp(-flight.flight * 35) : 0,
                recon = orbit && flight == null,
                fade = camOff?.black == true || dark && !secOn ? 1 : 0,
                drops = DropsOn(dog ? "dog" : dashOn ? "dash" : secOn ? "sec" : drone != null ? "drone" : "body" + camIdx), smoke = picture.SmokeSeen(f, cam),
                muck = bodycam ? rules.MuckAt(rec.events, camIdx, t) : null,
                wet = bodycam ? Math.Max(0, 1 - Math.Max(0, t - wetAt) / FromRules.WetS) : 0,
            }, dt);
            cutaway.Restore();
            shotNow = dog ? "dog" : dashOn ? "dash" : secOn ? "sec" : "body";
            faceBlurred = picture.Overlay(new OverlayState
            {
                phase = phase, phaseT = phaseT, t = t, speed = speed, paused = paused,
                jumped = jumped != null && t - jumped.Value.at < 1.6 ? jumped.Value.by : 0,
                frozen = reconstruction != null && !orbit ? frozen.With(x => { x.label = "FIRST ROUND FIRED"; x.target = null; }) : frozen,
                fpv = drone, frozenEl = frozen != null ? frozenEl : 0,
                bullet = flight != null ? new OverlayState.BulletLook { flight = flight.flight, distance = flight.distance, pellet = flight.pellet } : null,
                orbit = orbit, angle = shotNow, secTag = secOn ? call.securityTag : null,
                captions = reconstruction != null ? new List<Caption>() : captions,
                plan = plan, unit = rec.officers != null && camIdx < rec.officers.Count ? rec.officers[camIdx].ToUpperInvariant() : null,
                outcome = (string)review["outcome"], recording = page.Recording,
                camera = OverlayState.Lens.At(cam.pos, new[] { cam.turn.x, cam.turn.y, cam.turn.z, cam.turn.w }, cam.fov),
                spot = (part, si) => Spot(f, cam.pos, part, si ?? 0),
                camOff = camOff is CamOffLook o ? new OverlayState.CamOffLook { glitch = o.glitch, black = o.black, rec = o.rec } : null,
                dark = dark && !secOn, later = dark ? FromRules.LaterAt(rec.events, t) : null,
                faceBlur = page.FaceBlur, captionPx = page.CaptionPx, caption = call.caption, clip = Bare,
            });
            if (Bare) return;
            page.Update(new VideoButtons
            {
                phase = phase, t = t, duration = plan.duration, paused = paused, recording = page.Recording, canRecord = page.CanRecord,
                views = views, view = rec.officers != null ? autoCam ? "auto" : camIdx.ToString() : angle,
            });
        }

        /// An old fault, kept: the dog's shot leaves the camera's axes in another order, and the dashcam is tipped the other
        /// way from then on (docs/csharp-old-faults-replay-net.md).
        bool afterDog;
        Quat Dash(double tip, double yaw) => afterDog ? Quat.YXZ(tip, yaw, 0) : Quat.XYZ(tip, yaw, 0);
        static V3? HitPoint(Ev shot)
        {
            var p = (shot?.Other("hit") as JObject)?["p"] as JObject;
            return p == null ? (V3?)null : new V3((double)p["x"], (double)p["y"], (double)p["z"]);
        }

        /// The recorded shot on the posed body, once. Everything else of that tick waits until the footage goes on, a fall or
        /// first aid among it. Then half a second of blood and cloth in slow motion.
        void Impact(Ev shot, BulletPose flight)
        {
            var e = BulletCam.TakeImpact(pendingImpact, shot, flight);
            if (e != null) ImpactEffects(e, true);
            for (var target = Math.Floor(flight.after * 30); impactSteps < target; impactSteps++) scene.UpdateGore(1.0 / 60);
        }

        /// Takes away what stands between the camera and both people, feet to head, and the line between them.
        void ClearView(V3 eye, V3 a, V3 b, bool both, BulletPose flight)
        {
            for (var i = 0; i < BodySamples.Length; i++)
            {
                V3 s = BodySamples[i];
                focus[i] = new V3(a.x + s.x, s.y, a.z + s.z);
                focus[i + BodySamples.Length] = new V3(b.x + s.x, s.y, b.z + s.z);
            }
            if (both) focus[focus.Length - 1] = (a + b) * 0.5;
            if (flight != null) cutaway.Clear(eye, new[] { flight.tip, flight.end });
            else if (ReplayLens.Place != null || orbitT < cutAt || orbitT - cutAt >= Cutaway.Every)
            {
                var fresh = cutAt < 0 || orbitT < cutAt;
                cutAt = orbitT;
                cutaway.Circle(eye, focus, fresh);
            }
            else cutaway.Again();
        }

        /// How fast the camera turns (rad/s). Older stretches of a long recording keep fewer frames: by the real gap.
        double TurnSpeed()
        {
            var i = Frames.Index(rec.frames, t);
            if (i < 1) return 0;
            Frame a = rec.frames[i], b = rec.frames[i - 1];
            return a.t > b.t ? Math.Abs(CamOf(a).yaw - CamOf(b).yaw) / (a.t - b.t) : 0;
        }

        /// Where to draw a ring on a suspect, or null when this camera has something in the way of them.
        V3? Spot(Frame f, V3 eye, string part, int si)
        {
            var body = f == null ? null : si > 0 ? Extra(f, si) : f.driver;
            var at = picture.BodyPoint(si, part);
            return body == null || at == null || !rules.CameraSees(call, f, eye, body, part) ? null : at;
        }

        /// Which camera the last picture came from: body, dash, sec, dog or fall.
        public string Shot => shotNow == "body" && fallen != null ? "fall" : shotNow;
        public bool FaceBlurred => faceBlurred;
    }
}
