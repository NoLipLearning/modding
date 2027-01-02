// Written for the C# game: the old one has no such mode.
using System;
using System.Collections.Generic;

namespace PaidLeave.Sim
{
    /// <summary>Somebody in an inflatable suit, and how it is going in there.</summary>
    public sealed partial class Suit : ICopy
    {
        public object Copy() => MemberwiseClone();
        /// <summary>Which animal (Items/Inflatable.cs), and the sign they carry.</summary>
        public string kind;
        public string sign;
        /// <summary>march, guard, conga, riot, parade.</summary>
        public string role;
        /// <summary>walk, charge, spent (ran past, puffing), fill (the pepper is working), fly, tight, ball, out (done for), then off home: leave, shed (getting out of the suit).</summary>
        public string act;
        /// <summary>Since when.</summary>
        public double at;
        /// <summary>How big: 1, or the parade balloon.</summary>
        public double size = 1;
        /// <summary>Air in the suit (0 limp, 1 right, 1.5 about to go), how thick the pepper is in it, and how much went in so far (1 is enough).</summary>
        public double air = 1;
        public double haze;
        public double dose;
        /// <summary>Pepper all over the window until then: they see nothing.</summary>
        public double blind = -1;
        /// <summary>Where they are off to, until when, their own beat, and how well they watch their back (0..1).</summary>
        public XZ to;
        public double until;
        public double beat;
        public double wary;
        /// <summary>Conga and back to back: who is next to them in the line, by id.</summary>
        public string behind;
        /// <summary>Flying: how fast, and which way they veer. `end`: fly, sag, burst, tight or ball.</summary>
        public Vec3 v;
        public double veer;
        public string end;
        /// <summary>The officer who did it, and when each was last bounced off.</summary>
        public double by = -1;
        public double bumped = -9;
        /// <summary>When they last spoke up.</summary>
        public double spoke = -9;
        /// <summary>Which colour and wear of that animal (Items/Inflatable.cs `STATES`).</summary>
        public double look;
        /// <summary>Lunch: when it comes up (-1: it stays down), and how far it is down the inside of the window (0..1). `wet`: the same for pepper on the outside.</summary>
        public double sickAt = -1;
        public double sick;
        public double wet;
        /// <summary>Going home: waddle, shed or roll; where to, since when; and out of the suit already.</summary>
        public string way;
        public XZ exit;
        public double left;
        /// <summary>Not at the crossing yet: on their way there from somewhere nobody could see.</summary>
        public bool coming;
        /// <summary>On the way somewhere: where they were a moment ago, and until when they go round what they hung on.</summary>
        public XZ mark;
        public double hung = -1;
        public double hangs;
        public double spin;
        public bool bare;
        /// <summary>Hurt for real (a round): they stay where they are.</summary>
        public bool hurt;
    }

    public sealed partial class ProtestState : ICopy
    {
        public object Copy() => MemberwiseClone();
        /// <summary>gear (getting dressed at the van), march.</summary>
        public string phase;
        public double at;
        public double rng;
        public string kind;
        /// <summary>The order the surprises come in, different every time.</summary>
        public List<string> order;
        /// <summary>Said already: how the fan works.</summary>
        public bool told;
        public double chantAt;
        /// <summary>How many of this wave are finished or going, and since when the rest have had enough (-1: not yet).</summary>
        public double done;
        public double broke = -1;
        public double litter;
        public double clearAt = -1;
        /// <summary>Where this wave comes from: round a corner.</summary>
        public XZ from;
        /// <summary>Somebody in the crowd is talking until then.</summary>
        public double talkTo;
        /// <summary>How many parts it has (fewer as a call in a shift), and when this one began.</summary>
        public double last = Protest.LAST;
        public double partAt;
    }

    public sealed partial class Civilian { public Suit suit; }
    public sealed partial class HordeState { public ProtestState protest; }
    public sealed partial class WorldOpts { public bool? protest; }
    public sealed partial class Officer
    {
        /// <summary>What they have put on over the uniform (names from Items/RiotGear.cs).</summary>
        public List<string> gear;
        public double gearAt;
    }
    public sealed partial class OfficerFrame { public List<string> wear; }
    public sealed partial class FrameCivilians
    {
        public double? air;
        public double? haze;
        public double? size;
        public double? sick;
        public double? wet;
    }

    /// <summary>
    /// "Hot Air": the Paid Leave for All march comes down Mill Road to the station, everybody in an inflatable suit. Pepper spray runs
    /// off the front; the one way in is the fan on their behind. It runs on the horde's clockwork (waves, the police line,
    /// how it ends) with other people in it, held by Mobs.cs so that they keep out of each other.
    /// </summary>
    public static partial class Protest
    {
        public const int POOL = 34;
        /// <summary>The crossing in front of the station.</summary>
        static readonly XZ CENTER = new XZ { x = 4, z = -80 };
        const double FENCE = 22, REACH = 2.4, FRONT = 3.2, PUFF = 0.34, FLOAT = 3.2, TANK = 60;
        public static readonly string[] SUITS = { "duck", "pigeon", "lobster", "axolotl", "pickle", "cow", "donut", "cactus", "frog" };
        public const int LOOKS = 5;
        /// <summary>The march is this many waves long. Then everybody has gone home.</summary>
        public const int LAST = 5;
        /// <summary>In a shift it is one call of several: shorter.</summary>
        public const int LAST_IN_SHIFT = 3;
        /// <summary>The march as an ordinary call (Eric, Jan 2: "make the riot mode in normal calls"). It borrows the bar fight's street, like the mode.</summary>
        public const string CALL = "hot-air";
        public const string PLACE = "Mill Road";
        const string ADDRESS = "Mill Road, by the station";

        /// <summary>`street`: the call whose street it is (`Horde.HORDE_INCIDENT`).</summary>
        public static IIncident Call(IIncident street)
        {
            var i = (IIncident)street.Copy();
            (i.id, i.title, i.when) = (CALL, "Protest in the road", new List<string> { "day", "dusk" });
            i.dispatch = new List<IncidentDispatch> { new IncidentDispatch { at = 1.2, text = "Unit twelve, about thirty people at {address}, all in inflatable animal suits. They want paid leave. So do I. Riot gear's in your trunk." } };
            (i.triggers, i.endings, i.objectives, i.twists, i.maxTwists) = (new List<Trigger>(), null, null, null, null);
            return i;
        }
        public static bool IsCall(string id) => id == CALL;

        /// <summary>Every other shift has one, once it is going: left to chance among fifty calls, nobody would ever meet it.</summary>
        public static bool Due(Shift shift) =>
            shift.calls.Count > 0 && shift.opts.firstShift != true && shift.opts.early != true && !ShiftShape.BigNext(shift) && !shift.calls.Exists(c => IsCall(c.incidentId)) && ShiftRules.Seeded(shift.seed, 97, 2) == 0;

        /// <summary>Dispatch sends you to the crossing, not to the bar.</summary>
        public static void Sent(ShiftCall c) => (c.place, c.address, c.at) = (PLACE, ADDRESS, new Vec3 { x = CENTER.x, y = 0, z = CENTER.z });

        /// <summary>In the shift's world the officers come as they are, by car and with what they carry; the big cans are in the trunk.</summary>
        public static void Arrived(World world)
        {
            foreach (var o in world.officers) (o.pepper, o.weapon) = (TANK, 0);
        }

        /// <summary>What the shift's report says of it: no grade goes down for a march.</summary>
        public static ShiftCallResult Result(World world)
        {
            var (h, over) = (world.horde, world.officers.Exists(o => o.alive));
            var clear = over && h.protest.clearAt >= 0;
            var score = !over ? 60 : Math.Min(100, (clear ? 85 : 70) + h.downed);
            return new ShiftCallResult { score = score, grade = score >= 95 ? "S" : score >= 85 ? "A" : score >= 70 ? "B" : "C", outcome = !over ? "Flattened by a balloon" : clear ? $"Street cleared, {Js.Str(h.downed)} suits popped" : "Left them to it" };
        }

        /// <summary>In the order they go on.</summary>
        public static readonly string[] GEAR = { "riotLegs", "riotArmor", "riotArms", "riotMask", "riotHelmet", "riotShield" };
        const int SIGNS = 12;

        /// <summary>Ticks between one "Paid leave for all" of the whole march and the next.</summary>
        const int CHANT = 54;
        static readonly string[] CHANTS = { "Paid leave for all!", "You get it! Why can't we?", "Whose street? Mill Street!", "We're not leaving! We can't sit down!", "What do we want? Air!", "Louder! I can't hear in this thing!" };
        static readonly string[] FRONT_LINES = { "It's waterproof, man.", "Ha! Nothing.", "You got it on the window.", "Did you just spray a @?", "Keep going, it was dusty." };
        static readonly string[] BLIND_LINES = { "I can't see! Who's got me?", "Which way's the road?", "It's all orange!", "Somebody wipe me!" };
        static readonly string[] IN_LINES = { "What was that? What'd you do?", "Hey. Hey! That's my fan!", "Oh no. Oh, it's in here.", "Get off my fan!" };
        static readonly string[] FILL_LINES = { "It's in the suit! It's in the suit!", "Zipper! Where's the zipper?", "I can taste it with my eyes!", "Get me out! Get me out of the @!", "Unplug me! Unplug me!" };
        static readonly string[] WARN_LINES = { "Behind you! Your fan!", "Cover your butts!", "They're going for the fans!", "Don't turn around!" };
        static readonly string[] CHARGE_LINES = { "Bounce him!", "Get the cops!", "Excuse me! Coming through!", "I can't stop!" };

        static readonly string[] SICK_LINES = { "I'm gonna be sick.", "Oh no. I had chili.", "Not in the suit. Not in the suit.", "It's on the window.", "It's in my shoes." };
        static readonly string[] SAW_LINES = { "Did they just throw up in there?", "Oh, don't. I'll go too.", "I saw it slide.", "Don't look at it. Don't look at it." };
        static readonly string[] BUMP_LINES = { "Sorry!", "Was that a car?", "Who's that?", "Is this still the march?" };
        static readonly string[] LOST_LINES = { "Is that supposed to happen?", "Why's the @ flying?", "Wait, are we losing?", "Did anybody bring water?", "Does this thing have a zipper?" };
        static readonly string[] PANIC_LINES = { "Everybody off the street!", "They're doing the fans!", "Go! Go! I can't bend my knees!", "My deposit!", "Where's the van? Who's got the van?" };
        static readonly string[] CHEER_LINES = { "We got one!", "He's down! Is he okay?", "I hit a cop with my belly!", "Did you get that on video?" };
        static readonly string[] HOME_LINES = { "I'm going home.", "I only came for the snacks.", "I've got work tomorrow.", "Nope. I'm done.", "My mom's parked on Fifth.", "I'm not getting that deposit back." };

