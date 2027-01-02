using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Linq;
using PaidLeave.Items;
using PaidLeave.Online;
using PaidLeave.Sim;
using PaidLeave.Three;
using F = PaidLeave.Front;
using R = PaidLeave.Replay;
using S = PaidLeave.GameSound;
using T = PaidLeave.Talk;
using PlayerInput = PaidLeave.Sim.PlayerInput;
using V3 = PaidLeave.GameSound.V3;

namespace PaidLeave.Core
{
    /// One live call: stepping the rules, input, chest camera, sound, gore, display (client/src/play.ts, `createPlay`). What it draws and
    /// sounds with comes from outside (`PlayDeps` in PlayParts.cs); a part that isn't there yet is skipped.
    ///
    /// Play.cs: starting, stopping and the steps. PlayEvents.cs: what happened, seen and heard. PlayVoices.cs: who says what, and the
    /// captions. PlayHands.cs: the officer's hands and what is in them. PlayPicture.cs: one picture, in order.
    public sealed partial class Play
    {
        readonly PlayDeps d;
        readonly F.Wheel wheel = new F.Wheel();
        // The resolved key map, rebuilt only when the saved choices change.
        Dictionary<string, string> keysFrom;
        IReadOnlyDictionary<string, string> keyMap = F.Keys.Resolve(new Dictionary<string, string>());
        /// The last thing voice control heard, and whether it became an order (shown for a moment).
        (string text, double at, bool ok)? heard;
        readonly T.VoiceCommands voice;
        /// Mic mode: hold the mic key and say the order; your own voice plays as the officer's line.
        readonly T.Mic mic;
        readonly PlayVoiceWarmer warmSpeech = new PlayVoiceWarmer();
        readonly PlayTalk talk = new PlayTalk();
        readonly F.Hints hints;
        /// Seconds on foot far from the call (the never-stuck marker).
        double lostFor;
        F.Hint hint;
        F.UseTarget target;
        readonly R.CameraRig rig = new R.CameraRig();
        readonly PlayTasers tasers;
        readonly S.ToolCues cues;
        /// The tool each partner held last frame, to hear them draw and holster.
        readonly List<double?> mateTool = new List<double?>();

        World world;
        int seen;
        bool helpAutoHide = true;
        List<F.Caption> captions = new List<F.Caption>();
        /// When each timed line started, in call seconds: every player on a call logs the same list.
        readonly List<(double t, string text)> spokenLog = new List<(double t, string text)>(), reactLog = new List<(double t, string text)>();
        double damage;
        /// Where recent hits on this officer came from (the red which-side arcs).
        readonly List<F.HitMark> hitMarks = new List<F.HitMark>();
        readonly PaidLeave.Views.Blowout flash = new PaidLeave.Views.Blowout();
        /// When somebody last cried out landing on a car.
        double lastOof = -9;
        // Road-rage horns: when each angry car is done (world seconds), so its honks play as one long lean.
        readonly Dictionary<string, double> rageUntil = new Dictionary<string, double>();
        double stepPhase;
        /// The car's heading last frame, to turn the view with it while you drive.
        double lastCarYaw;
        /// Set on a co-op call: the server steps the world, this side only sends inputs.
        Coop net;
        /// Set on a Patrol Shift: the shift steps whichever world you are in (patrol or a call).
        Shift shift;
        /// The last call world of the shift (the ride-along's review is that call's).
        World lastCall;
        /// Shift radio lines already voiced.
        int radioSeen;
        /// Loose things, fire, drones and falling people all sound through this; and the patrol car's radio station (plan S6), whose ads
        /// are read by the narrator and captioned as the station.
        readonly S.Scenery scenery;
        readonly S.CarRadio carRadio;
        readonly PlayEars ears = new PlayEars();
        bool fpvWas;
        /// When the fire department last hosed our own lens.
        double wetAt = -99;
        /// How many of the shift's calls had been accepted at the last frame (for the sting).
        int acceptedSeen;
        /// Events already handled, per world (the patrol world waits while a call runs).
        readonly WeakMap<World, object> seenIn = new WeakMap<World, object>();
        readonly PlayLoop loop;
        /// Out for the call: whose bodycam you watch (-1: your own), and a click asking for the next one.
        int watching = -1, watchStep;
        readonly Func<double> now, chance;

