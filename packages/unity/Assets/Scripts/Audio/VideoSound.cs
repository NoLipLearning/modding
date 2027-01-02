using System;
using System.Collections.Generic;
using System.Linq;
using System.Threading.Tasks;
using Newtonsoft.Json.Linq;
using PaidLeave.Replay;
using PaidLeave.Talk;

namespace PaidLeave.GameSound
{
    /// What the incident video makes sound with: the video says what happens in the words of a recording, and this asks the same
    /// sounds as the live game for it. Today: video/player.ts and the maps from a recording in audio/*.ts.
    public sealed class VideoSound : IVideoSound, IReplaySound, IToolSounds
    {
        readonly Engine all;
        readonly Turns turns;
        readonly VoiceStore own;
        readonly Func<Ground> ground;
        readonly Func<int> film;
        /// The video's own scene: it goes on beside the call's.
        readonly Scenery scenery;

        /// `own`: what the player said into the microphone. `ground`: what there is to fall on in the scene on show, null for none
        /// (the rules know). `film`: the number of the film that is being made (`Clips.Reel`).
        public VideoSound(Engine all, Turns turns, VoiceStore own, Func<Ground> ground, Func<int> film)
        {
            (this.all, this.turns, this.own, this.ground, this.film) = (all, turns, own, ground, film);
            scenery = new Scenery(all);
        }

        Sfx S => all.Sfx;
        Moments M => all.Moments;

        // ---- From a recording to what can be heard of it ----
        static V3 P(Replay.V3 p) => new V3(p.x, p.y, p.z);
        static V3? P(Replay.V3? p) => p is { } v ? P(v) : (V3?)null;
        static V3 P(JToken p) => new V3((double)p["x"], (double?)p["y"] ?? 0, (double)p["z"]);
        static V3? Spot(JToken p) => p is JObject o && o["x"] != null ? P(o) : (V3?)null;
        /// There, and not false, nought or empty.
        static bool Yes(JToken v)
        {
            switch (v?.Type)
            {
                case null: case JTokenType.Null: case JTokenType.Undefined: return false;
                case JTokenType.Boolean: return (bool)v;
                case JTokenType.Integer: case JTokenType.Float: return (double)v != 0;
                case JTokenType.String: return ((string)v).Length > 0;
                default: return true;
            }
        }
        static bool Number(JToken v) => v != null && (v.Type == JTokenType.Integer || v.Type == JTokenType.Float);
        static double D(JToken v) => Number(v) ? (double)v : 0;
        /// A name; some things are named by a number.
        static string Word(JToken v) => v == null ? null : v.Type == JTokenType.String ? (string)v : Number(v) ? v.ToString(Newtonsoft.Json.Formatting.None) : null;
        static IEnumerable<JToken> Each(JToken list) => list is JArray a ? a : Enumerable.Empty<JToken>();
        /// A list of numbers, which a recording may also have as `{"0":...}`.
        static double[] Numbers(JToken v) => v is JArray a ? a.Select(D).ToArray() : v is JObject o ? o.Properties().Select(x => D(x.Value)).ToArray() : new double[0];

