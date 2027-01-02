using System;
using System.Collections.Generic;
using PaidLeave.Three;
using static PaidLeave.Animals.Sums;
using static PaidLeave.People.FaceSums;

namespace PaidLeave.People
{
    /// What the game says about a face, once a picture.
    public sealed class RigInput
    {
        public string face = "calm";
        /// -1 and 1 to the sides, 2 half shut, 3 shut.
        public int eyes;
        public Performance performance;
        public Speaking speaking;
        /// How open by loudness alone, for whoever has no line to follow.
        public double opening;
        /// Off while the body is a falling ragdoll: its neck belongs to the fall.
        public bool neck = true;
        public bool shock;
        /// A face full of pepper spray.
        public bool blind;
        /// Who they are watching (world), for eyes that stay on them while the head catches up.
        public GazeLook? gaze;
    }

    /// Where somebody looks.
    public struct GazeLook
    {
        public double x, z;
        public double? y;
        /// How far the head goes along with the eyes: 1 turns to face them, less is a glance.
        public double head;
        /// The person it is, if it is one.
        public string who;
        /// Worth breaking off anything for.
        public bool now;
    }

    /// A hole in a head, in the head mesh's own units.
    public sealed class FaceHurt { public double x, y, z, t, k, r; }

    /// Everything soft on a head is a weight on a spring, dragged about by the skull: it hangs back when they set off, swings past when they stop,
    /// bounces a little as they run and slops about when they hit the floor (`createSlosh`).
    public sealed class Slosh
    {
        const double W = 25, Z = 0.2, Step1 = 1.0 / 240;
        readonly Vector3 at = new Vector3(), from = new Vector3(), v = new Vector3(), speed = new Vector3(), way = new Vector3();
        /// How far the soft parts are behind the skull (metres, world).
        public readonly Vector3 off = new Vector3();
        /// Starting afresh takes two looks: one for the place, one for the speed they were already going.
        int fresh = 2;
        double owed;
        public void Reset()
        {
            fresh = 2;
            off.Set(0, 0, 0);
            v.Set(0, 0, 0);
        }
        public void Knock(double x, double y, double z)
        {
            v.x += x;
            v.y += y;
            v.z += z;
        }
        /// `bounce`: how much of the going up and down counts (1 all of it).
        public void Step(double dt, double x, double y, double z, double bounce = 1)
        {
            from.Copy(at);
            at.Set(x, y, z);
            if (fresh == 2 || from.DistanceToSquared(at) > 0.25)
            {
                fresh = 1;
                return;
            }
            if (dt <= 0) return;
            // Only a change of speed drags it: a steady walk leaves it where it is.
            way.Copy(at).Sub(from).DivideScalar(dt);
            if (fresh != 0) speed.Copy(way);
            fresh = 0;
            v.x -= way.x - speed.x;
            v.y -= (way.y - speed.y) * bounce;
            v.z -= way.z - speed.z;
            speed.Copy(way);
            owed = Min(owed + dt, 0.1);
            for (; owed >= Step1; owed -= Step1)
            {
                v.AddScaledVector(off, -W * W * Step1).MultiplyScalar(1 - 2 * Z * W * Step1);
                off.AddScaledVector(v, Step1);
            }
            var far = off.Length();
            if (far > 0.12) off.MultiplyScalar(0.12 / far);
        }
    }

    /// Moves everybody's face at once, after everybody is posed (`faceMotion` in faceRig.ts). `FaceDriver` is one.
    public interface IFaceMotion
    {
        void Begin(int seed, int tick);
        void Add(FaceRequest request);
    }
    /// One face waiting to be moved. Each rig has one and uses it again.
    public sealed class FaceRequest
    {
        public Object3D root;
        public readonly FaceCue input = new FaceCue();
        public FacePart rest;
        /// Where the skull is, and the push it has had since.
        public readonly Vector3 position = new Vector3(), kick = new Vector3();
        /// The body went away before its turn came: leave it as it is.
        public bool Gone => rig.gone;
        /// Fill these in, then call `Show`.
        public readonly FaceFrame frame = new FaceFrame { lip = new MouthPose() };
        public readonly Vector3 offset = new Vector3();
        internal FaceRig rig;
        public void Show() { if (!Gone) rig.ShowLater(); }
    }

