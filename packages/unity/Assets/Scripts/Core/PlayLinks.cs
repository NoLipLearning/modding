using System;
using System.Collections;
using System.Collections.Generic;
using System.Runtime.CompilerServices;
using PaidLeave.Items;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Views;
using R = PaidLeave.Replay;

namespace PaidLeave.Core
{
    using Hit = PaidLeave.Sim.Hit;
    using IPerson = PaidLeave.People.IPerson;
    using Scene = PaidLeave.Three.Scene;
    using Vector3 = PaidLeave.Three.Vector3;
    using V3 = PaidLeave.Replay.V3;

    /// The real picture, hands, wires, spray and blood, under the names a live call knows them by (PlayParts.cs).
    public static class PlayLinks
    {
        /// Fills in what is drawn; the rest of `deps` is the caller's. Whatever is null stays out.
        public static PlayDeps Connect(PlayDeps deps, IViews views, ChestRig chest = null, IGore gore = null, R.ITaserWires wires = null, R.ISprayMist mist = null, IPlayRenderer renderer = null)
        {
            deps.views = new ViewsLink(views);
            deps.chest = chest == null ? null : new ChestLink(chest);
            deps.gore = gore == null ? null : new GoreLink(gore);
            deps.wires = wires == null ? null : new WiresLink(wires);
            deps.mist = mist == null ? null : new MistLink(mist);
            deps.renderer = renderer == null ? null : new ScreenLink(renderer, views);
            deps.holds = new HoldsLink();
            return deps;
        }
        internal static V3 V(Vector3 v) => new V3(v.x, v.y, v.z);
    }

    /// One body.
    public sealed class PersonLink : IPlayPerson
    {
        static readonly ConditionalWeakTable<IPerson, PersonLink> all = new ConditionalWeakTable<IPerson, PersonLink>();
        public readonly IPerson Who;
        PersonLink(IPerson who) => Who = who;
        /// The same one every time for the same body.
        public static PersonLink Of(IPerson who) => who == null ? null : all.GetValue(who, p => new PersonLink(p));
        public static IPerson Of(IPlayPerson who) => ((PersonLink)who)?.Who;

        public Object3D Root => Who.Bones.root;
        public Object3D Head => Who.Bones.neck;
        public Vector3 Tip() => Who.Dressed.tools.Tip();
        public ILook Look()
        {
            var l = Who.Look;
            return new Sim.Look
            {
                skin = l.skin, top = l.top, bottom = l.bottom, hair = l.hair, outfit = l.outfitName, build = l.build, hat = l.hat, hairdo = l.hairdo,
                glasses = l.glasses, old = l.old, barefoot = l.barefoot, sex = l.woman ? "f" : "m",
            };
        }
    }

    /// Everybody and everything in the picture.
    public sealed class ViewsLink : IPlayViews, IPlaySceneProps, IPlayLevel, IPlayStrips, IPlayFlashes
    {
        readonly IViews views;
        readonly List<SwarmTarget> targets = new List<SwarmTarget>();
        public ViewsLink(IViews views)
        {
            this.views = views;
            Civilians = new Row(() => views.civilians);
            Extras = new Row(() => views.extras);
            Teammates = new Row(() => views.teammates);
        }

        /// A list of the picture's, as it is now.
        sealed class Row : IReadOnlyList<IPlayPerson>
        {
            readonly Func<IReadOnlyList<IPerson>> of;
            public Row(Func<IReadOnlyList<IPerson>> of) => this.of = of;
            public int Count => of().Count;
            public IPlayPerson this[int i] => PersonLink.Of(of()[i]);
            public IEnumerator<IPlayPerson> GetEnumerator() { foreach (var p in of()) yield return PersonLink.Of(p); }
            IEnumerator IEnumerable.GetEnumerator() => GetEnumerator();
        }