        internal static Happening Heard(Ev e) => new Happening
        {
            type = e.type, t = e.t, oi = e.oi, si = e.si, id = e.id, by = e.by, who = e.who, dur = e.dur ?? 0,
            at = Spot(e.Other("at")), pos = P(e.pos), p = Spot(e.Other("p")),
            cue = Word(e.Other("cue")), how = Word(e.Other("how")), phase = Word(e.Other("phase")), kind = Word(e.Other("kind")),
            target = Word(e.Other("target")), what = Word(e.Other("what")), words = Word(e.Other("words")), to = Word(e.Other("to")),
            later = Yes(e.Other("later")) ? "y" : null,
            dead = Yes(e.Other("dead")), burst = Yes(e.Other("burst")), body = Yes(e.Other("body")), hit = Yes(e.Other("hit")),
            hard = Yes(e.Other("hard")), held = Yes(e.Other("held")),
            man = Number(e.Other("man")) ? (int)D(e.Other("man")) : (int?)null,
            n = (int)D(e.Other("n")), left = (int)D(e.Other("left")),
        };
        static List<Car> CarsOf(Frame f) => (f.cars ?? new List<Replay.Car>()).Select(c => new Car
        {
            pos = P(c.pos), yaw = c.yaw, speed = c.speed ?? 0, drift = D(c.Other("drift")), hand = Yes(c.Other("hand")), siren = c.siren,
        }).ToList();
        static Dictionary<string, PieceState> StateOf(Frame f) =>
            f.pieces is JObject o ? o.Properties().ToDictionary(x => x.Name, x => new PieceState { set = (string)x.Value["set"], t = D(x.Value["t"]) }) : null;
        /// Everybody who is falling or down, whoever they are (director/src/limp.ts). A body is a list of places: the head, the neck
        /// and the hips come first.
        static IEnumerable<Falling> Down(Frame f)
        {
            const int neck = 3, hips = 6;
            var all = new List<Falling>();
            void Add(string id, double[] b) { if (b != null) all.Add(new Falling { id = id, neck = b[neck + 1], hips = new V3(b[hips], b[hips + 1], b[hips + 2]) }); }
            void Each<T>(string name, IEnumerable<T> list, Func<T, double[]> body) where T : class
            {
                var i = 0;
                foreach (var x in list ?? Enumerable.Empty<T>()) Add(name + ":" + i++, x == null ? null : body(x));
            }
            Each("officer", new[] { f.officer }.Concat(f.others ?? new List<Officer>()), x => x.body);
            Each("suspect", new[] { f.driver }.Concat(f.extras ?? new List<Suspect>()), x => x.ragdoll);
            Each("civ", f.civilians, x => x.body);
            Each("walker", f.walkers, x => x.body);
            Each("medic", f.ems?.medics, x => x.body);
            Each("handler", new[] { f.k9?.handler }, x => x.body);
            foreach (var m in f.fireCrew?.men ?? new List<FireCrew.Man>()) Add("fire:" + m.i, m.body);
            return all;
        }

        // ---- What is said ----
        public double Now => all.Wall;
        public void Narrate(string text, bool urgent, Action<double?> said) => all.Speech.Say(text, "narrator", urgent, then: s => said(s?.Seconds));
        public void Dispatch(string text) => all.Speech.Say(text, "dispatch", slot: "dispatch");
        public void StopSpeech() => all.Speech.Stop();
        public void SetSilenced(bool on) => S.Silence(on);
        public void ResetReactions() => all.Clips.ResetReactions();
        public void Listener(Replay.V3 at, Replay.V3 ahead, Replay.V3 up) => S.SetListener(P(at), P(ahead), P(up));

        public object OwnWords(string id, double t) => own.VoiceFor(id, t);
        public string OwnVoice => own.ReplayVoice;
        public void SayOwn(string text, object words, bool tape)
        {
            var c = ((Said)words).clip;
            if (tape) all.Clips.Pcm(c.samples, c.rate, 1, text);
            else all.Speech.Mic(text, c.samples, c.rate);
        }

        sealed class Line : IReplayClip
        {
            readonly Playing p;
            public Line(Playing p) => this.p = p;
            public void Stop() => p.Stop();
            public void Level(double k) => p.Level(k);
        }
        static Delivery How(Ev e) => new Delivery { take = Number(e.Other("take")) ? (int)D(e.Other("take")) : (int?)null, loud = Number(e.Other("loud")) ? D(e.Other("loud")) : (double?)null };
        IReplayClip IReplaySound.Play(string text, string voice, double volume, double? muffle, double rate, Replay.V3? at, double skip, string slot, Ev how, double within)
        {
            var p = all.Clips.Play(text, voice, volume, muffle, rate, P(at), skip, slot, null, How(how), within);
            return p == null ? null : new Line(p);
        }
        void IReplaySound.Fetch(string text, string voice, string slot, Ev how) => all.Clips.Soon(text, voice, slot, How(how));