        public static bool On(World world) => world.horde?.protest != null;
        /// <summary>Nobody calls a street clear with forty balloons in it. (After a good while you may leave them to it: no call ever holds somebody for good.)</summary>
        public static bool Marching(World world) => On(world) && world.t < LEAVE && !(world.horde.wave >= world.horde.protest.last && world.horde.protest.clearAt >= 0);
        const double LEAVE = 240;
        /// <summary>A rioter who is hit is out of the round; somebody who falls over in a balloon gets up again.</summary>
        public static bool StaysDown(World world) => world.horde != null && world.horde.protest == null;

        /// <summary>Turns the options of a call into this mode's: it is a horde round with another crowd.</summary>
        public static WorldOpts Opts(WorldOpts o)
        {
            o.horde = true;
            o.protest = true;
            // This crowd is the crowd.
            o.crowds = null;
            o.time = "day";
            o.mobs = new List<MobPlan> { new MobPlan { id = "suits", n = POOL, at = new XZ { x = CENTER.x, z = CENTER.z }, r = 19, mood = "held", name = "Protester" } };
            return o;
        }
        public static bool Asked(IWorldOpts o) => (o as WorldOpts)?.protest == true;

        /// <summary>After `Horde.StartHorde`: everybody off stage, the officers in front of the station.</summary>
        public static void Start(World world)
        {
            var h = world.horde;
            var rng = RngRules.CreateRng(Js.Ushr(Js.Xor32(world.seed, 0x1f1a7ab1), 0));
            h.center = new XZ { x = CENTER.x, z = CENTER.z };
            h.props = new List<HordeProp>();
            var order = new List<string> { "pairs", "conga", "riot" };
            // The first two teach, the big one comes last; what is between is anybody's guess.
            for (var i = order.Count - 1; i > 0; i--)
            {
                var j = (int)Math.Floor(rng.Next() * (i + 1));
                (order[i], order[j]) = (order[j], order[i]);
            }
            h.protest = new ProtestState { phase = "gear", at = world.t, rng = rng.State(), order = order, chantAt = world.t + 4, last = world.opts.inShift == true ? LAST_IN_SHIFT : LAST };
            // They come while you dress: nobody waits in an empty street (Eric's clip, Jan 2).
            h.nextWaveAt = world.t + 1.5;
            // The bar fight this street is borrowed from never happens.
            (world.incident.triggers ?? new List<Trigger>()).ForAll((_, i) => world.mission.triggersFired.Put(i, true));
            var o = world.officer;
            o.pos = new Vec3 { x = CENTER.x + 9, y = 0, z = CENTER.z - 5 };
            o.yaw = Math.PI / 2;
            // (No flashlight in broad daylight: in a fog it makes a glowing middle, like a fire.)
            foreach (var x in world.officers) (x.pepper, x.weapon, x.fl) = (TANK, 0, false);
            // (Said at once, whatever the radio was busy with: it is of no use when they are already upon you.)
            Radio(world, world.opts.inShift == true
                ? "Dispatch: Unit 12, that's them. Get the riot gear on before they get to you."
                : "Dispatch: Unit 12, the Paid Leave for All march is on Mill Road. They want what you've got. Riot gear's in the van.", true);
        }

        static void Radio(World world, string text, bool now = false) => world.events.Add(new SimEvent { t = world.t, type = "radio", text = text, urgent = now ? true : (bool?)null });
        static void Happens(World world, Civilian c, string phase) =>
            world.events.Add(new SimEvent { t = world.t, type = "suit", id = c.id, kind = c.suit.kind, phase = phase, at = new Vec3(c.pos), ry = c.yaw, big = c.suit.size > 1 ? "two" : null });

        // ---- Getting dressed ----

        /// <summary>The guns stay in the van for this one: whoever reaches for one has the can in their hand.</summary>
        public static PlayerInput Hands(World world, PlayerInput input)
        {
            if (!On(world)) return input;
            var o = world.officer;
            // Somebody has it (ProtestThief.cs).
            if (ThiefOf(world, o) != null) return input.weapon is 1 or 3 or 4 ? new PlayerInput(input) { weapon = null } : input;
            if (input.weapon == 1 || input.weapon == 4 || input.aim && o.weapon == 0 && input.weapon == null) return new PlayerInput(input) { weapon = 3 };
            return input;
        }

        /// <summary>The use key puts on the next piece, one at a time. True: the key was for that.</summary>
        /// (Seen from outside each piece takes its time: Core/SuitUp.cs. Eric said yes to the clip, Jan 2; `--old-suit-up` turns it off.)
        public static bool SuitUp = true;
        public static bool PutOn(World world, bool pressed)
        {
            if (!On(world)) return false;
            var o = world.officer;
            o.gear ??= new List<string>();
            if (!pressed || o.gear.Count >= GEAR.Length || world.t < o.gearAt || !o.alive || o.seated == true) return false;
            o.gear = new List<string>(o.gear) { GEAR[o.gear.Count] };
            o.gearAt = world.t + (SuitUp ? 0.8 : 0.45);
            double oi = world.officers.IndexOf(o);
            world.events.Add(new SimEvent { t = world.t, type = "riotGear", kind = o.gear[o.gear.Count - 1], oi = oi > 0 ? oi : (double?)null });
            if (o.gear.Count == GEAR.Length) o.weapon = 3;
            return true;
        }
        public static bool Wears(Officer o, string piece) => o.gear != null && o.gear.Contains(piece);

        // ---- The spray ----

        static XZ Ahead(Civilian c) => new XZ { x = V8.Sin(c.yaw), z = V8.Cos(c.yaw) };

        /// <summary>The fan, on their behind (m).</summary>
        public static Vec3 Fan(Civilian c)
        {
            var f = Ahead(c);
            var s = c.suit.size;
            return new Vec3 { x = c.pos.x - f.x * 0.42 * s, y = c.pos.y + 0.6 * s, z = c.pos.z - f.z * 0.42 * s };
        }

        /// <summary>Somebody stands right behind them, so nobody gets at the fan.</summary>
        public static bool Covered(World world, Civilian c)
        {
            if (c.state == "down") return false;
            var f = Ahead(c);
            foreach (var o in world.civilians)
            {
                if (o == c || o.suit == null || !Up(o) || o.suit.act == "fill" || o.suit.act == "leave" || o.suit.act == "shed") continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = V8.Hypot(x, z);
                if (d < 1.35 && -(x * f.x + z * f.z) > d * 0.8) return true;
            }
            return false;
        }

        static bool Up(Civilian c) => c.state != "down" && c.state != "gone";
        static bool Sprayable(Civilian c) => c.suit != null && c.state != "gone" && c.suit.act != "fill" && c.suit.act is not ("fly" or "tight" or "ball" or "loose" or "out" or "shed") && !c.suit.bare;

        /// <summary>One puff of the can. True: this mode dealt with it.</summary>
        public static bool Spray(World world, Vec3 eye, Vec3 fwd)
        {
            if (!On(world)) return false;
            var o = world.officer;
            o.pepper -= 1;
            o.nextShot = world.t + PUFF;
            Civilian who = null;
            Vec3 at = null;
            var into = false;
            var best = double.PositiveInfinity;
            double Seen(Vec3 p, double reach, double cone)
            {
                double x = p.x - eye.x, y = p.y - eye.y, z = p.z - eye.z, d = V8.Hypot(x, y, z);
                if (d > reach || d < 0.01 || (x * fwd.x + y * fwd.y + z * fwd.z) / d < V8.Cos(cone)) return -1;
                return Raycast.LineOfSight(world, eye, p) ? d : -1;
            }
            foreach (var c in world.civilians)
            {
                if (!Sprayable(c)) continue;
                var s = c.suit;
                var f = Ahead(c);
                double ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, od = Math.Max(0.01, V8.Hypot(ox, oz));
                if (od > REACH + FRONT + s.size) continue;
                // On the ground they lie like a beetle, and every side is the wrong side.
                var behind = c.state == "down" || -(ox * f.x + oz * f.z) > od * 0.25;
                var fan = Fan(c);
                if (c.state == "down") fan = new Vec3 { x = c.pos.x, y = c.pos.y + 0.3, z = c.pos.z };
                // Up close a fan is a big thing to miss.
                var d = behind ? Seen(fan, REACH + (s.size - 1), 0.4) : -1;
                if (d >= 0 && d - 1 < best) (best, who, at, into) = (d - 1, c, fan, true);
                if (c.state == "down") continue;
                var body = new Vec3 { x = c.pos.x, y = c.pos.y + 1.15 * s.size, z = c.pos.z };
                d = Seen(body, FRONT, 0.34);
                if (d >= 0 && d < best) (best, who, at, into) = (d, c, body, false);
            }
            if (at != null && !into)
            {
                // On the vinyl, not inside it.
                double x = eye.x - at.x, z = eye.z - at.z, l = Math.Max(0.5, V8.Hypot(x, z)), out1 = Math.Min(l * 0.6, 0.4 * who.suit.size);
                at = new Vec3 { x = at.x + x / l * out1, y = at.y, z = at.z + z / l * out1 };
            }
            var b = at ?? new Vec3 { x = eye.x + fwd.x * FRONT, y = eye.y + fwd.y * FRONT, z = eye.z + fwd.z * FRONT };
            world.events.Add(new SimEvent { t = world.t, type = "spray", hit = who != null, a = eye, b = b, big = Wears(world.officer, "riotArmor") ? "can" : null });
            if (who == null)
            {
                // Next to them: on the road, unless it was meant for the sky.
                if (fwd.y < 0.15) Spill(world, eye.x + fwd.x * 2.9, eye.z + fwd.z * 2.9, 0.16);
                return true;
            }
            var rng = RngRules.CreateRng(world.horde.protest.rng);
            var su = who.suit;
            if (into && !Covered(world, who))
            {
                su.dose += 0.25 / (su.size * su.size);
                su.by = world.officers.IndexOf(o);
                su.haze = Math.Max(su.haze, Math.Min(0.3, su.dose * 0.3));
                Happens(world, who, "fan");
                Itches(su, 9);
                if (su.dose >= 0.5 && rng.Next() < 0.05) Queasy(world, who, rng.Range(0.3, 1.2));
                if (su.dose >= 1 - 1e-9) Fill(world, who, rng);
                else
                {
                    // That tickles. They look round for it, but not at once: about long enough for a good burst.
                    if (su.until < world.t + 5 && su.act is not ("charge" or "sneak" or "thief" or "squeeze" or "press" or "gush" or "dance")) (su.to, su.until) = (null, world.t + 1.2);
                    Says(world, who, IN_LINES, rng, 5);
                }
            }
            else if (who.state != "down")
            {
                double fx = Ahead(who).x * (o.pos.x - who.pos.x) + Ahead(who).z * (o.pos.z - who.pos.z);
                Happens(world, who, "drip");
                Spill(world, who.pos.x + (o.pos.x - who.pos.x) / Math.Max(1, V8.Hypot(o.pos.x - who.pos.x, o.pos.z - who.pos.z)) * 0.55, who.pos.z + (o.pos.z - who.pos.z) / Math.Max(1, V8.Hypot(o.pos.x - who.pos.x, o.pos.z - who.pos.z)) * 0.55, 0.22);
                if (fx > 0)
                {
                    // All over the window. It does not hurt, but it is all they see.
                    if (su.blind < world.t) Says(world, who, rng.Next() < 0.5 ? FRONT_LINES : BLIND_LINES, rng, 2);
                    su.blind = world.t + 4.5;
                    su.wet = Math.Max(su.wet, 0.15);
                    if (su.act == "charge") (su.act, su.at) = ("spent", world.t);
                }
                else Says(world, who, FRONT_LINES, rng, 4);
            }
            world.horde.protest.rng = rng.State();
            return true;
        }