        public Scene Scene => views.scene;
        internal Group PatrolAt(double x, double z) => (views as Views)?.PatrolAt(x, z);
        public PerspectiveCamera Camera => views.camera;
        public IPlayPerson Driver => PersonLink.Of(views.driver);
        public IPlayPerson Officer => PersonLink.Of(views.officer);
        public IReadOnlyList<IPlayPerson> Civilians { get; }
        public IReadOnlyList<IPlayPerson> Extras { get; }
        public IReadOnlyList<IPlayPerson> Teammates { get; }
        public IEnumerable<IPlayPerson> People() { foreach (var p in views.People()) yield return PersonLink.Of(p); }

        public void SetLevel(Level level) => views.SetLevel(level);
        public void SetSpeechScene(string id, double seed) => views.SetSpeechScene(id, seed);
        public void SetDriverLook(ILook look) => views.SetDriverLook(look);
        public void SetCivilians(List<CivilianDef> defs, List<ILook> looks) => views.SetCivilians(defs, looks);
        public void SetExtras(List<ILook> looks) => views.SetExtras(looks);
        public void SetTeammates(IReadOnlyList<string> names, int me, IReadOnlyList<ILook> looks) => views.SetTeammates(names, me, looks);
        public void SetBig(bool on) => views.SetBig(on);
        public bool Soon { set => views.Soon = value; }
        public bool MakeNext(TypesFrame f, OfficerFrame eye) => views.MakeNext(f, eye);
        public bool PrewarmBody(IReadOnlyList<ILook> looks) => views.PrewarmBody(looks);
        public bool PrewarmShapes(IReadOnlyList<ILook> looks) => views.PrewarmShapes(looks);
        public bool PrewarmBig(IReadOnlyList<ILook> looks) => views.PrewarmBig(looks);
        public void DropPrewarmed() => views.DropPrewarmed();
        public void ReadyForAnything() => views.ReadyForAnything();

        public void Wearer(int? oi) => views.Wearer(oi);
        public void ApplyFrame(TypesFrame f) => views.ApplyFrame(f);
        public void ApplyTeammates(TypesFrame f) => views.ApplyTeammates(f);
        public void ApplyFpv(TypesFrame f, int flown) => views.ApplyFpv(f, flown);
        public void ApplySwarm(TypesFrame f, List<IncidentSwarmTargets> after)
        {
            targets.Clear();
            foreach (var t in after) targets.Add(new SwarmTarget { at = t.at, kind = t.kind });
            views.ApplySwarm(f, targets);
        }
        public void DrawOfficer(IPlayPerson h, int i, OfficerFrame o, TypesFrame f, bool recorded) => views.DrawOfficer(PersonLink.Of(h), i, o, f, recorded);
        public Vector3 DogCrown(Vector3 to) => views.DogCrown(to) ? to : null;

        public void OfficerAct(SimEvent e) => views.OfficerAct(e);
        public void Jolt(SimEvent e) => views.Jolt(e);
        public void AnimalHit(SimEvent e) => views.AnimalHit(e);
        public IPlayPerson BodyHit(Hit hit) => PersonLink.Of(views.BodyHit(hit));

        // The small ones are all this same one; the level's root is asked for anew, because the level may be another by now.
        public IPlaySceneProps SceneProps => this;
        public IPlayLevel Level => this;
        public IPlayStrips Strips => this;
        public IPlayFlashes Flashes => this;
        Object3D IPlayLevel.Root => views.level.root;
        void IPlayLevel.Strobe(double t) => views.level.Update(t);
        void IPlayLevel.ShiftAt(double? k) => views.level.ShiftAt(k);
        void IPlaySceneProps.Apply(IIncident incident, List<SimEvent> events, double t) => views.SceneProps(incident, events, t);
        void IPlayStrips.SetGhost(LayPreviewResult at) => views.StripGhost(at);
        void IPlayFlashes.Flash(Vector3 at, int which, SimEvent shot) => views.Flash(at, which, shot);
        void IPlayFlashes.Update(double dt) => views.FlashUpdate(dt);
    }

