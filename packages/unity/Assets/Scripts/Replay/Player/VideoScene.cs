using System;
using System.Collections.Generic;
using PaidLeave.Core;
using PaidLeave.Three;
using PaidLeave.Views;

namespace PaidLeave.Replay
{
    using Group = PaidLeave.Three.Group;
    using IPerson = PaidLeave.People.IPerson;
    using Joint = PaidLeave.People.Joint;
    using Mesh = PaidLeave.Three.Mesh;
    using Object3D = PaidLeave.Three.Object3D;
    using Overlay = PaidLeave.Replay.Overlay;
    using Vector2 = PaidLeave.Three.Vector2;
    using Vector3 = PaidLeave.Three.Vector3;
    using VoiceTone = PaidLeave.GameSound.VoiceTone;

    /// Puts the street on the screen as the camera of `views` sees it, through the bodycam's glass (`renderer.render` of the old game).
    public interface IVideoScreen
    {
        /// A film is being made: no picture may be half painted.
        bool Filming { set; }
        void Draw(IViews views, PostParams post, double dt);
        /// Makes a face unreadable in the picture just drawn; null: nobody's, as in every new picture.
        void Blur(OverlayState.FaceSquares face);
    }

    /// The people, the street and the tools of the incident video: what `VideoPlayer` decides, done to the very `IViews` the live game
    /// plays on (the picture half of client/src/video/player.ts).
    public sealed class VideoScene : IVideoScene, IVideoPicture, IReplayPeople
    {
        readonly IViews views;
        readonly IGore gore;
        readonly IChest chest;
        readonly CallBook book;
        readonly VoiceTone voices;
        readonly IVideoScreen screen;
        readonly VideoPage page;
        readonly ToRules rules = new ToRules();

        Sim.IIncident incident;
        readonly List<SwarmTarget> targets = new List<SwarmTarget>();

        /// `voices`: told who is a man and who a woman; null without sound. `wires` and `mist`: there are taser wires and clouds of spray, so
        /// `gore` need not draw its own.
        public VideoScene(IViews views, IGore gore, IChest chest, CallBook book, VoiceTone voices, IVideoScreen screen, VideoPage page, bool wires = true, bool mist = true)
        {
            (this.views, this.gore, this.chest, this.book, this.voices, this.screen, this.page) = (views, gore, chest, book, voices, screen, page);
            (HasWires, HasMist) = (wires, mist);
        }

        /// The player's own camera (`VideoPlayer.Cam3D`). It moves in the middle of a picture, and the hands hang on it.
        Lens lens;
        public void Follow(Lens cam) => lens = cam;
        void Look()
        {
            if (lens == null) return;
            var c = views.camera;
            c.position.Set(lens.pos.x, lens.pos.y, lens.pos.z);
            c.quaternion.Set(lens.turn.x, lens.turn.y, lens.turn.z, lens.turn.w);
            (c.fov, c.aspect, c.near, c.far) = (lens.fov, lens.aspect, lens.near, lens.far);
            c.UpdateMatrixWorld();
        }

        static V3 V(Vector3 v) => new V3(v.x, v.y, v.z);
        static Vector3 V(V3 v) => new Vector3(v.x, v.y, v.z);

        // ---- The call ----

        public void Cast(Recording r, VideoCall call)
        {
            street?.ShowAll();
            street = null;
            incident = Sim.Mobs.Filmed(book.IncidentOf(r.incidentId), (r.civilians ?? new List<Recording.Person>()).ConvertAll(c => (c.id, c.name)));
            targets.Clear();
            if (incident.swarm?.targets is { } all) foreach (var x in all) targets.Add(new SwarmTarget { at = x.at, kind = x.kind });
            shown = (Sim.Level)call.level;
            views.SetLevel(shown);
            views.SetSpeechScene(r.incidentId, r.seed);
            var looks = Sim.Looks.CallLooks(incident, r.seed);
            voices?.Tell(incident.id, looks.driver.sex, looks.extras.ConvertAll(l => l.sex), Sexes(looks));
            var line = Sim.Looks.InPictureOrder(incident.civilians, looks.civilians, There(r));
            views.SetCivilians(line.defs, line.looks);
            var extras = new List<Sim.ILook>();
            if (r.extras != null)
                for (var i = 0; i < r.extras.Count; i++)
                    extras.Add(r.extras[i].Other("look") is Newtonsoft.Json.Linq.JObject l ? Sim.Json.To<Sim.Look>(ToRules.Raw(l)) : i < looks.extras.Count ? looks.extras[i] : null);
            views.SetExtras(extras);
            views.SetDriverLook(looks.driver);
        }
        List<(string, string)> Sexes(Sim.CallLooksResult looks)
        {
            var all = new List<(string, string)>();
            if (incident.civilians != null) for (var i = 0; i < incident.civilians.Count; i++) all.Add((incident.civilians[i].id, looks.civilians[i].sex));
            return all;
        }
        static List<Sim.ISceneCastIncCivilians> There(Recording r) =>
            r.civilians?.ConvertAll(c => (Sim.ISceneCastIncCivilians)new Sim.CivilianDef { id = c.id });