        /// <summary>One less for this part, once each: whoever is on their way home already, or full, was counted then.</summary>
        static void Counts(World world, Suit s)
        {
            if (s.act is "walk" or "charge" or "spent" or "sneak" or "thief" or "squeeze" or "press" or "gush" or "dance") world.horde.protest.done++;
        }

        static void Fill(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            Counts(world, s);
            (s.act, s.at, s.dose) = ("fill", world.t, 1);
            (s.behind, s.fit, s.tipAt) = (null, -1, -1);
            Sign(world, c);
            if (rng.Next() < 0.17) Queasy(world, c, rng.Range(0.9, 1.6));
            // The first one always flies: that is how you find out.
            var r = rng.Next();
            s.end = s.size > 1 ? "loose" : world.horde.downed == 0 || r < 0.38 ? "fly" : r < 0.58 ? "burst" : r < 0.76 ? "ball" : r < 0.93 ? "tight" : "sag";
            s.veer = rng.Range(-1, 1);
            s.v = new Vec3();
            s.spoke = -9;
            Says(world, c, FILL_LINES, rng, 0);
            Happens(world, c, "fill");
            // Whoever sees it has learned something.
            foreach (var o in world.civilians)
                if (o.suit != null && !o.suit.bare && o != c && Up(o) && SharedMath.Dist2d(o.pos, c.pos) < 9)
                {
                    o.suit.wary = Math.Min(1, o.suit.wary + 0.12);
                    if (rng.Next() < 0.015) Queasy(world, o, rng.Range(1, 4));
                    // Not what they signed up for.
                    else if (world.horde.wave > 1 && o.suit.act == "walk" && o.suit.size <= 1 && rng.Next() < 0.05) Leave(world, o, rng);
                }
            var near = Nearest(world, c, 9, o => o.suit.act == "walk");
            if (near != null && world.horde.wave > 1) Says(world, near, WARN_LINES, rng, 6);
        }

        static Civilian Nearest(World world, Civilian c, double r, Predicate<Civilian> ok)
        {
            Civilian best = null;
            foreach (var o in world.civilians)
            {
                if (o == c || o.suit == null || !Up(o) || !ok(o)) continue;
                var d = SharedMath.Dist2d(o.pos, c.pos);
                if (d < r) (best, r) = (o, d);
            }
            return best;
        }

        static void Says(World world, Civilian c, string[] lines, Rng rng, double again)
        {
            if (world.t < c.suit.spoke + again) return;
            var text = lines[(int)Math.Floor(rng.Next() * lines.Length)].Replace("@", c.suit.kind);
            // One at a time: what has to wait its turn is no longer about anything by then.
            var p = world.horde.protest;
            if (world.t < p.talkTo) return;
            p.talkTo = world.t + 0.7 + text.Length * 0.065;
            c.suit.spoke = world.t;
            CiviliansAi.CivSay(world, c, text, again == 0);
        }

        // ---- The march ----

        static double Size(double wave) => Math.Min(POOL - 6, 8 + wave * 5);

        public static void Update(World world)
        {
            var h = world.horde;
            var p = h.protest;
            var rng = RngRules.CreateRng(p.rng);
            foreach (var o in world.officers) Dressed(world, o);
            // The tanks get their pressure back while nobody is squeezing. Slowly enough to think about the next one.
            if (world.tick % 4 == 0)
                foreach (var o in world.officers) if (o.pepper < TANK && (world.tick % 20 == 0 || world.t > o.nextShot + 0.7)) o.pepper++;
            if (p.phase == "gear")
            {
                // They wait for nobody for ever.
                var ready = world.officers.TrueForAll(o => o.ai != null || o.away == true || o.gear?.Count == GEAR.Length);
                if (ready || world.t > p.at + 30)
                {
                    (p.phase, p.at, p.partAt) = ("march", world.t, world.t);
                    Radio(world, Tip(p.kind));
                }
            }
            Waves(world, rng);
            var mine = new List<Civilian>();
            foreach (var c in world.civilians) if (c.suit != null && c.state != "gone") mine.Add(c);
            Thieves(world, mine);
            Squeezes(world, mine, rng);
            Hydrants(world, mine, rng);
            Dancers(world, mine, rng);
            Snaps(world, mine);
            foreach (var c in mine)
            {
                c.t += Types.DT;
                Tick(world, c, rng);
            }
            Apart(world, mine);
            // All of them together, muffled by the vinyl, for as long as they think it is going well.
            if (world.tick % CHANT == 0 && Mood(h) == "march")
            {
                var all = mine.FindAll(c => Up(c) && c.suit.act == "walk" && c.suit.blind < world.t);
                if (all.Count >= 4) Happens(world, all[all.Count / 2], "chant");
            }
            if (world.t >= p.chantAt && mine.Count > 0)
            {
                p.chantAt = world.t + (Mood(h) == "panic" ? rng.Range(1.8, 3.2) : rng.Range(3.5, 6.5));
                var loud = mine[(int)Math.Floor(rng.Next() * mine.Count)];
                if (Up(loud) && loud.suit.act == "walk" && loud.suit.blind < world.t) Says(world, loud, Mood(h) == "march" ? CHANTS : Mood(h) == "lost" ? LOST_LINES : PANIC_LINES, rng, 8);
            }
            p.rng = rng.State();
        }

        static void Dressed(World world, Officer o)
        {
            if (o.ai != null) o.gear = new List<string>(GEAR);
        }

        /// <summary>The first of them all here at once, for a film that begins in the middle of it.</summary>
        public static void AtOnce(World world, int count)
        {
            var (h, p) = (world.horde, world.horde.protest);
            var rng = RngRules.CreateRng(p.rng);
            (p.phase, h.nextWaveAt) = ("march", world.t);
            Waves(world, rng);
            h.toSpawn = count - world.civilians.FindAll(c => c.suit != null && c.state != "gone").Count;
            for (var i = 0; i < 300 && h.toSpawn > 0 && Free(world) is { } free; i++) Arrive(world, free, rng);
            p.rng = rng.State();
        }

        static void Waves(World world, Rng rng)
        {
            var h = world.horde;
            var p = h.protest;
            var (left, here) = (0, 0);
            foreach (var c in world.civilians)
            {
                if (c.suit == null || c.state == "gone" || c.suit.hurt) continue;
                here++;
                if (c.suit.act == "walk" || c.suit.act == "charge" || c.suit.act == "spent" || c.suit.act is "sneak" or "thief" or "squeeze" or "press" or "gush" or "dance" or "fill" or "fly" or "tight" or "ball" or "loose") left++;
            }
            if (p.phase == "march" && h.wave > 0 && h.toSpawn <= 0)
            {
                // Past this the rest of them have had enough, one after the other.
                if (p.broke < 0 && (p.done >= Size(h.wave) * 0.5 || p.done >= 3 && world.t > p.partAt + 50))
                {
                    p.broke = world.t;
                    if (h.wave > 1) Radio(world, h.wave >= p.last ? "Dispatch: they're breaking up. Let them go." : "Dispatch: that one's had enough. Some of them are leaving.");
                }
                if (h.wave >= p.last)
                {
                    if (here > 0) p.clearAt = -1;
                    else if (p.clearAt < 0) p.clearAt = world.t + 2.5;
                    else if (world.t >= p.clearAt && !world.mission.ended)
                    {
                        world.events.Add(new SimEvent { t = world.t, type = "hordeWave", wave = h.wave, cleared = true });
                        Radio(world, "Dispatch: street's clear. The rental place wants to know who's paying for the suits.");
                        MissionRules.EndMission(world, 6, "hordeOver");
                    }
                }
                else if (left <= 4 && p.broke >= 0 && h.nextWaveAt < 0)
                {
                    h.nextWaveAt = world.t + 1.5;
                    world.events.Add(new SimEvent { t = world.t, type = "hordeWave", wave = h.wave, cleared = true });
                }
            }
            if (h.nextWaveAt >= 0 && world.t >= h.nextWaveAt)
            {
                h.wave++;
                h.nextWaveAt = -1;
                h.toSpawn = Size(h.wave);
                (p.done, p.broke, p.from, p.partAt) = (0, -1, null, world.t);
                p.kind = h.wave == 1 ? "march" : h.wave >= p.last ? "parade" : p.last < LAST ? p.order[0] : h.wave == 2 ? "guards" : // (The riot always comes, and last before the parade: it is what all of it grows into.)
                    h.wave == 4 ? "riot" : p.order.Find(k => k != "riot");
                foreach (var o in world.officers)
                {
                    o.pepper = TANK;
                    if (o.alive) o.hp = 100;
                }
                world.events.Add(new SimEvent { t = world.t, type = "hordeWave", wave = h.wave, cleared = false });
                // (While they dress they have other things on their mind.)
                if (p.phase == "march") Radio(world, Tip(p.kind));
            }
            if (h.toSpawn > 0 && world.tick % 6 == 0)
            {
                var free = Free(world);
                if (free != null) Arrive(world, free, rng);
            }
        }

        static string Tip(string kind) => kind switch
        {
            "march" => "Dispatch: spray does nothing from the front. Those suits have a fan. It's on the butt.",
            "guards" => "Dispatch: they've worked it out. They're watching their behinds.",
            "pairs" => "Dispatch: they're going butt to butt. Shove them apart.",
            "conga" => "Dispatch: be advised, it's a conga line. Start at the back.",
            "riot" => "Dispatch: it's a riot now. They bounce.",
            _ => "Dispatch: they brought the parade balloon. It's got a fan like a truck.",
        };

        /// <summary>A place in the pool: somebody off stage, or whoever has been lying there the longest.</summary>
        static Civilian Free(World world)
        {
            Civilian old = null;
            foreach (var c in world.civilians)
            {
                if (c.mob?.held != true) continue;
                if (c.state == "gone") return c;
                if (c.suit?.act == "out" && world.t > c.suit.at + 6 && (old == null || c.suit.at < old.suit.at) && !Seen(world, c.pos, c.suit.size, true)) old = c;
            }
            if (old != null) Horde.ClearBody(world, old);
            return old;
        }

        static readonly XZ[] WAYS = { new XZ { x = -17, z = -80 }, new XZ { x = 25, z = -79 }, new XZ { x = 0, z = -60 }, new XZ { x = 0, z = -99 } };

