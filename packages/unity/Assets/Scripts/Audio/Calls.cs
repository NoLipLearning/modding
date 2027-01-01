using System;
using System.Collections.Generic;
using System.Globalization;
using System.Linq;
using Newtonsoft.Json;
using Newtonsoft.Json.Linq;

namespace PaidLeave.GameSound
{
    /// What of the sound card a picture needs. Outside Unity a check has its own.
    public interface ISoundCard : ISoundHost
    {
        double Now { get; }
        /// This picture's orders, for the mixer everybody hears.
        void Post(double[] orders);
        /// A clip that is being made gets a mixer of its own; it is told to go on `until` that many seconds.
        void TapeOn(int reel);
        void TapePost(int reel, double[] orders, double until);
        /// Recordings that are in and sounds that are over since the last picture, for this engine only.
        IEnumerable<(int id, int length, int channels)> Arrived();
        IEnumerable<int> Ended();
    }

    /// The door to the sounds for as long as the game around them is still the browser's (bridge/nativeSound.ts): everything a
    /// picture wants to be heard comes in one call, as a list of `[name, ...]`, and what it needs to know goes back the same way.
    /// It goes when the rules and the menus are C#: they call the sounds themselves.
    public sealed class Calls
    {
        /// The rest of one call.
        readonly struct Args
        {
            readonly JArray a;
            public Args(JArray a) => this.a = a;
            public bool Has(int i) => i + 1 < a.Count && a[i + 1].Type != JTokenType.Null;
            public JToken this[int i] => i + 1 < a.Count ? a[i + 1] : null;
            public double D(int i, double or = 0) => Has(i) ? (double)a[i + 1] : or;
            public double? Maybe(int i) => Has(i) ? (double)a[i + 1] : (double?)null;
            public int N(int i, int or = 0) => Has(i) ? (int)a[i + 1] : or;
            public long? Pick(int i) => Has(i) ? (long)(double)a[i + 1] : (long?)null;
            public bool B(int i) => Has(i) && (bool)a[i + 1];
            public string S(int i) => Has(i) ? (string)a[i + 1] : null;
            public V3? At(int i) => Has(i) ? Place(a[i + 1]) : (V3?)null;
            public V3 Spot(int i) => Place(a[i + 1]);
            public T Get<T>(int i) => Has(i) ? a[i + 1].ToObject<T>() : default;
            public static V3 Place(JToken t) => new V3((double)t[0], (double)t[1], (double)t[2]);
        }
        sealed class Mic : Sfx.IMic
        {
            public bool Plugged { get; set; } = true;
            public bool Live { get; set; }
            public int Line { get; set; }
        }
        /// The world as the rules have it: they answer how something is heard, `g,cutoff,x,y,z`, and what space a place is in.
        sealed class World : IWorldEars
        {
            public Func<V3, V3, double[]> Hears;
            public Func<double, double, int> Spaces;
            public Heard Heard(V3 ear, V3 from)
            {
                var h = Hears(ear, from);
                return new Heard { Gain = h[0], Cutoff = h[1], At = new V3(h[2], h[3], h[4]) };
            }
            public Space SpaceAt(double x, double z) => (Space)Spaces(x, z);
        }

        readonly Engine all;
        readonly ISoundCard card;
        readonly World world;
        readonly Dictionary<string, Func<Args, JToken>> does = new Dictionary<string, Func<Args, JToken>>();
        /// Each part of the game that makes scenes has its own: the call, and its video.
        readonly Dictionary<int, Scenery> sceneries = new Dictionary<int, Scenery>();
        /// Speakers by the number the rules' own have, for as long as something is said from there.
        readonly Dictionary<int, WeakReference<Speaker>> speakers = new Dictionary<int, WeakReference<Speaker>>();
        /// `x,y,z,number`: the same number is the same somebody, who may have walked on.
        Speaker Who(JToken t)
        {
            if (t == null || t.Type == JTokenType.Null) return null;
            var id = (int)t[3];
            if (!speakers.TryGetValue(id, out var r) || !r.TryGetTarget(out var who)) speakers[id] = new WeakReference<Speaker>(who = new Speaker());
            who.At = Args.Place(t);
            return who;
        }
        readonly Dictionary<int, CarRadio> radios = new Dictionary<int, CarRadio>();
        readonly Dictionary<int, TownZones> towns = new Dictionary<int, TownZones>();
        readonly Dictionary<int, ToolCues> cues = new Dictionary<int, ToolCues>();
        readonly Dictionary<int, IReadOnlyList<Piece>> props = new Dictionary<int, IReadOnlyList<Piece>>();
        readonly Dictionary<int, Ground> grounds = new Dictionary<int, Ground>();
        readonly Dictionary<int, Mic> mics = new Dictionary<int, Mic>();
        readonly Dictionary<int, (Playing line, Desk desk, double until)> playing = new Dictionary<int, (Playing, Desk, double)>();
        readonly Dictionary<int, float[]> spoken = new Dictionary<int, float[]>();
        readonly Dictionary<int, Reel> reels = new Dictionary<int, Reel>();
        /// The mouths that move, and which of their lines the other side has by number.
        readonly Dictionary<LipTrack, int> tracks = new Dictionary<LipTrack, int>();
        JArray news = new JArray();
        readonly List<(int id, int length, int channels)> come = new List<(int, int, int)>();
        int trackIds, adIds;
        double? game;
        Reel onto;
        /// The town's noises while all the other sounds are still today's.
        Desk alone;