    /// The screen, told when everybody stands where he is going to be.
    public sealed class ScreenLink : IPlayRenderer
    {
        readonly IPlayRenderer screen;
        readonly IViews views;
        public ScreenLink(IPlayRenderer screen, IViews views) => (this.screen, this.views) = (screen, views);
        public void Prewarm(Scene scene, PerspectiveCamera camera) => screen.Prewarm(scene, camera);
        public void Compile(Scene scene, PerspectiveCamera camera) => screen.Compile(scene, camera);
        public void WarmShadows() => screen.WarmShadows();
        public void Render(Scene scene, PerspectiveCamera camera, R.PostParams post, double dt)
        {
            using (Timed.Of("scene: before drawing")) views.BeforeDraw(camera);
            using (Timed.Of("scene: to the graphics card")) screen.Render(scene, camera, post, dt);
        }
    }

    /// The officer's own hands and tools.
    public sealed class ChestLink : IPlayChest
    {
        readonly ChestRig rig;
        readonly List<PaidLeave.People.HandPose> hands = new List<PaidLeave.People.HandPose>();
        readonly List<double> pull = new List<double>();
        public ChestLink(ChestRig rig) => this.rig = rig;

        public void Set(int weapon, double aim, double recoil, double bobX, double bobY, bool flashlight, double reload, double? dt) =>
            rig.Set(weapon, aim, recoil, bobX, bobY, flashlight, reload, dt);
        public void Set(int weapon, double aim, double recoil, double bobX, double bobY, bool flashlight, double reload, double dt, double tick) =>
            rig.Set(weapon, aim, recoil, bobX, bobY, flashlight, reload, dt, tick);
        public void Moving(double yaw, double pitch, double speed, double wall, double fx) => rig.Moving(yaw, pitch, speed, wall, fx);
        public void Moving(double yaw, double pitch, double speed, double wall, double beam, double fx) => rig.Moving(yaw, pitch, speed, wall, fx, beam);
        public void PistolState(bool empty) => rig.PistolState(empty);
        public void Shot(double groundY) => rig.Shot(groundY);
        public void Settle() => rig.Settle();
        public void DryFire() => rig.DryFire();
        public void TaserState(bool armed, bool linked, double left) => rig.TaserState(armed, linked, left);
        public void TaserFired() => rig.TaserFired();
        public void SprayState(int charges) => rig.SprayState(charges);
        public void SprayPressed() => rig.SprayPressed();
        public void LongGunLook(string id) => rig.LongGunLook(id);
        public V3 MuzzleWorld() => PlayLinks.V(rig.MuzzleWorld());
        public double SprayGuard => rig.SprayGuard;
        public bool TaserArc => rig.TaserArc;
        public int PistolLanded => rig.PistolLanded;

        public void Wearing(List<string> worn) => rig.Wearing(worn);
        public void Rattle(double amount) => rig.Rattle(amount);
        public void SetHandLook(HandLook look) => rig.SetHandLook(look);
        public void CamOff(double lower, double reach, double press) => rig.CamOff(lower, reach, press);
        public void NoHands() => rig.NoHands();
        public void Punch(double u, string hand, string blow = null) => rig.Punch(u, hand, blow);
        public void Shove(double u) => rig.Shove(u);
        public void Gesture(List<HandPose> poses)
        {
            hands.Clear();
            foreach (var p in poses) hands.Add(new PaidLeave.People.HandPose { side = p.side, x = p.x, y = p.y, z = p.z, q = p.q, fingers = p.fingers, holds = p.holds });
            rig.Gesture(hands);
        }
        public void Hose(HoseHold hose, double t) => rig.Hose(hose != null, hose?.load ?? 0, hose?.on == true, t);
        public void Extinguisher(bool? on, double t) => rig.Extinguisher(on != null, on == true, t);
        public void Tug((double bar, double jolt, double side)? t) => rig.Tug(t is { } g ? new GunTug { bar = g.bar, jolt = g.jolt, side = g.side } : (GunTug?)null);
        public Matrix4 Pulled(IReadOnlyList<float> o)
        {
            pull.Clear();
            foreach (var n in o) pull.Add(n);
            return rig.Pulled(pull);
        }
    }

