// From packages/sim/src/sights.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// On-view moments (places-and-calls plan, step P8): between calls, now and then something small
    /// happens to a passer-by near the unit. Walk up to them (on foot, within a couple of metres) for a
    /// short exchange, or drive past: ignoring one costs nothing. Picked from the shift's seed without
    /// touching its dice, so both co-op players see the same ones and the calls stay as they were.
    /// </summary>
    public sealed partial class Sight
    {
        public string id;
        /// <summary>The radio notice when it starts.</summary>
        public string notice;
        /// <summary>The waypoint label over the person.</summary>
        public string label;
        /// <summary>What the passer-by is called in the captions.</summary>
        public string name;
        /// <summary>How they stand while it lasts (one of the town's wait poses).</summary>
        public string pose;
        /// <summary>The exchange when an officer walks up: you, then them, then (sometimes) dispatch.</summary>
        public List<List<string>> lines;
    }

    /// <summary>A sight under way: which one, whose walker, and when it ends.</summary>
    public sealed partial class SightNow
    {
        public string id;
        public double walker;
        public double until;
    }

    public sealed partial class SightNowResult
    {
        public Sight sight;
        public Vec3 pos;
    }

    public sealed partial class Near5
    {
        public Walker w;
        public double i;
        public double d;
    }

    public static class Sights
    {
        public static readonly List<Sight> SIGHTS = new List<Sight> {
            new Sight {
                id = "bench-sleeper",
                notice = "Someone is fast asleep on the bus bench up ahead. Check on them, or let them dream.",
                label = "ASLEEP",
                name = "Bench sleeper",
                pose = "staring",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Hello? Wake up. The bus came and went. Twice." },
                    new List<string> { "local", "I'm not asleep. I'm resting my eyes. Aggressively." },
                    new List<string> { "dispatch", "Logged as a wellness check. All is well. Very well rested." },
                },
            },
            new Sight {
                id = "lost-tourist",
                notice = "A passer-by is waving at your unit like they are landing a plane.",
                label = "WAVING",
                name = "Tourist",
                pose = "looking",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Everything alright?" },
                    new List<string> {
                        "local",
                        "Which way to the harbor? My phone says I am in the harbor. I am not wet.",
                    },
                    new List<string> { "officer", "East. Follow the seagulls and the smell." },
                },
            },
            new Sight {
                id = "meter-argument",
                notice = "Someone is yelling at a parking meter. The meter is winning.",
                label = "ARGUING",
                name = "Motorist",
                pose = "staring",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Step away from the meter, please. It can't hear you." },
                    new List<string> {
                        "local",
                        "It ate four quarters and gave me nine minutes. That is theft, officer. Arrest it.",
                    },
                    new List<string> { "dispatch", "Public Works says the meter has a clean record." },
                },
            },
            new Sight {
                id = "lemonade",
                notice = "Unlicensed lemonade stand on the corner. Enforce the code, or buy a cup.",
                label = "LEMONADE",
                name = "Young entrepreneur",
                pose = "waiting",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Do you have a permit for this stand?" },
                    new List<string> { "local", "Five dollars a cup. The lemon is organic. The permit is extra." },
                    new List<string> { "dispatch", "Unit, the chief says buy two and look the other way." },
                },
            },
            new Sight {
                id = "cat-walker",
                notice = "A person is walking a cat on a leash. Mostly the cat is walking the person.",
                label = "CAT",
                name = "Cat owner",
                pose = "looking",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Is that cat... okay?" },
                    new List<string> { "local", "He is fine. He is just choosing not to move. We respect his choices." },
                },
            },
            new Sight {
                id = "pigeon-truther",
                notice = "Someone is reading pamphlets aloud to the pigeons. The pigeons look nervous.",
                label = "PAMPHLETS",
                name = "Concerned citizen",
                pose = "reading",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Morning. What are we telling the birds today?" },
                    new List<string> {
                        "local",
                        "The truth. They are drones, officer. Write that down. Why are you not writing that down?",
                    },
                    new List<string> { "officer", "I am writing it down." },
                },
            },
            new Sight {
                id = "jaywalker",
                notice = "A pedestrian is crossing against the light, very slowly, while making eye contact with your unit.",
                label = "JAYWALKING",
                name = "Jaywalker",
                pose = "staring",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Hey, that's a red light." },
                    new List<string> {
                        "local",
                        "I know. I wanted to see if you'd do anything. You're doing something. Good for you.",
                    },
                },
            },
            new Sight {
                id = "street-preacher",
                notice = "Someone on a crate is preaching to an empty bus stop. It is going well, by bus stop standards.",
                label = "PREACHING",
                name = "Street preacher",
                pose = "staring",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Who are we saving today?" },
                    new List<string> {
                        "local",
                        "The bus stop, officer. And you, if there's time. There isn't, really.",
                    },
                    new List<string> { "dispatch", "Logged. Unit, do not get saved on the clock." },
                },
            },
            new Sight {
                id = "selfie-crime",
                notice = "Someone is taking selfies with your parked patrol car. Lots of them.",
                label = "SELFIES",
                name = "Influencer",
                pose = "looking",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Can I help you?" },
                    new List<string> {
                        "local",
                        "Can you look like you're arresting me? Just for the grid. Tense, but warm.",
                    },
                },
            },
            new Sight {
                id = "ticket-fan",
                notice = "Someone is applauding every car that gets a parking ticket.",
                label = "CLAPPING",
                name = "Parking fan",
                pose = "waiting",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Why are you clapping?" },
                    new List<string> { "local", "Justice, officer. Small justice. It's the only kind I get." },
                },
            },
            new Sight {
                id = "costume-mascot",
                notice = "A person in a giant hot-dog costume is standing completely still on the corner.",
                label = "HOT DOG",
                name = "Hot dog",
                pose = "staring",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Everything okay in there?" },
                    new List<string> {
                        "local",
                        "I'm on break. I can't take the head off on break. It's in the contract.",
                    },
                    new List<string> { "dispatch", "Unit, the hot dog is licensed. Move along." },
                },
            },
            new Sight {
                id = "lost-wallet",
                notice = "A pedestrian is searching the gutter with a phone torch, muttering.",
                label = "SEARCHING",
                name = "Pedestrian",
                pose = "looking",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Lose something?" },
                    new List<string> {
                        "local",
                        "My wallet. Also my keys. Also, honestly, the thread of my life. Mostly the wallet.",
                    },
                    new List<string> { "officer", "I'll keep an eye out." },
                },
            },
            new Sight {
                id = "drone-guy",
                notice = "Someone is flying a drone very low over the street, at about head height.",
                label = "DRONE",
                name = "Drone pilot",
                pose = "looking",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Bring it down, please." },
                    new List<string> { "local", "It is down. This is as high as it goes. It was very cheap." },
                },
            },
            new Sight {
                id = "mime",
                notice = "A mime is pretending to be trapped in a box on the pavement. The mime looks genuinely stuck.",
                label = "MIME",
                name = "Mime",
                pose = "waiting",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Do you need help getting out?" },
                    new List<string> { "local", "..." },
                    new List<string> { "officer", "That's a nod. I got a nod. I think we're fine." },
                    new List<string> { "dispatch", "Unit, a mime cannot give consent verbally. Use your judgement." },
                },
            },
            new Sight {
                id = "doorbell",
                notice = "Someone is ringing every doorbell on the block and running away. This is not a child. This is a fifty-year-old.",
                label = "DOORBELLS",
                name = "Prankster",
                pose = "staring",
                lines = new List<List<string>> {
                    new List<string> { "officer", "Ding-dong ditch? Really?" },
                    new List<string> {
                        "local",
                        "My therapist said find something that brings me joy. This brings me joy.",
                    },
                },
            },
            new Sight {
                id = "sign-spinner",
                notice = "A sign spinner is advertising Gary Pruitt, Attorney at Law, directly at your car.",
                label = "SIGN",
                name = "Sign spinner",
                pose = "waiting",
                lines = new List<List<string>> {
                    new List<string> { "officer", "You know I'm the police, right?" },
                    new List<string> {
                        "local",
                        "That's why I'm spinning at you. You're the target market's favourite thing.",
                    },
                },
            },
        };

        /// <summary>Seconds a sight lasts before the person walks on.</summary>
        public const double SIGHT_FOR = 60;

        /// <summary>Seconds between sights.</summary>
        internal static readonly List<double> SIGHT_GAP = new List<double> { 70, 160 };

        /// <summary>How close an officer on foot must come to start the exchange (metres).</summary>
        public const double SIGHT_REACH = 2.5;

        /// <summary>Where a sight may start: not too close to the unit, not out of sight.</summary>
        internal const double SIGHT_NEAR = 15;

        internal const double SIGHT_FAR = 60;

        /// <summary>A whole number from the seed, without the shift's dice.</summary>
        internal static double Hashed(double seed, double salt, double n)
        {
            var h = Js.Ushr(Js.Xor32(seed, Js.Imul(salt + 7, 2654435761d)), 0);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 16)), 2246822507d);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 13)), 3266489909d);
            return Js.Ushr(Js.Xor32(h, Js.Ushr(h, 16)), 0) % n;
        }

        internal static double Gap(Shift shift, double k) =>
            SIGHT_GAP[0] + Hashed(shift.seed, 500 + k, SIGHT_GAP[1] - SIGHT_GAP[0]);

        /// <summary>The sight showing now, if any, with where its person is (for the waypoint).</summary>
        public static SightNowResult SightNow(Shift shift)
        {
            var s = shift.sight;
            if (s == null || shift.call != null) return null;
            var w = shift.patrol.walkers.At(s.walker);
            var sight = SIGHTS.Find(x => x.id == s.id);
            return w != null && sight != null ? new SightNowResult { sight = sight, pos = w.pos } : null;
        }

        /// <summary>One patrol tick of on-view moments. `say` puts a line on the shift radio.</summary>
        public static void UpdateSights(Shift shift, Action<string, string, string> say)
        {
            if (shift.opts.tutorial != null || shift.opts.firstShift == true) return;
            var seen = shift.sightsSeen ??= new List<string>();
            shift.nextSightAt ??= Gap(shift, 0);
            var s = shift.sight;
            var walkers = shift.patrol.walkers;
            if (s != null)
            {
                var w = walkers.At(s.walker);
                var sight = SIGHTS.Find(x => x.id == s.id);
                if (w == null || w.down == true || shift.t >= s.until)
                {
                    EndSight(shift, w);
                    return;
                }
                var near = shift.patrol.officers.Exists(
                    o => o.alive
                    && o.seated != true
                    && V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < SIGHT_REACH
                );
                if (!near) return;
                foreach (var item in sight.lines.Each())
                {
                    var who = item[0];
                    var text = item[1];
                    say(who, text, who == "local" ? sight.name : null);
                }
                shift.sightsDone = (shift.sightsDone ?? 0) + 1;
                EndSight(shift, w, 4);
                return;
            }
            if (shift.t < shift.nextSightAt.Value
                || ShiftRules.PendingCall(shift) != null
                || shift.speeder != null
                || shift.t >= shift.length - 90)
                return;
            var fresh = SIGHTS.FindAll(x => !seen.Contains(x.id));
            var o1 = shift.patrol.officers[0];
            var near1 = walkers.Map(
                (w, i) => new Near5 { w = w, i = i, d = V8.Hypot(w.pos.x - o1.pos.x, w.pos.z - o1.pos.z) }
            ).FindAll(
                x => x.w.down != true
                && x.w.post == null
                && x.w.stop == null
                && x.w.job == null
                && x.d >= SIGHT_NEAR
                && x.d <= SIGHT_FAR
            );
            if (fresh.Count == 0)
            {
                // Free roam has no end to it, so the odd sights come round again.
                if (shift.opts.freeRoam == true) seen.SetLength(0);
                shift.nextSightAt = shift.opts.freeRoam == true ? shift.t + 60 : double.PositiveInfinity;
                return;
            }
            if (near1.Count == 0)
            {
                shift.nextSightAt = shift.t + 10;
                return;
            }
            var sight1 = fresh[(int)Hashed(shift.seed, 600 + seen.Count, fresh.Count)];
            var pick = near1[(int)Hashed(shift.seed, 700 + seen.Count, near1.Count)];
            seen.Add(sight1.id);
            pick.w.waitT = SIGHT_FOR;
            pick.w.pose = sight1.pose;
            shift.sight = new SightNow { id = sight1.id, walker = pick.i, until = shift.t + SIGHT_FOR };
            say("notice", sight1.notice, null);
        }

        internal static void EndSight(Shift shift, Walker w, double linger = 0)
        {
            if (w != null && w.down != true) w.waitT = Js.Or(linger, 0.01);
            shift.sight = null;
            shift.nextSightAt = shift.t + Gap(shift, (shift.sightsSeen ?? new List<string>()).Count);
        }
    }
}
