using System;
using System.Collections.Generic;
using System.Linq;
using System.Security.Cryptography;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// Where a seat is kept: the browser's `sessionStorage` or `localStorage`, in Unity a file (Store/Store.cs).
    public interface IStore
    {
        string Get(string name);
        void Set(string name, string text);
        void Remove(string name);
    }

    /// Your seat in a co-op room, kept so that a reload or a crash can take it back.
    public sealed class SavedSeat
    {
        internal readonly Json All;
        internal SavedSeat(Json all) => All = all;
        /// `mission` is what the room plays and `names` who is in it, host first: enough to open it again after a server restart.
        public SavedSeat(string code, string name, string key, bool lobby, Json mission, IEnumerable<string> names)
        {
            All = Json.Object(("code", code), ("name", name), ("key", key), ("lobby", lobby));
            if (mission != null) All["mission"] = mission;
            if (names != null) All["names"] = Json.List(names.Select(n => (Json)n));
        }
        public string Code => All.Said("code");
        public string Name => All.Said("name");
        public string Key => All.Said("key");
        /// You were in the room's lobby, not on a call.
        public bool Lobby => All.Field("lobby") is { IsTrue: true };
        public double At => All.Sum("at");
        public Json Mission => All.Field("mission");
        public List<string> Names => All.Field("names")?.Items.Select(n => n.Text).ToList();
        internal string Text(double now)
        {
            var j = All.Copy();
            j["at"] = now;
            return j.ToString();
        }
    }

    public sealed class SavedSeats
    {
        const string KeyName = "plpd.seat";
        /// The same seat for a game opened later: you left, or closed this one. Only one ever gets it.
        const string Left = "plpd.seatLeft";
        /// As long as the server keeps an empty room.
        public const double SeatMs = 10 * 60 * 1000;

        readonly IStore session, shared;
        readonly Func<double> date;
        readonly Func<int, byte[]> dice;

        /// Either store may be null: then a reload starts afresh. `date`: milliseconds since 1970. `dice`: bytes nobody can guess.
        public SavedSeats(IStore session, IStore shared, Func<double> date, Func<int, byte[]> dice = null)
        {
            (this.session, this.shared, this.date) = (session, shared, date);
            this.dice = dice ?? (n =>
            {
                var b = new byte[n];
                using (var r = RandomNumberGenerator.Create()) r.GetBytes(b);
                return b;
            });
        }

        // A store that is full or refuses: nothing to do about it.
        static void Try(Action f) { try { f(); } catch (Exception) { } }

        public void SaveSeat(SavedSeat seat) => Try(() => session?.Set(KeyName, seat.Text(date())));
        public void ClearSeat() => Try(() => session?.Remove(KeyName));

        public SavedSeat Saved()
        {
            var now = date();
            SavedSeat s = null;
            Try(() => s = Read(session, KeyName));
            return s?.Code != null && s.Name != null && s.Key != null && now - s.At < SeatMs ? s : null;
        }
        static SavedSeat Read(IStore from, string name) => from?.Get(name) is { } text && Json.Parse(text) is { IsObject: true } j ? new SavedSeat(j) : null;

        /// A secret for one seat.
        public string NewKey() => string.Concat(dice(16).Select(b => b.ToString("x2")));

        /// You are leaving (the button, or the game closes): typing the same name again finds your officer.
        public void KeepForLater() => KeepForLater(Saved());
        public void KeepForLater(SavedSeat seat)
        {
            var now = date();
            if (seat?.Code == null || seat.Name == null || seat.Key == null) return;
            Try(() => shared?.Set(Left, seat.Text(now)));
        }

        /// The secret of the seat left in room `code` under `name` ("Officer" may have been "Officer 2" there), once.
        public string TakeLeft(string code, string name)
        {
            var now = date();
            string key = null;
            Try(() =>
            {
                var s = Read(shared, Left);
                if (s == null || s.All["code"]?.Text != code || now - s.At >= SeatMs) return;
                var was = s.All["name"]?.Text;
                if (was == null || was != name && !Numbered(was, name)) return;
                shared.Remove(Left);
                key = s.All["key"]?.Text;
            });
            return key;
        }
        static bool Numbered(string was, string name) =>
            was.StartsWith(name + " ", StringComparison.Ordinal) && was.Length > name.Length + 1 && was.Skip(name.Length + 1).All(c => c >= '0' && c <= '9');
    }
}
