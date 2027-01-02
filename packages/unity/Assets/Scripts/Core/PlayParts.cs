using System;
using System.Collections.Generic;
using PaidLeave.Items;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using R = PaidLeave.Replay;
using S = PaidLeave.GameSound;
using T = PaidLeave.Talk;

namespace PaidLeave.Core
{
    // What a live call (Play.cs) needs from the rest of the game and gets from outside. Whatever is missing (null) is skipped, so a call
    // can be played while a part is still being built. Every part says which file of the browser's game it stands for.

    /// Everything somebody brings to a live call (`PlayDeps` in client/src/play.ts).
    public sealed class PlayDeps
    {
        public IPlayViews views;
        public IPlayRenderer renderer;
        public F.Settings settings;
        /// What the player has already learned, for the key hints.
        public F.IHintStore hints;
        /// The ride-along is done (or skipped): a shift then starts without the full controls list.
        public Func<bool> rideAlongDone;
        /// Whoever plays somebody else in a scene has that person's sleeves; null: the officer's own.
        public Action<ILook> dressHands;

        /// The officer's own hands and tools, blood, the taser's wires and the spray.
        public IPlayChest chest;
        public IPlayGore gore;
        public IPlayWires wires;
        public IPlayMist mist;
        public IPlayHolds holds;
        /// Has these people's bodies sculpted on the side, for when they turn up (render/sculpt/ahead.ts).
        public Action<IReadOnlyList<ILook>> sculptAhead;

        /// Everything that sounds, and the acoustics it plays in. The one who made it also moves its clock on: `Engine.Tick`
        /// before every `Play.Frame` and `Engine.Settle` after it (dispatch gets no captions otherwise).
        public S.Engine sound;
        /// What the player says into the microphone, and the orders he calls out. The makers know the machine; Play says what to ask of it.
        public Func<T.MicDeps, T.Mic> mic;
        public Func<Action<T.Heard>, T.VoiceCommands> voice;
        public T.VoiceStore said;

        /// The drawn display: its orders, its new words with \u0001 between them, and whether they begin a new list (`HudSheet.Take`).
        public Action<double[], string, bool> show;

        /// Thousandths of a second on the wall clock, and chance. Left out: the machine's own.
        public Func<double> now;
        public Func<double> random;
    }

    /// Everybody and everything in the picture (client/src/views.ts, `WorldViews`): only what a live call asks of it.
    public interface IPlayViews
    {
        /// The spot between the K9's ears, in the world, or null when he isn't here. `to`: where to put it.
        Vector3 DogCrown(Vector3 to);
        /// A raccoon, a drone or the K9 was hit.
        void AnimalHit(SimEvent e);
        IPlaySceneProps SceneProps { get; }
        /// The level on show; replaced by `SetLevel`.
        IPlayLevel Level { get; }
        Scene Scene { get; }
        IPlayStrips Strips { get; }
        /// Shows another level (nothing happens when it's already the one on show). People, camera and lights stay.
        void SetLevel(Level level);
        IPlayPerson Driver { get; }
        IPlayPerson Officer { get; }
        /// Everybody who has a body now, shown or not.
        IEnumerable<IPlayPerson> People();
        IPlayFlashes Flashes { get; }
        PerspectiveCamera Camera { get; }
        /// Bystanders on show, one per incident civilian (rebuilt only when the list changes).
        IReadOnlyList<IPlayPerson> Civilians { get; }
        void SetSpeechScene(string id, double seed);
        /// Sets up a body for each civilian of a call (or none), dressed as `looks` says (same order).
        void SetCivilians(List<CivilianDef> defs, List<ILook> looks);
        /// Builds one body ahead of time for a call the unit is driving to (hidden until the call uses it). True when it built one.
        bool Soon { set; }
        bool MakeNext(TypesFrame f, OfficerFrame eye);
        bool PrewarmBody(IReadOnlyList<ILook> looks);
        /// Sculpts one part (a head, a trunk) these people will need, so no frame has a whole body to do. False when none is missing.
        bool PrewarmShapes(IReadOnlyList<ILook> looks);
        /// Builds one big-head shape these people (and the ambulance crew) will need. False when none is missing.
        bool PrewarmBig(IReadOnlyList<ILook> looks);
        /// Puts in place, out of sight, what may turn up mid-call (the K9 unit, wounds), for its shaders to be built with the rest.
        void ReadyForAnything();
        /// Everyone with a big head from the next frame on, or back to normal (the powder).
        void SetBig(bool on);
        /// Throws away bodies built ahead that no call used.
        void DropPrewarmed();
        /// Dresses the main suspect for this run.
        void SetDriverLook(ILook look);
        /// Extra suspects' bodies, same order as `incident.roles.extras`.
        IReadOnlyList<IPlayPerson> Extras { get; }
        void SetExtras(List<ILook> looks);
        /// The body a shot landed on (a suspect, a bystander, a passer-by, a medic, a firefighter or the K9 handler), if there is one.
        IPlayPerson BodyHit(Sim.Hit hit);
        /// Knocks a body back for a hit that lands (a shot, a punch): it wobbles as it recovers.
        void Jolt(SimEvent e);
        /// Puts the driver, door and dropped gun where a frame says.
        void ApplyFrame(TypesFrame f);
        /// Co-op: one body and name tag per officer on the call (`names`, host first), except yours (`me`). `looks`: who somebody is dressed
        /// as instead of an officer (acting out a scene).
        void SetTeammates(IReadOnlyList<string> names, int me, IReadOnlyList<ILook> looks);
        /// Bodies of the other officers, same order as the call's officers (yours is null).
        IReadOnlyList<IPlayPerson> Teammates { get; }
        void ApplyTeammates(TypesFrame f);
        /// An officer's punch, shove, hop or hands-on act, for their body.
        void OfficerAct(SimEvent e);
        /// The drone call, after everybody is posed. `flown`: whose drone this picture comes from (an officer's number), or -1.
        void ApplyFpv(TypesFrame f, int flown);
        /// The drones after the building, and what they are after.
        void ApplySwarm(TypesFrame f, List<IncidentSwarmTargets> targets);
        /// Whose eyes the next frames are seen through (an officer's number), or nobody's.
        void Wearer(int? oi);
        /// Draws officer `i` on body `h`, already put in place: moves, tools, face and voice.
        void DrawOfficer(IPlayPerson h, int i, OfficerFrame o, TypesFrame f, bool recorded);
    }

