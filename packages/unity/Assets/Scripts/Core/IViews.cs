using System.Collections.Generic;
using PaidLeave.People;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Core
{
    using Hit = PaidLeave.Sim.Hit;
    using IPerson = PaidLeave.People.IPerson;
    using Vector3 = PaidLeave.Three.Vector3;

    /// Everybody and everything a call shows, for the live game and for the video alike (`WorldViews` in views.ts). `Views` is the one there is.
    public interface IViews
    {
        Scene scene { get; }
        PerspectiveCamera camera { get; }
        /// Replaced by `SetLevel` and `SetLook`.
        LevelOnShow level { get; }
        /// Shows another level (nothing happens when it is on show already). People, camera and lights stay.
        void SetLevel(Level level);
        /// A shift modifier's night colours (null: the usual ones), and the time of day the town is drawn at (null: the level's own).
        void SetLook(NightLook look, string time = null, bool ownClock = false);
        /// Both at once, for a call or shift that begins.
        void SetPlace(NightLook look, string time, bool ownClock, Level level);

        // ---- Who is in the call ----

        IPerson driver { get; }
        /// Your own officer, as the video shows them.
        IPerson officer { get; }
        /// The other suspects, in the order of `incident.roles.extras`.
        IReadOnlyList<IPerson> extras { get; }
        /// The bystanders, in the order of the call's own list.
        IReadOnlyList<IPerson> civilians { get; }
        /// The other officers, in the order of the call's officers; your own place is null.
        IReadOnlyList<IPerson> teammates { get; }
        /// Everybody who has a body now, shown or not. The same list every time, filled anew.
        IReadOnlyList<IPerson> People();
        void SetSpeechScene(string id, double seed = 0);
        void SetDriverLook(ILook look);
        void SetCivilians(IReadOnlyList<CivilianDef> defs, IReadOnlyList<ILook> looks = null);
        void SetExtras(IReadOnlyList<ILook> looks);
        /// One body and name tag for each officer on the call but yours (`me`). `looks`: who somebody is dressed as instead of an officer.
        void SetTeammates(IReadOnlyList<string> names, int me, IReadOnlyList<ILook> looks = null);
        void SetUniform(double top, double bottom);
        /// Everyone with a big head from the next picture on, or back to normal.
        void SetBig(bool on);

        // ---- Made ahead, so that nothing stalls. Each does one thing and says whether there was one to do. ----

        /// Bystanders who are not made yet come a picture later, when `MakeNext` is asked: whoever `eye` sees first.
        /// True while one of those is still missing: the picture stays dark until they are there, so that nobody appears out of nothing.
        bool Soon { get; set; }
        bool MakeNext(TypesFrame f, OfficerFrame eye);
        bool PrewarmBody(IReadOnlyList<ILook> looks);
        bool PrewarmShapes(IReadOnlyList<ILook> looks);
        bool PrewarmBig(IReadOnlyList<ILook> looks);
        /// Throws away the bodies built ahead that no call used.
        void DropPrewarmed();
        /// Has what may turn up in the middle of a call ready, out of sight.
        void ReadyForAnything();

        // ---- Every picture, in this order ----

        /// Whose eyes the next pictures are seen through (an officer's number), or nobody's.
        void Wearer(int? oi);
        void ApplyFrame(TypesFrame f);
        /// Just before a picture is drawn from `from`, once everybody stands where they are going to be: the patches of ground under feet, and where the sun's shadow falls.
        void BeforeDraw(PerspectiveCamera from);
        void ApplyTeammates(TypesFrame f, bool recorded = false);
        /// The drone call. `flown`: whose drone this picture comes from (an officer's number), or -1.
        void ApplyFpv(TypesFrame f, int flown);
        void ApplySwarm(TypesFrame f, IReadOnlyList<SwarmTarget> targets);
        /// Draws officer `i` on body `h`, which already stands in place: moves, tools, face and voice.
        void DrawOfficer(IPerson h, int i, OfficerFrame o, TypesFrame f, bool recorded);
        /// Leaves the dog out of this picture: it is taken by his own camera.
        void HideDog();
        /// The spot between the dog's ears, in the world. False when he isn't here.
        bool DogCrown(Vector3 to);

        // ---- Events ----

        /// Every event of the call, for whoever it moves: gestures, who talks, who was hit.
        void OfficerAct(SimEvent e);
        /// Knocks a body back for a hit that lands (a shot, a punch).
        void Jolt(SimEvent e);
        /// A raccoon, a drone or the dog was hit.
        void AnimalHit(SimEvent e);
        /// Whose body a shot landed on, if there is one.
        IPerson BodyHit(Hit hit);

        // ---- Small things ----

        /// The loose things of a call's scenes; null: no call on screen.
        void SceneProps(IIncident incident, List<SimEvent> events, double t);
        /// The outline of the spike strips an officer is about to lay, or null.
        void StripGhost(LayPreviewResult at);
        /// Light from a shot at `at`. `which`: 0 the officer's own, 1 anybody else's.
        void Flash(Vector3 at, int which, SimEvent shot = null);
        void FlashUpdate(double dt);
    }

    /// Something the drones are after.
    public struct SwarmTarget { public Vec3 at; public string kind; }
}
