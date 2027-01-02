// From packages/sim/src/streetTalk.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class StreetState
    {
        /// <summary>When somebody last spoke.</summary>
        public double last;
        /// <summary>Lines said so far this shift.</summary>
        public List<string> said;
        /// <summary>Who is being stared at, and for how long.</summary>
        public StreetStateLook look;
        /// <summary>Who has already passed a remark.</summary>
        public List<double> met;
        /// <summary>Noises already answered, by walker: the moment it started.</summary>
        public Table<double?> heard;
    }

    public sealed partial class StreetStateLook
    {
        public double wi;
        public double t;
    }

    public sealed partial class StreetLine
    {
        public string text;
        public double wi;
    }

    public sealed partial class Best5
    {
        public double wi;
        public double d;
        public string cue;
        public double key;
    }

    public static class StreetTalk
    {
        public static readonly Table<Table<List<string>>> STREET_LINES = new Table<Table<List<string>>> {
            ["nosyNeighbor"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "Who was it? Did you see who it was?",
                    "I knew it. I said it to Linda. I said today.",
                },
                ["taser"] = new List<string> {
                    "Oh, they got him. They got him good.",
                    "Is that what that sounds like?",
                },
                ["fight"] = new List<string> {
                    "Hold on, Linda, hold on. They are fighting.",
                    "No, don't stop them yet.",
                },
                ["bump"] = new List<string> { "Excuse me!", "I have a hip! That is a hip!" },
                ["stare"] = new List<string> {
                    "I'm on a walk. People walk.",
                    "If it's about the trash cans, that's him, not me.",
                },
                ["pass"] = new List<string> {
                    "Is this about the house with the blue door?",
                    "Your car's been here twice today. I'm not complaining.",
                    "I called you people in March. I'm still home.",
                },
            },
            ["delivery"] = new Table<List<string>> {
                ["shot"] = new List<string> { "Nope. They don't tip enough. Nope.", "Get down! Get down! The soup!" },
                ["taser"] = new List<string> { "Oh my God. Is he okay? Is he Kyle?", "Jesus!" },
                ["fight"] = new List<string> {
                    "Guys. Guys, I'm just trying to get by.",
                    "Okay, I am leaving it on the porch.",
                },
                ["bump"] = new List<string> { "Dude! That is somebody's dinner!", "Watch it!" },
                ["stare"] = new List<string> {
                    "It's not mine. I mean, the food. It's not my food.",
                    "Am I parked bad? I can move it.",
                },
                ["pass"] = new List<string> {
                    "Do you know if there's a second Oak Street?",
                    "It says they're outside. Nobody's outside.",
                    "I had one of his fries. Is that a crime?",
                },
            },
            ["appMom"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "Was that a firework? Somebody say it was a firework.",
                    "Get in the car! Whose kid is this? Get in the car!",
                },
                ["taser"] = new List<string> {
                    "Oh! Oh, I did not need to see that.",
                    "Is that legal? Is he allowed to do that?",
                },
                ["fight"] = new List<string> {
                    "There are children here! There could be children here!",
                    "Hey! Hey! I am typing this!",
                },
                ["bump"] = new List<string> { "Okay, wow. Badge number?", "Ow! Did you just push me?" },
                ["stare"] = new List<string> {
                    "Can I help you? No, really, can I?",
                    "I pay for this, you know. You standing there.",
                },
                ["pass"] = new List<string> {
                    "Somebody's leaf blower was going at seven. Seven.",
                    "Did you guys find that cat? It turned out to be my cat.",
                    "Hi. Nobody wants to say it, but the siren is a lot.",
                },
            },
            ["tourist"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "Harold! Harold, that was a real one!",
                    "Oh my God! We are on vacation!",
                },
                ["taser"] = new List<string> { "Is this part of it? Is this the tour?", "Oh, no. Oh, he wet himself." },
                ["fight"] = new List<string> {
                    "Harold, get the camera. Not that one.",
                    "Should we do something? I don't want to do something.",
                },
                ["bump"] = new List<string> { "Sorry! Sorry. Wait, you hit me.", "Oh! Goodness." },
                ["stare"] = new List<string> {
                    "Hello. Are we not supposed to be here?",
                    "Do you want to see my passport? Is that it?",
                },
                ["pass"] = new List<string> {
                    "Is it safe here? The website had two stars.",
                    "We've been looking for the beach for an hour.",
                    "Could you take our picture? You can put the gun down first.",
                },
            },
            ["conspiracyUncle"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "There it is! Two o'clock! Right when I said!",
                    "Get down! That was not a normal gun!",
                },
                ["taser"] = new List<string> {
                    "See, that goes in your blood. It stays in there.",
                    "I felt that. Did you feel that? In the teeth?",
                },
                ["fight"] = new List<string> {
                    "Look at their shoes! Same shoes! Those are actors!",
                    "Don't film it, that's what they want!",
                },
                ["bump"] = new List<string> {
                    "You just put something on me. What did you put on me?",
                    "Hey! Hands! Hands!",
                },
                ["stare"] = new List<string> {
                    "Go ahead. Scan it. Scan my face.",
                    "I know what that light on your chest is. It's on.",
                },
                ["pass"] = new List<string> {
                    "They moved that stop sign. It was over there. Nobody'll say it.",
                    "I don't own a microwave anymore. Sleep like a baby.",
                    "Ask your chief what the water tower is for. Watch his eyes.",
                },
            },
            ["stoner"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "Whoa! Whoa, whoa. Was that me?",
                    "Oh, man. I gotta go. Which way is go?",
                },
                ["taser"] = new List<string> { "Dude, he went so stiff.", "I could smell that. Could you smell that?" },
                ["fight"] = new List<string> {
                    "Hey, hey. Somebody hug somebody.",
                    "I don't know who I'm rooting for.",
                },
                ["bump"] = new List<string> { "My bad. Wait. No, that was you.", "Whoa. Hey, man." },
                ["stare"] = new List<string> {
                    "I'm good. I'm so normal right now.",
                    "Is it a cop? Oh, it is a cop. Hi.",
                },
                ["pass"] = new List<string> {
                    "It's legal now, right? Everywhere, or just in the house?",
                    "I forgot where I live. No, no, I got it. I got it.",
                    "You guys ever just turn it off? The lights? Just drive?",
                },
            },
            ["gymGuy"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "Go, go, go! Knees up!",
                    "I'm not running. This is my rest day. Oh, my God, I'm running.",
                },
                ["taser"] = new List<string> {
                    "That'd do nothing to me. I'd just stand there.",
                    "Oh! His whole back lit up!",
                },
                ["fight"] = new List<string> {
                    "Use your legs! Why is nobody using their legs?",
                    "Hit him in the liver! Where is the liver?",
                },
                ["bump"] = new List<string> { "Bro. I just did shoulders.", "Hey! You wanna go? No? Okay." },
                ["stare"] = new List<string> {
                    "What? It's a pre-workout. It's powder. It's fine.",
                    "You looking at the calves? Go ahead.",
                },
                ["pass"] = new List<string> {
                    "You guys get a gym at the station? Is it any good?",
                    "I took the test for your job. They said it was my answers.",
                    "How much is that vest? Like, how heavy? I don't mean money.",
                },
            },
            ["hoaPresident"] = new Table<List<string>> {
                ["shot"] = new List<string> {
                    "Not on the grass! Get off the grass!",
                    "It is after nine! Oh, God. Oh, God.",
                },
                ["taser"] = new List<string> {
                    "He had it coming. You should see his gutters.",
                    "Can you do that to a renter?",
                },
                ["fight"] = new List<string> {
                    "Gentlemen! There is a form!",
                    "Take it across the street! That side is the county!",
                },
                ["bump"] = new List<string> {
                    "Do you know who I am? I am the president.",
                    "Unbelievable. Unbelievable!",
                },
                ["stare"] = new List<string> {
                    "You're standing on a common area.",
                    "Finally. He's in number nine. Bring the big one.",
                },
                ["pass"] = new List<string> {
                    "That car can't be there. I don't care that it's a police car.",
                    "Somebody painted a mailbox. I've got a list. It's a short list.",
                    "I called you nine times about a wind chime. Nine.",
                },
            },
        };

        /// <summary>
        /// The men at the roadworks (`roadwork.ts`), each in the voice he has. Anything else that happens to them
        /// they answer like anybody with that voice.
        /// </summary>
        public static readonly Table<Table<string>> WORK_LINES = new Table<Table<string>> {
            ["gymGuy"] = new Table<string> {
                ["pass"] = "I dug that. By myself. With the small shovel.",
                ["stare"] = "We're resting. You rest between sets.",
                ["stuck"] = "Backwards, bro. Go backwards.",
            },
            ["stoner"] = new Table<string> {
                ["pass"] = "It was a little hole. And then, I don't know.",
                ["stare"] = "I'm working. This is me working.",
                ["pit"] = "Whoa. It fits.",
            },
            ["conspiracyUncle"] = new Table<string> {
                ["pass"] = "They said dig. Nobody said what for.",
                ["stare"] = "Don't write down how deep it is.",
                ["cones"] = "Hey! Those were in a line!",
                ["again"] = "See, now it's got a taste for it.",
            },
        };

        internal static readonly List<string> WOMEN = new List<string> {
            "nosyNeighbor",
            "delivery",
            "appMom",
            "tourist",
        };

        internal static readonly List<string> MEN = new List<string> {
            "conspiracyUncle",
            "stoner",
            "gymGuy",
            "hoaPresident",
        };

        internal static readonly List<string> voices = new List<string>();

        /// <summary>Which character walker number `wi` is. The body the client draws is rolled the same way (views.ts).</summary>
        public static string StreetVoice(double wi, double? job = null) =>
            RoadworkRules.WORKERS.At(job ?? -1)?.voice ?? voices.At(wi) ?? voices.Put(wi, (Looks.RollLook(
                wi * 7919 + 13,
                "walker"
            ).sex == "f"
                ? WOMEN
                : MEN)[(int)(Math.Floor(wi / 2) % 4)]);

        /// <summary>The speaker slot of a walker: his own mouth, the character's voice.</summary>
        public static string StreetSlot(double wi, object who = null) =>
            $"{Raycast.WalkerId(wi)}/{(who is string ? Residents.RESIDENTS[(string)who]?.voice ?? (string)who : StreetVoice(wi, (double?)who))}";

        /// <summary>Farthest a remark is worth hearing (m).</summary>
        internal const double HEAR = 16;

        /// <summary>Seconds between two people reacting to trouble, and between two idle remarks.</summary>
        public const double REACT_GAP = 4;

        public const double IDLE_GAP = 45;

        /// <summary>Between two people who belong in the same room: you came in to see them, so they get to it.</summary>
        internal const double ROOM_GAP = 9;

        /// <summary>How long the officer has to stand there looking (s).</summary>
        internal const double STARE_S = 2.5;

        /// <summary>
        /// One tick of the street. `quiet`: seconds the radio has been silent. `busy`: a call is ringing, so nobody
        /// makes small talk over it. Returns what is said now, if anything.
        /// </summary>
        public static StreetLine StreetTalk_(
            World world,
            StreetState st,
            double dt,
            double seed,
            double quiet,
            bool busy
        )
        {
            var ears = world.officers.FindAll(o => o.alive);
            double Dist(Walker w) =>
                Js.Min(
                    new List<double> { Js.Spread(ears.ConvertAll(
                        o => V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z)
                    )), double.PositiveInfinity }
                );
            bool Can(Walker w, double wi) =>
                w.down != true
                && !StreetStop.OffStreet(w)
                && world.bodies?[Raycast.WalkerId(wi)] == null;
            // What somebody at their post has to say to this, if anything.
            List<string> Own(string id, string cue) =>
                Residents.RESIDENTS[id]?.lines?[cue == "taser" || cue == "fight" ? "shot" : cue] ?? new List<string>();
            // The same for a passer-by, or one of the men at the roadworks.
            List<string> Street(double wi, string cue)
            {
                if (cue == "gun") return new List<string>();
                var job = world.walkers[(int)wi].job;
                var who = StreetVoice(wi, job);
                var work = job != null && (cue == "pass" || cue == "stare") ? WORK_LINES[who]?[cue] : null;
                return Js.Truthy(work) ? new List<string> { work } : STREET_LINES[who][cue];
            }
            StreetLine Speak(double wi, string cue)
            {
                var post = world.walkers[(int)wi].post;
                List<string> For(string c) => post != null ? Own(post.id, c) : Street(wi, c);
                // Asked what they are doing, they always have an answer.
                if (cue == "ask")
                {
                    if (Speak(wi, "stare") is { } now) return now;
                    if (Speak(wi, "pass") is { } small) return small;
                    return new StreetLine { text = For("stare").At(0) ?? "I didn't do anything.", wi = wi };
                }
                var lines = For(cue);
                var left = lines.FindAll(l => !st.said.Contains(l));
                if (left.Count == 0) return (StreetLine)null;
                var text = left[(int)(Modifiers.HashSeed(
                    $"street:{Js.Str(seed)}:{Js.Str(wi)}:{Js.Str(st.said.Count)}"
                ) % left.Count)];
                st.said.Add(text);
                st.last = world.t;
                return new StreetLine { text = text, wi = wi };
            }

            // Free roam: whoever has just been stopped or cuffed answers for themselves.
            var next = world.stopSays?.At(0);
            if (next != null && (world.t - next.t > 4 || quiet > 0.3))
            {
                world.stopSays.Shift();
                var line = world.t - next.t <= 4
                && Can(world.walkers[(int)next.wi], next.wi) ? (next.text != null ? new StreetLine { text = next.text, wi = next.wi } : Speak(next.wi, next.cue)) : null;
                if (line != null) return line;
            }

            bool Fresh(string id, string cue) => Own(id, cue).Exists(l => !st.said.Contains(l));

            // Trouble first: the nearest person who has just noticed it.
            if (world.t - st.last >= REACT_GAP && quiet > 0.5)
            {
                Best5 best = null;
                foreach (var (wi, w) in world.walkers.Entries())
                {
                    var reel = world.reels?[Raycast.WalkerId(wi)];
                    var r = w.react;
                    var cue = reel != null ? "bump" : r != null && r.delay <= 0 && r.mode != "return" ? r.why : null;
                    if (!Js.Truthy(cue))
                    {
                        if (r == null && reel == null) st.heard.Remove(wi);
                        continue;
                    }
                    if (st.heard[wi] != null || !Can(w, wi) || w.post != null && !Fresh(w.post.id, cue)) continue;
                    var d = Dist(w);
                    if (d <= HEAR && (best == null || d < best.d))
                        best = new Best5 { wi = wi, d = d, cue = cue, key = world.t };
                }
                if (best != null)
                {
                    st.heard[best.wi] = best.key;
                    var line = Speak(best.wi, best.cue);
                    if (line != null) return line;
                }
            }

            var seen = AtWorks(world, Dist, Can);
            if (seen != null && !st.said.Contains(seen.text))
            {
                st.said.Add(seen.text);
                st.last = world.t;
                return seen;
            }

            // Being stared at by an officer on foot.
            var on = ears.FindAll(o => o.seated != true && V8.Hypot(o.vel.x, o.vel.z) < 0.4);
            double at = world.walkers.IndexWhere(
                (w, wi) => Can(w, wi)
                && w.react == null
                && on.Exists(
                    o =>
                    {
                        var dx = w.pos.x - o.pos.x;
                        var dz = w.pos.z - o.pos.z;
                        var d = V8.Hypot(dx, dz);
                        return d < 4
                        && (dx * -V8.Sin(o.yaw) + dz * -V8.Cos(o.yaw)) / Js.Or(d, 1) > 0.9;
                    }
                )
            );
            if (at < 0) st.look = null;
            else if (st.look?.wi == at) st.look.t += dt;
            else st.look = new StreetStateLook { wi = at, t = 0 };
            // Nobody makes small talk over a ringing call, or with a gun out.
            if (busy || quiet < 3 || ears.Exists(o => o.weapon > 0)) return null;
            if (st.look != null && st.look.t >= STARE_S && world.t - st.last >= 8 && !st.met.Contains(at))
            {
                st.met.Add(at);
                return Speak(at, "stare");
            }

            // In a room with somebody who belongs there: they say their piece, one after the other.
            if (world.t - st.last >= ROOM_GAP)
            {
                foreach (var (wi, w) in world.walkers.Entries())
                {
                    if (w.post == null
                        || w.react != null
                        || w.post.off == true
                        || !Can(w, wi)
                        || !Fresh(w.post.id, "pass"))
                        continue;
                    var far = Residents.RESIDENTS[w.post.id].hear ?? 4;
                    var heard = ears.Exists(
                        o => o.seated != true
                        && V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < far
                        && Raycast.LineOfSight(
                            world,
                            new Vec3(o.pos) { y = 1.6 },
                            new Vec3(w.pos) { y = 1.3 + (w.up ?? 0) }
                        )
                    );
                    if (heard) return Speak(wi, "pass");
                }
            }

            // Walking past somebody: one in two has something to say, once.
            if (world.t - st.last < IDLE_GAP) return null;
            foreach (var (wi, w) in world.walkers.Entries())
            {
                if (st.met.Contains(wi) || !Can(w, wi) || w.react != null || w.post != null) continue;
                if (!ears.Exists(o => o.seated != true && V8.Hypot(o.pos.x - w.pos.x, o.pos.z - w.pos.z) < 5)) continue;
                // The other half only talk if you stand there and look at them.
                if (w.job == null && Js.Truthy(Modifiers.HashSeed($"street-pass:{Js.Str(seed)}:{Js.Str(wi)}") % 2))
                    continue;
                st.met.Add(wi);
                return Speak(wi, "pass");
            }
            return null;
        }

        /// <summary>What the men at the roadworks have to say about what a car has just done to them, each thing once.</summary>
        internal static StreetLine AtWorks(World world, Func<Walker, double> dist, Func<Walker, double, bool> can)
        {
            var r = world.roadwork;
            if (r?.seen == null) return null;
            var what = r.seen.what;
            var at = r.seen.at;
            var wait = new Table<double?> { ["cones"] = 0.5, ["pit"] = 0.9, ["stuck"] = 2.4 }[what];
            if (world.t - at < wait.Value) return null;
            r.seen = null;
            var say = what == "pit" && r.told.Contains("pit") ? "again" : what;
            if (r.told.Contains(say)) return null;
            // How to get out of there is only news while you are still in it.
            if (what == "stuck" && !world.cars.Exists(c => c.pit != null && c.pit.@out == null)) return null;
            double wi = world.walkers.IndexWhere(
                (w, i) => w.job != null
                && Js.Truthy(WORK_LINES[StreetVoice(i, w.job)]?[say])
                && can(w, i)
                && dist(w) <= HEAR + 6
            );
            if (say == "pit") r.seen = new MuckRulesMuck { what = "stuck", at = world.t };
            if (wi < 0) return null;
            r.told.Add(say);
            return new StreetLine { wi = wi, text = WORK_LINES[StreetVoice(wi, world.walkers[(int)wi].job)][say] };
        }
    }
}
