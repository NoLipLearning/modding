using System;
using System.Collections.Generic;
using System.Linq;
using Microsoft.ClearScript;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;
using Unity.WebRTC;
using UnityEngine;

namespace PaidLeave
{
    /// Friends' voices: Unity's side of bridge/voice.ts, which finds it as `hosts.voice`. The only file that knows Unity's WebRTC
    /// package, so another one can take its place. It speaks what browsers speak, so a friend may play in one.
    /// Only ever used from the game's own thread, except where it says so.
    public sealed class VoiceUnity : IDisposable
    {
        sealed class Friend
        {
            public RTCPeerConnection Link;
            public AudioStreamTrack Mine;
            public GameObject Speaker;
            public Wire Wire;
        }
        readonly Dictionary<int, Friend> friends = new();
        readonly List<(int id, int ask, AsyncOperationBase does)> asked = new();
        readonly Queue<string> news = new();
        readonly Mixer mixer;
        readonly Transform under;
        /// A check: only this computer, so no server is asked which address the world sees.
        readonly bool home;
        readonly float[] block = new float[8192];

        public VoiceUnity(Mixer mixer, Transform under, bool home)
        {
            (this.mixer, this.under, this.home) = (mixer, under, home);
            AudioSettings.OnAudioConfigurationChanged += Changed;
        }
        /// Other speakers, or the same after a sleep: Unity stops everything that played.
        void Changed(bool other)
        {
            foreach (var f in friends.Values) if (f.Speaker) f.Speaker.GetComponent<AudioSource>().Play();
        }

        /// For online play that runs as a script. The one in C# (Online/) needs no script engine: it takes the plain one above.
        public VoiceUnity(V8ScriptEngine js, Mixer mixer, Transform under, bool home) : this(mixer, under, home)
        {
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("voice", this);
        }

        void Tell(int id, string what, object more) => news.Enqueue(JsonConvert.SerializeObject(new { id, what, more }));

        /// `servers`: the browser's `iceServers`.
        public void Open(int id, string servers)
        {
            var set = new RTCConfiguration
            {
                iceServers = home ? Array.Empty<RTCIceServer>() : JArray.Parse(servers).Select(s => new RTCIceServer
                {
                    urls = s["urls"] is JArray all ? all.Select(u => (string)u).ToArray() : new[] { (string)s["urls"] },
                    username = (string)s["username"],
                    credential = (string)s["credential"],
                }).ToArray(),
            };
            var f = friends[id] = new Friend { Link = new RTCPeerConnection(ref set) };
            f.Link.OnIceCandidate = c => Tell(id, "ice", new { candidate = c.Candidate, sdpMid = c.SdpMid, sdpMLineIndex = c.SdpMLineIndex });
            // Not what it is told: the news that an old link closed reaches the next one, which often lies at the same address.
            f.Link.OnConnectionStateChange = _ => Tell(id, "state", f.Link.ConnectionState.ToString().ToLowerInvariant());
            f.Link.OnTrack = e => { if (e.Track is AudioStreamTrack t) Hear(id, f, t); };
        }

        void Hear(int id, Friend f, AudioStreamTrack track)
        {
            if (f.Speaker) return;
            // The package hands the sound over where Unity's speakers ask for it. There it goes to our own mixer, which knows
            // distance, walls and the radio, and the speaker itself stays silent.
            f.Wire = mixer.Wire(id);
            f.Speaker = new GameObject("Friend " + id);
            f.Speaker.transform.SetParent(under, false);
            var source = f.Speaker.AddComponent<AudioSource>();
            (source.spatialBlend, source.loop, source.bypassEffects) = (0, true, false);
            source.SetTrack(track);
            var wire = f.Wire;
            // On the sound card's thread.
            track.onReceived += (data, wide, rate) => { wire.Write(data, wide); Array.Clear(data, 0, data.Length); };
            source.Play();
            Tell(id, "track", null);
        }

        /// The microphone goes to this friend too; without it they are only listened to.
        public void Talk(int id)
        {
            var f = friends[id];
            f.Link.AddTrack(f.Mine = new AudioStreamTrack());
        }
        public void Listen(int id) => friends[id].Link.AddTransceiver(TrackKind.Audio, new RTCRtpTransceiverInit { direction = RTCRtpTransceiverDirection.RecvOnly });

        /// What the microphone heard, for everybody at once.
        public void Say(ITypedArray<float> pcm, double rate)
        {
            var n = (int)Math.Min((ulong)block.Length, pcm.Length);
            pcm.Read(0, (ulong)n, block, 0);
            Say(block, n, rate);
        }
        /// The same from C#: the first `n` of `pcm`.
        public void Say(float[] pcm, int n, double rate)
        {
            foreach (var f in friends.Values) f.Mine?.SetData(new ReadOnlySpan<float>(pcm, 0, n), 1, (int)rate);
        }

        static RTCSessionDescription Sdp(string type, string sdp) => new() { type = Enum.Parse<RTCSdpType>(type, true), sdp = sdp };
        public void Offer(int id, int ask) => asked.Add((id, ask, friends[id].Link.CreateOffer()));
        public void Answer(int id, int ask) => asked.Add((id, ask, friends[id].Link.CreateAnswer()));
        public void Local(int id, int ask, string type, string sdp) { var d = Sdp(type, sdp); asked.Add((id, ask, friends[id].Link.SetLocalDescription(ref d))); }
        public void Remote(int id, int ask, string type, string sdp) { var d = Sdp(type, sdp); asked.Add((id, ask, friends[id].Link.SetRemoteDescription(ref d))); }
        public bool Ice(int id, string candidate, string mid, int line) =>
            string.IsNullOrEmpty(candidate) || friends[id].Link.AddIceCandidate(new RTCIceCandidate(new RTCIceCandidateInit { candidate = candidate, sdpMid = mid, sdpMLineIndex = line }));

        /// The next thing that happened, as JSON; null when there is no more.
        public string Take()
        {
            for (var i = 0; i < asked.Count; i++)
            {
                var (id, ask, does) = asked[i];
                if (!does.IsDone) continue;
                asked.RemoveAt(i--);
                if (does.IsError) Tell(id, "no", new { ask, why = does.Error.message });
                else if (does is RTCSessionDescriptionAsyncOperation d) Tell(id, "yes", new { ask, type = d.Desc.type.ToString().ToLowerInvariant(), d.Desc.sdp });
                else Tell(id, "yes", new { ask });
            }
            return news.Count > 0 ? news.Dequeue() : null;
        }

        /// For checks: how loud every friend was since the last time, and how many holes there were in what they said.
        public string Heard() => string.Join(", ", friends.Values.Where(f => f.Wire != null).Select(f => $"{f.Wire.Loudest():0.00} ({f.Wire.Holes} holes)"));

        public void Close(int id)
        {
            if (!friends.Remove(id, out var f)) return;
            asked.RemoveAll(a => a.id == id);
            f.Link.OnIceCandidate = null;
            f.Link.OnConnectionStateChange = null;
            f.Link.OnTrack = null;
            f.Link.Close();
            f.Link.Dispose();
            f.Mine?.Dispose();
            if (f.Speaker) UnityEngine.Object.Destroy(f.Speaker);
            mixer.Unwire(id);
        }
        public void Dispose() { AudioSettings.OnAudioConfigurationChanged -= Changed; foreach (var id in friends.Keys.ToArray()) Close(id); }
    }
}