        public Play(PlayDeps deps)
        {
            d = deps;
            var clock = Stopwatch.StartNew();
            var dice = new Random();
            now = d.now ?? (() => clock.Elapsed.TotalMilliseconds);
            chance = d.random ?? dice.NextDouble;
            Input = new F.Hands(() => d.settings.Sens, new F.HandsHooks
            {
                Wheel = wheel,
                World = () => world == null ? null : PlayFacts.Hands(world),
                Orders = Orders,
                Quick = () => world == null || NoLines ? null : PlayFacts.Quick(world, wheel.Quick.Lines),
                Skip = SkipDispatch,
            }, Prefs);
            voice = d.voice?.Invoke(OnHeard);
            mic = d.mic?.Invoke(new T.MicDeps
            {
                context = text => world == null ? null : T.Conversation.ContextualAction(talk.Of(world), text),
                session = () => world,
                enabled = () => d.settings.MicMode && net == null && world != null && world.officer.alive,
                key = () => keyMap["mic"],
                blocked = () => Input.Paused || world == null || !world.officer.alive,
                listener = () => d.settings.MicListener,
                allowed = a => a == "answer" || world != null && Menu.MicLineEnabled(world, a),
                label = a => a == "answer" ? "Copy that" : world != null ? Menu.LineLabel(world, a) : a,
                act = (a, clip, text) =>
                {
                    heard = (text, now(), true);
                    if (a == "answer") { Input.AnswerRadio(); return; }
                    if (clip != null) d.said?.Stage(a, clip, text, now());
                    Input.Say(a, true);
                },
            });
            if (mic != null) wheel.Quick.OnScrollHook = dir => mic.Scroll(dir);
            hints = d.hints == null ? null : new F.Hints(d.hints);
            tasers = new PlayTasers(d.views, d.chest, d.wires);
            if (d.sound != null)
            {
                cues = new S.ToolCues(d.sound.Tools);
                scenery = new S.Scenery(d.sound);
                carRadio = new S.CarRadio(d.sound, text => SayCaption("KPLD 88.1", text, "narrator"));
            }
            project = p => PlayCams.Project(d.views.Camera, p.X, p.Y, p.Z, F.Draw.W, F.Draw.H);
            loop = new PlayLoop(Tick);
            MakeProps();
        }

        F.HandsPrefs Prefs()
        {
            if (keysFrom != d.settings.Keys)
            {
                keysFrom = d.settings.Keys;
                keyMap = F.Keys.Resolve(keysFrom);
            }
            return new F.HandsPrefs { Keys = keyMap, InvertY = d.settings.InvertY, AimToggle = d.settings.AimToggle };
        }

        /// What the wheel holds only changes with a step of the rules; it is asked for several times a picture.
        F.WheelFacts orders;
        (World w, double tick, int events) ordersOf;
        F.WheelFacts Orders()
        {
            if (world == null) return null;
            var at = (world, world.tick, world.events.Count);
            if (orders == null || ordersOf != at) (orders, ordersOf) = (PlayFacts.Wheel(world), at);
            return orders;
        }

        void OnHeard(T.Heard h)
        {
            var w = world;
            var ok = false;
            var a = w == null ? h.action : T.Conversation.ContextualAction(talk.Of(w), h.text) ?? h.action;
            if (a == "answer")
            {
                Input.AnswerRadio();
                ok = w != null;
            }
            else if (!string.IsNullOrEmpty(a) && w != null && Menu.MicLineEnabled(w, a))
            {
                Input.Say(a, net == null);
                ok = true;
            }
            heard = (h.text, h.at, ok);
        }

        // ---- What app.ts asks of it ----