    /// Hands that have hold of somebody (People/Poses/Holds.cs). With nothing hung there, as if it weren't there.
    public sealed class HoldsLink : IPlayHolds
    {
        /// Hangs them there: cuffing, the fight over the gun, pulling somebody out of a brawl. Once, before the first call.
        public static void Install(Func<World> world, bool haul = true)
        {
            new PaidLeave.People.Cuffing(world).Install();
            new PaidLeave.People.Pull(world).Install();
            if (haul) new PaidLeave.People.Hauling(world).Install();
            if (haul) new PaidLeave.People.Clinch(world).Install();
        }

        static List<HandPose> Poses(IReadOnlyList<PaidLeave.People.HandPose> all)
        {
            if (all == null) return null;
            var to = new List<HandPose>(all.Count);
            foreach (var p in all) to.Add(new HandPose { side = p.side, x = p.x, y = p.y, z = p.z, q = p.q, fingers = p.fingers, holds = p.holds });
            return to;
        }
        public void Lens(int oi, PerspectiveCamera cam, TypesFrame f) => PaidLeave.People.Holds.lens?.Invoke(oi, cam, f);
        public List<HandPose> Hands(int oi, PerspectiveCamera cam) => Poses(PaidLeave.People.Holds.hands?.Invoke(oi, cam));
        public List<HandPose> Haul(int oi, PerspectiveCamera cam) => Poses(PaidLeave.People.Holds.haul?.Invoke(oi, cam));
        public float[] Pull(int oi, TypesFrame f) => PaidLeave.People.Holds.pull?.Invoke(oi, f);
        public void Grabbed(Matrix4 at) => PaidLeave.People.Holds.grabbed?.Invoke(at);
        public bool HasHands => PaidLeave.People.Holds.hands != null;
        public bool HasHaul => PaidLeave.People.Holds.haul != null;
    }

    /// Blood, wounds and chips.
    public sealed class GoreLink : IPlayGore
    {
        readonly IGore gore;
        public GoreLink(IGore gore) => this.gore = gore;
        public void Reset() => gore.Reset();
        public void Mend(IPlayPerson h) => gore.Mend(PersonLink.Of(h));
        public void ApplyEvent(SimEvent e, IPlayPerson body) => gore.ApplyEvent(e, PersonLink.Of(body));
        public void Update(double dt) => gore.Update(dt);
        public bool Aiding() => gore.Aiding();
        public float[] Lens => gore.Lens;
    }

    /// The taser's wires.
    public sealed class WiresLink : IPlayWires
    {
        readonly R.ITaserWires wires;
        internal TaserWires Renderer => wires as TaserWires;
        readonly Func<int, R.WireEnds> ends;
        Func<int, PlayWireEnds> asked;
        public WiresLink(R.ITaserWires wires)
        {
            this.wires = wires;
            ends = oi =>
            {
                var e = asked(oi);
                return new R.WireEnds
                {
                    muzzle = e.muzzle == null ? (V3?)null : PlayLinks.V(e.muzzle), target = e.target == null ? (V3?)null : PlayLinks.V(e.target), live = e.live, ground = e.ground,
                };
            };
        }
        public void Fired(int oi, Vector3 from, Vector3 to, bool hit, bool air, double ground) => wires.Fired(oi, PlayLinks.V(from), PlayLinks.V(to), hit, air, ground);
        public void Update(double dt, Func<int, PlayWireEnds> now, double time)
        {
            asked = now;
            wires.Update(dt, ends);
        }
        public bool Attached(int oi) => wires.Attached(oi);
        public int Lying => wires.Lying;
        public void Clear() => wires.Clear();
    }

    /// Clouds of pepper spray and powder.
    public sealed class MistLink : IPlayMist
    {
        readonly R.ISprayMist mist;
        public MistLink(R.ISprayMist mist) => this.mist = mist;
        public void Fired(Vector3 nozzle, Vector3 eye, Vector3 dir, double range, double cone, int? powder = null, double? thick = null) =>
            mist.Fired(PlayLinks.V(nozzle), PlayLinks.V(eye), PlayLinks.V(dir), range, cone, powder, thick);
        public void Squirt(R.Stream s, double range = 0, double cone = 0) => mist.Squirt(s, range, cone);
        public void Update(double dt, Vector3 eye) => mist.Update(dt, PlayLinks.V(eye));
        public void Clear() => mist.Clear();
    }
}