        public void SetTeammates(IReadOnlyList<string> officers, int me) => views.SetTeammates(officers, me);

        // ---- Events ----

        IPerson Suspect(int si) => si > 0 && si <= views.extras.Count ? views.extras[si - 1] : views.driver;
        /// The body an event's wounds go on: a suspect's, unless a round hit somebody else. Nobody at all when that person has no body
        /// here, never the suspect in their place.
        IPerson Wounded(Sim.SimEvent e) => e.type == "shot" && e.hit is Sim.Hit { kind: "civilian" } hit ? views.BodyHit(hit) : Suspect((int)(e.si ?? 0));
        public void Wound(Ev e, bool live)
        {
            var x = rules.Event(e);
            if (Wounded(x) is { } h) gore.ApplyEvent(x, h, live);
        }
        public void ResetGore() => gore.Reset();
        public void UpdateGore(double dt) => gore.Update(dt);
        public void SkipGore(double dt) => gore.Skip(dt);
        public float[] LensDrops => gore.Lens;
        public void Jolt(Ev e) => views.Jolt(rules.Event(e));
        public void AnimalHit(Ev e) => views.AnimalHit(rules.Event(e));
        public void OfficerAct(Ev e) => views.OfficerAct(rules.Event(e));
        public bool HasWires { get; }
        public bool HasMist { get; }

        IPerson Mate(int oi) => oi >= 0 && oi < views.teammates.Count ? views.teammates[oi] : null;
        static V3 Tip(IPerson h) => V(h.Dressed.tools.Tip());
        public bool HasOfficer(int oi) => Mate(oi) != null;
        public V3 OfficerGunTip(int oi) => Tip(Mate(oi));
        public V3 SuspectGunTip(int si) => Tip(Suspect(si));
        public V3 ChestMuzzle()
        {
            Look();
            return chest.MuzzleWorld();
        }
        public void Flash(V3 at, double soft, Ev e) => views.Flash(V(at), (int)soft, rules.Event(e));
        public void Flashes(double dt) => views.FlashUpdate(dt);

        V3? IReplayPeople.TeammateTip(int oi) => Mate(oi) is { } h ? Tip(h) : (V3?)null;
        V3? IReplayPeople.OfficerTip() => Tip(views.officer);
        V3? IReplayPeople.Spine(int si) => V(Suspect(si).Bones.spine.GetWorldPosition(new Vector3()));
        V3 IReplayPeople.Camera { get { Look(); return CameraPos; } }

        // ---- The street ----

        public V3 CameraPos => lens?.pos ?? V(views.camera.position);
        ThingThree street;
        public SceneThing Street
        {
            get
            {
                if (street?.at == views.level.root) return street;
                street?.ShowAll();
                return street = new ThingThree(views.level.root);
            }
        }
        public double GroundY(double x, double z) => Town.Terrain.GroundY(x, z);

        sealed class LensRoom : ILensRoom
        {
            public readonly Sim.Level level;
            public LensRoom(Sim.Level level)
            {
                this.level = level;
                var all = Sim.SharedInterior.LevelGeometry(level);
                var rows = new List<float>();
                void Add(Sim.Vec3 p, Sim.Vec3 h) => rows.AddRange(new[] { (float)p.x, (float)p.y, (float)p.z, (float)h.x, (float)h.y, (float)h.z });
                foreach (var b in all.colliders) Add(b.center, b.half);
                foreach (var b in all.glass) Add(b.center, b.half);
                Walls = rows.ToArray();
            }
            public float[] Walls { get; }
            public double HeightAt(double x, double z) => Sim.SharedTerrain.HeightAt(level, x, z);
        }
        LensRoom room;
        Sim.Level shown;
        /// The scene on show; null before the first video.
        public Sim.Level OnShow => shown;
        public ILensRoom Room => room?.level == shown ? room : room = new LensRoom(shown);

        // ---- One picture ----

        public void People(Frame f, int? wearer, IReadOnlyList<Ev> events, double t)
        {
            var x = rules.Frame(f);
            Look();
            // The official footage shows everyone as they are.
            views.SetBig(false);
            views.Wearer(wearer);
            views.ApplyFrame(x);
            views.ApplySwarm(x, targets);
            views.SceneProps(incident, rules.Events(events), t);
            views.ApplyTeammates(x, true);
            var own = wearer is { } i ? i == 0 ? x.officer : i <= (x.others?.Count ?? 0) ? x.others[i - 1] : null : null;
            chest.Wearing(own != null && own.alive && own.seated != true && own.lying != true ? own.wear : null);
        }
        public void Drones(Frame f, int own) => views.ApplyFpv(rules.Frame(f), own);

        public void WearerBody(V3 at, double yaw, int i, Officer fo, Frame f)
        {
            var x = rules.Frame(f);
            var h = views.officer;
            var root = h.Bones.root;
            root.visible = true;
            root.position.Set(at.x, at.y, at.z);
            root.rotation.y = yaw;
            views.DrawOfficer(h, i, i == 0 ? x.officer : x.others[i - 1], x, true);
        }
        public void HideWearer() => views.officer.Bones.root.visible = false;
        /// The video goes away.
        public void HideOfficer()
        {
            HideWearer();
            street?.ShowAll();
        }
        public void HideDog() => views.HideDog();