    /// One body in the picture (client/src/render/humanView.ts): what a live call asks of it.
    public interface IPlayPerson
    {
        Object3D Root { get; }
        /// The neck joint, which carries the skull.
        Object3D Head { get; }
        ILook Look();
        /// The front of what he holds, in the world (`tools.tip()`).
        Vector3 Tip();
    }
    /// The street on show (client/src/render/levelView.ts).
    public interface IPlayLevel
    {
        Object3D Root { get; }
        /// The lights on the police cars at time `t`.
        void Strobe(double t);
        /// How far the shift is, 0 to 1, for the light of the day; null: no shift.
        void ShiftAt(double? k);
    }
    /// Loose things a call's scenes move about (client/src/render/sceneProps.ts).
    public interface IPlaySceneProps { void Apply(IIncident incident, List<SimEvent> events, double t); }
    /// Spike strips, and the outline of the one being carried (client/src/render/spikeStrips.ts).
    public interface IPlayStrips { void SetGhost(LayPreviewResult at); }
    /// Muzzle flashes (client/src/render/lights.ts).
    public interface IPlayFlashes
    {
        /// `which` 0 = officer, 1 = somebody else. `shot`: the round that was fired, for its flame (dir, gun, t); null: none.
        void Flash(Vector3 at, int which, SimEvent shot = null);
        void Update(double dt);
    }

    /// The picture itself (client/src/render/renderer.ts).
    public interface IPlayRenderer
    {
        /// Builds the shaders the scene needs on the side, while there is time.
        void Prewarm(Scene scene, PerspectiveCamera camera);
        /// Builds every shader the scene needs, now (`gl.compile`).
        void Compile(Scene scene, PerspectiveCamera camera);
        /// The next picture also builds what a person's shadow needs.
        void WarmShadows();
        void Render(Scene scene, PerspectiveCamera camera, R.PostParams post, double dt);
    }