        /// <summary>An officer could see somebody standing there (wherever they look right now: heads turn).</summary>
        public static bool Seen(World world, Vec3 p, double size = 1, bool spare = false)
        {
            foreach (var o in world.officers)
            {
                if (!o.alive || o.away == true || SharedMath.Dist2d(o.pos, p) > 90) continue;
                var eye = Player.EyeOf(o);
                foreach (var y in size > 1 ? TALL : HIGH)
                    foreach (var side in spare ? WIDE : SIDES)
                    {
                        // (Both sides of them as well: a balloon is wide.)
                        double x = p.x - eye.x, z = p.z - eye.z, l = Math.Max(0.1, V8.Hypot(x, z));
                        if (Raycast.LineOfSight(world, eye, new Vec3 { x = p.x - z / l * side * size, y = p.y + y, z = p.z + x / l * side * size }, true)) return true;
                    }
            }
            // (Wide as it is, its middle may show between two things that hide its sides.)
            return size > 1 && Seen(world, p, 1, spare);
        }
        static readonly double[] HIGH = { 0.6, 1.9 }, TALL = { 0.6, 2, 3.8 }, SIDES = { 0, -0.6, 0.6 }, WIDE = { 0, -0.6, 0.6, -0.3, 0.3, -1, 1 };

        /// <summary>Not in some nook: a step to every side is free.</summary>
        static bool Open(World world, Vec3 p)
        {
            for (var i = 0; i < 4; i++)
                if (!Nav.Walkable(world.level, p, new Vec3 { x = p.x + (i == 0 ? 1.4 : i == 1 ? -1.4 : 0), y = 0, z = p.z + (i == 2 ? 1.4 : i == 3 ? -1.4 : 0) })) return false;
            return true;
        }

        /// <summary>A place round some corner that one can walk from or to (`by`), out of every officer's sight and as near to `like` as it gets. None: null.</summary>
        static XZ Hidden(World world, Rng rng, Vec3 by, XZ like, Vec3 notPast = null)
        {
            var found = new List<(double far, XZ at)>();
            for (var i = 0; i < 60; i++)
            {
                double a = rng.Range(0, Math.PI * 2), r = rng.Range(15, 52);
                var q = new Vec3 { x = CENTER.x + V8.Sin(a) * r, y = 0, z = CENTER.z + V8.Cos(a) * r };
                if (!Nav.Walkable(world.level, q, q)) continue;
                q.y = SharedTerrain.HeightAt(world.level, q.x, q.z);
                if (!Open(world, q) || Seen(world, q, 1, true)) continue;
                var far = V8.Hypot(q.x - like.x, q.z - like.z);
                if (notPast != null && (q.x - by.x) * (notPast.x - by.x) + (q.z - by.z) * (notPast.z - by.z) > 0) far += 15;
                found.Add((far, new XZ { x = q.x, z = q.z }));
            }
            found.Sort((a, b) => a.far != b.far ? a.far.CompareTo(b.far) : a.at.x.CompareTo(b.at.x));
            for (var i = 0; i < found.Count && i < 4; i++)
            {
                var path = Nav.FindPath(world.level, new Vec3 { x = found[i].at.x, y = 0, z = found[i].at.z }, by);
                if (path == null || path.Count == 0) continue;
                double long_ = V8.Hypot(path[0].x - found[i].at.x, path[0].z - found[i].at.z);
                for (var k = 1; k < path.Count; k++) long_ += SharedMath.Dist2d(path[k - 1], path[k]);
                if (long_ < 75) return found[i].at;
            }
            return null;
        }

        static void Arrive(World world, Civilian c, Rng rng)
        {
            var h = world.horde;
            var p = h.protest;
            // All of them from the same corner, one march. Nobody appears where an officer could see it: then they come from another one, or a moment later.
            var way = WAYS[(int)(Math.Floor(h.wave * 7 + world.seed) % WAYS.Length)];
            var mid = new Vec3 { x = CENTER.x, y = 0, z = CENTER.z };
            var big = p.kind == "parade" && h.toSpawn == Size(h.wave);
            Vec3 at = null;
            for (var i = 0; i < 8 && at == null && p.from != null; i++)
            {
                var q = new Vec3 { x = p.from.x + rng.Range(-3, 3), y = 0, z = p.from.z + rng.Range(-3, 3) };
                if (!Nav.Walkable(world.level, q, q)) continue;
                q.y = SharedTerrain.HeightAt(world.level, q.x, q.z);
                // (On this side of every fence, and with room round them.)
                if (!Open(world, q) || Seen(world, q, big ? 2 : 1, true) || !(Nav.FindPath(world.level, q, mid) is { Count: > 0 } path)) continue;
                // (Nor after the first step: that one may already bring them round the corner.)
                double dx = path[0].x - q.x, dz = path[0].z - q.z, d = Math.Max(0.5, V8.Hypot(dx, dz));
                if (Seen(world, new Vec3 { x = q.x + dx / d * 0.5, y = q.y, z = q.z + dz / d * 0.5 }, big ? 2 : 1, true)) continue;
                (at, c.path) = (q, path);
            }
            if (at == null)
            {
                p.from = Hidden(world, rng, mid, way);
                return;
            }
            var n = h.toSpawn--;
            var role = big ? "parade" : p.kind switch
            {
                "march" => "march",
                "guards" => rng.Next() < 0.5 ? "guard" : "march",
                "pairs" => "pair",
                "conga" => "conga",
                _ => rng.Next() < 0.55 ? "riot" : "guard",
            };
            var was = p.kind == "pairs" || p.kind == "conga" ? Last(world, role, p.kind == "pairs" ? 1 : 5) : null;
            (c.state, c.t, c.hp, c.pos) = ("idle", 0, 100, at);
            c.yaw = V8.Atan2(CENTER.x - at.x, CENTER.z - at.z);
            (c.goal, c.scared, c.phoneOut, c.stagger, c.stride) = (null, false, false, 0, null);
            c.pose = SkeletonRules.POSES["idle"].Slice();
            c.blend = c.pose.Slice();
            c.suit = new Suit
            {
                kind = SUITS[(int)Math.Floor(rng.Next() * SUITS.Length)], coming = true, role = role, act = "walk", at = world.t, size = big ? 2 : 1,
                sign = !big && role != "riot" && rng.Next() < 0.6 ? "placard" + Js.Str(Math.Floor(rng.Next() * SIGNS)) : null,
                beat = rng.Range(0, 6.28), veer = rng.Next() < 0.5 ? -1 : 1, until = world.t,
                look = Math.Floor(rng.Next() * LOOKS), wary = role == "march" ? 0 : Math.Min(0.9, 0.3 + h.wave * 0.06), behind = was?.id, bumped = world.t + rng.Range(0, 3) - 4,
            };
            // What it is all about ("PAID LEAVE FOR ALL"): one of the first of every part has it, whatever else they wrote.
            if (!big && role != "riot" && n >= Size(h.wave) - 1) c.suit.sign = "placard0";
            world.events.Add(new SimEvent { t = world.t, type = "hordeSpawn", id = c.id });
            if (big) Says(world, c, new[] { "MAKE WAY FOR THE @!" }, rng, 0);
        }

        /// <summary>The one to line up with: nobody has them yet, and the line is not too long.</summary>
        static Civilian Last(World world, string role, int most)
        {
            foreach (var c in world.civilians)
            {
                if (c.suit == null || c.suit.role != role || !Up(c) || c.suit.act != "walk") continue;
                if (world.civilians.Exists(o => o.suit?.behind == c.id && Up(o))) continue;
                var n = 1;
                for (var q = Ahead(world, c); q != null && n < 9; q = Ahead(world, q)) n++;
                if (n <= most) return c;
            }
            return null;
        }
        /// <summary>Whoever they are holding on to, while that one is still on their feet.</summary>
        static Civilian Ahead(World world, Civilian c)
        {
            var id = c.suit.behind;
            if (id == null) return null;
            var o = world.civilians.Find(q => q.id == id);
            if (o?.suit != null && Up(o) && o.suit.act == "walk") return o;
            c.suit.behind = null;
            return null;
        }

        // ---- One of them, one tick ----