    /// Everybody's rubber face: the actor that decides, the picture it is drawn on and the head that bends, for one body (faceRig.ts). Wounds are part
    /// of it: what is torn out of the head stretches with it, blood runs over the drawn face, an eye by a wound swells shut, every hit makes it jump.
    public sealed class FaceRig
    {
        /// Off puts the flat stamped faces back, for comparing.
        public static bool Live = true;
        /// How rubbery (0 to 1).
        public const double Rubber = 0.6;
        /// Set, it moves the faces instead of the springs in here.
        public static IFaceMotion Motion;
        const int W = 480, H = 576;

        sealed class Picture { public PersonPaint mat; public Pen g; public Texture tex; }
        /// Pictures nobody is using: handed to the next body instead of thrown away.
        static readonly List<Picture> spare = new List<Picture>();
        static Picture NewPicture()
        {
            if (spare.Count > 0)
            {
                var had = spare[spare.Count - 1];
                spare.RemoveAt(spare.Count - 1);
                return had;
            }
            var canvas = new Page { width = W, height = H };
            var g = canvas.GetContext();
            var tex = new CanvasTexture(canvas) { srgb = true, anisotropy = 4 };
            var mat = new PersonPaint
            {
                map = tex, gradientMap = BodyPaints.Gradient, transparent = true, depthWrite = false,
                polygonOffset = true, polygonOffsetFactor = -4, polygonOffsetUnits = -4,
            };
            return new Picture { mat = BodyLight.Lit(mat), g = g, tex = tex };
        }

        // Who gets redrawn this picture: people close by every time, the rest take turns, less often the further off.
        static readonly Vector3 eye = new Vector3(), ahead = new Vector3(0, 0, -1);
        static int drawn;
        /// How many of those further off, and how long one may wait before they are drawn whatever the number (s). Fewer and longer in a crowd.
        public static int PerPicture = 7;
        /// Larger pupils further away, or a frightened crowd is all white eyes. Only with crowds (Core/Glances.cs).
        public static bool Afar;
        public static double Patience = 0.25;
        /// More faces close by than may be drawn in one picture: then only those right before the lens are new in every one. Only with a crowd about (`Afar`).
        static bool crowded;
        /// For checks: how many faces have been drawn so far.
        public static int FacesDrawn { get; private set; }
        /// Once per picture, before anybody is posed: where the camera is and which way it looks.
        public static void LookFrom(Vector3 from, Vector3 towards, int seed = 0, double t = 0)
        {
            Motion?.Begin(seed, (int)Math.Floor(t * 30 + 1e-6));
            eye.Copy(from);
            ahead.Copy(towards);
            crowded = Afar && drawn > PerPicture;
            drawn = 0;
            BodyLight.Set();
        }
        static readonly Vector3 lens = new Vector3(), lensAhead = new Vector3();
        public static void LookFrom(Object3D camera, int seed = 0, double t = 0)
        {
            camera.GetWorldPosition(lens);
            var e = camera.matrixWorld.elements;
            LookFrom(lens, lensAhead.Set(e[8], e[9], e[10]).Normalize().Negate(), seed, t);
        }
        /// Close enough to the camera for real fingers instead of mittens.
        public static bool ViewerNear(Vector3 p) => eye.DistanceToSquared(p) < 9 * 9;
        /// Seconds between drawings for somebody this far away, in front of the camera or not.
        public static double DrawEvery(double distance, bool inFront)
        {
            if (!inFront && distance > 2) return 0.5;
            return distance < (crowded ? 1.8 : 5) ? 0 : distance < 10 ? 1.0 / 30 : distance < 20 ? 1.0 / 12 : distance < 40 ? 0.25 : 1;
        }

        /// The widest hole one handgun round leaves, going in or coming out, in the head's own units.
        const double OneRound = 0.0205;
        /// The eyes above the neck joint, in metres.
        const double Eyes = 0.29;
        static readonly Vector3 _p = new Vector3(), _scale = new Vector3(), _down = new Vector3(), _way = new Vector3(), _far = new Vector3(), _at = new Vector3(), _size = new Vector3();
        static readonly Quaternion _q = new Quaternion(), _turn = new Quaternion();
        static readonly List<FaceHurt> front = new List<FaceHurt>();
        static readonly List<Bleed> runs = new List<Bleed>();
        static readonly FaceCue settle = new FaceCue();