        public F.Hands Input { get; }
        public F.Wheel Wheel => wheel;
        public IPlayGore Gore => d.gore;
        public IPlayChest Chest => d.chest;
        public PlayTasers Tasers => tasers;
        public IPlayMist Mist => d.mist;
        public T.Mic Mic => mic;
        public World World => world;
        public Shift Shift => shift;
        public Coop Coop => net;
        public World LastCall => lastCall;
        /// The key hint on screen, and what `use` would take hold of.
        public F.Hint Hint => hint;
        public F.UseTarget UseTarget => target;
        /// Proof pictures: hold one gesture at fraction `k`.
        public (string id, double k)? GestureHold;
        /// Tests and films: the rules stop moving on their own; `Advance` still steps them.
        public bool Frozen;
        /// Tests and films: changes what the keys say, for as long as it is set.
        public Action<PlayerInput> TestInput;
        /// Films: a camera beside it all, where it stands and looks and how wide (degrees), in place of the officer's own. Nothing of the display is drawn.
        public Func<TypesFrame, (Vec3 at, Vec3 look, double fov)> Outside;
        /// Films: the officer who plays is in that picture as well.
        public bool OutsideMe;
        readonly SuitUp suitUp = new SuitUp();
        bool dressing;
        /// Right now they see themselves put on riot gear (SuitUp.cs).
        public bool Dressing => dressing;
        /// For a film: the lines to say are not on offer at the side.
        public bool NoLines;
        /// For a film: nothing of the radio in the picture.
        public bool NoRadio;
        /// Tests and films: what each officer on a call does this step, instead of the keyboard: changes an input that asks for nothing.
        public Action<World, int, PlayerInput> CrewInput;
        /// Tests: a bot plays instead of the keyboard (the first-hour run); time then moves only by `Advance`.
        public Func<Shift, World, PlayerInput> Autopilot;
        /// The left mouse button went down on the picture: while you watch a partner that is the next one.
        public void Click() { if (watching >= 0) watchStep = 1; }

        /// Captions on screen right now.
        public List<(string who, string text)> Captions()
        {
            var t = world?.t ?? 0;
            return captions.Where(c => c.Until > t).Select(c => (c.Who, c.Text)).ToList();
        }
        public IReadOnlyList<(double t, string text)> SpokenLines => spokenLog;
        /// The short reactions heard so far.
        public IReadOnlyList<(double t, string text)> Reactions => reactLog;

        /// On a co-op call the server's copy replaced ours (a resync): carry on with it.
        public void ReplaceWorld(World w) => world = w;
        /// On a co-op shift the server's copy replaced ours (a resync): carry on with it.
        public void ReplaceShift(Shift s)
        {
            shift = s;
            var w = ShiftRules.ShiftWorld(s);
            // The resync's copy of the current world has the same events, and the same blood, wires and hands on screen: nothing is played
            // again and nothing is cleared.
            if (world != null && SameScene.Same(new SimWorld(world), new SimWorld(w)))
            {
                world = w;
                if (s.call == w) lastCall = w;
            }
            else Follow();
        }

        /// Starts a Patrol Shift: you begin in its patrol world, and its calls come to you.
        public void StartShift(Shift s, Coop coop = null)
        {
            Start(ShiftRules.ShiftWorld(s), coop);
            shift = s;
            radioSeen = 0;
            acceptedSeen = 0;
            Sfx?.Sting("shiftStart");
            // Someone who has done the ride-along knows the keys: just the small "Tab controls" hint.
            if (d.rideAlongDone?.Invoke() == true) Input.ShowHelp = false;
        }