        public void NoHands(bool light)
        {
            chest.Wearing(null);
            chest.Set(0, 0, 0, 0, 0, light, 0, null);
        }
        public void SwitchOff(CamOffLook look) => chest.CamOff(look.lower, look.reach, look.press);
        public void Hose(FireCrew.Hose hose, double t) => chest.Hose(true, hose.load ?? 0, t);
        public void Bottle(double t) => chest.Extinguisher(true, false, t);

        public void Strobe(double t)
        {
            views.level.Update(t);
            // The camera stands where it will now: the wires and the mist ask where the front of the tool is.
            Look();
        }

        public V3? BodyPoint(int si, string part)
        {
            if (si > views.extras.Count) return null;
            var b = Suspect(si).Bones;
            var at = new Vector3();
            if (part == "hand") return V(b.gun.GetWorldPosition(at));
            if (part == "head") return V(b.head.GetWorldPosition(at));
            return V(b.spine.LocalToWorld(at.Set(0, 0.28, 0)));
        }

        public PostParams.Smoke SmokeSeen(Frame f, Lens cam)
        {
            if (f == null) return null;
            Look();
            return SmokeEye.Seen(rules.Frame(f), views.camera);
        }

        public void Show(Lens cam, PostParams post, double dt)
        {
            Look();
            street?.Settle();
            views.BeforeDraw(views.camera);
            screen.Filming = page.Making != 0;
            screen.Draw(views, post, dt);
            page.Drawn();
        }

        public bool Overlay(OverlayState s)
        {
            if (!s.clip) s.floor = page.Floor;
            var drawn = PaidLeave.Replay.Overlay.DrawVideoOverlay(page.Screen.Pen, s);
            screen.Blur(s.face);
            return drawn;
        }
        public void TitleCard(ClipCardInfo c, double p) => ClipCards.DrawClipTitle(page.Screen.Pen, c, p);
        public void EndCard(ClipEndInfo c, double p) => ClipCards.DrawClipEnd(page.Screen.Pen, c, p);
        public void ReelCard(ReelCardInfo c, double p, double total) => ClipCards.DrawReelCard(page.Screen.Pen, c, p, total);
        public void AwardsCard(AwardsCardInfo c, double p, double total) => ClipCards.DrawAwardsCard(page.Screen.Pen, c, p, total);

        // ---- The round in flight ----

        readonly BulletProps bullet = new BulletProps();
        readonly List<(Prop prop, Object3D drawn)> pieces = new List<(Prop, Object3D)>();
        public void Bullet(BulletPose pose)
        {
            if (pose == null)
            {
                if (pieces.Count > 0) pieces[0].drawn.visible = false;
                return;
            }
            if (pieces.Count == 0) views.scene.Add(Build(bullet.root));
            bullet.Update(pose);
            foreach (var (p, o) in pieces)
            {
                o.position.Set(p.at.x, p.at.y, p.at.z);
                o.quaternion.Set(p.turn.x, p.turn.y, p.turn.z, p.turn.w);
                o.scale.Set(p.size.x, p.size.y, p.size.z);
                o.visible = p.visible;
            }
        }
        Object3D Build(Prop p)
        {
            var shape = ShapeOf(p);
            var o = shape == null ? (Object3D)new Group() : new Mesh(shape, PaintOf(p.paint));
            o.name = p.name;
            pieces.Add((p, o));
            foreach (var c in p.parts) o.Add(Build(c));
            return o;
        }
        static BufferGeometry ShapeOf(Prop p)
        {
            var a = p.args;
            switch (p.shape)
            {
                case Prop.Shape.Lathe:
                    var line = new List<Vector2>();
                    foreach (var at in p.outline) line.Add(new Vector2(at[0], at[1]));
                    return new LatheGeometry(line, a[0]);
                case Prop.Shape.Sphere: return new SphereGeometry(a[0], a[1], a[2]);
                case Prop.Shape.Torus: return new TorusGeometry(a[0], a[1], a[2], a[3]);
                case Prop.Shape.Box: return new BoxGeometry(a[0], a[1], a[2]);
                case Prop.Shape.Cylinder: return new CylinderGeometry(a[0], a[1], a[2], a[3]);
                default: return null;
            }
        }
        readonly Dictionary<Prop.Paint, Material> paints = new Dictionary<Prop.Paint, Material>();
        Material PaintOf(Prop.Paint p)
        {
            if (paints.TryGetValue(p, out var m)) return m;
            m = p.lit ? (Material)new MeshStandardMaterial { metalness = p.metal, roughness = p.rough, emissive = new Color(p.glow) } : new MeshBasicMaterial();
            (m.color, m.transparent, m.opacity, m.depthWrite) = (new Color(p.colour), p.seeThrough, p.opacity, p.writesDepth);
            return paints[p] = m;
        }
    }
}