        public Calls(Engine all, ISoundCard card, Func<V3, V3, double[]> hears, Func<double, double, int> spaces)
        {
            (this.all, this.card) = (all, card);
            world = new World { Hears = hears, Spaces = spaces };
            all.Ledger.Clock = () => game;
            List();
        }

        /// The samples of somebody who spoke into their own microphone: too many for the list. A call that follows names `id`.
        public void Say(int id, float[] pcm) => spoken[id] = pcm;

        /// Everything a picture wants, in order. `ms`: its own clock. `game`: seconds into the call; not a number: there is none.
        /// `first`: a new picture begins. `over`: that was all of it, and what comes back is the news of the picture. Else somebody
        /// waits for the answer to the last call, and that comes back.
        public string Do(bool first, double ms, double game, string calls, bool over)
        {
            Starts(first, ms, game);
            JToken answer = null;
            foreach (var c in Read(calls)) answer = One((JArray)c);
            return over ? Over() : answer?.ToString(Formatting.None) ?? "null";
        }
        /// The same with what comes with every picture as numbers, `[what, how many, ...]`: a text of it took longer to read than the
        /// sounds took to make. `Listed`: here comes the next one of `calls`, which is empty when there are none.
        public string Do(bool first, double ms, double game, double[] numbers, int filled, string calls, bool over)
        {
            Starts(first, ms, game);
            var answer = Mixed(numbers, filled, calls);
            return over ? Over() : answer?.ToString(Formatting.None) ?? "null";
        }
        /// A whole picture of only numbers. What it is on the sound's clock; not a number: there is something to tell, `Told` has it.
        public double Quick(bool first, double ms, double game, double[] numbers, int filled)
        {
            Starts(first, ms, game);
            Mixed(numbers, filled, "");
            End();
            return news.Count > 0 || tracks.Count > 0 || all.Mouths.Slots.Any() ? double.NaN : card.Now;
        }
        void Starts(bool first, double ms, double game)
        {
            if (first) Begin(ms);
            this.game = double.IsNaN(game) ? (double?)null : game;
        }
        string Over()
        {
            End();
            return Told();
        }
        /// The news of the picture, and whose mouths are open.
        public string Told()
        {
            var reply = new JObject { ["now"] = card.Now, ["mouths"] = Mouths(), ["news"] = news };
            news = new JArray();
            return reply.ToString(Formatting.None);
        }
        /// A new picture, `ms` on its own clock. After it whatever is C# asks the sounds itself, then comes `End`.
        public void Begin(double ms)
        {
            all.Tick(ms);
            var now = card.Now;
            if (all.Sfx.Desk != null) all.Sfx.Desk.Now = now;
            if (alone != null) alone.Now = now;
            come.AddRange(card.Arrived());
            foreach (var id in card.Ended())
                if (all.Sfx.Desk?.Ended(id) != true && alone?.Ended(id) != true)
                    foreach (var r in reels.Values) if (r.Ended(id)) break;
        }
        /// That was all of the picture: the mixer gets it.
        public void End()
        {
            if (all.Sfx.Desk?.Take() is { } orders) card.Post(orders);
            if (alone?.Take() is { } more) card.Post(more);
            // A recording that is in, and what somebody waited for, is for the next picture, as it is in a browser.
            foreach (var (id, length, channels) in come) all.Arrived(id, length, channels);
            come.Clear();
            all.Settle();
        }
        /// The sound of the clip with this number, `seconds` long; null while the game has no sound.
        public Reel Tape(int id, double seconds)
        {
            var r = Reel.Open(all, card, id, seconds);
            if (r == null) return null;
            foreach (var old in reels.Where(x => x.Value.Over).Select(x => x.Key).ToList()) reels.Remove(old);
            return reels[id] = r;
        }
        // Whole numbers and broken ones come out of a JSON text as they went in; a date in somebody's line is no date here.
        static JArray Read(string calls)
        {
            using var r = new JsonTextReader(new System.IO.StringReader(calls)) { DateParseHandling = DateParseHandling.None, FloatParseHandling = FloatParseHandling.Double };
            return JArray.Load(r);
        }
        /// These numbers are bridge/nativeSound.ts's too.
        const int Listed = 0, Ears = 1, Walls = 2, Around = 3, Alarms = 4, Hum = 5, Walks = 6, Town = 7, Ads = 8;
        static readonly string[] Names = { "", "listener", "acoustics", "cars", "alarms", "sfx.tripHum", "walks", "town.update", "radio.update" };
        JToken Mixed(double[] n, int filled, string calls)
        {
            var texts = calls.Length > 0 ? Read(calls) : null;
            JToken answer = null;
            for (int i = 0, text = 0; i < filled; i += 2 + (int)n[i + 1])
            {
                var (what, at) = ((int)n[i], i + 2);
                answer = what == Listed ? One((JArray)texts[text++]) : One(Names[what], () => { Steady(what, n, at); return null; });
            }
            return answer;
        }
        void Steady(int what, double[] n, int i)
        {
            V3 P(int at) => new V3(n[i + at], n[i + at + 1], n[i + at + 2]);
            switch (what)
            {
                case Ears: all.Sfx.SetListener(P(0), P(3), P(6)); break;
                case Walls: all.Acoustics.Tick(world, P(0)); break;
                case Around:
                    var cars = new Car[(int)n[i + 4]];
                    for (var c = 0; c < cars.Length; c++)
                    {
                        var k = 5 + c * 8;
                        cars[c] = new Car { pos = P(k), yaw = n[i + k + 3], speed = n[i + k + 4], drift = n[i + k + 5], hand = n[i + k + 6] != 0, siren = n[i + k + 7] != 0 };
                    }
                    all.Moments.Cars(P(0), cars, n[i + 3] != 0);
                    break;
                case Alarms: all.Sfx.HoldAlarms(n[i] != 0); break;
                case Hum: all.Sfx.TripHum(n[i]); break;
                case Walks: Walked((int)n[i], P(1)); break;
                case Town: if (towns.TryGetValue((int)n[i], out var t)) t.Update(n[i + 1], n[i + 2] != 0); break;
                case Ads: Radio((int)n[i]).Update(n[i + 1], n[i + 2], n[i + 3] != 0, n[i + 4] != 0); break;
            }
        }
        void Walked(int id, V3 to)
        {
            if (speakers.TryGetValue(id, out var r) && r.TryGetTarget(out var who)) who.At = to;
            else
            {
                speakers.Remove(id);
                news.Add(new JArray("quiet", id));
            }
        }
        /// A check hears what was asked for.
        public Action<string> Asked;
        JToken One(JArray call)
        {
            var name = (string)call[0];
            return One(name, () => does.TryGetValue(name, out var f) ? f(new Args(call)) : throw new ArgumentException("the sounds have no " + name));
        }
        JToken One(string name, Func<JToken> f)
        {
            Asked?.Invoke(name);
            JToken answer = null;
            void Now() => answer = f();
            try
            {
                if (onto != null) onto.Run(Now);
                else Now();
            }
            catch (Exception e) { all.Wrong(e); }
            return answer;
        }

