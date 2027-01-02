using System;
using System.Collections.Generic;
using System.Threading;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;

namespace PaidLeave.Replay
{
    // What the incident video needs from the rest of the game. The player (VideoPlayer.cs) holds every decision; these
    // only carry them out. The Unity side and the comparison (tools/unity/replay) each have their own.

    /// The call a recording is of: its level at the place it happened, and the words around it.
    public sealed class VideoCall
    {
        /// The level with the site's own things in it, as the rules know it.
        public object level;
        public string title, intro, caption;
        /// The tag of the shop's security camera at this place, null without one (`securityTag`).
        public string securityTag;
        public List<Prop> props = new List<Prop>();
        public List<Door> doors = new List<Door>();
        public JToken swarmTargets;
        /// What the ground is made of at a spot; the rules know.
        [Newtonsoft.Json.JsonIgnore] public System.Func<double, double, string> surfaceAt;
        public sealed class Prop { public string id, model; public V3 pos; public double? rotY; }
        public sealed class Door { public string id, kind; public V3 hinge; }
    }

    /// The rules and the director (jobs B1, B9 and B10).
    public interface IVideoRules
    {
        VideoCall Open(Recording r);
        Plan BuildPlan(Recording r, JObject review, string intro, IReadOnlyList<string> avoid, VideoCall call);
        Plan.Paper HeadlineFor(JObject review);
        /// What sticks to the lens of officer `me` at `t`; null when it is clean.
        PostParams.Muck MuckAt(IReadOnlyList<Ev> events, int me, double t);
        /// Whether a camera at `from` sees the hand, chest or head of a suspect.
        bool CameraSees(VideoCall call, Frame f, V3 from, Suspect body, string part);
    }

    /// The people, the street and the tools in the picture.
    public interface IVideoScene
    {
        /// Sets the street up and dresses everybody as on the call.
        void Cast(Recording r, VideoCall call);
        void SetTeammates(IReadOnlyList<string> officers, int me);
        /// Blood and wounds of one event on the body it hit. `live`: with its effects.
        void Wound(Ev e, bool live);
        void ResetGore();
        void UpdateGore(double dt);
        /// Jumped over this long: what spreads has spread.
        void SkipGore(double dt);
        void Jolt(Ev e);
        void AnimalHit(Ev e);
        void OfficerAct(Ev e);
        bool HasWires { get; }
        bool HasMist { get; }
        /// The tip of the gun: an officer's by number, or a suspect's.
        V3 OfficerGunTip(int oi);
        V3 SuspectGunTip(int si);
        bool HasOfficer(int oi);
        V3 ChestMuzzle();
        /// A muzzle flash. `soft` 1: somebody else's. `e` says which gun, when it was one.
        void Flash(V3 at, double soft, Ev e);
        void HideOfficer();
        V3 CameraPos { get; }
        /// Everything that stands about on the street, for what a camera can see and what is in its way.
        SceneThing Street { get; }
        double GroundY(double x, double z);
        ILensRoom Room { get; }
    }