        // ---- One sound ----
        public void Shot(Replay.V3? at) => S.Shot(P(at));
        public void Boom(Replay.V3? at) => S.Boom(P(at));
        public void Taser() => S.Taser();
        public void Spray() => S.Spray();
        public void Extinguisher() => S.Extinguisher();
        public void Punch(Replay.V3? at) => S.Punch(P(at));
        public void Radio(double seconds) => S.Radio(seconds);
        public void Crash(Replay.V3 at) => S.Crash(P(at));
        public void CarCrash(Replay.V3? at, double? speed) => S.CarCrash(P(at), speed ?? 12);
        public void CarGlass(Replay.V3? at) => S.CarGlass(P(at));
        public void Thud(Replay.V3? at) => S.Thud(P(at));
        public void Kick(Replay.V3? at) => S.Kick(P(at));
        public void Squeal(Replay.V3 at) => S.Voice(new[] { "fear_squeal", "hit_yelp_sharp", "pain_high_voice" }, P(at), 1, 0.3);
        public void StickyDoor(Replay.V3? at, string how) => S.StickyDoor(P(at), how);
        public void Door(Replay.V3? at, string kind, bool open, bool peek) => S.Door(P(at), kind == "gate", open, peek);
        public void Cuff(Replay.V3? at) => S.Cuff(P(at));
        public void CamOff() => S.CamOff();
        public void TasedScream(Replay.V3? at, double seconds) => S.TasedScream(P(at), seconds);
        public void Tyre(Replay.V3 at) => S.Tyre(P(at));
        public void Strip(Replay.V3 at) => S.Strip(P(at));
        public void Suit(string phase, Replay.V3? at, double size, string who) => S.Suit(phase, P(at), size, VoiceTone.Pick("suit/" + who));
        public void Whiz() => S.Whiz();
        public bool Scream(string slot, Replay.V3? at) => all.Clips.Reaction(slot, "scream", P(at));
        public void LastBreath(Replay.V3 at, string id) => M.LastBreath(P(at), VoiceTone.Pick(id));

        /// The tools say it by name: the sounds are the live game's.
        void IToolSounds.Tool(string name, double volume)
        {
            var T = all.Tools;
            switch (name)
            {
                case "tool:draw": T.Draw(); break;
                case "tool:holster": T.Holster(); break;
                case "tool:slideLock": T.SlideLock(); break;
                case "tool:slide": T.Slide(); break;
                case "tool:magOut": T.MagOut(); break;
                case "tool:magIn": T.MagIn(); break;
                case "tool:guard": T.Guard(); break;
                case "tool:taserArc": T.TaserArc(); break;
                case "tool:taserTick": T.TaserTick(); break;
                case "tool:wire": T.Wire(); break;
                default: T.Casing(name.Substring("tool:casing:".Length)); break;
            }
        }

        // ---- What happened ----
        public void SceneSound(Ev e) => M.Scene(Heard(e));
        public void EmsBoom(Ev e) => M.Boom(Heard(e));
        public void Animal(Ev e) => M.Raccoon(Heard(e));
        public void Fist(Ev e, Replay.V3? from, Replay.V3? to) => M.Fist(Heard(e), P(from), P(to));
        public void Small(Ev e, Replay.V3? at) => M.Small(Heard(e), P(at));
        public void FireEvent(Ev e, Replay.V3 ear, string incident) => scenery.Fire(Heard(e), P(ear), incident);
        public void FleetEvent(Ev e, bool own) => scenery.Fleet(Heard(e), own);
        public void FpvEvent(Ev e, int me) => scenery.Fpv(Heard(e), me);
        public void SwarmEvent(Ev e) => scenery.Swarm(Heard(e));