        readonly double seed;
        readonly int quirk;
        readonly Object3D neck, root;
        readonly Func<Mesh> head;
        readonly Mesh mesh;
        readonly Func<ITorn> torn;
        readonly FaceBend bend = new FaceBend();
        FaceStyle style = new FaceStyle();
        FaceActor actor;
        Picture pic;
        double last = double.NaN, due;
        string mood = "";
        List<FaceHurt> holes = new List<FaceHurt>();
        double hurtL, hurtR;
        /// When blood first got into the mouth.
        double mouthAt = double.PositiveInfinity;
        readonly Slosh slosh = new Slosh();
        /// The head's matrix is the last picture's, so it goes with the last picture's time step.
        double dt0;
        int settling;
        /// The body has gone for good: healing it must not dress it again.
        internal bool gone;
        readonly FaceRequest request = new FaceRequest();
        FaceCue Cue => request.input;
        // What this picture was asked for, for as long as it takes to show it.
        double now;
        bool jump, turns;
        readonly Quaternion inverse = new Quaternion();

        /// The controls as last drawn (null: not yet).
        public FaceFrame frame { get; private set; }
        /// How far the head is out of shape now.
        public readonly HeadBend shown = new HeadBend();
        /// The holes in the head.
        public IReadOnlyList<FaceHurt> hurts => holes;

        /// `head`: the head's mesh as it is now. `mesh`: what the picture is wrapped on (`FaceKit.meshes[0]`). `torn`: what wounds have taken out of
        /// the picture (`FaceKit.torn`).
        public FaceRig(double seed, int quirk, Object3D neck, Object3D root, Func<Mesh> head, Mesh mesh, Func<ITorn> torn = null)
        {
            (this.seed, this.quirk, this.neck, this.root, this.head, this.mesh, this.torn) = (seed, quirk, neck, root, head, mesh, torn);
            actor = new FaceActor(seed);
            request.root = root;
            request.rig = this;
        }
        public FaceRig(double seed, int quirk, Bones bones, Func<Mesh> head, Mesh mesh, Func<ITorn> torn = null) : this(seed, quirk, bones.neck, bones.root, head, mesh, torn) { }

        public void DressAs(int skin, bool fem, bool old)
        {
            var was = style.old;
            style = new FaceStyle
            {
                fem = fem, old = old,
                dark = new Color(skin).GetHSL().l < 0.3,
                tooth = !old && (quirk & 7) == 0,
                brow = old ? "#6d5f57" : null,
                browW = old ? 0.0105 : fem ? 0.011 : (double?)null,
            };
            if (was != old) actor = new FaceActor(seed, FaceActing.Resting(quirk, old));
            due = 0;
        }

        /// The picture's material is swapped for its bent copy as soon as it is worn.
        bool Dressed => pic != null && mesh.material?.map == pic.tex;

        /// How far off they are (m).
        double away;
        void Paint(double t, FaceFrame a)
        {
            pic ??= NewPicture();
            if (mesh.material != pic.mat && !Dressed) mesh.material = pic.mat;
            front.Clear();
            foreach (var h in holes) if (h.z > 0.035 && Abs(h.x) < 0.1 && h.y > 0.03 && h.y < 0.29) front.Add(h);
            runs.Clear();
            if (front.Count > 0)
            {
                Turn(head());
                _down.Set(0, -1, 0).ApplyQuaternion(_turn);
                var l = Hypot(_down.x, _down.y);
                // On their back the blood has nowhere to run on the face: it only wells up round the hole.
                foreach (var h in front)
                    runs.Add(new Bleed { x = h.x, y = h.y, age = Max(0, t - h.t), dx = l > 0.01 ? _down.x / l : 0, dy = l > 0.01 ? _down.y / l : -1, k = h.k * Min(1, 0.25 + l), r = h.r });
            }
            var big = false;
            foreach (var h in front) big |= h.r > OneRound && Hypot(h.x, h.y - FaceBend.MouthY) < h.r + 0.05;
            using (PaidLeave.Core.Timed.Of("faces")) FaceDraw.DrawFace(pic.g, a, style, Rubber, runs, Max(0, Min(1, (t - mouthAt) / 2.5)), torn?.Invoke(), big, Afar ? Max(0, Min(1, (away - 1.2) / 3)) : 0);
            pic.tex.needsUpdate = true;
            drawn++;
            FacesDrawn++;
        }
        /// `_turn`: from the world to how this is turned.
        static void Turn(Object3D o)
        {
            o.UpdateWorldMatrix(true, false);
            o.matrixWorld.Decompose(_at, _turn, _size);
            _turn.Invert();
        }