        public void Start(World w, Coop coop = null)
        {
            world = w;
            (before, arriving) = (null, false);
            net = coop;
            shift = null;
            d.views.SetTeammates(coop != null ? coop.Names : NoNames, coop?.Me ?? -1,
                w.opts.act != null && coop != null ? coop.Names.Select((_, i) => Costume(w, i)).ToList() : null);
            Dress(w);
            warmNext = true;
            // Joining or coming back to a call already under way: its past is not replayed (every old shot and line at once).
            seen = SameScene.EventsPast(new SimWorld(w), coop != null);
            fistAt = null;
            shoveAt = -1;
            yankAt = -1;
            ForgetHands();
            watching = -1;
            captions = new List<F.Caption>();
            spokenLog.Clear();
            d.said?.NewCall();
            reactLog.Clear();
            damage = 0;
            hitMarks.Clear();
            flash.Clear();
            trip = 0;
            wetAt = -99;
            stepPhase = 0;
            TestInput = null;
            Outside = null;
            suitUp.Reset();
            OutsideMe = NoRadio = NoLines = false;
            CrewInput = null;
            ClearPicture();
            loop.Reset();
            d.sound?.Speech.Stop();
            rig.Reset(w.frames.Count > 0 ? PlayCams.Seen(w.frames[0].officer, ownSeen) : PlayCams.Seen(FrameOfNow(w.officer), ownSeen));
            Input.Begin(w.officer.yaw);
            // The ride-along's own panel teaches the keys; the list would crowd it.
            // So does the riot gear's card, which says the one key that matters.
            Input.ShowHelp = w.incident.tutorial == null && !Protest.On(w);
            helpAutoHide = true;
            hint = null;
            target = null;
        }
        static readonly string[] NoNames = Array.Empty<string>();
        /// An officer as a frame has him, before there is one.
        static OfficerFrame FrameOfNow(Officer o) => new OfficerFrame
        {
            pos = o.pos, vel = o.vel, yaw = o.yaw, pitch = o.pitch, crouch = o.crouch, weapon = o.weapon, aimBlend = o.aimBlend, recoil = o.recoil,
            fl = o.fl, alive = o.alive, hp = o.hp, lean = o.lean, seated = o.seated, perch = o.perch,
        };

        public void Stop()
        {
            carRadio?.Stop();
            scenery?.StopMusic();
            // Leaving with the powder still working: its hum and its colours stay behind.
            trip = 0;
            Sfx?.TripHum(0);
            Input.End();
            voice?.Want(false);
            mic?.Close();
        }

        /// Steps the rules at once (tests and films).
        public void Advance(double seconds)
        {
            if (world == null || net != null) return;
            var n = (int)Js.Round(seconds * 30);
            for (var i = 0; i < n; i++)
            {
                var inp = WorldRules.EmptyInput(world);
                TestInput?.Invoke(inp);
                StepOnce(inp);
            }
        }
        /// Tests: everything the drive to the call builds ahead, one frame's share at a time, and how long each took.
        public List<double> WarmAll()
        {
            var ms = new List<double>();
            do
            {
                var t0 = now();
                PrewarmCall();
                ms.Add(now() - t0);
            } while (shapeQueue.Count > 0 || warmQueue.Count > 0 || bigQueue.Count > 0);
            return ms;
        }

        // ---- The steps ----

        int Me => net?.Me ?? 0;

        /// The player's own mouse turns the view, and nobody does it for them.
        bool steered;
        /// What the keys ask, in the words of the rules.
        PlayerInput Keys()
        {
            var i = Input.Build();
            var to = new PlayerInput
            {
                move = new XZ { x = i.MoveX, z = i.MoveZ }, yaw = i.Yaw, pitch = i.Pitch, lean = i.Lean, sprint = i.Sprint, crouchToggle = i.CrouchToggle,
                aim = i.Aim, fire = i.Fire, reload = i.Reload, flashlightToggle = i.FlashlightToggle, interact = i.Interact, aid = i.Aid, clear = i.Clear,
                peek = i.Peek, kick = i.Kick, bandage = i.Bandage, shove = i.Shove, jump = i.Jump, notes = i.Notes, skipStep = i.SkipStep, siren = i.Siren,
                answer = i.Answer, carRadio = i.CarRadio, spokenAsk = i.SpokenAsk, firm = i.Firm, weapon = i.Weapon, trunkGun = i.TrunkGun,
                command = i.Command, ask = i.Ask,
            };
            TestInput?.Invoke(to);
            steered = to.yaw == i.Yaw && to.pitch == i.Pitch;
            return to;
        }
        /// The same for the server, which has a smaller language: what only matters on your own isn't in it.
        static Online.PlayerInput Wire(PlayerInput i) => new Online.PlayerInput
        {
            MoveX = i.move.x, MoveZ = i.move.z, Yaw = i.yaw, Pitch = i.pitch, Sprint = i.sprint, CrouchToggle = i.crouchToggle, Aim = i.aim, Fire = i.fire,
            Reload = i.reload, FlashlightToggle = i.flashlightToggle, Interact = i.interact, Aid = i.aid, Clear = i.clear, Weapon = i.weapon is { } g ? (int)g : (int?)null,
            Command = i.command, Ask = i.ask, Firm = i.firm == true, Lean = i.lean ?? 0, Peek = i.peek == true, Kick = i.kick == true, Answer = i.answer == true,
            Siren = i.siren == true, CarRadio = i.carRadio == true, TrunkGun = i.trunkGun, Bandage = i.bandage == true, Shove = i.shove == true, Jump = i.jump == true,
        };

