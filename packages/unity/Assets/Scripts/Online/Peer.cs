using System;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// An offer or an answer, as browsers write them to each other.
    public sealed class Sdp
    {
        /// "offer" or "answer".
        public string Type;
        public string Text;
        public Json ToJson() => Json.Object(("type", Type), ("sdp", Text));
        public static Sdp From(Json j) => new Sdp { Type = j["type"]?.Text, Text = j["sdp"]?.Text };
    }

    /// Your microphone, once the player has allowed it.
    public interface IMicStream
    {
        /// Off: teammates hear silence.
        bool Enabled { get; set; }
    }

    /// One audio link to one teammate: what `RTCPeerConnection` is in a browser. Every answer comes on the game's own thread, and
    /// exactly one of `yes` and `no` is called (none after `Close`).
    public interface IPeer
    {
        /// "new", "connecting", "connected", "disconnected", "failed" or "closed".
        string State { get; }
        /// What the last `SetLocal` was given.
        Sdp Local { get; }
        /// An address to try: {"candidate","sdpMid","sdpMLineIndex"}, sent on as it is.
        Action<Json> OnIce { get; set; }
        /// Their voice arrives. What it is, only `IVoiceSound` knows.
        Action<object> OnTrack { get; set; }
        /// Your voice goes to them too, or you only listen.
        void Talk(IMicStream mic);
        void ListenOnly();
        void CreateOffer(Action<Sdp> yes, Action<Exception> no);
        void CreateAnswer(Action<Sdp> yes, Action<Exception> no);
        void SetLocal(Sdp d, Action yes, Action<Exception> no);
        void SetRemote(Sdp d, Action yes, Action<Exception> no);
        void AddIce(Json candidate, Action yes, Action<Exception> no);
        void Close();
    }
}