        JArray Mouths()
        {
            var list = new JArray();
            var used = new HashSet<LipTrack>();
            foreach (var slot in all.Mouths.Slots)
            {
                var s = all.Mouths.Speaking(slot).Value;
                var id = 0;
                if (s.Track != null)
                {
                    used.Add(s.Track);
                    if (!tracks.TryGetValue(s.Track, out id))
                    {
                        tracks[s.Track] = id = ++trackIds;
                        news.Add(new JArray("track", id, JObject.FromObject(s.Track)));
                    }
                }
                list.Add(new JArray(slot, all.Mouths.Read(slot), s.At, s.Rough, s.Rate, id));
            }
            foreach (var t in tracks.Keys.Where(t => !used.Contains(t)).ToList()) { news.Add(new JArray("untrack", tracks[t])); tracks.Remove(t); }
            return list;
        }

        static T Of<T>(Dictionary<int, T> all, int id, Func<T> make) => all.TryGetValue(id, out var x) ? x : all[id] = make();
        static JToken Out(V3? p) => p is { } v ? new JObject { ["x"] = v.x, ["y"] = v.y, ["z"] = v.z } : null;
        static JToken Out(Spoken s) => s == null ? JValue.CreateNull() : new JValue(s.Seconds);
        static JObject Out(Ledger.Entry e)
        {
            var o = new JObject { ["game"] = e.game, ["wall"] = e.wall, ["kind"] = e.kind, ["speaker"] = e.speaker };
            void Put(string name, JToken v) { if (v != null && v.Type != JTokenType.Null) o[name] = v; }
            Put("text", e.text); Put("key", e.key); Put("slot", e.slot); Put("actor", e.actor); Put("bus", e.bus);
            Put("gain", e.gain); Put("seconds", e.seconds); Put("at", Out(e.at)); Put("bearing", e.bearing); Put("distance", e.distance);
            Put("side", e.side); Put("muffled", e.muffled);
            return o;
        }

