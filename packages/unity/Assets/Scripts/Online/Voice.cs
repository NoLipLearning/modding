using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    /// The microphone itself.
    public interface IMicrophone
    {
        bool Supported { get; }
        /// Asks the player for it, without echo and hiss and evened out where the computer can. One of the two is called, on the game's thread.
        void Ask(Action<IMicStream> yes, Action<Exception> no);
    }

    /// The parts a teammate's voice goes through before it is heard: gain, low-pass and panner into the game's own sound bus,
    /// and beside them a gain into the shoulder radio.
    public sealed class VoiceRoute
    {
        public double Prox = 0, Radio = 0;
        public string Filter = "lowpass";
        public double Cutoff = VoiceMix.OpenCutoff, Q = 0.7;
        /// Distance is in the gain; the panner only gives direction.
        public string Panning = "HRTF", Distance = "linear";
        public double Rolloff = 0;
    }

    /// One teammate's voice in the mixer. `at` is the mixer's time, `slide` how slowly it gets there (`setTargetAtTime`).
    public interface IVoiceSpeaker
    {
        void Prox(double gain, double at, double slide);
        void Muffle(double cutoff, double at, double slide);
        void Radio(double gain, double at, double slide);
        void Place(double x, double y, double z);
        void Disconnect();
    }

    /// The game's sound, as far as voices need it (audio/sfx.ts).
    public interface IVoiceSound
    {
        /// Is there sound yet (`audioGraph()`)? And its clock in seconds.
        bool On { get; }
        double Time { get; }
        /// The click of a radio key, pressed or let go.
        void Squelch(bool on);
        /// Past everything that films: a friend never agreed to be on a bug video. Null while there is no sound yet.
        IVoiceSpeaker Attach(object voice, VoiceRoute route);
        /// The bug clip hears you whenever your teammates can.
        void AddMicToClip(IMicStream mic, Func<bool> live);
    }

    /// How a link is doing, for the voice panel and for checks.
    public sealed class VoiceInfo
    {
        public string Id, State;
        public bool Audio, RadioOn, Muted;
        public double Volume;
        public Mix Mix;
    }

    /// Voice between the players on a co-op call: an audio link to each teammate, set up through the game server. Their voice
    /// comes from where their officer stands and fades with distance; while they hold the radio key it also comes over your
    /// shoulder radio, at full volume, with the radio's squelch and filter.
    public sealed class Voice
    {
        /// Hold to talk on the radio (everyone hears you, wherever they are).
        public const string RadioKey = "KeyN";
        /// Mutes or unmutes your microphone.
        public const string MuteKey = "KeyM";

        sealed class Peer
        {
            public string Id;
            /// Names the ring: an answer to an older ring is not for this link.
            public string N;
            public IPeer Link;
            public IVoiceSpeaker Speaker;
            public bool RadioOn;
            /// Last mix applied.
            public Mix Mix = new Mix { Cutoff = VoiceMix.OpenCutoff };
        }

        readonly IRoom coop;
        readonly IRules rules;
        readonly Func<IWorld> world;
        readonly Func<IPeer> link;
        readonly IMicrophone microphone;
        readonly IVoiceSound sound;
        readonly Func<bool> typing;
        readonly Func<string> ring;

        /// In the order they came.
        readonly List<Peer> peers = new List<Peer>();
        IMicStream mic;
        bool active, ready;
        readonly List<(string from, Json data)> early = new List<(string, Json)>();
        /// Your volume for each teammate and whom you muted, by name (ids change when someone rejoins).
        readonly Dictionary<string, double> volumes = new Dictionary<string, double>();
        readonly HashSet<string> mutedNames = new HashSet<string>();

        /// `link` opens a new link (`Links.Open`). `typing`: the player is writing in a text field, so keys are letters.
        /// `ring` makes a name no other ring has.
        public Voice(IRoom coop, IRules rules, Func<IWorld> world, Func<IPeer> link, IMicrophone microphone, IVoiceSound sound, Func<bool> typing, Func<string> ring = null)
        {
            (this.coop, this.rules, this.world, this.link) = (coop, rules, world, link);
            (this.microphone, this.sound, this.typing) = (microphone, sound, typing);
            this.ring = ring ?? (() => Guid.NewGuid().ToString("N").Substring(0, 11));
        }

        public MicState MicState { get; private set; }
        public bool SelfMuted { get; private set; }
        public bool Talking { get; private set; }

        string NameOf(string id) => coop.Players.FirstOrDefault(x => x.Id == id)?.Name ?? id;
        Peer Find(string id) => peers.Find(p => p.Id == id);
        void Send(string to, Json s) => coop.Signal(to, s);
        static Json Named(Json s, string n)
        {
            if (n != null) s["n"] = n;
            return s;
        }

        Peer PeerOf(string id, string n = null)
        {
            n = n ?? ring();
            var had = Find(id);
            if (had != null) return had;
            var p = new Peer { Id = id, N = n, Link = link() };
            peers.Add(p);
            if (mic != null) p.Link.Talk(mic);
            else p.Link.ListenOnly();
            p.Link.OnIce = c => Send(id, Json.Object(("kind", "ice"), ("c", c), ("n", n)));
            // Routes their voice to the speakers, in the air and on the radio, past everything that films.
            p.Link.OnTrack = voice => { if (p.Speaker == null) p.Speaker = sound.Attach(voice, new VoiceRoute()); };
            return p;
        }

        static void Quiet(Exception e) { }

        /// Rings a teammate: the offer goes out, unless the link was dropped meanwhile.
        void Ring(string id)
        {
            var p = PeerOf(id);
            p.Link.CreateOffer(offer => Tell(p, offer, p.N, Nothing), Quiet);
        }
        static void Nothing() { }

        /// Your own side of the link is `d`: set it, then send it.
        void Tell(Peer p, Sdp d, string n, Action done) => p.Link.SetLocal(d, () =>
        {
            if (Find(p.Id) == p) Send(p.Id, Named(Json.Object(("kind", "sdp"), ("sdp", p.Link.Local.ToJson())), n));
            done();
        }, _ => done());

        /// Ends the link to a teammate, so the next one starts clean.
        void Drop(string id)
        {
            var p = Find(id);
            if (p == null) return;
            Close(p);
            peers.Remove(p);
        }
        static void Close(Peer p)
        {
            p.Link.Close();
            p.Speaker?.Disconnect();
        }

        /// Voice set-up data from another player (`CoopHooks.OnSignal`).
        public void OnSignal(string from, Json data) => Take(from, data, Nothing);

        /// `done` is called once this message is dealt with, well or badly.
        void Take(string from, Json s, Action done)
        {
            try
            {
                if (Heard(from, s, done)) done();
            }
            catch (Exception) { done(); }
        }
        /// False when it calls `done` itself, later.
        bool Heard(string from, Json s, Action done)
        {
            if (!active) return true;
            if (!ready)
            {
                early.Add((from, s));
                return true;
            }
            var kind = s["kind"]?.Text;
            var n = s["n"]?.Text;
            if (kind == "hello")
            {
                // "My voice just started": whoever rings first rings (again), as the first ring may have found nobody.
                if (!VoiceMix.CallsFirst(coop.Id, from)) return true;
                Drop(from);
                Ring(from);
                return true;
            }
            if (kind == "radio")
            {
                var r = PeerOf(from);
                var on = s.Field("on") is { IsTrue: true };
                if (on != r.RadioOn && !Muted(r.Id)) sound.Squelch(on);
                r.RadioOn = on;
                return true;
            }
            if (kind == "sdp" && s["sdp"]["type"]?.Text == "offer")
            {
                // A new ring (they came back, or rang again): the link from the old one is dead.
                Drop(from);
                var made = PeerOf(from, n);
                made.Link.SetRemote(Sdp.From(s["sdp"]), () => made.Link.CreateAnswer(answer => Tell(made, answer, n, done), _ => done()), _ => done());
                return false;
            }
            var p = Find(from);
            if (p == null || p.N != n) return true;
            if (kind == "sdp") p.Link.SetRemote(Sdp.From(s["sdp"]), done, _ => done());
            else p.Link.AddIce(s["c"], done, _ => done());
            return false;
        }

        /// The room changed: links to every teammate in it, and drops links to anyone who left.
        public void Sync()
        {
            if (!active || !ready) return;
            var others = coop.Players.Where(x => x.Id != coop.Id).Select(x => x.Id).ToList();
            foreach (var id in peers.Select(p => p.Id).ToList()) if (!others.Contains(id)) Drop(id);
            foreach (var id in others)
                if (Find(id) == null)
                {
                    if (VoiceMix.CallsFirst(coop.Id, id)) Ring(id);
                    else PeerOf(id);
                }
        }

        void SetTalking(bool on)
        {
            if (on == Talking || !active) return;
            Talking = on;
            sound.Squelch(on);
            foreach (var p in peers.ToList()) Send(p.Id, Json.Object(("kind", "radio"), ("on", on)));
        }

        /// The keys, by the names a browser gives them (`KeyN`).
        public void KeyDown(string code, bool repeat = false)
        {
            if (!active || typing() || repeat) return;
            if (code == RadioKey) SetTalking(true);
            if (code == MuteKey)
            {
                SelfMuted = !SelfMuted;
                if (mic != null) mic.Enabled = !SelfMuted;
            }
        }
        public void KeyUp(string code)
        {
            if (code == RadioKey) SetTalking(false);
        }
        /// The game's window is behind another one.
        public void Blur() => SetTalking(false);

        /// Starts voice for a co-op call: asks for the microphone once, then links to everyone.
        public void Start()
        {
            if (active) { Sync(); return; }
            active = true;
            if (mic == null && MicState != MicState.Denied)
            {
                if (!microphone.Supported) MicState = MicState.Unsupported;
                else
                {
                    MicState = MicState.Asking;
                    microphone.Ask(m =>
                    {
                        try
                        {
                            mic = m;
                            MicState = MicState.On;
                            m.Enabled = !SelfMuted;
                            // Not while you are muted.
                            sound.AddMicToClip(m, () => m.Enabled);
                        }
                        catch (Exception) { MicState = MicState.Denied; }
                        Begin();
                    }, _ =>
                    {
                        MicState = MicState.Denied;
                        Begin();
                    });
                    return;
                }
            }
            Begin();
        }

        void Begin()
        {
            if (!active) return;
            ready = true;
            Sync();
            var waiting = early.ToList();
            early.Clear();
            // Whoever rang before this voice was on is not going to ring again by themselves: say hello.
            var rang = waiting.Where(s => s.data["kind"]?.Text == "sdp").Select(s => s.from).ToList();
            foreach (var x in coop.Players.ToList())
                if (x.Id != coop.Id && !rang.Contains(x.Id) && !VoiceMix.CallsFirst(coop.Id, x.Id)) Send(x.Id, Json.Object(("kind", "hello")));
            // One after the other: the next waits until the one before is dealt with.
            void Next(int i)
            {
                if (i < waiting.Count) Take(waiting[i].from, waiting[i].data, () => Next(i + 1));
            }
            Next(0);
        }

        /// Per frame: each teammate's volume from where their officer is and whether they are on the radio.
        public void Update()
        {
            var w = world();
            if (w == null || !sound.On || !active) return;
            var me = w.Officer;
            foreach (var p in peers)
            {
                var oi = coop.Players.FirstOrDefault(x => x.Id == p.Id)?.Oi ?? -1;
                var o = oi >= 0 && oi < w.Officers.Count ? w.Officers[oi] : null;
                var dist = o != null ? Num.Hypot(o.Pos.x - me.Pos.x, o.Pos.z - me.Pos.z) : double.PositiveInfinity;
                // Only worth a look when they are close enough to hear at all.
                var walled = o != null && dist < VoiceMix.Far && VoiceMix.WalledOff(rules, w, me, o);
                p.Mix = VoiceMix.TeammateMix(dist, p.RadioOn, Muted(p.Id), o?.Alive ?? true, walled, Volume(p.Id));
                if (p.Speaker == null) continue;
                var t = sound.Time;
                p.Speaker.Prox(p.Mix.Prox, t, 0.05);
                // A gentle slide, so stepping through a doorway opens the voice up instead of clicking.
                p.Speaker.Muffle(p.Mix.Cutoff, t, 0.12);
                p.Speaker.Radio(p.Mix.Radio, t, 0.02);
                if (o != null) p.Speaker.Place(o.Pos.x, o.Crouch ? 1.0 : 1.6, o.Pos.z);
            }
        }

        public void Stop()
        {
            active = false;
            ready = false;
            SetTalking(false);
            foreach (var p in peers) Close(p);
            peers.Clear();
            early.Clear();
        }

        /// Mutes or unmutes one teammate for you (by name, so it holds before the call and after a rejoin).
        public void Mute(string id, bool on)
        {
            if (on) mutedNames.Add(NameOf(id));
            else mutedNames.Remove(NameOf(id));
        }
        public bool Muted(string id) => mutedNames.Contains(NameOf(id));
        /// Your volume for one teammate, 0 to 2 (kept by name for the rest of the session).
        public void SetVolume(string id, double v) => volumes[NameOf(id)] = VoiceMix.ClampVolume(v);
        public double Volume(string id) => volumes.TryGetValue(NameOf(id), out var v) ? v : 1;

        /// What is wrong with voice right now, in words ("" when nothing is).
        public string Trouble() => active ? VoiceMix.VoiceTrouble(MicState, peers.Select(p => (NameOf(p.Id), p.Link.State))) : "";

        public List<VoiceInfo> Info() => peers.Select(p => new VoiceInfo
        {
            Id = p.Id, State = p.Link.State, Audio = p.Speaker != null, RadioOn = p.RadioOn, Muted = Muted(p.Id), Volume = Volume(p.Id), Mix = p.Mix,
        }).ToList();
    }
}