        static void Tick(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            var since = world.t - s.at;
            // Off their feet or out of it: they let go of what was never theirs.
            if (s.loot >= 0 && (s.act != "thief" || c.state == "down")) GiveBack(world, c, TANK);
            if (s.act is "thief" or "sneak" or "squeeze" or "press" or "gush" or "dance" && c.state == "down") Unpair(world, c);
            // The pepper in there only ever thins out once it is over.
            if (s.act == "out")
            {
                s.air = Math.Max(0.08, s.air - Types.DT * 0.9);
                s.haze = Math.Max(0, s.haze - Types.DT * 0.12);
                if (c.state != "down") Drop(world, c, 0.5);
                // Nobody stays for the speeches: out of it, and home.
                if (!s.hurt && since > (s.end == "burst" ? 1 : 4.5) + s.beat * (s.end == "burst" ? 0.15 : 0.35))
                {
                    Bodies.ClearPerson(world, c.id);
                    (c.state, c.t) = ("idle", 0);
                    (s.way, s.left) = ("shed", world.t);
                    (s.act, s.at) = ("shed", world.t);
                }
                return;
            }
            Window(world, c, rng);
            if (s.act == "fly")
            {
                Fly(world, c, since, rng);
                return;
            }
            if (s.act == "fill")
            {
                Filling(world, c, since, rng);
                return;
            }
            if (s.act == "tight")
            {
                Tight(world, c, since, rng);
                return;
            }
            if (s.act == "loose")
            {
                Loose(world, c, since, rng);
                return;
            }
            if (s.act == "ball")
            {
                Ball(world, c, since, rng);
                return;
            }
            if (c.state == "down")
            {
                (s.fit, s.tipAt) = (-1, -1);
                // Lying down they forget the way home: a new one from where they get up.
                (s.exit, s.to) = (null, s.exit != null ? null : s.to);
                // Shot: the air goes out of it, and it was never about that.
                if (world.bodies?[c.id] != null && world.bodies[c.id].upAt == null)
                {
                    Counts(world, s);
                    Sign(world, c);
                    (s.act, s.at, s.hurt) = ("out", world.t, true);
                }
                return;
            }
            if (c.state != "idle") c.state = "idle";
            if (Tipped(world, c)) return;
            s.haze = Math.Max(s.dose * 0.3, s.haze - Types.DT * 0.1);
            if (s.dose > 0) s.dose = Math.Max(0, s.dose - Types.DT * 0.05);
            if (CarHit.Reeling(world, c.id))
            {
                (s.to, s.until) = (null, world.t);
                if (s.act is "charge" or "squeeze" or "press" or "gush" or "dance") Unpair(world, c, "spent");
                Mobs.Show(c, Arms(SkeletonRules.POSES["shoved"], -0.9, 1.1, -0.9, 1.1), c.yaw, 0, 12);
                return;
            }
            if (s.act == "shed")
            {
                Shed(world, c, since, rng);
                return;
            }
            // Still getting to their feet: first that.
            if (world.rising?[c.id] != null) return;
            if (Slips(world, c, rng) || Coughs(world, c, rng)) return;
            if (s.act == "leave")
            {
                Home(world, c, rng);
                return;
            }
            var broke = world.horde.protest.broke;
            if (broke >= 0 && s.size <= 1 && s.act == "walk" && world.t > broke + 0.6 && rng.Next() < Types.DT * 0.35)
            {
                Leave(world, c, rng);
                return;
            }
            var o = Horde.NearestOfficer(world, c.pos);
            double ox = o.pos.x - c.pos.x, oz = o.pos.z - c.pos.z, d = Math.Max(0.01, V8.Hypot(ox, oz));
            var blind = s.blind > world.t;
            // (In a line once they are all there.)
            var lead = s.behind != null && !s.coming ? Ahead(world, c) : null;
            if (s.act == "squeeze")
            {
                Squeeze(world, c, since, rng);
                return;
            }
            if (s.act == "press")
            {
                Press(world, c, since, rng);
                return;
            }
            if (s.act == "dance")
            {
                Dance(world, c);
                return;
            }
            if (s.act == "gush")
            {
                Gush(world, c, since, rng);
                return;
            }
            if (s.act == "sneak")
            {
                Sneak(world, c, since, rng);
                return;
            }
            if (s.act == "thief")
            {
                Thief(world, c, since, rng);
                return;
            }
            if (s.act == "charge")
            {
                Charge(world, c, o, ox, oz, d, since, rng);
                return;
            }
            if (s.act == "spent")
            {
                // All that way in a balloon: bent over, getting their breath, fan in the air.
                var puffed = Arms(SkeletonRules.POSES["idle"], 0.25, 0.9, 0.25, 0.9);
                puffed[2] = 0.55 + V8.Sin(world.t * 7) * 0.06;
                Mobs.Show(c, puffed, c.yaw, 0, 8);
                if (since > 2.6) (s.act, s.at, s.bumped) = ("walk", world.t, world.t);
                return;
            }
            if ((s.role == "riot" || s.role == "parade") && !blind && d < 11 && d > 2 && world.t > s.bumped + (s.size > 1 ? 7 : 4) && Charging(world) < 2 + world.officers.Count)
            {
                (s.act, s.at, s.to) = ("charge", world.t, new XZ { x = ox / d, z = oz / d });
                Says(world, c, CHARGE_LINES, rng, 6);
                Tells.CivilianTell(world, c.id, "swing", 0.7);
                return;
            }
            // With their back to a wall, or in a shop with you in the door, you never get at the fan, and they never get away: then they make a run for it, past you or over you.
            if (!blind && !s.coming && d < 2.6 && world.t > s.bumped + 5 && Turn(world, s, 15) && Charging(world) < 2 + world.officers.Count
                && (!Nav.Walkable(world.level, c.pos, new Vec3 { x = c.pos.x - V8.Sin(c.yaw) * 1.3, y = 0, z = c.pos.z - V8.Cos(c.yaw) * 1.3 })
                    || !Nav.Walkable(world.level, c.pos, new Vec3 { x = CENTER.x, y = 0, z = CENTER.z })))
            {
                var way = Nav.FindPath(world.level, c.pos, new Vec3 { x = CENTER.x, y = 0, z = CENTER.z })?.Find(q => SharedMath.Dist2d(q, c.pos) > 1) ?? new Vec3 { x = CENTER.x, y = 0, z = CENTER.z };
                double x = way.x - c.pos.x, z = way.z - c.pos.z, l = Math.Max(0.5, V8.Hypot(x, z));
                (s.act, s.at, s.to) = ("charge", world.t, new XZ { x = x / l, z = z / l });
                Tells.CivilianTell(world, c.id, "swing", 0.7);
                return;
            }
            var (vx, vz) = (0.0, 0.0);
            double yaw = c.yaw, turn = 2.2;
            if (lead != null && !blind)
            {
                var f = Ahead(lead);
                if (s.role == "pair")
                {
                    // Butt to butt: wherever the other one looks, they look the other way.
                    (vx, vz) = (lead.pos.x - f.x * 1.0 - c.pos.x, lead.pos.z - f.z * 1.0 - c.pos.z);
                    yaw = lead.yaw + Math.PI;
                    turn = 6;
                }
                else
                {
                    (vx, vz) = (lead.pos.x - f.x * 1.05 - c.pos.x, lead.pos.z - f.z * 1.05 - c.pos.z);
                    yaw = V8.Atan2(lead.pos.x - c.pos.x, lead.pos.z - c.pos.z);
                    turn = 5;
                }
                var far = V8.Hypot(vx, vz);
                var pace = Math.Min(3, far * 3) / Math.Max(0.05, far);
                (vx, vz) = (vx * pace, vz * pace);
            }
            else
            {
                if (s.coming)
                {
                    Coming(world, c);
                    if (c.state == "gone") return;
                }
                else if (s.to == null && world.t >= s.until || s.to != null && (world.t >= s.until || V8.Hypot(s.to.x - c.pos.x, s.to.z - c.pos.z) < 0.6)) Wander(world, c, rng);
                if (s.to != null)
                {
                    double x = s.to.x - c.pos.x, z = s.to.z - c.pos.z, l = Math.Max(0.05, V8.Hypot(x, z));
                    var v = blind ? 1.3 : s.coming ? 2.8 : s.role == "conga" ? 1.25 : s.size > 1 ? 0.8 : 0.95;
                    var go = s.coming ? Round(world, c, x / l, z / l) : new XZ { x = x / l, z = z / l };
                    (vx, vz) = (go.x * v, go.z * v);
                    yaw = V8.Atan2(go.x, go.z);
                }
                // Once they know, they keep their front to you. You are quicker than a balloon.
                if (!blind && s.role != "conga" && d < 6 && s.wary > 0)
                {
                    yaw = V8.Atan2(ox, oz);
                    turn = (0.5 + s.wary * 1.1) / s.size;
                    (vx, vz) = (vx * 0.4, vz * 0.4);
                }
                else if (s.role == "march" && s.to == null) yaw = c.yaw + V8.Sin(world.t * 0.8 + s.beat) * 0.4;
            }
            var was = new Vec3(c.pos);
            Go(world, c, vx, vz);
            var went = V8.Hypot(c.pos.x - was.x, c.pos.z - was.z) / Types.DT;
            if (blind) Feel(world, c, V8.Hypot(vx, vz), went, rng);
            // `Show` has its own ease for the turn; this is how fast they can turn at all.
            var by = SharedMath.Clamp(SharedMath.WrapAngle(yaw - c.yaw), -turn * Types.DT, turn * Types.DT);
            Mobs.Show(c, Dance(world, c, blind, d), SharedMath.WrapAngle(c.yaw + by / (1 - V8.Exp(-6 * Types.DT))), went, 9);
        }

        static int Charging(World world)
        {
            var n = 0;
            foreach (var c in world.civilians) if (c.suit?.act == "charge") n++;
            return n;
        }

        /// <summary>The way they want to go, or round whatever they hang on (the ways know nothing of parked cars).</summary>
        static XZ Round(World world, Civilian c, double x, double z)
        {
            var s = c.suit;
            if (world.tick % 30 == 0)
            {
                if (s.mark != null && V8.Hypot(s.mark.x - c.pos.x, s.mark.z - c.pos.z) < 0.3)
                {
                    if (s.hung > world.t - 2) s.veer = -s.veer;
                    s.hung = world.t + 1.4;
                    s.hangs++;
                }
                s.mark = new XZ { x = c.pos.x, z = c.pos.z };
            }
            if (s.hung < world.t) return new XZ { x = x, z = z };
            double sin = V8.Sin(s.veer * 1.5), cos = V8.Cos(s.veer * 1.5);
            return new XZ { x = x * cos + z * sin, z = z * cos - x * sin };
        }

        /// <summary>
        /// Every `every` ticks, and everybody at a moment of their own: with all of them looking for their way in the same tick, that one
        /// tick took ten times as long and the picture stood still (Jan 2).
        /// </summary>
        static bool Turn(World world, Suit s, int every) => (world.tick + Math.Floor(s.beat * 9.5)) % every == 0;

        /// <summary>To the crossing, round the corners, at a good pace.</summary>
        static void Coming(World world, Civilian c)
        {
            var s = c.suit;
            // Lost on the way, and nobody has seen them yet: they try again from somewhere else.
            if (world.t > s.at + 35 && Turn(world, s, 10) && !Seen(world, c.pos, s.size, true))
            {
                world.horde.toSpawn++;
                world.horde.protest.from = null;
                Horde.ClearBody(world, c);
                return;
            }
            // (A new way now and then: the others push, and round a corner a balloon hangs on easily.)
            if (Turn(world, s, 60)) c.path = Nav.FindPath(world.level, c.pos, new Vec3 { x = CENTER.x, y = 0, z = CENTER.z }) ?? c.path;
            while (c.path.Count > 0 && SharedMath.Dist2d(c.path[0], c.pos) < 0.5) c.path.RemoveAt(0);
            if (c.path.Count == 0 || V8.Hypot(c.pos.x - CENTER.x, c.pos.z - CENTER.z) < 9)
            {
                (s.coming, s.to, s.until) = (false, null, world.t);
                c.path = new List<Vec3>();
                return;
            }
            (s.to, s.until) = (new XZ { x = c.path[0].x, z = c.path[0].z }, world.t + 6);
        }

        static void Wander(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            s.to = null;
            s.until = world.t + rng.Range(1, 2.5);
            if (rng.Next() < 0.3) return;
            for (var i = 0; i < 6; i++)
            {
                var a = rng.Range(0, Math.PI * 2);
                var r = rng.Range(0, 10);
                var q = new XZ { x = CENTER.x + V8.Sin(a) * r, z = CENTER.z + V8.Cos(a) * r };
                if (!Nav.Walkable(world.level, c.pos, q)) continue;
                (s.to, s.until) = (q, world.t + rng.Range(5, 10));
                return;
            }
            // Round a corner: as the crow does not fly.
            var path = Nav.FindPath(world.level, c.pos, new Vec3 { x = CENTER.x, y = 0, z = CENTER.z });
            if (path != null && path.Count > 0) (s.to, s.until) = (new XZ { x = path[0].x, z = path[0].z }, world.t + 6);
        }