    /// The hands and tools in front of the chest camera (client/src/render/viewmodel.ts, `ChestRig`). Replay/ChestReplay.cs asks the first
    /// half of it for the incident video.
    public interface IPlayChest : R.IChestRig
    {
        /// `tick`: the number of the rules' step, for what has to move in step with them.
        void Set(int weapon, double aim, double recoil, double bobX, double bobY, bool flashlight, double reload, double dt, double tick);
        /// Where the view points, how fast you move, how close a wall is, and how near whatever the flashlight lands on. Before `Set`.
        void Moving(double yaw, double pitch, double speed, double wall, double beam, double fx);
        /// What they have on, for riot gear seen from inside. Before `Set`.
        void Wearing(List<string> worn);
        /// A fright (shot at, hit): the hands shake for a few seconds. 0 to 1.
        void Rattle(double amount);
        /// Skin and glove colours of the officer's hands.
        void SetHandLook(HandLook look);
        /// Bodycam-off sequence: gun lowers, the gloved left hand reaches for the camera. After `Set`, like all below.
        void CamOff(double lower, double reach, double press);
        void NoHands();
        /// A punch, `u` seconds after its wind-up started (negative = none). `blow`: jab, cross or haymaker (Combo.cs), or null for the old hook.
        void Punch(double u, string hand, string blow = null);
        /// Both hands shove forward, `u` seconds after the shove (negative = none).
        void Shove(double u);
        /// The arm gestures (door, radio, cuffs, point...); empty hides them.
        void Gesture(List<HandPose> hands);
        /// The fire hose in both hands (`load`: how hard it fights them), or null.
        void Hose(HoseHold hose, double t);
        /// The fire extinguisher in both hands; null: none, else whether it is on.
        void Extinguisher(bool? on, double t);
        /// The fight for the gun: `bar` is how much of it you have (0 to 1), `jolt` the kick of his last yank. Null hides his hands.
        void Tug((double bar, double jolt, double side)? t);
        /// The same, worked out elsewhere (`IPlayHolds.Pull`): moves the gun, and says where the front of it is now.
        Matrix4 Pulled(IReadOnlyList<float> o);
    }

    /// Blood, wounds and chips (client/src/render/gore.ts). Its maker needs `Play.Solids`, the level's colliders and the camera.
    public interface IPlayGore
    {
        void Reset();
        /// This body comes back as someone new, so its wounds go.
        void Mend(IPlayPerson h);
        void ApplyEvent(SimEvent e, IPlayPerson body);
        void Update(double dt);
        /// True while the aid animation plays (the officer's hands are busy: the weapon is put away).
        bool Aiding();
        /// Blood on the bodycam lens, for the bodycam pass (LensDrops.cs).
        float[] Lens { get; }
    }

    /// The taser's wires (client/src/render/taserWires.ts).
    public interface IPlayWires
    {
        /// Officer `oi` fired from `from` at `to`. A hit sticks in the suspect; a miss sticks where it landed, or falls when it ran out of
        /// wire in the air (`air`).
        void Fired(int oi, Vector3 from, Vector3 to, bool hit, bool air, double ground);
        /// Each picture with where each officer's wires end.
        void Update(double dt, Func<int, PlayWireEnds> ends, double time);
        /// Is a wire of this officer still joined to a suspect?
        bool Attached(int oi);
        /// Wires lying on the ground, joined to nothing.
        int Lying { get; }
        void Clear();
    }
    /// Where one officer's wires end: his taser and the suspect (null: joined to nothing there), and how high his ground is.
    public struct PlayWireEnds
    {
        public Vector3 muzzle, target;
        public bool live;
        public double ground;
    }

    /// Clouds of pepper spray and powder (client/src/render/sprayMist.ts).
    public interface IPlayMist
    {
        /// A burst from `nozzle` that fills the rules' own cone: from `eye` along `dir`, `range` metres long and `cone` radians either side.
        /// `powder`: a handful of something in this colour instead; `thick`: how much of it.
        void Fired(Vector3 nozzle, Vector3 eye, Vector3 dir, double range, double cone, int? powder = null, double? thick = null);
        /// A stream of something wet; `range` and `cone`: where it stings.
        void Squirt(PaidLeave.Replay.Stream s, double range = 0, double cone = 0);
        void Update(double dt, Vector3 eye);
        void Clear();
    }

    /// Hands that have hold of somebody (client/src/render/holds.ts). Null answers: as if it weren't there.
    public interface IPlayHolds
    {
        /// Officer `oi`'s own camera: down and in to where the hands work.
        void Lens(int oi, PerspectiveCamera cam, TypesFrame f);
        /// His own two hands on a man he cuffs.
        List<HandPose> Hands(int oi, PerspectiveCamera cam);
        /// His own hands on somebody he is hauling out of a fight.
        List<HandPose> Haul(int oi, PerspectiveCamera cam);
        /// Somebody has hold of officer `oi`'s gun: where it goes in his hands (`o` as in Tug.cs).
        float[] Pull(int oi, TypesFrame f);
        /// The front of that gun as it is drawn now: the other one's hands close on it.
        void Grabbed(Matrix4 at);
        /// Are there hands of this kind at all? (Then they take over from the drawn ones faster.)
        bool HasHands { get; }
        bool HasHaul { get; }
    }
}
