using System;
using System.Collections.Generic;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    /// Online play on the game's own rules in C# (PaidLeave.Sim): what Rules.cs asks for, done.
    public sealed class SimRules : IRules
    {
        readonly CallBook book;
        public SimRules(CallBook book) => this.book = book;

        public bool HasIncident(string id) => book.Incident(id) != null;
        public bool HasLevel(string id) => book.Level(id) != null;

        // ---- Out of a snapshot. What stands in it is text the server's rules wrote; the rules read it themselves. ----

        static Sim.Snapshot Snap(Json j) => j == null || !j.IsObject ? null : new Sim.Snapshot
        {
            version = j.Sum("version"), levelId = j.Said("levelId"), incidentId = j.Said("incidentId"), siteId = j.Said("siteId"),
            rng = j.Sum("rng"), rngFx = j.Sum("rngFx"), state = j.Said("state"),
        };
        public IWorld Restore(string levelId, string incidentId, Json snap) =>
            new SimWorld(Sim.SnapshotRules.Restore(book.Level(levelId), book.Incident(incidentId), Snap(snap)));
        public IShift RestoreShift(string levelId, Json snap)
        {
            var ids = new List<string>();
            foreach (var x in snap["incidentIds"].Items) ids.Add(x.Text);
            // (The march comes up in a shift, but is in no list.)
            var calls = new List<Sim.IIncident>(book.Incidents);
            if (book.Incident(Sim.Protest.CALL) is { } march) calls.Add(march);
            return new SimShift(Sim.ShiftSnapshotRules.RestoreShift(book.Level(levelId), calls, new Sim.ShiftSnapshot
            {
                version = snap.Sum("version"), levelId = snap.Said("levelId"), incidentIds = ids, rng = snap.Sum("rng"), state = snap.Said("state"),
                patrol = Snap(snap.Field("patrol")), call = Snap(snap.Field("call")),
            }));
        }

        // ---- What a player does ----

        /// As `fromWire` in sim/src/net.ts makes it: what is not pressed is not there at all.
        public static Sim.PlayerInput Input(PlayerInput i)
        {
            bool? On(bool b) => b ? true : (bool?)null;
            return new Sim.PlayerInput
            {
                move = new Sim.XZ { x = i.MoveX, z = i.MoveZ }, yaw = i.Yaw, pitch = i.Pitch,
                sprint = i.Sprint, crouchToggle = i.CrouchToggle, aim = i.Aim, fire = i.Fire, reload = i.Reload, flashlightToggle = i.FlashlightToggle,
                interact = i.Interact, aid = i.Aid, clear = i.Clear, weapon = i.Weapon, command = i.Command, ask = i.Ask, firm = On(i.Firm),
                lean = i.Lean == 0 ? (double?)null : i.Lean, peek = On(i.Peek), kick = On(i.Kick), answer = On(i.Answer), siren = On(i.Siren),
                carRadio = On(i.CarRadio), trunkGun = i.TrunkGun, bandage = On(i.Bandage), shove = On(i.Shove), jump = On(i.Jump),
            };
        }
        static List<Sim.PlayerInput> All(IReadOnlyList<PlayerInput> inputs)
        {
            var all = new List<Sim.PlayerInput>(inputs.Count);
            for (var i = 0; i < inputs.Count; i++) all.Add(Input(inputs[i]));
            return all;
        }

        // ---- One tick ----

        static Sim.World W(IWorld w) => ((SimWorld)w).Of;
        static Sim.Shift S(IShift s) => ((SimShift)s).Of;
        public void AddOfficer(IWorld w, string name) => Sim.WorldRules.AddOfficer(W(w), name);
        public void SetOfficerAway(IWorld w, int i, bool away) => Sim.WorldRules.SetOfficerAway(W(w), i, away);
        public void StepAll(IWorld w, IReadOnlyList<PlayerInput> inputs) => Sim.WorldRules.StepAll(W(w), All(inputs));
        public string StateHash(IWorld w) => Sim.WorldRules.StateHash(W(w));
        public void AddShiftOfficer(IShift s, string name) => Sim.ShiftSnapshotRules.AddShiftOfficer(S(s), name);
        public void SetShiftOfficerAway(IShift s, int i, bool away) => Sim.ShiftSnapshotRules.SetShiftOfficerAway(S(s), i, away);
        public void StepShift(IShift s, IReadOnlyList<PlayerInput> inputs) => Sim.ShiftRules.StepShift(S(s), All(inputs));
        public string ShiftHash(IShift s) => Sim.ShiftSnapshotRules.ShiftHash(S(s));

        public void ViewAs(IWorld w, int i) => Sim.WorldRules.ViewAs(W(w), i);
        public bool FpvFlying(IWorld w) => Sim.FpvRules.FpvFlying(W(w));
        public IOfficer PredictOfficer(IWorld w, int i, IReadOnlyList<PlayerInput> inputs) => new SimOfficer(Sim.WorldRules.PredictOfficer(W(w), i, All(inputs)));
        public bool LineOfSight(IWorld w, V3 from, V3 to) => Sim.Raycast.LineOfSight(W(w), Vec(from), Vec(to));
        static Sim.Vec3 Vec(V3 v) => new Sim.Vec3 { x = v.x, y = v.y, z = v.z };
    }

    /// An officer of the rules, as online play sees them.
    public sealed class SimOfficer : IOfficer
    {
        public Sim.Officer Of { get; internal set; }
        public SimOfficer(Sim.Officer of) => Of = of;
        public V3 Pos => new V3(Of.pos.x, Of.pos.y, Of.pos.z);
        public bool Crouch => Of.crouch;
        public bool Alive => Of.alive;
        public bool Seated => Of.seated == true;
    }

    public sealed class SimWorld : IWorld
    {
        public readonly Sim.World Of;
        readonly List<IOfficer> officers = new List<IOfficer>();
        readonly SimOfficer viewed = new SimOfficer(null);
        public SimWorld(Sim.World of) => Of = of;
        public string IncidentId => Of.incident.id;
        public bool Patrol => Of.opts.patrol == true;
        public double Seed => Of.seed;
        public double T => Of.t;
        public int EventCount => Of.events.Count;
        /// The same list every time, brought up to date when it is asked for.
        public IReadOnlyList<IOfficer> Officers
        {
            get
            {
                while (officers.Count < Of.officers.Count) officers.Add(new SimOfficer(null));
                if (officers.Count > Of.officers.Count) officers.RemoveRange(Of.officers.Count, officers.Count - Of.officers.Count);
                for (var i = 0; i < officers.Count; i++) ((SimOfficer)officers[i]).Of = Of.officers[i];
                return officers;
            }
        }
        /// One of `Officers`, so that they can be told apart by what they are.
        public IOfficer Officer
        {
            get
            {
                foreach (var o in Officers) if (((SimOfficer)o).Of == Of.officer) return o;
                viewed.Of = Of.officer;
                return viewed;
            }
        }
        public object Frames { get => Of.frames; set => Of.frames = (List<Sim.TypesFrame>)value; }
        public double? LastFrameT => Of.frames.Count == 0 ? (double?)null : Of.frames[Of.frames.Count - 1].t;
    }

    public sealed class SimShift : IShift
    {
        public readonly Sim.Shift Of;
        SimWorld patrol, call;
        readonly List<IShiftCall> calls = new List<IShiftCall>();
        public SimShift(Sim.Shift of) => Of = of;
        /// One and the same object for as long as it is the same call, since others compare them.
        static SimWorld Keep(ref SimWorld had, Sim.World now) => now == null ? had = null : had != null && had.Of == now ? had : had = new SimWorld(now);
        public IWorld World => Of.call != null ? Call : Keep(ref patrol, Of.patrol);
        public IWorld Call => Keep(ref call, Of.call);
        public IReadOnlyList<IShiftCall> Calls
        {
            get
            {
                if (calls.Count > Of.calls.Count) calls.RemoveRange(Of.calls.Count, calls.Count - Of.calls.Count);
                for (var i = 0; i < Of.calls.Count; i++)
                {
                    if (i == calls.Count) calls.Add(new SimCall(Of.calls[i]));
                    else if (((SimCall)calls[i]).Of != Of.calls[i]) calls[i] = new SimCall(Of.calls[i]);
                }
                return calls;
            }
        }
    }

    public sealed class SimCall : IShiftCall
    {
        public readonly Sim.ShiftCall Of;
        public SimCall(Sim.ShiftCall of) => Of = of;
        public string IncidentId => Of.incidentId;
        public double OfferedAt => Of.offeredAt;
        public object Recording { get => Of.recording; set => Of.recording = (Sim.Recording)value; }
    }
}