    /// The picture itself, once a frame, in this order.
    public interface IVideoPicture
    {
        /// Everybody and everything as in this frame. `wearer`: whose bodycam looks, so he has no body; null: nobody's.
        void People(Frame f, int? wearer, IReadOnlyList<Ev> events, double t);
        /// The drones as the pilot `own` sees them; -1: from outside.
        void Drones(Frame f, int own);
        /// The hand that switches the bodycam off.
        void SwitchOff(CamOffLook look);
        /// The wearer's own body, for a camera that is not his. `i`: 0 for the first officer.
        void WearerBody(V3 at, double yaw, int i, Officer fo, Frame f);
        void HideWearer();
        void HideDog();
        /// The bodycam's hands and tools are out of the picture; `light`: his flashlight is on.
        void NoHands(bool light);
        void Hose(FireCrew.Hose hose, double t);
        void Bottle(double t);
        /// The round in flight, and its trail. Null: none.
        void Bullet(BulletPose pose);
        void Strobe(double t);
        /// Muzzle flashes die down.
        void Flashes(double dt);
        /// Where a suspect's hand, chest or head is.
        V3? BodyPoint(int si, string part);
        /// The smoke this camera looks through, and the blood on its lens.
        PostParams.Smoke SmokeSeen(Frame f, Lens cam);
        float[] LensDrops { get; }
        void Show(Lens cam, PostParams post, double dt);
        /// The words on top. True when it hid a face.
        bool Overlay(OverlayState s);
        void TitleCard(ClipCardInfo c, double p);
        void EndCard(ClipEndInfo c, double p);
        void ReelCard(ReelCardInfo c, double p, double total);
        void AwardsCard(AwardsCardInfo c, double p, double total);
    }
    /// Takes the walls between the camera and the people out of the picture (`createCutaway`).
    public interface ICutaway
    {
        void Clear(V3 cam, IReadOnlyList<V3> targets);
        /// `Clear` for a camera that circles: also what is right in front of the lens, and nothing blinks. `fresh`: a circle begins.
        void Circle(V3 cam, IReadOnlyList<V3> targets, bool fresh);
        void Again();
        void Restore();
    }

    /// Everything the video makes sound with. A place of null: at the one wearing the camera.
    public interface IVideoSound
    {
        /// Seconds on the wall clock.
        double Now { get; }
        /// The narrator starts a line. `said` comes back with how long it takes, or null when nobody speaks it.
        void Narrate(string text, bool urgent, Action<double?> said);
        void Dispatch(string text);
        void StopSpeech();
        void SetSilenced(bool on);
        void ResetReactions();
        void Listener(V3 at, V3 ahead, V3 up);

        void Shot(V3? at);
        void Boom(V3? at);
        void Taser();
        void Spray();
        void Extinguisher();
        void Punch(V3? at);
        void Radio(double seconds);
        void Crash(V3 at);
        void CarCrash(V3? at, double? speed);
        void CarGlass(V3? at);
        void Thud(V3? at);
        void Kick(V3? at);
        void Squeal(V3 at);
        void StickyDoor(V3? at, string how);
        void Door(V3? at, string kind, bool open, bool peek);
        void Cuff(V3? at);
        void CamOff();
        void TasedScream(V3? at, double seconds);
        void Tyre(V3 at);
        void Strip(V3 at);
        /// Something happened to somebody's blow-up suit (`Sfx.Suit`).
        void Suit(string phase, V3? at, double size, string who);
        void Whiz();
        /// One of this suspect's own recorded screams; false when he has none.
        bool Scream(string slot, V3? at);
        void LastBreath(V3 at, string id);
        void SceneSound(Ev e);
        void EmsBoom(Ev e);
        void Animal(Ev e);
        void Fist(Ev e, V3? from, V3? to);
        void Small(Ev e, V3? at);
        void FireEvent(Ev e, V3 ear, string incident);
        void FleetEvent(Ev e, bool own);
        void FpvEvent(Ev e, int me);
        void SwarmEvent(Ev e);

        void MusicStop();
        /// The boombox of the scene; null: silence.
        void Music(VideoCall.Prop speaker, Frame f, V3 ear);
        void Cars(Frame f, bool held);
        void Pieces(VideoCall call, Frame f);
        void Fires(Frame f);
        void Fleet(Frame f);
        void Fpv(Frame f, int own);
        void Falls(Frame f);
        void Swarm(Frame f, V3 ear);
        void Chatter(Frame f);

        /// The player's own recorded words for this order: null when there are none.
        object OwnWords(string id, double t);
        /// Whose voice says them: "real", "game" or "off".
        string OwnVoice { get; }
        /// `tape`: on the sound of a clip instead of through the microphone's path.
        void SayOwn(string text, object words, bool tape);

        /// The sound of a clip of `seconds`; null where it can't be made.
        IClipTape Tape(double seconds);
    }

    /// Everybody's words, said again over the footage (`createReplayVoices`).
    public interface IReplayVoices
    {
        void Load(Recording r);
        double? HeardAt(Ev e);
        void Update(double t, bool on, bool steady, bool under);
        void Stop();
    }