        /// Everything on the head right now bends with it (built with the body, before a call starts).
        public void Dress(bool refit = false)
        {
            if (!gone) bend.Dress(neck, head(), refit);
        }

        public void Step(double t, RigInput i)
        {
            gone = false;
            var dt = t - last;
            // A jump (a new call, the replay wound back): settle straight into the new face.
            jump = !(dt >= 0 && dt < 0.5);
            now = last = t;
            if (jump) for (var k = holes.Count - 1; k >= 0; k--) if (!(holes[k].t <= t)) holes.RemoveAt(k);
            var face = i.face ?? "calm";
            var p = face == "pain" || face == "out" ? null : i.performance;
            // Where the head is and which way it faces, as last drawn.
            var world = neck.matrixWorld;
            world.Decompose(_p, _q, _scale);
            _q.Invert();
            double look = i.eyes == 1 || i.eyes == -1 ? i.eyes : 0, lookY = 0;
            if (i.gaze is { } g)
            {
                // Watching the officer means the lens on their chest; anybody else, their face.
                var you = Hypot(g.x - eye.x, g.z - eye.z) < 0.7;
                _way.Set(you ? eye.x : g.x, you ? eye.y : g.y ?? _p.y + Eyes, you ? eye.z : g.z);
                _way.Sub(_p).y -= Eyes;
                _way.ApplyQuaternion(_q);
                var side = Atan2(_way.x, _way.z);
                var flat = Hypot(_way.x, _way.z);
                var seen = Abs(side) < 1.9 && flat > 0.15 && _way.Length() < 12;
                look = seen ? Max(-1, Min(1, side / 0.6)) : 0;
                lookY = seen ? Max(-1, Min(1, Atan2(_way.y, flat) / 0.55)) : 0;
            }
            var cue = Cue;
            cue.mood = p != null ? p.name : face;
            cue.under = face;
            cue.level = p?.full ?? 1;
            (cue.look, cue.lookY) = (look, lookY);
            cue.lips = i.speaking?.track;
            cue.at = i.speaking?.at ?? 0;
            cue.rough = i.speaking != null ? i.speaking.rough : i.opening;
            (cue.shock, cue.blind, cue.hurtL, cue.hurtR) = (i.shock, i.blind, hurtL, hurtR);
            turns = i.neck && face != "out";
            if (Motion != null)
            {
                inverse.Copy(_q);
                request.rest = FaceActing.Resting(quirk, style.old == true);
                request.position.Set(0, 0.5, 0).ApplyMatrix4(world);
                Motion.Add(request);
                return;
            }
            if (jump) settling = 2;
            if (settling > 0)
            {
                settling--;
                slosh.Reset();
            }
            _way.Set(0, 0.5, 0).ApplyMatrix4(world);
            // Steps come in time with the wobble's own swing: on somebody's feet most of the bounce is left out, or a walk pumps the head up and down
            // like a balloon. A fall keeps all of it.
            var tall = _p.y - root.position.y;
            slosh.Step(dt0, _way.x, _way.y, _way.z, 1 - 0.8 * Max(0, Min(1, (tall - 0.6) / 0.2)));
            dt0 = jump ? 0 : dt;
            _way.Copy(slosh.off).ApplyQuaternion(_q).MultiplyScalar(2.2 * Rubber);
            actor.Coarse = Afar && away > 8;
            if (jump)
            {
                actor.Forget();
                settle.Copy(cue);
                settle.lips = null;
                settle.rough = 0;
                for (var k = 0; k < 14; k++) actor.Update(0.1, settle);
            }
            Show(actor.Update(jump ? 0 : dt, cue), _way);
        }
        internal void ShowLater()
        {
            Show(request.frame, request.offset.ApplyQuaternion(inverse).MultiplyScalar(2.2 * Rubber));
        }
        void Show(FaceFrame a, Vector3 drag)
        {
            frame = a;
            var t = now;
            if (turns)
            {
                const double big = 0.85 + 0.45 * Rubber;
                neck.rotation.x += (a.pitch + a.lean * 0.5) * big;
                neck.rotation.y += a.yaw * big;
                neck.rotation.z += a.roll * big;
            }
            var L = a.lip;
            var jaw = Min(1.35, L.jaw * 0.95 + L.open * 0.12 + a.open * (1 - 0.4 * a.talk) + 0.08 * a.shake);
            shown.jaw = (0.018 + 0.042 * Rubber) * Max(0, jaw) * (1 + 0.25 * a.shake * Rubber);
            shown.st = Max(0.8, Min(1.25, 1 + (a.st - 1) * (0.4 + 1.3 * Rubber) + 0.9 * drag.y)) + 0.05 * Rubber * (L.jaw - 0.25 * L.shut);
            shown.sq = a.sq * 0.9 + 0.8 * Max(0, a.smile) * (1 - 0.3 * a.talk) + 0.2 * L.wide;
            shown.brow = Max(0, -(a.bl + a.br) / 2);
            shown.wob = a.shake * 0.006 * Rubber;
            shown.t = a.t;
            // A cheek with a hole by it cannot hold much air.
            shown.puffL = Min(1 - 0.4 * hurtL, a.puffL + 0.22 * L.round + 0.3 * L.shut * Rubber);
            shown.puffR = Min(1 - 0.4 * hurtR, a.puffR + 0.22 * L.round + 0.3 * L.shut * Rubber);
            shown.pucker = Min(1, L.round + a.pucker * 0.8);
            shown.lean = drag.z;
            shown.sway = drag.x;
            shown.flap = 0.28 * drag.y;
            if (jump || Cue.mood != mood) due = 0;
            mood = Cue.mood;
            _far.Copy(root.position).y += 1.3;
            _far.Sub(eye);
            var far = away = _far.Length();
            var every = DrawEvery(far, _far.Dot(ahead) > -0.5);
            var late = t - due;
            // Somebody who has waited long enough goes first, however many have been drawn already.
            if (pic == null || due == 0 || (late >= 0 && (far < (crowded ? 1.8 : 5) || drawn < PerPicture || late > Patience)))
            {
                Paint(t, a);
                due = t + every;
            }
            bend.Dress(neck, head());
            bend.Set(shown);
        }