        static void Go(World world, Civilian c, double vx, double vz)
        {
            c.pos.x += vx * Types.DT;
            c.pos.z += vz * Types.DT;
            Solid(world, c);
            // A shut door goes open, belly first. (They went straight through it, and one was shut in the donut shop with nobody able to spray them.)
            if (Turn(world, c.suit, 4) && (vx != 0 || vz != 0)) Doors.BurstDoors(world, c.pos);
            c.pos.y = SharedTerrain.HeightAt(world.level, c.pos.x, c.pos.z);
        }
        static void Solid(World world, Civilian c)
        {
            // (Whoever hangs on something pulls their belly in.)
            var r = c.suit.act == "loose" ? 1.3 : c.suit.hung > world.t ? 0.3 : c.suit.coming || c.suit.act == "leave" ? 0.4 : Math.Min(0.6, 0.4 * c.suit.size);
            Player.Collide(c.pos, r, StopCar.GeometryNow(world).solids, world.level.bounds);
            VehicleRules.CollideCars(world, c.pos, r);
            double x = c.pos.x - CENTER.x, z = c.pos.z - CENTER.z, l = V8.Hypot(x, z);
            if (l > FENCE && c.suit.act != "leave" && !c.suit.coming) (c.pos.x, c.pos.z) = (CENTER.x + x / l * FENCE, CENTER.z + z / l * FENCE);
        }

        /// <summary>How close a blown up suit comes to an officer: an arm's length. Only a charge comes closer.</summary>
        public static double Room(Civilian c) => 0.85 + 0.45 * c.suit.size;

        /// <summary>Balloons are wide: they squash up against each other, no closer. A line stays a line.</summary>
        static void Apart(World world, List<Civilian> all)
        {
            for (var i = 0; i < all.Count; i++)
                for (var j = i + 1; j < all.Count; j++)
                {
                    Civilian a = all[i], b = all[j];
                    if (!Up(a) || !Up(b)) continue;
                    var room = (a.suit.size + b.suit.size) * 0.47;
                    double x = b.pos.x - a.pos.x, z = b.pos.z - a.pos.z, d = V8.Hypot(x, z);
                    if (d >= room || d < 1e-4) continue;
                    var k = (room - d) / d * 0.25;
                    (a.pos.x, a.pos.z, b.pos.x, b.pos.z) = (a.pos.x - x * k, a.pos.z - z * k, b.pos.x + x * k, b.pos.z + z * k);
                    Solid(world, a);
                    Solid(world, b);
                }
            // Nobody stands in the middle of somebody who is lying there.
            foreach (var l in all)
            {
                if (l.state != "down" || !(world.bodies?[l.id]?.rd is { } rd)) continue;
                int head = (int)RagdollBody.P.head * 3, footL = (int)RagdollBody.P.footL * 3, footR = (int)RagdollBody.P.footR * 3;
                double hx = rd.pos[head], hz = rd.pos[head + 2], fx = (rd.pos[footL] + rd.pos[footR]) / 2 - hx, fz = (rd.pos[footL + 2] + rd.pos[footR + 2]) / 2 - hz, long2 = Math.Max(1e-4, fx * fx + fz * fz);
                foreach (var c in all)
                {
                    if (!Up(c) || c.suit.act is "fly" or "loose" or "charge" or "press" || world.rising?[c.id] != null) continue;
                    var k = Math.Min(1, Math.Max(0, ((c.pos.x - hx) * fx + (c.pos.z - hz) * fz) / long2));
                    double x = c.pos.x - hx - fx * k, z = c.pos.z - hz - fz * k, d = V8.Hypot(x, z), room = (l.suit.size + c.suit.size) * 0.42;
                    if (d >= room) continue;
                    // Off to the side, whichever side they are on; and if there is a wall there, over to the other one.
                    double lng = Math.Sqrt(long2), side = (c.pos.x - hx) * -fz + (c.pos.z - hz) * fx >= 0 ? 1 : -1;
                    if (d < 0.08) (x, z, d) = (-fz / lng * side, fx / lng * side, 1);
                    double wx = c.pos.x, wz = c.pos.z, step = Math.Min(room - d * (d >= 0.08 && d < 1 ? 1 : 0) + 0.01, 0.1);
                    (c.pos.x, c.pos.z) = (wx + x / d * step, wz + z / d * step);
                    Solid(world, c);
                    if (V8.Hypot(c.pos.x - wx, c.pos.z - wz) > step * 0.5) continue;
                    (c.pos.x, c.pos.z) = (wx + fz / lng * side * step, wz - fx / lng * side * step);
                    Solid(world, c);
                }
            }
            // And an arm's length off an officer, or the bodycam looks at the inside of a duck.
            foreach (var o in world.officers)
            {
                if (!o.alive || o.away == true) continue;
                foreach (var c in all)
                {
                    if (!Up(c) || c.suit.act == "fly" || c.suit.act is "charge" or "press") continue;
                    double x = c.pos.x - o.pos.x, z = c.pos.z - o.pos.z, d = V8.Hypot(x, z);
                    // (Between two officers who stand still, somebody on their way home breathes in and squeezes through: one stood there for two minutes.)
                    var room = c.suit.hung > world.t && c.suit.act == "leave" ? 0.5 : Room(c);
                    if (d >= room || d < 1e-4) continue;
                    var k = (room - d) / d * 0.5;
                    (c.pos.x, c.pos.z) = (c.pos.x + x * k, c.pos.z + z * k);
                    Solid(world, c);
                    // With their back to a wall they cannot: along it then, whichever way there is room.
                    if (SharedMath.Dist2d(c.pos, o.pos) > room * 0.72) continue;
                    double wx = c.pos.x, wz = c.pos.z, most = 0;
                    Vec3 best = null;
                    foreach (var side in new[] { 1, -1 })
                    {
                        (c.pos.x, c.pos.z) = (wx - z / d * side * 0.09, wz + x / d * side * 0.09);
                        Solid(world, c);
                        var far = SharedMath.Dist2d(c.pos, o.pos) + V8.Hypot(c.pos.x - wx, c.pos.z - wz);
                        if (far > most + 1e-6) (most, best) = (far, new Vec3(c.pos));
                    }
                    (c.pos.x, c.pos.z) = (best.x, best.z);
                }
            }
        }

        // ---- Lunch ----

        /// <summary>It is coming up. Once each.</summary>
        static void Queasy(World world, Civilian c, double wait)
        {
            if (c.suit.sickAt < 0 && c.suit.sick <= 0 && !c.suit.bare) c.suit.sickAt = world.t + wait;
        }

        /// <summary>What is on the window: lunch on the inside, pepper on the outside. Both slide.</summary>
        static void Window(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            if (s.bare) return;
            if (s.wet > 0) s.wet = s.blind < world.t && s.wet >= 1 ? 0 : Math.Min(1, s.wet + Types.DT * 0.25);
            if (s.sick > 0) s.sick = Math.Min(1, s.sick + Types.DT * 0.14);
            Hurls(world, c, rng);
            if (s.sickAt < 0 || world.t < s.sickAt || s.sick > 0 || s.act == "shed") return;
            s.sickAt = -1;
            s.sick = 0.05;
            s.blind = Math.Max(s.blind, world.t + 7);
            if (s.act == "charge") (s.act, s.at) = ("spent", world.t);
            s.fit = -1;
            Happens(world, c, "sick");
            // Half of it stays in there with them.
            if (rng.Next() < 0.5) s.hurlAt = world.t + 1.05;
            Says(world, c, SICK_LINES, rng, 0);
            // It goes round.
            var told = false;
            foreach (var o in world.civilians)
            {
                if (o == c || o.suit == null || o.suit.bare || !Up(o) || SharedMath.Dist2d(o.pos, c.pos) > 4) continue;
                if (rng.Next() < 0.1) Queasy(world, o, rng.Range(0.8, 2.6));
                else if (!told && o.suit.act == "walk")
                {
                    told = true;
                    Says(world, o, SAW_LINES, rng, 3);
                }
            }
        }

        /// <summary>Walking about without seeing: into people, walls and cars.</summary>
        static void Feel(World world, Civilian c, double want, double went, Rng rng)
        {
            var s = c.suit;
            if (world.t < s.bumped + 1.1 || want < 0.5) return;
            var f = Ahead(c);
            var o = Nearest(world, c, 1.02, q => q.suit.act != "fill" && (q.pos.x - c.pos.x) * f.x + (q.pos.z - c.pos.z) * f.z > 0.2);
            if (o == null && went > want * 0.45) return;
            s.bumped = world.t;
            (s.to, s.until) = (null, world.t);
            Happens(world, c, "boing");
            CarHit.Reel(world, c.id, new XZ { x = -f.x, z = -f.z }, 1.8);
            if (o != null) CarHit.Reel(world, o.id, new XZ { x = f.x, z = f.z }, 2.4);
            Says(world, c, BUMP_LINES, rng, 3);
        }

        // ---- Going home ----

        static string Mood(HordeState h)
        {
            var gone = h.protest.done / Math.Max(1, Size(h.wave));
            return h.protest.broke >= 0 ? "panic" : h.wave > 1 && gone > 0.25 || h.wave >= 4 ? "lost" : "march";
        }

        /// <summary>The sign stays behind.</summary>
        static void Sign(World world, Civilian c)
        {
            if (c.suit.sign == null) return;
            Litter(world, c, c.suit.sign, 0.5);
            c.suit.sign = null;
        }
        static void Litter(World world, Civilian c, string item, double side)
        {
            double x = c.pos.x + V8.Cos(c.yaw) * side, z = c.pos.z - V8.Sin(c.yaw) * side;
            var list = new List<Litter>(world.litter ?? new List<Litter>());
            list.Add(new Litter { item = item, pos = new Vec3 { x = x, y = SharedTerrain.HeightAt(world.level, x, z), z = z }, ry = c.yaw + c.suit.beat });
            world.litter = list;
            world.horde.protest.litter++;
        }

        static void Leave(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            var r = rng.Next();
            world.horde.protest.done++;
            s.way = s.size > 1 || r < 0.4 ? "waddle" : r < 0.72 ? "shed" : "roll";
            (s.behind, s.left) = (null, world.t);
            Sign(world, c);
            Says(world, c, HOME_LINES, rng, 1);
            Happens(world, c, s.way == "shed" ? "unzip" : s.way);
            (s.act, s.at) = (s.way == "shed" ? "shed" : "leave", world.t);
        }

        /// <summary>Out of it on the spot: down with the air, arms, one leg, and the suit stays where it is.</summary>
        static void Shed(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            const double TAKES = 2.2;
            s.air = Math.Max(0.06, s.air - Types.DT * 0.8);
            s.haze = Math.Max(0, s.haze - Types.DT * 0.6);
            var t = world.t * 11 + s.beat;
            var p = Arms(SkeletonRules.POSES["idle"], -0.6 + V8.Sin(t) * 0.7, 1.25, -0.6 - V8.Sin(t) * 0.7, 1.25, -1.1);
            p[2] = 0.35 + V8.Sin(t * 0.5) * 0.3;
            p[3] = V8.Sin(t * 0.7) * 0.4;
            Mobs.Show(c, p, c.yaw, 0, 10);
            if (since < TAKES) return;
            Litter(world, c, Worn(s).Substring(5).Insert(0, "limp:"), 0);
            Happens(world, c, "shed");
            (s.bare, s.act, s.at, s.sick, s.wet, s.haze, s.blind) = (true, "leave", world.t, 0, 0, 0, -1);
            s.left = world.t;
            Says(world, c, HOME_LINES, rng, 4);
        }