    /// The hands and tools of the bodycam (`createChestReplay`).
    public interface IChestReplay
    {
        void SetLevel(VideoCall call);
        void Reset();
        void Event(Ev e, bool live, int camIdx);
        void Pose(Officer fo, int camIdx, double t, double bobX, double bobY, double dt);
        void Update(Frame f, int camIdx, double t, double dt, bool firstPerson);
    }

    /// A clip's own sound, made off the clock (`ClipTape`).
    public interface IClipTape
    {
        Task To(double at);
        void Run(Action play);
        Task Settled();
        void Footage(bool on);
        Task<object> Finish();
        void Cancel();
    }

    /// Writes the picture on show to a file, one frame after the other.
    public interface IFilmWriter
    {
        bool TakesSound { get; }
        Task Frame(int i);
        Task<ClipFile> Finish(object sound);
        void Cancel();
    }
    public sealed class ClipFile { public object blob; public string ext; }
    public sealed class ClipResult { public object blob; public string ext; public double seconds; }

    /// The page around the picture: the player's buttons, the file it saves, and the cards.
    public interface IVideoPage
    {
        bool FaceBlur { get; }
        double CaptionPx { get; }
        void Exit();
        void Share(double start, double end);
        void ShowButtons();
        void HideButtons();
        void SetTimeline(Plan plan);
        void SetMarks(double? from, double? to);
        void Update(VideoButtons s);
        /// "Record video": films the page as it plays.
        bool Recording { get; }
        bool CanRecord { get; }
        void StartRecording();
        void StopRecording();

        /// A writer for a clip in this shape; null where no video can be made.
        Task<IFilmWriter> Film(string format, int fps);
        /// Copies the finished picture into a tall clip, with its bars.
        void Upright(string title, string footer);
        /// The picture on show as a file.
        Task<object> Still(string format, string title, string footer);
        /// Lets the page go on between two frames of a clip. `whole`: until its next picture.
        Task Breathe(bool whole);
    }
    public sealed class VideoButtons
    {
        public string phase, view;
        public double t, duration;
        public bool paused, recording, canRecord;
        public IReadOnlyList<VideoView> views;
    }
    public sealed class VideoView { public string id, label; }

    /// One of the shift's best moments, with the call it is from (`ReelPart`).
    public sealed class ReelPart
    {
        public double start, end;
        public string label;
        public double[] slow;
        public int? cam;
        public JObject review;
        /// The call's name, known before its footage is.
        public string title;
        /// The footage; `later` fetches it when it is first asked for, and waits where `Ready` is not true yet.
        public Recording rec { get => had ??= later?.Invoke(); set => had = value; }
        Recording had;
        public Func<Recording> later;
        public Func<bool> made;
        public bool Ready => had != null || made == null || made();
    }
    public sealed class ClipOptions
    {
        public int fps = VideoPlayer.ClipFps;
        public CancellationToken signal;
        /// After every frame, 0 to 1.
        public Action<double> progress;
        /// "landscape" or "vertical".
        public string format;
        /// Made behind the review while the player reads.
        public bool background;
        public int startCam;
    }

    /// Asks an event for what only one or two kinds have.
    public static class EvAsk
    {
        /// Is it there and not false, nought or empty, as `if (e.x)` asks.
        public static bool Flag(this Piece e, string name)
        {
            var v = e.Other(name);
            if (v == null) return false;
            switch (v.Type)
            {
                case JTokenType.Null: case JTokenType.Undefined: return false;
                case JTokenType.Boolean: return (bool)v;
                case JTokenType.Integer: case JTokenType.Float: return (double)v != 0 && !double.IsNaN((double)v);
                case JTokenType.String: return ((string)v).Length > 0;
                default: return true;
            }
        }
        /// A place; one without a height is on the ground.
        public static V3? Place(this Piece e, string name)
        {
            var v = e.Other(name) as JObject;
            return v == null ? (V3?)null : new V3((double)v["x"], (double?)v["y"] ?? 0, (double)v["z"]);
        }
        public static V3 At(this V3 p, double y) => new V3(p.x, y, p.z);
    }
}
