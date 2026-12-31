// From packages/sim/src/banter.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Banter
    {
        /// <summary>
        /// Idle dispatch chatter for the quiet minutes of a Patrol Shift. Pure: which line, and when, is a
        /// function of the shift's seed and its clock alone, so it needs no saved state and every peer
        /// hears the same thing. It never touches the shift's random stream.
        /// </summary>
        public static readonly List<string> BANTER_LINES = new List<string> {
            "Unit four, that radar gun you signed out. Is it still with you?",
            "Unit eight, your camera's showing off again.",
            "Unit nine, I still need that report from Tuesday.",
            "Unit nine, no, the other Tuesday.",
            "Unit eleven, a lady called about you. Can you call me when you're parked?",
            "All units, the front lot's closed. Somebody hit the gate.",
            "Unit three, was that you that hit the gate?",
            "All units, the dog's out for the rest of the week. So's his handler.",
            "Unit six, are you still at the donut shop?",
            "Unit six, your mic's stuck. We can hear you eating.",
            "Unit two, they towed your car. You were in the chief's spot.",
            "All units, if you've got leave paperwork for a shooting, that goes to the second window now. Second window.",
            "Unit five, I've got you down as on leave. Are you working or are you on leave?",
            "Unit seven, call the lawyer before you write anything down. He said before.",
            "Unit ten, how many rounds was that? I've got two different numbers here.",
            "All units, there's a lady from Channel Six in the lobby. Use the back door.",
            "Unit nine, we found your taser. It was in the break room.",
            "Unit four, the guy you arrested, is he still in your car?",
            "Unit four, go check on him, please.",
            "All units, who's got the keys to the tank? It's blocking the ambulance.",
            "Unit one, evidence is short a hundred and forty dollars again. They're asking everybody.",
            "All units, the printer's down. Tickets are by hand till they fix it. Press hard.",
            "Unit three, that was the wrong house. It's the one across the street.",
            "Unit five, they want to know who's paying for the door.",
            "All units, that training at seven is mandatory. They're taking names this time.",
            "Unit eleven, you signed in for a training this morning. Were you at the training?",
            "Unit eight, there's a man here says you've got his wallet.",
            "All units, stop putting fish in that microwave. I'm not saying it again.",
            "Unit two, did you get my message? Okay. Did you read it?",
            "Unit fourteen, that's not a code. What are you trying to tell me?",
            "Unit fourteen, say again? You broke up.",
            "Unit fourteen, I can hear you. I just don't know what you want.",
            "All units, whoever's got the good stapler, I'm not mad. Just put it back.",
            "Unit seven, the hospital called. He's fine. He's still pressing charges.",
            "Unit ten, are you coming back for this prisoner or not?",
            "All units, the bathroom on the second floor is closed till further notice.",
            "Unit six, you've been on lunch for two hours.",
            "Unit twelve, I had you somewhere else on the map. Never mind.",
            "Unit nine, you can't tow him if he's in it.",
            "Unit nine, is he still in it?",
            "All units, the mayor's car is not stolen. He found it.",
            "Unit one, I've got your wife on the other line. You want me to tell her something?",
            "All units, internal affairs is on the third floor today. So, you know. Third floor.",
            "Unit five, how's the other guy? They're asking me how the other guy is.",
            "Unit three, your body camera from Sunday, did you turn that in? They can't find it.",
            "Unit eight, he says he's a judge. Is he a judge?",
            "All units, somebody left the back door of the jail open. Can whoever's closest go look?",
            "Unit two, that siren complaint was about you. Two in the morning, you were just sitting there.",
            "Unit eleven, the family wants to know when they get the dog back.",
            "All units, press conference got moved to four. If you were there Friday, don't come.",
            "Unit seven, copy, no injuries. What about before you got there?",
            "Unit ten, I need a time on that. Your report says noon and it was dark out.",
            "Unit nine, the noodle place called. You left your gun belt in the bathroom.",
            "Unit nine, they want to know if they can keep the belt.",
            "Unit six, I can't send somebody closer. You're the closest. I can see you.",
            "Unit three, she says you never touched him. I didn't ask yet. Why is she saying that?",
            "All units, a man, no shirt, on a horse. That's all they gave me.",
            "All units, on the horse guy. It is not his horse.",
            "Unit two, are you out of breath or are you crying?",
            "Unit seven, a stomach ache is not officer down. Please don't say officer down.",
            "All units, there's a man in a lobster suit on Main. Do not chase him. We're not doing that again.",
            "Unit ten, that's your ex on line two. She says you'll know which one.",
            "Unit four, you rammed the wrong van. The right van stopped to help you.",
            "All units, whoever put in for hazard pay for the stairs, it's denied.",
        };

        /// <summary>Lines that only fit a crew: two or more officers on the shift (plan O9).</summary>
        public static readonly List<string> CREW_LINES = new List<string> {
            "Unit twelve, is that both of you? I've only got one of you signed in.",
            "Unit twelve, one of you is sitting on the mic.",
            "All units, two to a car means two reports. Not one report with two names on it.",
            "Unit twelve, which one of you's driving? Okay. Just asking.",
            "All units, if you hit your partner, that's still a use of force form.",
            "Unit twelve, I got two different stories on that last one. Can you guys talk to each other?",
            "All units, somebody's partner is out here in the parking lot. Did somebody leave their partner?",
            "Unit twelve, one at a time. I can't hear either one of you.",
            "All units, don't both say the other guy did it. They're comparing them now.",
            "Unit twelve, your other car's still running at the last one. Did you both ride back?",
        };

        /// <summary>The seconds between banter lines: a window each, with the line landing somewhere inside it.</summary>
        public const double BANTER_EVERY = 150;

        /// <summary>
        /// Banter for a clock reading, or null. A line is due once per window, at a seeded moment inside
        /// it (never in the first 25 seconds); `t` and `dt` are the shift clock and the tick length.
        /// </summary>
        public static string BanterLine(double seed, double t, double dt, string time = "night", double crew = 1)
        {
            var n = Math.Floor(t / BANTER_EVERY);
            var at = n * BANTER_EVERY + 25 + Modifiers.HashSeed(
                $"banter-at:{Js.Str(seed)}:{Js.Str(n)}"
            ) % (BANTER_EVERY - 40);
            if (t < at || t - dt >= at) return null;
            // With a crew, about one window in three goes to a line about working together.
            if (crew >= 2 && Modifiers.HashSeed($"banter-crew:{Js.Str(seed)}:{Js.Str(n)}") % 3 == 0)
                return CREW_LINES[(int)(Modifiers.HashSeed($"banter:{Js.Str(seed)}:{Js.Str(n)}") % CREW_LINES.Count)];
            var lines = time == "night" ? BANTER_LINES : DAYTIME_LINES;
            return lines[(int)(Modifiers.HashSeed($"banter:{Js.Str(seed)}:{Js.Str(n)}") % lines.Count)];
        }

        /// <summary>A line that names the night ("tonight", "last night") only fits a night shift.</summary>
        public static bool SaysNight(string line) =>
            Js.Re(@"\btonight\b|\blast night\b|\bgood night\b", "i").IsMatch(line);

        internal static readonly List<string> DAYTIME_LINES = BANTER_LINES.FindAll(l => !SaysNight(l));
    }
}