        readonly List<PlayerInput> one = new List<PlayerInput>();
        void StepOnce(PlayerInput inp)
        {
            if (Autopilot != null && net == null) inp = Autopilot(shift, shift != null ? ShiftRules.ShiftWorld(shift) : world);
            if (shift != null)
            {
                one.Clear();
                one.Add(inp);
                using (Timed.Of("the rules of a shift")) ShiftRules.StepShift(shift, one);
                Follow();
            }
            else if (world != null && CrewInput != null)
            {
                var all = new List<PlayerInput>();
                for (var oi = 0; oi < world.officers.Count; oi++)
                {
                    var i = WorldRules.EmptyInput(world, oi);
                    CrewInput(world, oi, i);
                    all.Add(i);
                }
                WorldRules.StepAll(world, all);
            }
            else if (world != null) WorldRules.Step(world, inp);
        }
        void Tick()
        {
            if (world == null) return;
            if (net != null)
            {
                // Server ticks play out at this steady pace (the jitter buffer), not as they land.
                net.Pump();
                // Paused on a co-op call: the call goes on, so stand still rather than keep walking.
                net.SendInput(Wire(Input.Paused ? WorldRules.EmptyInput(world, net.Me) : Keys()));
                return;
            }
            if (Input.Paused || Autopilot != null) return;
            StepOnce(Keys());
        }

        // ---- From one world to the next ----

        /// What was said before is not carried along: a medic's radio from the street stood over the start of a call, and the call's shots over the street
        /// after it. Into a call only its own radio comes along.
        void NewWords(World w)
        {
            if (shift.call != w)
            {
                captions.Clear();
                d.sound?.Speech.Stop();
                return;
            }
            // They are here already: what dispatch still had to say (another call, "can you take it?") is no use any more, and stood there for half a minute.
            if (Protest.On(w))
            {
                captions.Clear();
                radioSeen = shift.radio.Count;
                d.sound?.Speech.SkipRadio();
                return;
            }
            var since = shift.calls.LastOrDefault(c => c.state == "onScene")?.offeredAt ?? shift.t;
            bool Its(string text) => shift.radio.Exists(l => l.t >= since && l.text == text && l.who != "notice");
            var cut = captions.Exists(c => c.Who == "DISPATCH" && c.Until > (world?.t ?? 0)) && !captions.Exists(c => c.Who == "DISPATCH" && Its(c.Text));
            captions.RemoveAll(c => !Its(c.Text));
            d.sound?.Speech.ForgetRadio(Its);
            if (cut) d.sound?.Speech.Cut(true);
        }

        /// The last frame of this world from before we came (back) to it.
        TypesFrame before;
        /// The rules are in another world that has no frame yet: what is on screen stays whole until there is one. Emptied at once, the car round the
        /// officer and the people were gone for one picture.
        bool arriving;
        /// The picture is still of the place we come from.
        public bool Arriving => arriving;

        /// Moves the view to the shift's current world when a call starts or ends.
        void Follow()
        {
            if (shift == null) return;
            var w = ShiftRules.ShiftWorld(shift);
            if (w == world) return;
            if (shift.call == w) lastCall = w;
            if (world != null) seenIn.Set(world, seen);
            // Each world keeps its own clock: move captions still on screen onto the new one.
            var by = w.t - (world?.t ?? 0);
            NewWords(w);
            foreach (var c in captions)
            {
                c.Until += by;
                if (c.From == null || c.Spoken == null) continue;
                c.From += by;
                c.Spoken += by;
            }
            world = w;
            before = w.frames.LastOrDefault();
            rageUntil.Clear();
            fistAt = null;
            shoveAt = -1;
            yankAt = -1;
            ForgetHands();
            watching = -1;
            d.said?.NewCall();
            // A new call plays from its first event; a patrol world we haven't drawn yet (a resync) from now.
            seen = seenIn.Get(w) is int was ? was : w == shift.patrol ? w.events.Count : SameScene.EventsPast(new SimWorld(w), net != null);
            arriving = true;
        }
        /// The place and the people of the world we are in now.
        void Arrive(World w)
        {
            arriving = false;
            using (Timed.Of("a call begins: the place")) d.views.SetLevel(w.level);
            d.views.Soon = true;
            try { using (Timed.Of("a call begins: its people")) Dress(w); }
            finally { d.views.Soon = false; }
            // Anything built ahead that this call did not use goes.
            d.views.DropPrewarmed();
            warmQueue.Clear();
            shapeQueue.Clear();
            bigQueue.Clear();
            warming = null;
            warmNext = true;
            ClearPicture();
        }
        void ClearPicture()
        {
            d.gore?.Reset();
            cues?.Reset();
            mateTool.Clear();
            steering?.Show(null, 0);
            tasers.Reset();
            d.mist?.Clear();
        }

