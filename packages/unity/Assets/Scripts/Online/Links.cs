using System;
using System.Collections.Generic;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// What makes the links: Net/VoiceUnity.cs (Unity's WebRTC package), or whatever takes its place.
    public interface ILinkHost
    {
        /// `servers`: the browser's `iceServers`, as JSON.
        void Open(int id, string servers);
        void Talk(int id);
        void Listen(int id);
        void Offer(int id, int ask);
        void Answer(int id, int ask);
        void Local(int id, int ask, string type, string sdp);
        void Remote(int id, int ask, string type, string sdp);
        bool Ice(int id, string candidate, string mid, int line);
        /// The next thing that happened, as JSON {id, what, more}; null when there is no more.
        string Take();
        void Close(int id);
    }

    /// Their voice, as `IPeer.OnTrack` gives it: the mixer has it by this number already (`Mixer.Wire`).
    public sealed class LinkVoice { public int Line; }

    /// The links to all teammates (bridge/voice.ts): turns questions with a number into `IPeer`s with answers.
    public sealed class Links
    {
        readonly ILinkHost host;
        readonly Dictionary<int, Link> all = new Dictionary<int, Link>();
        int ids, asks;
        public Links(ILinkHost host) => this.host = host;

        /// `ice`: what `VoiceMix.IceConfig` gives.
        public IPeer Open(Json ice)
        {
            var l = new Link(this, ++ids);
            host.Open(l.Id, (ice.Field("iceServers") ?? Json.List()).ToString());
            return all[l.Id] = l;
        }

        /// At the start of a picture: what became of the links.
        public void Hear()
        {
            if (all.Count == 0) return;
            for (var s = host.Take(); s != null; s = host.Take())
            {
                var j = Json.Parse(s);
                if (all.TryGetValue((int)j["id"].Number, out var l)) l.Hear(j["what"].Text, j["more"]);
            }
        }

        sealed class Link : IPeer
        {
            readonly Links links;
            public readonly int Id;
            readonly Dictionary<int, (Action<Sdp> yes, Action<Exception> no)> waits = new Dictionary<int, (Action<Sdp>, Action<Exception>)>();
            public Link(Links links, int id) => (this.links, Id) = (links, id);
            ILinkHost Host => links.host;

            public string State { get; private set; } = "new";
            public Sdp Local { get; private set; }
            public Action<Json> OnIce { get; set; }
            public Action<object> OnTrack { get; set; }

            void Ask(Action<int> how, Action<Sdp> yes, Action<Exception> no)
            {
                if (State == "closed") { no(new InvalidOperationException("this link is closed")); return; }
                var ask = ++links.asks;
                waits[ask] = (yes, no);
                try { how(ask); }
                catch (Exception e) { waits.Remove(ask); no(e); }
            }
            public void Talk(IMicStream mic) => Host.Talk(Id);
            public void ListenOnly() => Host.Listen(Id);
            public void CreateOffer(Action<Sdp> yes, Action<Exception> no) => Ask(ask => Host.Offer(Id, ask), yes, no);
            public void CreateAnswer(Action<Sdp> yes, Action<Exception> no) => Ask(ask => Host.Answer(Id, ask), yes, no);
            public void SetLocal(Sdp d, Action yes, Action<Exception> no)
            {
                // Its first addresses may be there before Unity says that it is done.
                Local = d;
                Ask(ask => Host.Local(Id, ask, d.Type, d.Text), _ => yes(), no);
            }
            public void SetRemote(Sdp d, Action yes, Action<Exception> no) => Ask(ask => Host.Remote(Id, ask, d.Type, d.Text), _ => yes(), no);
            public void AddIce(Json c, Action yes, Action<Exception> no)
            {
                if (State != "closed" && !Host.Ice(Id, c["candidate"]?.Text, c["sdpMid"]?.Text, (int)(c.Field("sdpMLineIndex")?.Number ?? 0)))
                    no(new InvalidOperationException("no such address"));
                else yes();
            }
            public void Close()
            {
                if (State == "closed") return;
                State = "closed";
                links.all.Remove(Id);
                waits.Clear();
                Host.Close(Id);
            }

            public void Hear(string what, Json more)
            {
                if (what == "ice") OnIce?.Invoke(more);
                else if (what == "state") State = more.Text;
                else if (what == "track") OnTrack?.Invoke(new LinkVoice { Line = Id });
                else
                {
                    var ask = (int)more["ask"].Number;
                    if (!waits.TryGetValue(ask, out var w)) return;
                    waits.Remove(ask);
                    if (what == "yes") w.yes(new Sdp { Type = more["type"]?.Text ?? "", Text = more["sdp"]?.Text ?? "" });
                    else w.no(new InvalidOperationException(more["why"]?.Text));
                }
            }
        }
    }
}