        /// <summary>Off down the road, as fast as that goes.</summary>
        static void Home(World world, Civilian c, Rng rng)
        {
            var s = c.suit;
            if (s.exit == null)
            {
                // Round the next corner, and not past the officer who has the can.
                s.exit = Hidden(world, rng, c.pos, s.hangs > 2 ? WAYS[(int)Math.Floor(rng.Next() * WAYS.Length)] : new XZ { x = c.pos.x, z = c.pos.z }, Horde.NearestOfficer(world, c.pos).pos);
                if (s.exit == null)
                {
                    var far = double.NegativeInfinity;
                    foreach (var w in WAYS)
                    {
                        var l = SharedMath.Dist2d(Horde.NearestOfficer(world, c.pos).pos, new Vec3 { x = w.x, y = 0, z = w.z });
                        if (l > far) (far, s.exit) = (l, new XZ { x = w.x, z = w.z });
                    }
                }
                s.to = null;
                c.path = Nav.FindPath(world.level, c.pos, new Vec3 { x = s.exit.x, y = 0, z = s.exit.z }) ?? new List<Vec3>();
            }
            else if (Turn(world, s, 60)) c.path = Nav.FindPath(world.level, c.pos, new Vec3 { x = s.exit.x, y = 0, z = s.exit.z }) ?? c.path;
            while (c.path.Count > 1 && SharedMath.Dist2d(c.path[0], c.pos) < 0.5) c.path.RemoveAt(0);
            var at = c.path.Count > 0 ? new XZ { x = c.path[0].x, z = c.path[0].z } : s.exit;
            // Gone as soon as nobody can see it. An officer who came along: on to the next corner.
            var there = V8.Hypot(s.exit.x - c.pos.x, s.exit.z - c.pos.z) < 1.5;
            if ((there || world.t > s.left + 14 && Turn(world, s, 10)) && !Seen(world, c.pos, s.size, true) || world.t > s.left + 150)
            {
                Horde.ClearBody(world, c);
                return;
            }
            // Or it will not work this way: another one.
            if (there || s.hangs > 0 && s.hangs % 3 == 0)
            {
                s.hangs++;
                s.exit = null;
                return;
            }
            double x = at.x - c.pos.x, z = at.z - c.pos.z, d = Math.Max(0.05, V8.Hypot(x, z));
            var blind = s.blind > world.t;
            var v = s.bare ? 4.4 : s.way == "roll" ? 2.9 : blind ? 1.2 : s.size > 1 ? 1.4 : 1.9;
            var was = new Vec3(c.pos);
            var go = Round(world, c, x / d, z / d);
            Go(world, c, go.x * v, go.z * v);
            var went = V8.Hypot(c.pos.x - was.x, c.pos.z - was.z) / Types.DT;
            var yaw = V8.Atan2(go.x, go.z);
            if (s.way == "roll" && !s.bare)
            {
                Rolled(c, went, 9);
                c.yaw = SharedMath.WrapAngle(c.yaw + SharedMath.Clamp(SharedMath.WrapAngle(yaw - c.yaw), -4 * Types.DT, 4 * Types.DT));
                return;
            }
            if (s.bare) Mobs.Show(c, SkeletonRules.POSES["run"], yaw, went, 10);
            else
            {
                var p = Dance(world, c, blind, 99);
                // Side to side like a penguin, and a look back now and then.
                p[3] += V8.Sin(world.t * 9 + s.beat) * 0.35;
                p[5] = V8.Sin(world.t * 1.3 + s.beat) > 0.6 ? 0.9 : 0;
                Mobs.Show(c, p, yaw, went, 9);
            }
            if (blind) Feel(world, c, v, went, rng);
        }

        // ---- How they stand: arms well out, or they would be inside the balloon ----

        static List<double> Arms(List<double> from, double lx, double lz, double rx, double rz, double el = -0.5)
        {
            var p = from.Slice();
            (p[6], p[7], p[8], p[9], p[10], p[11]) = (lx, lz, el, rx, -rz, el);
            return p;
        }

        /// <summary>Somebody's suit is where a hand would go: that arm folds up beside their own suit instead of into the next one.</summary>
        static List<double> HandsIn(World world, Civilian c, List<double> p)
        {
            double fx = V8.Sin(c.yaw), fz = V8.Cos(c.yaw);
            for (var i = 0; i < 2; i++)
            {
                var side = i == 0 ? 0.42 : -0.42;
                // Round about where the hand is when it reaches out.
                double hx = c.pos.x + (fx * 0.42 + fz * side) * c.suit.size, hz = c.pos.z + (fz * 0.42 - fx * side) * c.suit.size, k = 0;
                foreach (var o in world.civilians)
                    if (o != c && o.suit is { bare: false } && Up(o))
                        k = Math.Max(k, SharedMath.Clamp((0.78 * o.suit.size - V8.Hypot(o.pos.x - hx, o.pos.z - hz)) / 0.25, 0, 1));
                if (k <= 0) continue;
                var at = 6 + i * 3;
                // (With a sign in it the hand keeps its tilt, or the sign lies down.)
                double up = i == 1 && c.suit.sign != null ? 0 : -0.35, el = i == 1 && c.suit.sign != null ? p[at] + p[at + 2] : -2;
                p[at] += (up - p[at]) * k;
                p[at + 2] += (el - p[at + 2]) * k;
            }
            return p;
        }

        static List<double> Dance(World world, Civilian c, bool blind, double d) => HandsIn(world, c, Dances(world, c, blind, d));
        static List<double> Dances(World world, Civilian c, bool blind, double d)
        {
            var s = c.suit;
            var t = world.t * 6 + s.beat;
            var idle = SkeletonRules.POSES["idle"];
            // Bent over, both hands on a window they cannot wipe.
            if (s.sick > 0 && s.sick < 0.35)
            {
                var ill = Arms(idle, -1.5, 0.85, -1.5, 0.85, -1.1);
                ill[2] = 0.5 + V8.Sin(world.t * 15) * 0.1;
                return ill;
            }
            // Arms out in front, feeling for the world.
            if (blind) return Arms(idle, -1.3 + V8.Sin(t) * 0.2, 0.85, -1.3 - V8.Sin(t) * 0.2, 0.85, -0.2);
            List<double> p;
            if (s.role == "conga" && s.behind != null) p = Arms(idle, -1.35, 0.85, -1.35, 0.85, -0.1);
            // One hand behind, flat over the fan, as if that helped.
            else if (s.role == "guard" && d < 7) p = Arms(idle, -0.8 + V8.Sin(t) * 0.3, 1, 0.9, 0.85, -0.6);
            else p = Arms(idle, -0.5 - Math.Max(0, V8.Sin(t)) * 1.1, 1.05, s.sign != null ? -0.9 - V8.Sin(t * 0.5) * 0.15 : -0.5 - Math.Max(0, -V8.Sin(t)) * 1.1, 0.95, -0.8);
            p[0] -= Math.Abs(V8.Sin(t * 0.5)) * 0.05;
            p[2] += V8.Sin(t * 0.5) * 0.08;
            p[3] += V8.Sin(t * 0.5 + 1) * 0.28;
            return p;
        }

        // ---- Running at somebody in a balloon ----

        static void Charge(World world, Civilian c, Officer o, double ox, double oz, double d, double since, Rng rng)
        {
            var s = c.suit;
            // Winds up on the spot first, and cannot change their mind much after.
            if (since < 0.7)
            {
                if (s.role is "riot" or "parade") s.to = new XZ { x = ox / d, z = oz / d };
                Mobs.Show(c, Arms(SkeletonRules.POSES["shoved"], 0.5, 1, 0.5, 1), V8.Atan2(ox, oz), 0, 10);
                return;
            }
            var v = s.size > 1 ? 3.4 : 4.3;
            var was = new Vec3(c.pos);
            Go(world, c, s.to.x * v, s.to.z * v);
            var went = V8.Hypot(c.pos.x - was.x, c.pos.z - was.z) / Types.DT;
            var p = Arms(SkeletonRules.POSES["run"], -0.9, 1.2, -0.9, 1.2);
            Mobs.Show(c, p, V8.Atan2(s.to.x, s.to.z), went, 12);
            d = SharedMath.Dist2d(c.pos, o.pos);
            if (d < 0.75 + 0.35 * s.size && o.alive && o.away != true && since < 9)
            {
                Bounce(world, c, o, s.to, rng);
                (s.act, s.at, s.bumped) = ("spent", world.t, world.t);
                // They come off it as well. (Who only wanted out is out.)
                if (s.role is "riot" or "parade") CarHit.Reel(world, c.id, new XZ { x = -s.to.x, z = -s.to.z }, 2.2);
                return;
            }
            if (since > 2.6 || since > 1 && went < 0.8) (s.act, s.at, s.bumped) = ("spent", world.t, world.t);
        }