        /// Calls whose people have been built ahead, and the looks still to build (one a frame).
        ShiftCall warming;
        bool shaded;
        readonly List<ILook> warmQueue = new List<ILook>();
        /// Everyone on that call, the suspect too: their bodies are sculpted a part a frame before anybody is put together.
        readonly List<ILook> shapeQueue = new List<ILook>();
        /// On the way to a call with powder: whose big heads to build once the people are.
        readonly List<ILook> bigQueue = new List<ILook>();
        /// While the unit drives to a call, builds that call's people one per frame and its walking map, so arriving has almost nothing left
        /// to do (arriving used to freeze the game for a moment).
        void PrewarmCall()
        {
            if (shift == null || shift.call != null) return;
            // From the first ring on: a call round the corner leaves little time once it is taken.
            var c = shift.calls.Find(x => x.state == "enRoute") ?? shift.calls.Find(x => x.state == "offered");
            // Free diverted calls before their spares fill the next call's slots.
            if (c != warming)
            {
                if (warming != null) d.views.DropPrewarmed();
                warming = c;
                warmQueue.Clear();
                shapeQueue.Clear();
                bigQueue.Clear();
                shaded = false;
                if (c == null) return;
                var inc = shift.opts.incidents.Find(i => i.id == c.incidentId);
                if (inc != null)
                {
                    // Whoever comes to look as well.
                    if (shift.patrol?.opts is WorldOpts { crowds: true } o) inc = Gather.Expected(inc, o.crowd);
                    var looks = Looks.CallLooks(inc, c.seed);
                    for (var i = 0; i < (inc.civilians?.Count ?? 0); i++)
                        if ((looks.civilians.At(i) ?? inc.civilians[i].look as ILook) is { } l) warmQueue.Add(l);
                    warmQueue.AddRange(looks.extras.Where(l => l != null));
                    shapeQueue.Add(looks.driver);
                    shapeQueue.AddRange(warmQueue);
                    // Work from opposite ends.
                    d.sculptAhead?.Invoke(Enumerable.Reverse(shapeQueue).ToList());
                    if (inc.trip != null) bigQueue.AddRange(shapeQueue);
                    var site = c.site ?? shift.level.sites?.Find(x => x.id == c.siteId);
                    if (site != null)
                    {
                        // Where people can walk there is worked out beside the game: it held a picture up for 0.17 s. Should the unit get there first, the rules
                        // work it out themselves, to the same result.
                        var there = SharedLevel.SiteLevel(shift.level, SharedStageSite.DressSite(shift.level, site, inc));
                        Nav.Ahead(there);
                        System.Threading.Tasks.Task.Run(() => Town.Ceilings.SolidsOf(there));
                    }
                }
            }
            if (shapeQueue.Count > 0)
            {
                if (!d.views.PrewarmShapes(shapeQueue)) shapeQueue.Clear();
                return;
            }
            if (warmQueue.Count > 0)
            {
                if (d.views.PrewarmBody(warmQueue)) return;
                warmQueue.Clear();
            }
            if (bigQueue.Count > 0)
            {
                if (d.views.PrewarmBig(bigQueue)) return;
                bigQueue.Clear();
            }
            // Everybody is there: their shaders (and the dog's, whose model loads late) are built on the side, while there is still a
            // drive ahead.
            if (c == null || shaded) return;
            shaded = true;
            d.renderer?.Prewarm(d.views.Scene, d.views.Camera);
        }
        /// Set when the world on show changes: the next frame builds its shaders before it draws.
        bool warmNext;
        /// Everyone on the call dressed as this run rolled them.
        bool inCostume;
        /// Gives every bystander their own body, in the order the world has them; again when somebody joins late.
        (World w, int n, string key)? linedUp;
        void LineUp(World w)
        {
            if (linedUp is { } was && was.w == w && was.n == w.civilians.Count) return;
            var key = $"{w.incident.id}:{Js.Str(w.seed)}:{string.Join(",", w.civilians.Select(c => c.id))}";
            var same = linedUp?.key == key;
            linedUp = (w, w.civilians.Count, key);
            if (same) return;
            var line = Looks.InPictureOrder(w.incident.civilians, Looks.CallLooks(w.incident, w.seed).civilians, w.civilians.Select(c => (ISceneCastIncCivilians)new CivilianDef { id = c.id }).ToList());
            d.views.SetCivilians(line.defs, line.looks);
        }
        static ILook LookOf(ActRoleLook l) =>
            l == null ? null : new Look { skin = l.skin, top = l.top, bottom = l.bottom, hair = l.hair, outfit = l.outfit, sex = l.sex, old = l.old, glasses = l.glasses, build = l.build };
        /// Who officer `i` is dressed as while a scene is acted out; null: himself.
        static ILook Costume(World w, int i) => LookOf(ActScene.ActRole(w, i)?.look);
        void Dress(World w)
        {
            var costume = w.act != null && net != null ? ActScene.ActRole(w, net.Me)?.look : null;
            if (costume != null || inCostume)
            {
                var skin = (int)(costume?.skin ?? 0);
                d.chest?.SetHandLook(costume != null ? new HandLook { skin = skin, glove = skin, guard = skin } : HandSculpt.DEFAULT_HAND_LOOK);
                d.dressHands?.Invoke(costume == null ? null : LookOf(costume));
                inCostume = costume != null;
            }
            d.sound?.Clips.ResetReactions();
            d.views.SetSpeechScene(w.incident.id, w.seed);
            var looks = Looks.CallLooks(w.incident, w.seed);
            d.sound?.Tone.Tell(w.incident.id, looks.driver.sex, looks.extras.Select(l => l?.sex).ToList(),
                (w.incident.civilians ?? new List<CivilianDef>()).Select((c, i) => (c.id, looks.civilians.At(i)?.sex)).ToList());
            linedUp = null;
            LineUp(w);
            d.views.SetExtras(looks.extras);
            // Plan 13 wildcard: the tough guy fights shirtless (the top in his own skin colour).
            var tough = w.wildcard?.id == "tough" && w.incident.roles.driver.look == null;
            d.views.SetDriverLook(tough ? new Look(looks.driver) { outfit = "tee", top = looks.driver.skin, hat = null } : looks.driver);
        }

        // ---- Small things everybody here uses ----

        S.Sfx Sfx => d.sound?.Sfx;
        S.Moments Moments => d.sound?.Moments;
        double FromMid() => chance() - 0.5;
        static double FarFlat(double ax, double az, double bx, double bz) => V8.Hypot(ax - bx, az - bz);
        /// Somebody in a list of bodies, or null when it isn't that long.
        public static IPlayPerson Of(IReadOnlyList<IPlayPerson> all, double i) => all != null && i >= 0 && i < all.Count ? all[(int)i] : null;
        public static Vector3 V(R.V3 p) => new Vector3(p.x, p.y, p.z);
        static Vector3 V(Vec3 p) => new Vector3(p.x, p.y, p.z);
        static Vector3 V(V3 p) => new Vector3(p.x, p.y, p.z);
        static V3 P(Vec3 p) => PlaySounds.P(p);
        static V3 P(Vec3 p, double y) => PlaySounds.P(p, y);
        /// How a line is meant to be said, for the one who reads it.
        public static S.Delivery How(SimEvent e) => new S.Delivery { take = e.take is { } n ? (int)n : (int?)null, loud = e.loud };
    }
}
