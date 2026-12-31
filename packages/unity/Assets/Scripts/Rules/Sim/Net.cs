// From packages/sim/src/net.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class MissionPick
    {
        public string incidentId;
        public string levelId;
        public double? seed;
        public string driverMode;
        /// <summary>The host's ragdoll setting; everyone sees the same bodies.</summary>
        public string ragdoll;
        /// <summary>A Patrol Shift on `levelId` (the patrol map by default) instead of one call.</summary>
        public MissionPickShift shift;
        /// <summary>Act out a scene of your own: where, and who the second player is.</summary>
        public ActPick act;
        /// <summary>Plan 13: Mandatory Overtime, the horde arena, for everyone in the room.</summary>
        public bool? horde;
    }

    public sealed partial class MissionPickShift
    {
        public double? length;
        public List<string> mods;
        /// <summary>Spike Strip: only the chase.</summary>
        public bool? pursuitRun;
        public bool? freeRoam;
    }

    /// <summary>`oi`: their officer on the call under way (-1 in the lobby or before their first tick).</summary>
    public sealed partial class RoomPlayer
    {
        public string id;
        public string name;
        public bool host;
        public double oi;
    }

    /// <summary>The host's incident video, shared with the room: open or not, the place in it, paused or not.</summary>
    public sealed partial class WatchState
    {
        public bool on;
        public double t;
        public bool paused;
        /// <summary>After a shift: which call's video the host opened (its number on the shift report).</summary>
        public double? n;
        /// <summary>Where the host's video is: the title card, the footage or the summary card.</summary>
        public string phase;
        /// <summary>Optional for old clients. Dispatch is part of intro on the legacy wire.</summary>
        public bool? dispatch;
        /// <summary>A footage timestamp alone cannot distinguish consecutive holds at the same instant.</summary>
        public double? holdIndex;
        /// <summary>Seconds into a hold or card, independent of footage time.</summary>
        public double? elapsed;
        /// <summary>Officer around whom the host's automatic director is cutting.</summary>
        public double? directorCam;
        /// <summary>Advances on scrubs, including ones shorter than normal network jitter.</summary>
        public double? seekId;
    }

    public sealed partial class ServerMsg
    {
        public string t;
        public string code;
        public object you;
        public List<RoomPlayer> players;
        public bool? playing;
        public MissionPick mission;
        public Snapshot snap;
        public ShiftSnapshot shift;
        public List<string> names;
        public double? tick;
        public List<WireInput> inputs;
        /// <summary>Per officer, the last input count (`q`) used so far: the player's inputs after it are still on the way.</summary>
        public List<double> acks;
        public List<string> joins;
        /// <summary>Officers whose player dropped out this tick (they stand idle, unhurt) and who came back: applied before the step.</summary>
        public List<double> away;
        public List<double> back;
        public string hash;
        public string text;
        public string from;
        public object data;
        public double? at;
        public ServerLoad load;
        public List<ServerMsgMates> mates;
        public WatchState state;
    }

    public sealed partial class ServerMsgMates
    {
        public string id;
        public double ms;
    }

    /// <summary>
    /// An input on the wire: the same fields as `PlayerInput`, with every false, zero or missing field
    /// left out (an idle player's tick is a handful of bytes). Yaw and pitch are rounded to 1/10000.
    /// </summary>
    public sealed partial class WireInput
    {
        public double? mx;
        public double? mz;
        public double y;
        public double p;
        public double? s;
        public double? c;
        public double? a;
        public double? f;
        public double? w;
        public double? r;
        public double? fl;
        public string cmd;
        /// <summary>A story question (see `PlayerInput.ask`).</summary>
        public string ak;
        public double? fm;
        public double? i;
        public double? aid;
        public double? cl;
        public double? ln;
        public double? pk;
        public double? k;
        /// <summary>Answer the radio (take the call dispatch is offering on a patrol shift).</summary>
        public double? ans;
        public double? sr;
        public double? crd;
        /// <summary>At a trunk: take this long gun, or put yours back (see `PlayerInput.trunkGun`).</summary>
        public string tg;
        /// <summary>Bandaging (held).</summary>
        public double? bd;
        /// <summary>Shove (held, plan 13).</summary>
        public double? sv;
        public double? jp;
        /// <summary>The player's own running count of inputs sent, so they can tell which the server has used.</summary>
        public double? q;
    }

    /// <summary>How hard the co-op server is working, for the lag readout.</summary>
    public sealed partial class ServerLoad
    {
        /// <summary>Average and worst time one server tick took over the last few seconds (ms).</summary>
        public double tickMs;
        public double tickMaxMs;
        /// <summary>Share of the tick budget (33 ms at 30 Hz) the average tick uses, 0..1+.</summary>
        public double busy;
        /// <summary>Ticks the server had to skip in the last few seconds because it fell behind.</summary>
        public double skipped;
        /// <summary>Rooms with a call under way.</summary>
        public double rooms;
    }

    /// <summary>
    /// One player's inputs between server ticks. Network jitter makes inputs arrive in bursts and
    /// gaps, so each tick takes the next one in order. In a gap the last input is held (still moving,
    /// still aiming) without repeating its presses. A backlog is squashed so a player who stalled
    /// catches up at once instead of lagging behind for the rest of the call.
    /// </summary>
    public sealed class InputQueue
    {
        private List<WireInput> queue = new List<WireInput>();

        private WireInput last = new WireInput { y = 0, p = 0 };

        /// <summary>The highest input count (`q`) taken so far.</summary>
        public double acked = 0;

        public InputQueue(NozzleFightResult start = null)
        {
            if (start != null) this.last = new WireInput { y = Net.Round(start.yaw), p = Net.Round(start.pitch) };
        }

        public void Push(WireInput input)
        {
            this.queue.Add(input);
            while (this.queue.Count > InputQueue.MAX)
            {
                var a = this.queue.At(0);
                var b = this.queue.At(1);
                this.queue.Splice(0, 2, new List<WireInput> { Net.MergePresses(a, b) });
            }
        }

        /// <summary>The input that counts for this tick.</summary>
        public WireInput Take()
        {
            var next = this.queue.Shift();
            if (next != null)
            {
                this.last = next;
                if (next.q != null && next.q.Value > this.acked) this.acked = next.q.Value;
                return next;
            }
            return Net.Hold(this.last);
        }

        public double size
        {
            get
            {
                return this.queue.Count;
            }
        }

        /// <summary>
        /// About a third of a second of input. It was 4: a burst of inputs after a hiccup on the line got
        /// squashed together, so the server walked you less far than your screen did, and you snapped
        /// back (rubberbanding).
        /// </summary>
        public static double MAX = 10;
    }

    public static class Net
    {
        /// <summary>
        /// The co-op wire protocol, shared by the game server and the browser.
        ///
        /// The sim is deterministic, so the server streams each tick's inputs rather than the world:
        /// every client steps the same world from them. The server is still the authority. It decides
        /// which input counts for each officer on each tick, sends a state hash once a second, and sends
        /// a full snapshot to a client that has drifted or just joined.
        /// </summary>
        public const double NET_VERSION = 1;

        /// <summary>The server hung up because the same player joined again on a newer line: don't fight over the seat.</summary>
        public const double TAKEN_OVER = 4001;

        /// <summary>Server ticks per state hash.</summary>
        public const double HASH_EVERY = 30;

        internal static double Round(double v) => Js.Round(v * 10000) / 10000;

        public static WireInput ToWire(PlayerInput input)
        {
            var w = new WireInput { y = Round(input.yaw), p = Round(input.pitch) };
            if (Js.Truthy(input.move.x)) w.mx = Round(input.move.x);
            if (Js.Truthy(input.move.z)) w.mz = Round(input.move.z);
            if (input.sprint) w.s = 1;
            if (input.crouchToggle) w.c = 1;
            if (input.aim) w.a = 1;
            if (input.fire) w.f = 1;
            if (input.weapon != null) w.w = input.weapon;
            if (input.reload) w.r = 1;
            if (input.flashlightToggle) w.fl = 1;
            if (Js.Truthy(input.command)) w.cmd = input.command;
            if (Js.Truthy(input.ask)) w.ak = input.ask;
            if (input.firm == true) w.fm = 1;
            if (input.interact) w.i = 1;
            if (input.aid) w.aid = 1;
            if (input.clear) w.cl = 1;
            if (Js.Truthy(input.lean)) w.ln = Round(input.lean.Value);
            if (input.peek == true) w.pk = 1;
            if (input.kick == true) w.k = 1;
            if (input.answer == true) w.ans = 1;
            if (input.siren == true) w.sr = 1;
            if (input.carRadio == true) w.crd = 1;
            if (Js.Truthy(input.trunkGun)) w.tg = input.trunkGun;
            if (input.bandage == true) w.bd = 1;
            if (input.shove == true) w.sv = 1;
            if (input.jump == true) w.jp = 1;
            return w;
        }

        public static PlayerInput FromWire(WireInput w)
        {
            var input = new PlayerInput {
                move = new XZ { x = w.mx ?? 0, z = w.mz ?? 0 },
                yaw = w.y,
                pitch = w.p,
                sprint = Js.Truthy(w.s),
                crouchToggle = Js.Truthy(w.c),
                aim = Js.Truthy(w.a),
                fire = Js.Truthy(w.f),
                reload = Js.Truthy(w.r),
                flashlightToggle = Js.Truthy(w.fl),
                interact = Js.Truthy(w.i),
                aid = Js.Truthy(w.aid),
                clear = Js.Truthy(w.cl),
            };
            if (w.w != null) input.weapon = w.w;
            if (Js.Truthy(w.cmd)) input.command = w.cmd;
            if (Js.Truthy(w.ak)) input.ask = w.ak;
            if (Js.Truthy(w.fm)) input.firm = true;
            if (Js.Truthy(w.ln)) input.lean = w.ln;
            if (Js.Truthy(w.pk)) input.peek = true;
            if (Js.Truthy(w.k)) input.kick = true;
            if (Js.Truthy(w.ans)) input.answer = true;
            if (Js.Truthy(w.sr)) input.siren = true;
            if (Js.Truthy(w.crd)) input.carRadio = true;
            if (Js.Truthy(w.tg)) input.trunkGun = w.tg;
            if (Js.Truthy(w.bd)) input.bandage = true;
            if (Js.Truthy(w.sv)) input.shove = true;
            if (Js.Truthy(w.jp)) input.jump = true;
            return input;
        }

        /// <summary>The fields of an input that are a press, not a hold: they must count once, never twice or never.</summary>
        internal static readonly List<string> PRESSES = new List<string> {
            "c",
            "f",
            "r",
            "fl",
            "i",
            "aid",
            "cl",
            "pk",
            "k",
            "ans",
            "sr",
            "crd",
            "jp",
        };

        /// <summary>`b` with `a`'s presses carried over (so a squashed input keeps the shot or the order).</summary>
        internal static WireInput MergePresses(WireInput a, WireInput b)
        {
            var m = new WireInput(b);
            foreach (var k in PRESSES) if (Js.Truthy(a[k]) && !Js.Truthy(m[k])) m[k] = 1d;
            if (Js.Truthy(a.cmd) && !Js.Truthy(m.cmd)) m.cmd = a.cmd;
            if (Js.Truthy(a.ak) && !Js.Truthy(m.ak)) m.ak = a.ak;
            if (Js.Truthy(a.fm) && !Js.Truthy(m.fm)) m.fm = 1;
            if (Js.Truthy(a.tg) && !Js.Truthy(m.tg)) m.tg = a.tg;
            if (a.w != null && m.w == null) m.w = a.w;
            return m;
        }

        /// <summary>The held part of an input: movement, view, aim, sprint, lean, and the bandage and shove keys.</summary>
        internal static WireInput Hold(WireInput w)
        {
            var h = new WireInput { y = w.y, p = w.p };
            if (Js.Truthy(w.mx)) h.mx = w.mx;
            if (Js.Truthy(w.mz)) h.mz = w.mz;
            if (Js.Truthy(w.s)) h.s = 1;
            if (Js.Truthy(w.a)) h.a = 1;
            if (Js.Truthy(w.ln)) h.ln = w.ln;
            if (Js.Truthy(w.bd)) h.bd = 1;
            if (Js.Truthy(w.sv)) h.sv = 1;
            return h;
        }

        /// <summary>
        /// Steps a client's copy of the world by one server tick, exactly as the server did. Returns false
        /// when the server's state hash came with the tick and this world doesn't match it (ask for a
        /// `resync`), true otherwise.
        /// </summary>
        public static bool ApplyTick(World world, ServerMsg msg)
        {
            foreach (var name in msg.joins ?? new List<string>()) WorldRules.AddOfficer(world, name);
            foreach (var oi in msg.away ?? new List<double>()) WorldRules.SetOfficerAway(world, oi, true);
            foreach (var oi in msg.back ?? new List<double>()) WorldRules.SetOfficerAway(world, oi, false);
            WorldRules.StepAll(world, msg.inputs.ConvertAll(w => FromWire(w)));
            return msg.hash == null || msg.hash == WorldRules.StateHash(world);
        }

        /// <summary>`applyTick` for a co-op Patrol Shift: the same tick, stepped through the shift.</summary>
        public static bool ApplyShiftTick(Shift shift, ServerMsg msg)
        {
            foreach (var name in msg.joins ?? new List<string>()) ShiftSnapshotRules.AddShiftOfficer(shift, name);
            foreach (var oi in msg.away ?? new List<double>()) ShiftSnapshotRules.SetShiftOfficerAway(shift, oi, true);
            foreach (var oi in msg.back ?? new List<double>()) ShiftSnapshotRules.SetShiftOfficerAway(shift, oi, false);
            ShiftRules.StepShift(shift, msg.inputs.ConvertAll(w => FromWire(w)));
            return msg.hash == null || msg.hash == ShiftSnapshotRules.ShiftHash(shift);
        }
    }
}
