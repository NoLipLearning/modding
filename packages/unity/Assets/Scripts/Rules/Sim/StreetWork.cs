using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Free roam: what an officer can do with somebody stopped on the street besides the cuffs (Eric, Jan 2: "whats the point of
    /// stopping people if i cant do anything else but let them go"). Ask them, check their ID, pat them down, have them walk the
    /// line, write them a ticket. The choices are the list under the crosshair (`Menu.QuickLinesNow`); each runs a few steps, kept on
    /// the walker's `Stop`, so co-op copies carry them. Who somebody is and what is in their pockets is hashed from the seed and
    /// their number, never `world.rng`: the same person has the same pockets all shift.
    /// </summary>
    public static class StreetWork
    {
        public const string ASK = "street:";

        internal sealed class Choice
        {
            public string id, label, text;
        }

        internal static readonly List<Choice> CHOICES = new List<Choice> {
            new Choice { id = "ask", label = "Ask what they're doing", text = "Hey. What are you doing?" },
            new Choice { id = "id", label = "Check their ID", text = "Do you have some ID on you?" },
            new Choice { id = "search", label = "Pat them down", text = "I'm going to pat you down. Don't move." },
            new Choice { id = "test", label = "Sobriety test", text = "Nine steps, heel to toe, then turn around." },
            new Choice { id = "ticket", label = "Write them a ticket", text = "I'm writing you a ticket." },
        };

        /// <summary>What each character says to having their ID asked for, being patted down, being told to walk the line, a ticket,
        /// and something in their pocket.</summary>
        public static readonly Table<Table<string>> LINES = new Table<Table<string>> {
            ["nosyNeighbor"] = new Table<string> {
                ["id"] = "It's in my other purse. I live right there. You can see my kitchen.",
                ["search"] = "Linda's going to hear about this.",
                ["test"] = "I had one glass. It was a big glass.",
                ["ticket"] = "A ticket. For standing here. I'm framing this.",
                ["found"] = "That's not mine. That's Linda's.",
            },
            ["delivery"] = new Table<string> {
                ["id"] = "Here. Ignore the picture, I was mid-sneeze.",
                ["search"] = "Careful, there's soup in there.",
                ["test"] = "I'm on the clock, you know. They can see I stopped.",
                ["ticket"] = "That's nine deliveries. That's nine deliveries, man.",
                ["found"] = "That came with the order.",
            },
            ["appMom"] = new Table<string> {
                ["id"] = "Sure. And I'll be needing yours.",
                ["search"] = "I am typing while you do this.",
                ["test"] = "I had wine with lunch. Everybody has wine with lunch.",
                ["ticket"] = "I'm posting this. With your face.",
                ["found"] = "That's my son's. It's probably my son's.",
            },
            ["tourist"] = new Table<string> {
                ["id"] = "Is a passport okay? Harold has the passports.",
                ["search"] = "Harold, I'm being searched! No, get the picture first.",
                ["test"] = "We did the winery. We did both wineries.",
                ["ticket"] = "Do I pay that here, or at the gift shop?",
                ["found"] = "The man said it was a souvenir.",
            },
            ["conspiracyUncle"] = new Table<string> {
                ["id"] = "I've got it, but I cut the chip out.",
                ["search"] = "You won't find it. I moved it.",
                ["test"] = "I'll do it, but I'm not facing that camera.",
                ["ticket"] = "I don't sign. I've never signed.",
                ["found"] = "You put that there. I watched you put that there.",
            },
            ["stoner"] = new Table<string> {
                ["id"] = "It's expired. I've been meaning to.",
                ["search"] = "It's mostly snacks.",
                ["test"] = "Nine with the first one, or nine after?",
                ["ticket"] = "Oh, cool. Do I keep this?",
                ["found"] = "These aren't my pants.",
            },
            ["gymGuy"] = new Table<string> {
                ["id"] = "That's an old picture. I'm way bigger now.",
                ["search"] = "Easy. I pulled something in there.",
                ["test"] = "On a leg day? You're doing this on a leg day?",
                ["ticket"] = "Bro. That's my whole protein money.",
                ["found"] = "It's a supplement.",
            },
            ["hoaPresident"] = new Table<string> {
                ["id"] = "You know who I am. You've had my letters.",
                ["search"] = "Is there a form for this? There should be a form.",
                ["test"] = "I had a sherry at the board meeting. It was a long meeting.",
                ["ticket"] = "No. I give the tickets on this street.",
                ["found"] = "I confiscated that. From a renter.",
            },
        };

        /// <summary>A person's own dice: 0 to 99, the same all shift.</summary>
        internal static double Roll(World world, double wi, string what) =>
            Modifiers.HashSeed($"street:{what}:{Js.Str(world.seed)}:{Js.Str(wi)}") % 100;

        internal static string Voice(World world, double wi)
        {
            var w = world.walkers[(int)wi];
            var voice = w.post != null ? Residents.RESIDENTS[w.post.id]?.voice : StreetTalk.StreetVoice(wi, w.job);
            return voice != null && LINES[voice] != null ? voice : StreetTalk.StreetVoice(wi);
        }

        /// <summary>Too far gone to walk a line.</summary>
        public static bool Drunk(World world, double wi) => Roll(world, wi, "drunk") < (Voice(world, wi) == "stoner" ? 60 : 32);

        /// <summary>What dispatch reads back about them.</summary>
        public static string Record(World world, double wi)
        {
            var r = Roll(world, wi, "record");
            return r < 22 ? "warrant" : r < 50 ? "suspended" : "clean";
        }

        /// <summary>What is in their pockets: something stupid for everybody, and something worse for one in three.</summary>
        public static List<IPersonnelEntry> Pockets(World world, double wi)
        {
            var (r, n) = (Roll(world, wi, "pocket"), Roll(world, wi, "which"));
            string Of(List<string> all) => all[(int)(n % all.Count)];
            var @out = new List<IPersonnelEntry>();
            if (r < 12) @out.Add(new PersonnelEntry { kind = "knife", text = Of(Search.KNIVES) });
            else if (r < 30) @out.Add(new PersonnelEntry { kind = "drugs", text = Of(Search.DRUGS) });
            else if (r < 38) @out.Add(new PersonnelEntry { kind = "cash", text = Of(Search.CASH) });
            @out.Add(new PersonnelEntry { kind = "junk", text = Of(Search.JUNK) });
            return @out;
        }

        public static bool Illegal(List<IPersonnelEntry> finds) => finds.Exists(f => f.kind == "knife" || f.kind == "drugs");

        /// <summary>Whether they can be talked to now, and this is still to be done.</summary>
        internal static bool Can(Walker w, string id)
        {
            var s = w?.stop;
            if (s == null || w.down == true || s.work != null || s.did?.Contains(id) == true) return false;
            return s.phase == "held" || s.phase == "cuffed" && id != "test" && id != "ticket";
        }

        /// <summary>What can be said to the person in front of the officer, best first, as ids for the list under the crosshair.</summary>
        public static List<string> Offers(World world)
        {
            var w = world.walkers.At(StreetStop.Facing(world));
            return CHOICES.FindAll(c => Can(w, c.id)).ConvertAll(c => "ask:" + ASK + c.id);
        }

        internal static Choice Of(string ask) => CHOICES.Find(c => ASK + c.id == ask);

        /// <summary>The officer picked one of the list. True when it was one of these.</summary>
        public static bool Press(World world, string ask)
        {
            var c = ask == null ? null : Of(ask);
            if (c == null) return ask?.Starts(ASK) == true;
            var wi = StreetStop.Facing(world);
            var w = world.walkers.At(wi);
            if (!Can(w, c.id)) return true;
            var s = w.stop;
            s.by = world.officers.IndexOf(world.officer);
            (s.work, s.step) = (c.id, 0);
            s.did = new List<string>(s.did ?? new List<string>()) { c.id };
            Officer(world, s, c.id == "ticket" ? Ticket(world, wi) : c.text);
            if (c.id == "ticket") Hands(world, s, "ticket");
            if (c.id == "search") Hands(world, s, "patdown");
            return true;
        }

        internal static string Ticket(World world, double wi)
        {
            var all = new[] { "I'm writing you a ticket.", "I'm writing you a ticket for the gnomes.", "Either way, I'm issuing you a citation. Sign there, please." };
            return all[(int)(Roll(world, wi, "ticket") % all.Length)];
        }

        /// <summary>The officer's hands do something you can see.</summary>
        internal static void Hands(World world, Stop s, string gesture) =>
            world.events.Add(new SimEvent { t = world.t, type = "beat", hands = gesture, oi = s.by > 0 ? s.by : (double?)null });

        static void Officer(World world, Stop s, string text)
        {
            AsOfficer(world, s, () => MissionRules.OfficerSay(world, text, true));
            s.at = world.t + DialogueFloor.LineSeconds(text, "officer") + 0.35;
        }

        static void Dispatch(World world, Stop s, string text)
        {
            MissionRules.Radio(world, text);
            s.at = world.t + DialogueFloor.LineSeconds(text, "dispatch") + 0.35;
        }

        static void They(World world, Stop s, double wi, string text)
        {
            StreetStop.Tell(world, wi, "say", text);
            s.at = world.t + DialogueFloor.LineSeconds(text, "civilian", StreetTalk.StreetSlot(wi)) + 0.5;
        }

        static void AsOfficer(World world, Stop s, Action go)
        {
            var i = world.officers.At(s.by) != null ? s.by : 0;
            WorldRules.AsOfficer(world, i, go);
        }

        /// <summary>They would rather be somewhere else: off they go, and it is a chase.</summary>
        static bool Bolts(World world, Walker w, Stop s, double wi)
        {
            if (s.phase != "held" || w.post != null || w.job != null || w.down == true || Roll(world, wi, "bolt:" + s.work) >= 55) return false;
            (s.phase, s.since, s.work, s.key) = ("ran", world.t, null, null);
            StreetStop.Tell(world, wi, "say", "I can't be here.");
            return true;
        }

        /// <summary>How fast they walk the line, and how far (m/s, m): nine steps, heel to toe.</summary>
        internal const double PACE = 0.72;

        internal const double NINE = 2.7;

        /// <summary>Is this on the road, or a step from it?</summary>
        public static bool OnRoad(World world, double x, double z, double by = 0.4) =>
            world.level.surfaces?.Exists(r => r.kind == "road" && x > r.area.minX - by && x < r.area.maxX + by && z > r.area.minZ - by && z < r.area.maxZ + by) == true;

        /// <summary>On the line, and it leads over the road: the cars wait for it (Traffic.cs).</summary>
        internal static bool LineOnRoad(World world, Walker w) => OnTheLine(w) && OnRoad(world, w.pos.x, w.pos.z);

        /// <summary>
        /// A way to walk with nothing in it: across in front of the officer, or whichever way is open longest. Along the
        /// sidewalk: on film (Jan 2) it led into the lane, and cars went by at arm's length.
        /// </summary>
        public static XZ Line(World world, Walker w, Officer o)
        {
            double dx = w.pos.x - o.pos.x, dz = w.pos.z - o.pos.z, l = Js.Or(V8.Hypot(dx, dz), 1);
            XZ best = null;
            double far = -1;
            foreach (var turn in new[] { 6, -6, 7, -7, 5, -5, 4, -4, 3, -3, 8, -8, 2, -2, 1, -1, 0 }.Select(n => n * Math.PI / 12))
            {
                double c = V8.Cos(turn), s = V8.Sin(turn);
                var dir = new XZ { x = (dx * c - dz * s) / l, z = (dx * s + dz * c) / l };
                double open = 0, road = 0;
                for (; open < NINE + 0.3; open += 0.3)
                {
                    var p = new Vec3(w.pos) { x = w.pos.x + dir.x * (open + 0.3), z = w.pos.z + dir.z * (open + 0.3) };
                    var at = new Vec3(p);
                    VehicleRules.CollideCars(world, at, 0.3);
                    Player.Collide(at, 0.3, StopCar.GeometryNow(world).solids, world.level.bounds);
                    if (V8.Hypot(at.x - p.x, at.z - p.z) > 0.02) break;
                    if (OnRoad(world, p.x, p.z)) road += 0.3;
                }
                open -= road * 0.7;
                if (open > far + 0.01) (best, far) = (dir, open);
            }
            return best;
        }

        /// <summary>One tick of walking the line, out and back. True while they are on it.</summary>
        static bool Walks(World world, Walker w, Stop s, double wi)
        {
            var drunk = Drunk(world, wi);
            var gone = s.gone ?? 0;
            // Out for nine steps, and the same back.
            if (gone >= NINE * 2) return false;
            var back = gone >= NINE;
            var sway = (drunk ? 0.55 : 0.05) * V8.Sin(gone * 3.1 + wi);
            double k = back ? -1 : 1, dx = s.way.x * k + s.way.z * sway, dz = s.way.z * k - s.way.x * sway;
            // Whoever can't, goes over somewhere along it, to the side they were leaning.
            if (drunk && gone > NINE * (0.45 + Roll(world, wi, "falls") / 100 * 0.9))
            {
                var side = sway >= 0 ? 1 : -1;
                s.step = 5;
                s.at = world.t + 1.1;
                HandsOn.KnockOver(
                    world,
                    new OnFoot { id = Raycast.WalkerId(wi), kind = "walker", i = wi, pos = w.pos },
                    new XZ { x = s.way.z * side * 0.9 + s.way.x * k * 0.4, z = -s.way.x * side * 0.9 + s.way.z * k * 0.4 },
                    1.9
                );
                return true;
            }
            var v = PACE * Types.DT;
            var was = new XZ { x = w.pos.x, z = w.pos.z };
            w.pos.x += dx * v;
            w.pos.z += dz * v;
            foreach (var p in world.officers) if (p.alive && p.seated != true) StreetStop.KeepOut(w.pos, p.pos, StreetStop.SHOULDER);
            VehicleRules.CollideCars(world, w.pos, 0.3);
            Player.Collide(w.pos, 0.3, StopCar.GeometryNow(world).solids, world.level.bounds);
            StreetStop.Turn(w, new XZ { x = w.pos.x + dx, z = w.pos.z + dz }, 6);
            w.phase += V8.Hypot(w.pos.x - was.x, w.pos.z - was.z) * 7;
            s.gone = gone + v;
            return true;
        }

        /// <summary>On the line now: arms out, and where they look is their own business.</summary>
        public static bool OnTheLine(Walker w) => w.stop?.work == "test" && w.stop.step == 3 && w.down != true;

        /// <summary>One tick of whatever is being done with them. True when it moves them itself.</summary>
        internal static bool Step(World world, Walker w, double wi)
        {
            var s = w.stop;
            if (s?.work == null) return false;
            if (s.phase != "held" && s.phase != "cuffed" || s.phase == "cuffed" && (s.work == "test" || s.work == "ticket"))
            {
                // The cuffs went on, or they are off: that was that.
                s.work = null;
                return false;
            }
            var o = world.officers.At(s.by);
            if (o == null) return false;
            if (OnTheLine(w))
            {
                if (StreetStop.Cuffing(world, w)) return false;
                if (Walks(world, w, s, wi)) return true;
                s.step = 4;
                s.at = world.t + 0.4;
            }
            if (world.t < (s.at ?? 0)) return false;
            s.step = (s.step ?? 0) + 1;
            var mine = LINES[Voice(world, wi)];
            switch (s.work)
            {
                case "ask":
                    if (s.step == 1)
                    {
                        StreetStop.Tell(world, wi, "ask");
                        s.at = world.t + 2.5;
                        return false;
                    }
                    break;
                case "id":
                    switch (s.step)
                    {
                        case 1:
                            They(world, s, wi, mine["id"]);
                            return false;
                        case 2:
                            Hands(world, s, "license");
                            s.at = world.t + 2;
                            return false;
                        case 3:
                            Dispatch(world, s, "Unit 12, that license returns: " + (Record(world, wi) switch {
                                "warrant" => "Active felony warrant, aggravated assault. Use caution.",
                                "suspended" => "Suspended. Three unpaid tickets and a very rude letter.",
                                _ => "Valid. No wants, no warrants.",
                            }));
                            // They hear it as well as you do.
                            if (Record(world, wi) == "warrant") s.at = world.t + 2.6;
                            return false;
                        default:
                            if (Record(world, wi) == "warrant" && Bolts(world, w, s, wi)) return false;
                            break;
                    }
                    break;
                case "search":
                    switch (s.step)
                    {
                        case 1:
                            They(world, s, wi, mine["search"]);
                            return false;
                        case 2:
                        {
                            var finds = Pockets(world, wi);
                            world.events.Add(new SimEvent { t = world.t, type = "search", walker = wi, finds = finds, oi = s.by > 0 ? s.by : (double?)null });
                            Officer(world, s, finds.Exists(f => f.kind == "knife") ? "Blade in the pocket. Taking that."
                                : Illegal(finds) ? "No weapons. But we're going to talk about what's in this baggie." : "Thank you. I appreciate your cooperation.");
                            return false;
                        }
                        case 3:
                            if (!Illegal(Pockets(world, wi))) break;
                            if (Bolts(world, w, s, wi)) return false;
                            They(world, s, wi, mine["found"]);
                            return false;
                    }
                    break;
                case "test":
                    switch (s.step)
                    {
                        case 1:
                            They(world, s, wi, mine["test"]);
                            return false;
                        case 2:
                            s.way = Line(world, w, o);
                            s.gone = 0;
                            s.at = world.t;
                            return false;
                        case 3:
                            return true;
                        case 5:
                            Officer(world, s, "All right. Appreciate it.");
                            return false;
                        case 6:
                            // (From the fall: `Walks` sets the step.)
                            if (w.down == true) Officer(world, s, "You okay?");
                            return false;
                    }
                    break;
                case "ticket":
                    if (s.step == 1)
                    {
                        They(world, s, wi, mine["ticket"]);
                        return false;
                    }
                    StreetStop.Release(w);
                    return false;
            }
            s.work = null;
            return false;
        }

        /// <summary>Whether there was anything to take them in for.</summary>
        internal static bool Deserved(World world, Stop s, double wi) =>
            s.did?.Contains("id") == true && Record(world, wi) == "warrant"
            || s.did?.Contains("search") == true && Illegal(Pockets(world, wi))
            || s.did?.Contains("test") == true && Drunk(world, wi);
    }
}