        /// A round, a fist or a fall: `k` 1 is a pistol round.
        public void Flinch(double k, double dx = 0, double dz = 0)
        {
            var l = Hypot(dx, dz);
            k = Min(1.3, k);
            Turn(neck);
            _way.Set(l != 0 ? dx / l : 0, 0, l != 0 ? dz / l : 0);
            if (Motion != null)
            {
                request.kick.Set(-1.5 * k * _way.x, -0.9 * k, -1.5 * k * _way.z);
                return;
            }
            slosh.Knock(-1.5 * k * _way.x, -0.9 * k, -1.5 * k * _way.z);
            _way.ApplyQuaternion(_turn);
            if (l != 0) actor.Flinch(k, _way.x, _way.z);
            else actor.Flinch(k);
        }
        /// Something was torn out of the head at this spot (the head mesh's own units).
        public void Wound(double x, double y, double z, double t, double r)
        {
            foreach (var h in holes)
                if (Hypot(h.x - x, h.y - y, h.z - z) < 0.045)
                {
                    // Shot again in the same place, or one of the bites round the same hole.
                    h.r = Max(h.r, Min(0.06, r + Hypot(h.x - x, h.y - y) * 0.7));
                    return;
                }
            // A handgun's hole is small, but a face still bleeds and swells from one.
            var k = Min(1, Max(0.65, r / 0.03));
            if (holes.Count < 6) holes.Add(new FaceHurt { x = x, y = y, z = z, t = t, k = k, r = r });
            if (z > -0.02 && y > 0)
            {
                if (x > -0.02) hurtL = Min(1, hurtL + 0.75 * k);
                if (x < 0.02) hurtR = Min(1, hurtR + 0.75 * k);
            }
            due = 0;
        }
        /// Hit somewhere that brings blood up into the mouth.
        public void Cough(double t) => mouthAt = Min(mouthAt, t + 0.4);
        public void Heal()
        {
            request.kick.SetScalar(0);
            holes.Clear();
            hurtL = hurtR = 0;
            mouthAt = double.PositiveInfinity;
            due = 0;
            if (!gone) bend.Dress(neck, head(), true);
        }
        /// Where a spot on the resting head (the head mesh's own units) is now.
        public Vector3 Bent(Vector3 p) => FaceBend.BendPoint(shown, p);
        /// The body is going: everything it borrowed goes back for the next one.
        public void Release()
        {
            gone = true;
            bend.Undress();
            if (pic == null) return;
            spare.Add(pic);
            pic = null;
        }
    }
}