        /// <summary>Hit by a balloon with somebody in it: it does not hurt much, it just moves you.</summary>
        static void Bounce(World world, Civilian c, Officer o, XZ dir, Rng rng)
        {
            var big = c.suit.size > 1;
            var hurt = (big ? 22 : 11) * (Wears(o, "riotArmor") ? 0.7 : 1) * (Wears(o, "riotHelmet") ? 0.8 : 1);
            // The shield takes it, when it is in the way.
            var facing = -(V8.Sin(o.yaw) * -dir.x + V8.Cos(o.yaw) * -dir.z);
            var held = Wears(o, "riotShield") && facing > 0.5;
            if (held) hurt *= 0.4;
            var push = big ? 9 : held ? 3.5 : 6;
            o.vel.x += dir.x * push;
            o.vel.z += dir.z * push;
            o.hp -= hurt;
            double oi = world.officers.IndexOf(o);
            var who = oi > 0 ? oi : (double?)null;
            Happens(world, c, "boing");
            world.events.Add(new SimEvent { t = world.t, type = "officerHit", hp = o.hp, by = "fist", at = new XZ { x = c.pos.x, z = c.pos.z }, oi = who });
            Fists.OfficerFistsOf(o).reel = 0.35;
            world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = who });
            if (o.hp <= 0)
            {
                // Nobody is carried off by a balloon animal: flat on their back for a while, everybody cheers, and up again.
                o.hp = 60;
                OfficerDown.OfficerFalls(world, o, c.pos, 4.5);
                var near = Nearest(world, c, 12, q => q.suit.act == "walk") ?? c;
                Says(world, near, CHEER_LINES, rng, 1);
            }
            else if (big || !held && rng.Next() < 0.15) OfficerDown.OfficerFalls(world, o, c.pos, 1.6);
        }

        // ---- Full of pepper ----

        static void Filling(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            // A moment in which nothing happens. Then it does, and when nothing more fits in there is another such moment.
            var k = SharedMath.Clamp((since - 0.4) / 1.5, 0, 1);
            var full = since > 1.95;
            s.haze = Math.Max(s.haze, k * 0.95);
            s.air = 1 + k * k * 0.68 + (k > 0 ? V8.Sin(since * 16) * 0.04 * k : 0);
            if (c.state == "down") (c.state, c.t) = ("idle", 0);
            if (world.bodies?[c.id] != null) Bodies.ClearPerson(world, c.id);
            var t = world.t * 13 + s.beat;
            var wave = full ? 0 : V8.Sin(t) * 0.9;
            var p = Arms(SkeletonRules.POSES["idle"], -1.2 + wave, 1.15, -1.2 - wave, 1.15, -0.4);
            p[2] = 0.25 + V8.Sin(since * 9) * 0.25 * k;
            var spin = since < 0.4 || full ? 0 : s.veer < 0 ? -3.2 : 3.2;
            var v = since < 0.4 || full ? 0 : 1.3;
            Go(world, c, V8.Sin(c.yaw) * v, V8.Cos(c.yaw) * v);
            Mobs.Show(c, p, c.yaw + spin * Types.DT / (1 - V8.Exp(-6 * Types.DT)), v, 14);
            if (since > 1.3) Says(world, c, FILL_LINES, rng, 2.2);
            if (since < 2.7) return;
            var h = world.horde;
            h.downed++;
            if (s.by >= 0)
            {
                h.downedBy ??= world.officers.ConvertAll(_ => 0d);
                while (h.downedBy.Count <= s.by) h.downedBy.Add(0);
                h.downedBy[(int)s.by]++;
            }
            Happens(world, c, s.end);
            if (s.end == "burst") Burst(world, c, rng, 2.6);
            if (s.end == "tight")
            {
                (s.act, s.at) = ("tight", world.t);
                return;
            }
            if (s.end == "loose")
            {
                (s.act, s.at, s.v, s.spin) = ("loose", world.t, new Vec3(), 0);
                (c.state, c.t, c.stride) = ("down", 0, null);
                return;
            }
            if (s.end == "ball")
            {
                var lane = Lane(world, c);
                (s.act, s.at, s.v, s.spin) = ("ball", world.t, new Vec3 { x = lane.x, y = 0, z = lane.z }, 0);
                (c.state, c.t, c.stride) = ("down", 0, null);
                return;
            }
            if (s.end != "fly")
            {
                (s.act, s.at) = ("out", world.t);
                if (s.end == "burst") s.air = 0.08;
                Drop(world, c, s.end == "burst" ? 2.6 : 0.6);
                return;
            }
            (s.act, s.at) = ("fly", world.t);
            // All that spinning.
            if (s.sick <= 0 && rng.Next() < 0.6) s.sickAt = world.t + 0.7;
            // Down, as far as anybody else's rules go: nobody steers this.
            (c.state, c.t, c.stride) = ("down", 0, null);
            s.v = new Vec3 { x = V8.Sin(c.yaw) * 0.8, y = 5.2, z = V8.Cos(c.yaw) * 0.8 };
            s.veer = rng.Range(2.2, 4.5) * (rng.Next() < 0.5 ? -1 : 1);
        }

        /// <summary>Let go of like a party balloon: the air comes out of the fan and they go the other way.</summary>
        static void Fly(World world, Civilian c, double since, Rng rng)
        {
            var s = c.suit;
            var left = SharedMath.Clamp(1 - since / FLOAT, 0, 1);
            s.air = 0.2 + left * 1.25;
            if (s.size > 2) s.size = Math.Max(2, s.size - Types.DT * 0.35);
            s.haze = Math.Max(0.2, s.haze - Types.DT * 0.2);
            if (world.tick % 9 == 0) s.veer = SharedMath.Clamp(s.veer + rng.Range(-3, 3), -6, 6);
            var ground = SharedTerrain.HeightAt(world.level, c.pos.x, c.pos.z);
            c.yaw = SharedMath.WrapAngle(c.yaw + s.veer * Types.DT);
            if (left > 0)
            {
                // Straight up first, for everybody to see; then it gets hold of them.
                var want = 6.5 * SharedMath.Clamp((since - 0.35) / 0.6, 0, 1) * (0.45 + left * 0.55);
                s.v.x = SharedMath.Damp(s.v.x, V8.Sin(c.yaw) * want, 3, Types.DT);
                s.v.z = SharedMath.Damp(s.v.z, V8.Cos(c.yaw) * want, 3, Types.DT);
                var up = 1.3 + 1.5 * left + V8.Sin(since * 4 + s.beat) * 0.6;
                s.v.y = SharedMath.Damp(s.v.y, (ground + up - c.pos.y) * 3.5, 4, Types.DT);
                // What comes out of the fan, behind them all the way.
                if (world.tick % 9 == 0) Happens(world, c, "trail");
                if (s.sick > 0 && world.tick % 9 == 4) Rains(world, c, rng);
            }
            else s.v.y -= 11 * Types.DT;
            var to = new Vec3 { x = c.pos.x + s.v.x * Types.DT, y = Math.Max(ground, c.pos.y + s.v.y * Types.DT), z = c.pos.z + s.v.z * Types.DT };
            c.pos = new Vec3(to);
            Solid(world, c);
            double hx = c.pos.x - to.x, hz = c.pos.z - to.z, hit = V8.Hypot(hx, hz);
            if (hit > 0.02)
            {
                // Boing, off the wall.
                hx /= hit;
                hz /= hit;
                var into = s.v.x * hx + s.v.z * hz;
                if (into < -2) Happens(world, c, "boing");
                if (into < 0) (s.v.x, s.v.z) = (s.v.x - hx * into * 1.8, s.v.z - hz * into * 1.8);
                c.yaw = V8.Atan2(s.v.x, s.v.z);
            }
            var t = since * 19 + s.beat;
            var p = Arms(SkeletonRules.POSES["idle"], -1.5 + V8.Sin(t) * 0.5, 1.4, -1.5 - V8.Sin(t) * 0.5, 1.4, -0.3);
            (p[1], p[12], p[14], p[13], p[15]) = (0.75 + V8.Sin(since * 7) * 0.5, V8.Sin(t) * 0.7, -V8.Sin(t) * 0.7, 0.5, 0.5);
            for (var i = 0; i < p.Count; i++) c.blend[i] += (p[i] - c.blend[i]) * (1 - V8.Exp(-12 * Types.DT));
            c.pose = c.blend.Slice();
            c.stride = null;
            Bowl(world, c);
            if (left > 0 || c.pos.y > ground + 0.05) return;
            (s.act, s.at) = ("out", world.t);
            if (s.size > 1) Burst(world, c, rng, 6);
            Happens(world, c, "land");
            Drop(world, c, 2.4);
        }

        /// <summary>Whoever is in the way of a flying balloon goes over.</summary>
        static void Bowl(World world, Civilian c)
        {
            if (c.pos.y > 1.5) return;
            var v = V8.Hypot(c.suit.v.x, c.suit.v.z);
            if (v < 2) return;
            var dir = new XZ { x = c.suit.v.x / v, z = c.suit.v.z / v };
            foreach (var p in CarHit.OnFoot(world))
            {
                if (p.id == c.id || V8.Hypot(p.pos.x - c.pos.x, p.pos.z - c.pos.z) > 0.85 * c.suit.size) continue;
                if (p.kind == "officer")
                {
                    // Once each flight is funny.
                    if (c.suit.bumped > c.suit.at) continue;
                    c.suit.bumped = world.t;
                    OfficerDown.OfficerFalls(world, world.officers[(int)p.i], c.pos, 1.6);
                }
                // (Who stays on their feet makes no sound either, or it would boing thirty times a second.)
                else if (p.kind != "civ" || world.civilians[(int)p.i].suit is not { } s || s.act == "fill" || s.act == "shed") continue;
                else Topple(world, world.civilians[(int)p.i], dir, Math.Min(3.4, v * 0.5), 1);
                Happens(world, c, "boing");
            }
        }

        /// <summary>It pops: everybody round it is knocked off their feet, and gets a noseful through their own fan.</summary>
        static void Burst(World world, Civilian c, Rng rng, double r)
        {
            // That is what the mask is for.
            foreach (var o in world.officers)
                if (o.alive && !Wears(o, "riotMask") && SharedMath.Dist2d(o.pos, c.pos) < r)
                {
                    o.hp = Math.Max(5, o.hp - 15);
                    Fists.OfficerFistsOf(o).reel = 0.5;
                    double oi = world.officers.IndexOf(o);
                    world.events.Add(new SimEvent { t = world.t, type = "officerStagger", oi = oi > 0 ? oi : (double?)null });
                }
            foreach (var o in world.civilians)
            {
                if (o == c || !Sprayable(o) || !Up(o)) continue;
                double x = o.pos.x - c.pos.x, z = o.pos.z - c.pos.z, d = Math.Max(0.05, V8.Hypot(x, z));
                if (d > r) continue;
                o.suit.dose += 0.5 / o.suit.size;
                Itches(o.suit, 8);
                o.suit.by = c.suit.by;
                if (o.suit.dose >= 1) Fill(world, o, rng);
                else CarHit.Reel(world, o.id, new XZ { x = x / d, z = z / d }, 3);
            }
        }

        static void Drop(World world, Civilian c, double speed)
        {
            var f = Ahead(c);
            Bodies.DropPerson(world, c.id, "takedown", new Drop
            {
                thrown = new BlowThrown { vel = new Vec3 { x = f.x * speed, y = 0.6, z = f.z * speed }, at = RagdollBody.P.neck }, up = false,
            });
            (c.state, c.t, c.stride) = ("down", 0, null);
        }

        // ---- What the picture needs ----

        static string Name(string kind, double look) => "suit:" + kind + (look == 0 ? "" : ":" + Js.Str(look));
        static string Worn(Suit s) => Name(s.kind, s.look);
        static readonly Table<List<string>> WORN = Worn();
        static Table<List<string>> Worn()
        {
            var t = new Table<List<string>>();
            foreach (var k in SUITS)
                for (var i = 0; i < LOOKS; i++) t[k + i] = new List<string> { Name(k, i) };
            return t;
        }
        public static void Frame(World world, Civilian c, FrameCivilians f)
        {
            var s = c.suit;
            if (s == null || c.state == "gone") return;
            if (s.bare) return;
            f.wear = WORN[s.kind + Js.Str(s.look)];
            if (s.sick > 0) f.sick = Js.Round(s.sick * 50) / 50;
            if (s.wet > 0) f.wet = Js.Round(s.wet * 50) / 50;
            f.hold = s.loot >= 0 ? "fogger" : Up(c) && s.act != "fill" ? s.sign : null;
            // Every cough goes through the whole balloon.
            f.air = Js.Round((s.air + (s.fit >= 0 ? Bark(world.t - s.fit) * 0.1 : 0)) * 50) / 50;
            f.haze = Js.Round(s.haze * 50) / 50;
            if (s.size != 1) f.size = s.size;
        }
    }
}
