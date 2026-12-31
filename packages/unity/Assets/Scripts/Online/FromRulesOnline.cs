using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    // The wire part of packages/sim/src/net.ts. It belongs to the rules: when they are in C#, this file goes and online play asks them.

    /// What a player does in one tick (`PlayerInput` in sim/src/types.ts), as far as it goes over the wire.
    public sealed class PlayerInput
    {
        public double MoveX, MoveZ, Yaw, Pitch;
        public bool Sprint, CrouchToggle, Aim, Fire, Reload, FlashlightToggle, Interact, Aid, Clear;
        public int? Weapon;
        public string Command, Ask;
        public bool Firm;
        /// -1 left, 1 right.
        public double Lean;
        public bool Peek, Kick, Answer, Siren, CarRadio;
        /// "beanbag", "shotgun", "rifle" or "return".
        public string TrunkGun;
        public bool Bandage, Shove, Jump;
    }

    /// An input on the wire: every false, zero or missing field left out. Yaw and pitch are rounded to 1/10000.
    public sealed class WireInput
    {
        public double Y, P;
        public double? Mx, Mz, Ln, Q;
        public bool S, C, A, F, R, Fl, Fm, I, Aid, Cl, Pk, K, Ans, Sr, Crd, Bd, Sv, Jp;
        public int? W;
        public string Cmd, Ak, Tg;

        static double Round(double v) => Js.Round(v * 10000) / 10000;

        public static WireInput To(PlayerInput i) => new WireInput
        {
            Y = Round(i.Yaw), P = Round(i.Pitch),
            Mx = Some(i.MoveX), Mz = Some(i.MoveZ), Ln = Some(i.Lean),
            S = i.Sprint, C = i.CrouchToggle, A = i.Aim, F = i.Fire, W = i.Weapon, R = i.Reload, Fl = i.FlashlightToggle,
            Cmd = Word(i.Command), Ak = Word(i.Ask), Fm = i.Firm, I = i.Interact, Aid = i.Aid, Cl = i.Clear,
            Pk = i.Peek, K = i.Kick, Ans = i.Answer, Sr = i.Siren, Crd = i.CarRadio, Tg = Word(i.TrunkGun),
            Bd = i.Bandage, Sv = i.Shove, Jp = i.Jump,
        };
        /// A tiny push is not nothing: it goes over the wire as 0.
        static double? Some(double v) => v == 0 || double.IsNaN(v) ? (double?)null : Round(v);
        static string Word(string s) => string.IsNullOrEmpty(s) ? null : s;

        public PlayerInput From() => new PlayerInput
        {
            MoveX = Mx ?? 0, MoveZ = Mz ?? 0, Yaw = Y, Pitch = P,
            Sprint = S, CrouchToggle = C, Aim = A, Fire = F, Reload = R, FlashlightToggle = Fl, Interact = I, Aid = Aid, Clear = Cl,
            Weapon = W, Command = Cmd, Ask = Ak, Firm = Fm, Lean = Ln ?? 0, Peek = Pk, Kick = K, Answer = Ans, Siren = Sr, CarRadio = Crd,
            TrunkGun = Tg, Bandage = Bd, Shove = Sv, Jump = Jp,
        };

        /// In the order the browser game writes it.
        public Json ToJson()
        {
            var j = Json.Object(("y", Y), ("p", P));
            void Number(string name, double? v) { if (v is { } n) j[name] = n; }
            void One(string name, bool on) { if (on) j[name] = 1; }
            void Said(string name, string s) { if (s != null) j[name] = s; }
            Number("mx", Mx); Number("mz", Mz);
            One("s", S); One("c", C); One("a", A); One("f", F);
            Number("w", W);
            One("r", R); One("fl", Fl);
            Said("cmd", Cmd); Said("ak", Ak);
            One("fm", Fm); One("i", I); One("aid", Aid); One("cl", Cl);
            Number("ln", Ln);
            One("pk", Pk); One("k", K); One("ans", Ans); One("sr", Sr); One("crd", Crd);
            Said("tg", Tg);
            One("bd", Bd); One("sv", Sv); One("jp", Jp);
            Number("q", Q);
            return j;
        }

        public static WireInput Read(Json j)
        {
            bool On(string name) => j.Field(name) is { } v && (v.IsTrue || v.IsNumber && v.Number != 0);
            double? Number(string name) => j.Field(name) is { IsNumber: true } v ? v.Number : (double?)null;
            return new WireInput
            {
                Y = j.Sum("y"), P = j.Sum("p"), Mx = Number("mx"), Mz = Number("mz"), Ln = Number("ln"), Q = Number("q"), W = (int?)Number("w"),
                S = On("s"), C = On("c"), A = On("a"), F = On("f"), R = On("r"), Fl = On("fl"), Fm = On("fm"), I = On("i"), Aid = On("aid"), Cl = On("cl"),
                Pk = On("pk"), K = On("k"), Ans = On("ans"), Sr = On("sr"), Crd = On("crd"), Bd = On("bd"), Sv = On("sv"), Jp = On("jp"),
                Cmd = j.Said("cmd"), Ak = j.Said("ak"), Tg = j.Said("tg"),
            };
        }
    }

    /// One server tick: add officers for `Joins`, then who dropped out and who came back, then step with `Inputs`.
    public sealed class ServerTick
    {
        public List<WireInput> Inputs;
        /// Per officer, the last input count (`q`) the server has used.
        public List<double> Acks;
        public List<string> Joins;
        public List<int> Away, Back;
        /// Once a second: what the server's world adds up to.
        public string Hash;

        public static ServerTick Read(Json m)
        {
            List<int> Who(string name) => m.Field(name)?.Items.Select(x => (int)x.Number).ToList() ?? new List<int>();
            return new ServerTick
            {
                Inputs = m["inputs"].Items.Select(WireInput.Read).ToList(),
                Acks = m["acks"].Items.Select(x => x.Number).ToList(),
                Joins = m.Field("joins")?.Items.Select(x => x.Text).ToList() ?? new List<string>(),
                Away = Who("away"), Back = Who("back"),
                Hash = m.Field("hash")?.Text,
            };
        }
    }

    public static class FromRulesOnline
    {
        public const int NetVersion = 1;
        /// The server hung up because the same player joined again on a newer line: don't fight over the seat.
        public const int TakenOver = 4001;

        /// Steps a copy of the world by one server tick, exactly as the server did. False when the server's sum came with the
        /// tick and this world does not add up to it (ask for a resync).
        public static bool ApplyTick(IRules rules, IWorld w, ServerTick m)
        {
            foreach (var name in m.Joins) rules.AddOfficer(w, name);
            foreach (var oi in m.Away) rules.SetOfficerAway(w, oi, true);
            foreach (var oi in m.Back) rules.SetOfficerAway(w, oi, false);
            rules.StepAll(w, m.Inputs.Select(i => i.From()).ToList());
            return m.Hash == null || m.Hash == rules.StateHash(w);
        }

        /// The same for a co-op Patrol Shift.
        public static bool ApplyShiftTick(IRules rules, IShift s, ServerTick m)
        {
            foreach (var name in m.Joins) rules.AddShiftOfficer(s, name);
            foreach (var oi in m.Away) rules.SetShiftOfficerAway(s, oi, true);
            foreach (var oi in m.Back) rules.SetShiftOfficerAway(s, oi, false);
            rules.StepShift(s, m.Inputs.Select(i => i.From()).ToList());
            return m.Hash == null || m.Hash == rules.ShiftHash(s);
        }
    }
}