        void On(string name, Action<Args> f) => does.Add(name, a => { f(a); return null; });
        void Ask(string name, Func<Args, JToken> f) => does.Add(name, f);

        void List()
        {
            var S = all.Sfx;
            var K = all.Speech;
            var M = all.Moments;
            var T = all.Tools;

            // The game's own part of it.
            On("init", a => S.Begin(card.Now));
            On("volumes", a =>
            {
                var v = S.Volumes;
                S.SetVolumes(new Volumes { master = a.D(0, v.master), sfx = a.D(1, v.sfx), radio = a.D(2, v.radio), voice = a.D(3, v.voice), music = a.D(4, v.music) });
            });
            On("scene", a => S.SetScene((Scene)Enum.Parse(typeof(Scene), a.S(0), true)));
            On("silence", a => S.Silence(a.B(0)));
            On("listener", a => S.SetListener(a.Spot(0), a.Spot(1), a.Spot(2)));
            On("alarms", a => S.HoldAlarms(a.B(0)));
            On("sting", a => S.Sting(a.S(0)));
            On("acoustics", a => all.Acoustics.Tick(world, a.Spot(0)));
            Ask("occlusion", a => { var h = all.Acoustics.At(a.S(0), a.Spot(1)); return new JObject { ["gain"] = h.Gain, ["cutoff"] = h.Cutoff, ["at"] = Out(h.At) }; });
            On("sexes", a => all.Tone.Tell(a.S(0), a.S(1), a.Get<string[]>(2), ((JArray)a[3]).Select(c => ((string)c[0], (string)c[1])).ToList()));
            Ask("record", a => S.Record());
            On("mics", a =>
            {
                foreach (var m in (JArray)a[0])
                {
                    var mic = Of(mics, (int)m[0], () => { var x = new Mic { Line = (int)m[3] }; S.AddMicToClip(x); return x; });
                    (mic.Plugged, mic.Live) = ((bool)m[1], (bool)m[2]);
                    if (!mic.Plugged) mics.Remove((int)m[0]);
                }
                S.UpdateClipMics();
            });
            Ask("friends", a => S.FriendGraph() is { } f ? new JArray(f.bus.Id, f.radio.Id) : null);
            Ask("graph", a => S.Graph is { } g ? new JArray(g.bus.Id, g.radio.Id, g.dry.Id) : null);

            // For the developer menu and checks.
            Ask("levels", a => new JObject { ["scene"] = S.Scene.ToString().ToLowerInvariant(), ["ambience"] = S.Levels.ambience, ["music"] = S.Levels.music, ["musicLoaded"] = S.Levels.loaded });
            Ask("samples", a => new JObject { ["listed"] = all.Samples.Stats.listed, ["ready"] = all.Samples.Stats.ready, ["played"] = new JArray(all.Samples.Stats.played) });
            Ask("clips", a => new JObject { ["listed"] = all.Clips.Stats.listed, ["ready"] = all.Clips.Stats.ready, ["decodedBytes"] = all.Clips.Stats.bytes });
            Ask("ledger", a => new JArray(all.Ledger.Entries.Select(Out)));
            Ask("log", a => new JArray(S.Log));
            Ask("summary", a => JObject.FromObject(all.Ledger.Sum(a.Maybe(0))));
            Ask("voicesLine", a => all.Ledger.VoicesLine());
            On("clearLedger", a => all.Ledger.Clear());
            On("markCall", a => all.Ledger.MarkCall());

            // What is said.
            On("walks", a => Walked(a.N(0), a.Spot(1)));
            On("say", a =>
            {
                var id = a.N(0);
                K.Say(a.S(1), a.S(2), a.B(3), a.D(4, 1), Who(a[5]), a.S(6), s => news.Add(new JArray("spoken", id, Out(s))), a.B(7) ? s => news.Add(new JArray("again", id, Out(s))) : (Action<Spoken>)null);
            });
            On("sayOnCue", a =>
            {
                var mic = a.Has(9) && spoken.TryGetValue(a.N(9), out var pcm) ? (pcm, a.D(10)) : ((float[], double)?)null;
                if (mic != null) spoken.Remove(a.N(9));
                K.OnCue(a.S(0), a.S(1), a.D(2), a.D(3, 1), Who(a[4]), a.D(5, 1), a.S(6), a.B(7), a.B(8), mic, a.Get<Delivery>(11));
            });
            Ask("sayAside", a => K.Aside(a.S(0), a.S(1), a.D(2, 1), Who(a[3]), a.S(4)));
            On("cutSpeech", a => K.Cut(a.S(0) == "radio"));
            On("skipRadio", a => K.SkipRadio());
            On("stopSpeech", a => K.Stop());
            On("talkOver", a => K.TalkOver());
            Ask("sceneIsTalking", a => K.Talking);
            Ask("reaction", a => all.Clips.Reaction(a.S(0), a.S(1), a.At(2), a.D(3, 0.9), a.Maybe(4)));
            On("mouths.clear", a => all.Mouths.Clear());
            On("resetReactions", a => all.Clips.ResetReactions());
            On("soon", a =>
            {
                var id = a.N(0);
                void Tell(bool ok) => news.Add(new JArray("soon", id, ok));
                if (!all.Clips.Soon(a.S(1), a.S(2), a.S(3), a.Get<Delivery>(4), Tell)) Tell(false);
            });
            // True: there is nothing to wait for.
            Ask("settled", a => { var id = a.N(0); if (all.Clips.Reading == 0) return true; all.Clips.Settled(() => news.Add(new JArray("settled", id))); return false; });
            Ask("play", a => Kept(a.N(0), all.Clips.Play(a.S(1), a.S(2), a.D(3), a.Maybe(4), a.D(5, 1), Who(a[6]), a.D(7), a.S(8), a.S(9), a.Get<Delivery>(10), a.D(11, double.PositiveInfinity))));
            Ask("pcm", a =>
            {
                if (!spoken.TryGetValue(a.N(1), out var pcm)) return null;
                spoken.Remove(a.N(1));
                return Kept(a.N(0), all.Clips.Pcm(pcm, a.D(2), a.D(3), a.S(4)));
            });
            On("play.stop", a => { if (playing.TryGetValue(a.N(0), out var p)) { p.line.Stop(); playing.Remove(a.N(0)); } });
            On("play.level", a => { if (playing.TryGetValue(a.N(0), out var p)) p.line.Level?.Invoke(a.D(1)); });

            // What happens.
            On("scene.event", a => M.Scene(a.Get<Happening>(0), a.At(1)));
            On("small", a => M.Small(a.Get<Happening>(0), a.At(1)));
            On("lastBreath", a => M.LastBreath(a.Spot(0), a.Pick(1)));
            On("boomSound", a => M.Boom(a.Get<Happening>(0)));
            On("fist", a => M.Fist(a.Get<Happening>(0), a.At(1), a.At(2)));
            On("raccoon", a => M.Raccoon(a.Get<Happening>(0)));
            On("raccoonChatter", a =>
            {
                M.RaccoonChatter(a.Get<double[]>(0), a.D(1), a.Spot(2));
                news.Add(new JArray("chat", M.NextChat));
            });
            On("cars", a => M.Cars(a.Has(0) ? a.Spot(0) : default, a.Get<List<Car>>(1), a.B(2)));

            // What goes on from picture to picture. The first number says whose it is.
            Scenery At(Args a) => Of(sceneries, a.N(0), () => new Scenery(all));
            On("fire.event", a => At(a).Fire(a.Get<Happening>(1), a.Spot(2), a.S(3)));
            On("fire", a => At(a).Fires(a.Get<Around>(1)));
            On("fleet.event", a => At(a).Fleet(a.Get<Happening>(1), a.B(2)));
            On("fleet", a => At(a).Fleet(a.Get<Around>(1)));
            On("fpv.event", a => At(a).Fpv(a.Get<Happening>(1), a.N(2)));
            On("fpv", a => At(a).Fpv(a.Get<Around>(1), a.N(2)));
            On("swarm.event", a => At(a).Swarm(a.Get<Happening>(1)));
            On("swarm", a => At(a).Swarm(a.Get<Around>(1), a.Spot(2)));
            // The pieces of a scene never change once it stands, so they come once and are named by number.
            On("props", a => props[a.N(0)] = a.Get<List<Piece>>(1));
            On("pieces", a => At(a).Pieces(a.Has(1) && props.TryGetValue(a.N(1), out var p) ? p : null, a.Get<Dictionary<string, PieceState>>(2), a.D(3)));
            On("music", a => At(a).Music(a.Has(1) ? new Piece { id = a.S(1), pos = a.Spot(2) } : null, a.Has(3) ? new Dictionary<string, PieceState> { [a.S(1)] = new PieceState { set = a.S(3) } } : null, a.Spot(4), a.B(5)));
            On("music.stop", a => At(a).StopMusic());
            On("ground", a => grounds[a.N(0)] = new Ground(a.Get<List<Ground.Block>>(1), a.Get<List<Ground.Edge>>(2)));
            On("falls", a => At(a).Falls(a.D(1), ((JArray)a[2]).Select(b => new Falling { id = (string)b[0], neck = (double)b[1], hips = new V3((double)b[2], (double)b[3], (double)b[4]) }),
                a.Has(3) && grounds.TryGetValue(a.N(3), out var g) ? g : null, a.Get<List<Car>>(4) ?? new List<Car>()));
            On("radio.update", a => Radio(a.N(0)).Update(a.D(1), a.D(2), a.B(3), a.B(4)));
            On("radio.stop", a => Radio(a.N(0)).Stop());
            Ask("radio.now", a => Radio(a.N(0)).Now);
            On("town", a => towns[a.N(0)] = new TownZones(all, a.Get<List<TownZones.Zone>>(1)));
            On("town.update", a => { if (towns.TryGetValue(a.N(0), out var t)) t.Update(a.D(1), a.B(2)); });
            // The same with today's sounds around it: which part they come out of, where its ears are, and whether the game is on.
            On("town.alone", a =>
            {
                alone ??= new Desk(all.Host, all.Numbers) { Now = card.Now };
                if (towns.TryGetValue(a.N(0), out var t)) t.Update(a.D(1), a.B(2), alone, alone.Theirs(a.N(3)), a.Spot(4), a.B(5));
            });
            On("town.stop", a => { if (towns.TryGetValue(a.N(0), out var t)) t.Stop(); towns.Remove(a.N(0)); });

            // The hands and their tools.
            Ask("cues", a => new JArray(Of(cues, a.N(0), () => new ToolCues(T)).Update(a.Get<ToolState>(1), a.B(2))));
            On("cues.reset", a => Of(cues, a.N(0), () => new ToolCues(T)).Reset());
            On("tool.draw", a => T.Draw(a.At(0)));
            On("tool.holster", a => T.Holster(a.At(0)));
            On("tool.slideLock", a => T.SlideLock());
            On("tool.slide", a => T.Slide());
            On("tool.magOut", a => T.MagOut());
            On("tool.magIn", a => T.MagIn());
            On("tool.casing", a => T.Casing(a.S(0), a.At(1)));
            On("tool.taserArc", a => T.TaserArc());
            On("tool.taserTick", a => T.TaserTick());
            On("tool.wire", a => T.Wire(a.At(0)));
            On("tool.guard", a => T.Guard());

            // The sound of a clip. Its clock stands still until it is told to go on.
            Ask("tape", a => Tape(a.N(0), a.D(1)) != null);
            On("tape.on", a => onto = a.Has(0) ? Film(a.N(0)) : null);
            On("tape.to", a => Film(a.N(0))?.To(a.D(1)));
            On("tape.footage", a => Film(a.N(0))?.Footage(a.B(1)));
            On("tape.end", a => Film(a.N(0))?.End());

            // One sound by itself.
            void Here(string name, Action<V3?> f) => On("sfx." + name, a => f(a.At(0)));
            On("sfx.trafficHorn", a => S.TrafficHorn(a.Spot(0), a.B(1)));
            On("sfx.hitConfirm", a => S.HitConfirm());
            On("sfx.cardSlam", a => S.CardSlam());
            On("sfx.cardStamp", a => S.CardStamp());
            Here("shot", S.Shot); Here("boom", S.Boom); Here("tell", S.Tell); Here("phone", S.Phone); Here("fob", S.Fob);
            On("sfx.camOff", a => S.CamOff());
            Here("trimmer", S.Trimmer); Here("breadKnock", S.BreadKnock); Here("crinkle", S.Crinkle); Here("squish", S.Squish);
            Here("fireUp", S.FireUp); Here("fireBurn", S.FireBurn); Here("fireOut", S.FireOut); Here("shopBell", S.ShopBell); Here("taser", S.Taser);
            Ask("sfx.voice", a => S.Voice(a.Get<string[]>(0), a.At(1), a.D(2, 0.9), a.D(3), a.Pick(4)));
            On("sfx.tasedScream", a => S.TasedScream(a.At(0), a.D(1, 2.4), a.Pick(2)));
            Here("spray", S.Spray); Here("extinguisher", S.Extinguisher); Here("powder", S.Powder);
            On("sfx.tripHum", a => S.TripHum(a.D(0)));
            On("sfx.radio", a => S.Radio(a.D(0)));
            On("sfx.radioBed", a => S.RadioBed(a.B(0), a.B(1)));
            On("sfx.squelch", a => S.Squelch(a.B(0)));
            On("sfx.step", a => S.Step(a.S(0) ?? "grass"));
            Here("thud", S.Thud);
            On("sfx.fall", a => S.Fall((FallOn)Enum.Parse(typeof(FallOn), a.S(0), true), a.At(1)));
            Here("punch", S.Punch);
            On("sfx.swing", a => S.Swing(a.At(0), a.D(1)));
            On("sfx.carCrash", a => S.CarCrash(a.At(0), a.D(1, 12)));
            Here("cuff", S.Cuff);
            On("sfx.door", a => S.Door(a.At(0), a.S(1) == "gate", a.B(2), a.B(3)));
            On("sfx.stickyDoor", a => S.StickyDoor(a.At(0), a.S(1)));
            Here("kick", S.Kick); Here("locked", S.Locked); Here("tyre", S.Tyre); Here("skid", S.Skid); Here("crash", S.Crash); Here("glass", S.Glass);
            Here("carGlass", S.CarGlass); Here("alarm", S.Alarm); Here("crate", S.Crate);
            On("sfx.stockUp", a => S.StockUp());
            Here("fixed", S.Fixed); Here("strip", S.Strip); Here("clatter", S.Clatter); Here("horn", S.Horn);
            On("sfx.carHorn", a => S.CarHorn());
            On("sfx.hoverTick", a => S.HoverTick());
            On("sfx.click", a => S.Click());
            On("sfx.reload", a => S.Reload());
            On("sfx.whiz", a => S.Whiz());
            On("sfx.setEngine", a => S.SetEngine(a.D(0), a.D(1)));
            On("sfx.setSqueal", a => S.SetSqueal(a.D(0), a.D(1)));
            On("sfx.setSiren", a => S.SetSiren(a.D(0), a.At(1), a.D(2, 1)));
        }

        CarRadio Radio(int id) => Of(radios, id, () => new CarRadio(all, text =>
        {
            // Said here and now; the caption that belongs to it follows with the news.
            var ad = --adIds;
            news.Add(new JArray("ad", id, text, ad));
            all.Speech.Say(text, "narrator", then: s => news.Add(new JArray("spoken", ad, Out(s))));
        }));

        JToken Kept(int id, Playing p)
        {
            if (p == null) return null;
            var desk = all.Sfx.Desk;
            foreach (var old in playing.Where(x => x.Value.desk.Now > x.Value.until).Select(x => x.Key).ToList()) playing.Remove(old);
            playing[id] = (p, desk, desk.Now + p.Seconds + 1);
            return p.Seconds;
        }

        Reel Film(int id) => reels.TryGetValue(id, out var r) ? r : null;
    }
}