        // ---- What goes on ----
        VideoCall had;
        List<Piece> props;
        static Piece PropOf(VideoCall.Prop p) => p == null ? null : new Piece { id = p.id, model = p.model, pos = P(p.pos) };
        public void MusicStop() => scenery.StopMusic();
        public void Music(VideoCall.Prop speaker, Frame f, Replay.V3 ear) => scenery.Music(PropOf(speaker), speaker == null ? null : StateOf(f), P(ear));
        public void Cars(Frame f, bool held) => M.Cars(P(f.officer.pos), CarsOf(f), held);
        public void Pieces(VideoCall call, Frame f)
        {
            if (had != call) (had, props) = (call, call?.props.Select(PropOf).ToList());
            scenery.Pieces(props, StateOf(f), f.t);
        }
        public void Fires(Frame f) => scenery.Fires(new Around
        {
            t = f.t,
            fires = Each(f.fires).Select(x => new Around.Fire { x = D(x["x"]), y = D(x["y"]), z = D(x["z"]), own = Yes(x["own"]), @out = Number(x["out"]) ? D(x["out"]) : (double?)null }).ToList(),
            tyres = Each((f.fireWays as JObject)?["tyres"]).Select(x => new Around.Tyre { x = D(x["x"]), z = D(x["z"]), speed = D(x["speed"]) }).ToList(),
            foamy = Yes((f.fireWays as JObject)?["foamy"]),
            mess = (f.mess ?? new List<Mess>()).Select(x => new Around.Mess { kind = x.OtherText("kind"), age = x.age, x = x.OtherNumber("x") ?? 0, z = x.OtherNumber("z") ?? 0 }).ToList(),
            jets = Each(f.fireCrew?.jets).Select(x => new Around.Jet { x = D(x["x"]), z = D(x["z"]), man = (int)D(x["man"]) }).ToList(),
        });
        public void Fleet(Frame f)
        {
            if (!(f.fleet?.drones?.Count > 0)) return;
            scenery.Fleet(new Around { t = f.t, fleet = f.fleet.drones.Select(n => new Around.Drone { pos = P(n.pos), fixing = Number(n.Other("fixing")) ? D(n.Other("fixing")) : (double?)null }).ToList() });
        }
        static T Flight<T>(JToken n) where T : Around.Flight, new() =>
            new T { pos = P(n["pos"]), throttle = D(n["throttle"]), snow = D(n["snow"]), speed = D(n["speed"]), dead = Yes(n["dead"]), off = Yes(n["off"]) };
        public void Fpv(Frame f, int flown)
        {
            if (!(f.fpv is JObject n)) return;
            var fpv = Flight<Around.Fpv>(n);
            (fpv.phase, fpv.battery) = ((string)n["phase"], D(n["battery"]));
            if (n["wing"] is JArray wing) fpv.wing = wing.Select(Flight<Around.Flight>).ToList();
            scenery.Fpv(new Around { t = f.t, fpv = fpv }, flown);
        }
        public void Falls(Frame f) => scenery.Falls(f.t, Down(f), ground(), CarsOf(f));
        public void Swarm(Frame f, Replay.V3 ear)
        {
            if (!(f.swarm is JObject k)) return;
            scenery.Swarm(new Around
            {
                t = f.t,
                swarm = new Around.Swarm { phase = (string)k["phase"], at = D(k["at"]), hp = D(k["hp"]), n = (int)D(k["n"]), list = Numbers(k["list"]), gens = Yes(k["gens"]), deluge = Yes(k["deluge"]) },
            }, P(ear));
        }
        public void Chatter(Frame f)
        {
            var up = Numbers((f.critters as JObject)?["up"]);
            if (up.Length > 0) M.RaccoonChatter(up, f.t, P(f.officer.pos));
        }

        // ---- The sound of a clip ----
        /// The finished sound of a clip: the film of this number has all of it already.
        public sealed class Track { public int Film; public double Seconds; }
        sealed class ClipTape : IClipTape
        {
            readonly Engine all;
            readonly Reel reel;
            readonly double seconds;
            public ClipTape(Engine all, Reel reel, double seconds) => (this.all, this.reel, this.seconds) = (all, reel, seconds);
            public Task To(double at) { reel.To(at); return Task.CompletedTask; }
            public void Run(Action play) => reel.Run(play);
            public Task Settled()
            {
                if (all.Clips.Reading == 0) return Task.CompletedTask;
                var done = new TaskCompletionSource<bool>();
                all.Clips.Settled(() => done.TrySetResult(true));
                return done.Task;
            }
            public void Footage(bool on) => reel.Footage(on);
            public Task<object> Finish() { reel.End(); return Task.FromResult<object>(new Track { Film = reel.Id, Seconds = seconds }); }
            public void Cancel() => reel.End();
        }
        public IClipTape Tape(double seconds)
        {
            var reel = turns.Tape(film(), seconds);
            return reel == null ? null : new ClipTape(all, reel, seconds);
        }
    }
}
