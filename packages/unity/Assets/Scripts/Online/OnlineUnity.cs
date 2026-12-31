using System;
using UnityEngine;

namespace PaidLeave.Online
{
    /// Online play with the lines of Net/Sockets.cs and the files of Store/Store.cs under it. Make one when the game starts, call
    /// `Ring` once a picture before anything else, also while no call is on the screen, and dispose it on the way out.
    public sealed class OnlineUnity : IDisposable
    {
        readonly Sockets sockets = new Sockets();
        public readonly Alarms Clock = new Alarms();
        public readonly SavedSeats Seats;
        public readonly Coop Coop;

        /// `rulesNumber`: which rules this game has (build/version.mjs), said to the server when a line opens. `store`: the game's
        /// saves; whoever made them closes them.
        public OnlineUnity(CoopHooks hooks, IRules rules, Store store, string rulesNumber)
        {
            Clock.Fault = Debug.LogException;
            Seats = new SavedSeats(new Drawer(store, "session."), new Drawer(store, ""), () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            var host = new LineHost(sockets);
            Coop = new Coop(hooks, rules, url => new Line(host, Clock, url, rulesNumber), Clock, Seats, () => Server.Url(PageAddress.App));
            // The others play on while your window is behind another one: keep up with them.
            Application.runInBackground = true;
        }

        /// `now`: the picture's own clock in seconds, the same one everything else is drawn with.
        public void Ring(double now) => Clock.Ring(now);

        /// The game is being closed: typing the same code and name within ten minutes finds the same officer.
        public void Bye()
        {
            Seats.KeepForLater();
            Seats.ClearSeat();
        }

        public void Dispose() => sockets.Dispose();

        /// One of the browser's two stores; both are files in one folder, told apart by how their names start (bridge/store.ts).
        sealed class Drawer : IStore
        {
            readonly Store store;
            readonly string first;
            public Drawer(Store store, string first) => (this.store, this.first) = (store, first);
            public string Get(string name) => store.Get(first + name);
            public void Set(string name, string text) => store.Set(first + name, text);
            public void Remove(string name) => store.Remove(first + name);
        }

        sealed class LineHost : ILineHost
        {
            readonly Sockets to;
            public LineHost(Sockets to) => this.to = to;
            public int Open(string url) => to.Open(url);
            public void Send(int id, string text) => to.Send(id, text);
            public void Close(int id, int code, string why) => to.Close(id, code, why);
            public string Take(int id) => to.Take(id);
            public double Waited => to.Waited;
        }
    }

    /// The links of Net/VoiceUnity.cs (Unity's WebRTC package) for `Links`. Call `Links.Hear` once a picture.
    public sealed class LinkHostUnity : ILinkHost
    {
        readonly VoiceUnity to;
        public LinkHostUnity(VoiceUnity to) => this.to = to;
        public void Open(int id, string servers) => to.Open(id, servers);
        public void Talk(int id) => to.Talk(id);
        public void Listen(int id) => to.Listen(id);
        public void Offer(int id, int ask) => to.Offer(id, ask);
        public void Answer(int id, int ask) => to.Answer(id, ask);
        public void Local(int id, int ask, string type, string sdp) => to.Local(id, ask, type, sdp);
        public void Remote(int id, int ask, string type, string sdp) => to.Remote(id, ask, type, sdp);
        public bool Ice(int id, string candidate, string mid, int line) => to.Ice(id, candidate, mid, line);
        public string Take() => to.Take();
        public void Close(int id) => to.Close(id);
    }
}
