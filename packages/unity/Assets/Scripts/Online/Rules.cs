using System.Collections.Generic;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    // What online play asks of the rules. PaidLeave.Rules implements these when it is there; nothing in this folder knows
    // more about a world than what stands here.

    public interface IOfficer
    {
        V3 Pos { get; }
        bool Crouch { get; }
        bool Alive { get; }
        /// In a car seat, either one (`!!officer.seated`).
        bool Seated { get; }
    }

    /// One call, or the town between calls.
    public interface IWorld
    {
        string IncidentId { get; }
        /// `!!opts.patrol`
        bool Patrol { get; }
        double Seed { get; }
        double T { get; }
        int EventCount { get; }
        IReadOnlyList<IOfficer> Officers { get; }
        /// The one whose eyes this copy looks through (`ViewAs`).
        IOfficer Officer { get; }
        /// The film of the call so far: the list itself, not a copy. It moves from an old copy of the call to a new one.
        object Frames { get; set; }
        /// The time of the last picture in `Frames`; null when there is none.
        double? LastFrameT { get; }
    }

    /// One call of a Patrol Shift, done or not.
    public interface IShiftCall
    {
        string IncidentId { get; }
        double OfferedAt { get; }
        /// The finished call's film; null while there is none. A snapshot leaves it out.
        object Recording { get; set; }
    }

    public interface IShift
    {
        /// `shiftWorld(shift)`: the call under way, else the town.
        IWorld World { get; }
        IWorld Call { get; }
        IReadOnlyList<IShiftCall> Calls { get; }
    }

    public interface IRules
    {
        /// Does this build have the call (the Real Calls too), and the level?
        bool HasIncident(string id);
        bool HasLevel(string id);
        /// `restore` and `restoreShift`: the world out of a snapshot, as the server sent it.
        IWorld Restore(string levelId, string incidentId, Json snap);
        IShift RestoreShift(string levelId, Json snap);

        void AddOfficer(IWorld w, string name);
        void SetOfficerAway(IWorld w, int i, bool away);
        void StepAll(IWorld w, IReadOnlyList<PlayerInput> inputs);
        string StateHash(IWorld w);

        void AddShiftOfficer(IShift s, string name);
        void SetShiftOfficerAway(IShift s, int i, bool away);
        void StepShift(IShift s, IReadOnlyList<PlayerInput> inputs);
        string ShiftHash(IShift s);

        void ViewAs(IWorld w, int i);
        bool FpvFlying(IWorld w);
        /// A copy of officer `i`, moved through `inputs`; the world stays as it is.
        IOfficer PredictOfficer(IWorld w, int i, IReadOnlyList<PlayerInput> inputs);
        bool LineOfSight(IWorld w, V3 from, V3 to);
    }
}
