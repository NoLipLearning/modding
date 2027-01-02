// From packages/sim/src/driver/lines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverLines
    {
        public static readonly Table<List<string>> LINES = new Table<List<string>> {
            ["agit"] = new List<string> {
                "This is about the tint, isn't it? It's medical. My eyes are allergic to the sun.",
                "I pay your salary, man. Like a nickel of it.",
                "Shouldn't you be out catching real criminals? Like, at the donut place?",
                "What'd I do?",
                "Why are you stopping me, man?",
                "This is harassment!",
                "I didn't do nothing!",
                "Just give me my ticket, man.",
                "Why you shining that light in my face?",
                "I was doing the speed limit!",
                "It's two in the morning, man. Come on.",
                "I'm just trying to get home.",
                "You pulled me over for nothing.",
                "How long is this gonna take?",
                "Every time. Every time, man.",
            },
            ["gunOut"] = new List<string> {
                "Why you got your gun out?!",
                "Put the gun down, man!",
                "Whoa! I ain't got nothing!",
                "Over a traffic stop?!",
                "It's a taillight, man!",
                "Hands are up! Hands are up!",
            },
            ["reach"] = new List<string> {
                "Hold up, hold up—",
                "Hang on!",
                "I gotta get my—",
                "Hold on, man!",
                "My license is in here—",
                "It's in the glovebox!",
            },
            ["recording"] = new List<string> {
                "You see this? I'm recording!",
                "I know my rights!",
                "I'm going live. Everybody's watching.",
                "What's your badge number?",
            },
            ["stall"] = new List<string> {
                "My lawyer says I don't gotta get out. He's also my cousin.",
                "Can I finish this song first? It's almost at the good part.",
                "Nah. I'm good right here.",
                "What's this about? I ain't getting out.",
                "Why I gotta get out? Just tell me what I did.",
                "I can hear you fine from in here.",
                "I don't gotta get out for a ticket.",
            },
            ["refuse"] = new List<string> {
                "I ain't giving you nothing.",
                "Why should I?",
                "Man, forget you.",
                "Not till you tell me why.",
            },
            ["yelled"] = new List<string> {
                "Then stop yelling at me!",
                "Get that gun out my face and I'll talk!",
                "You don't gotta scream, man!",
                "Alright! I hear you! Damn!",
            },
            ["calmOk"] = new List<string> {
                "Okay... okay.",
                "Alright, man. Alright.",
                "I'm calm. I'm calm.",
                "Okay. What you need?",
            },
            ["calmMeh"] = new List<string> {
                "Whatever, man.",
                "Yeah, I'm calm.",
                "Just hurry up.",
                "I'm calm. You're the one with the gun.",
            },
            ["explainOk"] = new List<string> {
                "A warrant? That's... okay. Okay.",
                "Man... I thought that got cleared up.",
                "Alright. Can I call somebody first?",
            },
            ["explainNo"] = new List<string> {
                "A warrant? That ain't me, man!",
                "You got the wrong guy!",
                "That was years ago!",
            },
        };

        /// <summary>Plain lines for a call that has none of its own for a moment: nothing that belongs to one place or story.</summary>
        internal static readonly Table<List<string>> NEUTRAL = new Table<List<string>> {
            ["agit"] = new List<string> {
                "What's going on?",
                "Back off, man.",
                "Why are you here?",
                "Leave me alone!",
                "I didn't do anything!",
                "What do you want?",
            },
            ["gunOut"] = new List<string> {
                "Whoa! Put that down!",
                "Don't shoot!",
                "I'm not armed!",
                "I'm unarmed! I'm unarmed!",
                "Whoa, whoa, whoa!",
                "People are filming, man.",
            },
            ["reach"] = new List<string> { "Hold on!", "Wait, wait!", "Just a second!" },
            ["recording"] = new List<string> { "I'm recording this!", "This is all on camera.", "I know my rights." },
            ["stall"] = new List<string> {
                "I'm not moving.",
                "Why? What did I do?",
                "Just tell me what this is about.",
            },
            ["refuse"] = new List<string> { "I'm not giving you anything.", "No.", "You don't need that." },
            ["yelled"] = new List<string> { "Don't yell at me!", "Stop shouting!", "I can hear you!" },
            ["calmOk"] = new List<string> { "Okay... okay.", "Alright. Alright.", "I'm listening." },
            ["calmMeh"] = new List<string> { "Whatever.", "Fine.", "Can we get this over with?" },
            ["explainOk"] = new List<string> {
                "Okay. I understand.",
                "Alright. That makes sense.",
                "Okay. What happens now?",
            },
            ["explainNo"] = new List<string> { "That's not true!", "That's not what happened!", "You've got it wrong!" },
        };

        /// <summary>A call that turned into a shootout halfway: once a shot is fired, what they were nervous about before is over.</summary>
        internal static bool ShotUp(World world) =>
            Js.Same(world.incident.shootout, "later")
            && world.events.Exists(e => e.type == "shot");

        /// <summary>
        /// The suspect's lines for this call: the incident's own where it has them. Only the traffic stop
        /// falls back to the roadside set; every other call falls back to the neutral one.
        /// </summary>
        public static List<string> LinesOf(World world, string k) =>
            (k == "agit"
            && ShotUp(world)
                ? NEUTRAL["agit"]
                : world.incident.lines?[k]) ?? (SharedGenerator.CallKey((ICallKeyInc)world.incident) == "traffic-stop"
                ? LINES[k]
                : NEUTRAL[k]);

        /// <summary>How many of the suspect's last lines from a set a new line from it avoids (fewer for a short set).</summary>
        internal const double FRESH = 4;

        /// <summary>
        /// A line from this set that the suspect hasn't said lately, so a set never loops back on itself
        /// quickly: a set of n lines doesn't repeat within its last min(n - 1, 4) lines.
        /// </summary>
        public static string FreshLine(World world, string k)
        {
            // "Okay. What do you need?" to a gun in the face, or straight after "Get on your knees!", is no answer.
            if (k == "agit" && world.driver != null && world.incident.real == null)
            {
                if (world.officer.weapon == 1 && DriverActions.AimedAtDriver(world)) k = "gunOut";
                else if (world.t - world.proc.lastOrderAt < 5
                    && world.driver.state is "standing" or "holding"
                    && Commands.BODY.Contains(world.proc.lastOrder))
                    return Commands.WHY;
            }
            // Someone in a call with its own conversation has his own way of talking: no stock lines for him.
            var own = world.driver != null
            && !Js.Truthy(world.incident.scenes?.Count)
                ? DriverTemper.TemperLine(world.driver, k)
                : null;
            if (Js.Truthy(own)) return own;
            var all = LinesOf(world, k);
            var stock = k == "agit" && all == LINES["agit"];
            all = Hours.Fitting(world.time, all);
            if (k == "gunOut" && world.driver != null && world.driver.state != "hands_up")
                all = all.FindAll(l => !l.Starts("Hands are up"));
            var avoid = Math.Min(all.Count - 1, FRESH);
            var recent = new JsSet<string>();
            var ev = world.events;
            for (int i = ev.Count - 1, n = 0; i >= 0
            && n < 400
            && recent.Count < avoid; i--, n++)
            {
                var e = ev[i];
                if (e.type == "speak" && Js.Same(e.who, "driver") && all.Contains(e.text)) recent.Add(e.text);
            }
            var fresh = all.FindAll(l => !recent.Has(l));
            var picked = world.rng.Pick(fresh.Count != 0 ? fresh : all);
            // The roadside set is an angry person's. Someone calm or nervous gets a line of their own
            // (picked with their own dice, after the draw above, so the call plays out the same).
            if (stock && world.driver != null)
            {
                var mild = DriverTemper.MildLine(
                    world.driver,
                    l => !Hours.Fits(world.time, l) || ev.Slice(-400).Exists(e => e.type == "speak" && e.text == l)
                );
                if (Js.Truthy(mild)) return mild;
            }
            return picked;
        }
    }
}
