// From packages/sim/src/laughs.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class Laughs
    {
        /// <summary>Calls not listed are wry. Story cases are all loud.</summary>
        internal static readonly Table<string> TONES = new Table<string> {
            [Protest.CALL] = "loud",
            ["park-streaker"] = "loud",
            ["gamer-welfare"] = "loud",
            ["drunk-disorderly"] = "loud",
            ["hedge-feud"] = "loud",
            ["noise-complaint"] = "loud",
            ["pump-dispute"] = "loud",
            ["motel-noise"] = "loud",
            ["report-an-officer"] = "loud",
            ["grill-incident"] = "loud",
            ["bake-sale"] = "loud",
            ["flamingo-violation"] = "loud",
            ["end-of-the-pier"] = "dry",
            ["domestic-3b"] = "dry",
            ["person-in-crisis"] = "dry",
            ["barricaded-man"] = "dry",
            ["gas-station-armed"] = "dry",
        };

        public static string ToneOf(IToneOfInc inc)
        {
            return TONES[inc.id] ?? (Js.Truthy(inc.@case) ? "loud" : "wry");
        }

        /// <summary>
        /// Narrows the options for the next call by tone: the second call is loud when the first was not,
        /// and never dry after dry. Leaves the options alone when nothing would be left.
        /// </summary>
        public static List<T> ToneOptions<T>(List<string> earlier, List<T> options) where T : IFreeRoamShape
        {
            var pool = options;
            if (earlier.Count == 1 && earlier.At(0) != "loud")
            {
                var loud = pool.FindAll(o => ToneOf((IToneOfInc)o.inc) == "loud");
                if (loud.Count != 0) pool = loud;
            }
            if (earlier.FromEnd(1) == "dry")
            {
                var notDry = pool.FindAll(o => ToneOf((IToneOfInc)o.inc) != "dry");
                if (notDry.Count != 0) pool = notDry;
            }
            return pool;
        }

        /// <summary>Seconds of radio silence on patrol before a filler line plays.</summary>
        public const double FILL_AFTER = 45;

        /// <summary>Other units' calls and department notices, for the quiet drives. Each heard once per shift.</summary>
        public static readonly List<string> FILL_LINES = new List<string> {
            "Unit seven, neighbor dispute on Cedar. He says the guy keeps looking at him.",
            "Unit three, there's a goose in the road at Fifth and Main. It's not moving.",
            "Unit three, is the goose still there? I've got people calling about the goose.",
            "Unit nine, caller says somebody's been using his name. He doesn't know who. He just found out.",
            "Unit five, there's a guy out front of the station selling sunglasses. I think they're ours.",
            "Unit two, noise complaint, it's the ice cream truck. She says he's just sitting there with the music on.",
            "Unit eleven, welfare check. She says her husband went in the garage and he won't come out.",
            "Unit six, caller won't say what it is. He just wants somebody to come by.",
            "Unit four, guy at the mall says he's one of us. Find out if he's one of us.",
            "Unit eight, that lemonade stand. It's kids. I know. She keeps calling, so just drive by.",
            "Unit seven, it's the lady with the moon again. Can you go sit with her a minute?",
            "Unit ten, the mayor's locked out of his car.",
            "Unit five, disturbance at the laundromat. He's folding everybody's clothes and they want him to stop.",
            "Unit two, suspicious person on Oak, long coat. Caller thinks it might be kids.",
            "Unit nine, phone theft at the park. It was a raccoon. I'm just reading you what it says.",
            "Unit six, she says a man's been jogging behind her for a mile. Could be he's just jogging.",
            "Unit four, the bowling alley's trying to close and there's a guy still on lane three.",
            "Unit eleven, shoplifter at the pharmacy. They let him go. They want a report anyway.",
            "Unit eight, somebody's been in the chief's yard again. He wants it logged.",
            "Unit three, wedding party's blocking Main. Bride says ten minutes.",
            "Unit three, are they moving? She said ten minutes half an hour ago.",
            "Unit seven, man versus parking meter, Harbor and Second. He won.",
            "Unit ten, library's got a guy who won't give a book back.",
            "Unit two, there's a mime at the plaza and a man wants him arrested. No, he didn't say for what.",
            "Unit five, open line from a house on Birch. I can hear a cat.",
            "Unit fourteen, negative. You just had lunch.",
            "Unit eight, two cars, one parking spot. They're both still in it.",
            "Unit six, caller says it's the government. Same caller. Just let him talk.",
            "Unit nine, a man's asleep in the display bed at the furniture store. They want him gone by six.",
            "Unit four, that's a civil matter. I don't care what he told you, it's a fence.",
            "Unit eleven, her ex took the couch. She wants to know if you can go get the couch.",
            "Unit one, there's smoke at the high school. It's the science room. It's fine, they said it's fine.",
            "Unit seven, stolen bike. He's following the guy on foot, so try and get there.",
            "Unit ten, a guy's trying to turn himself in and nobody's at the desk. Can you go be at the desk?",
            "Unit two, fender bender at the car wash. They were both inside it.",
            "Unit five, he called back. He doesn't want us to come now. Go anyway.",
        };

        /// <summary>The k-th filler line of a shift: every line once before any repeats, in a seeded order.</summary>
        public static string FillLine(double seed, double k)
        {
            double n = FILL_LINES.Count;
            var start = Modifiers.HashSeed($"fill:{Js.Str(seed)}") % n;
            // A step that shares no factor with n visits every line once per round.
            var step = 1 + Modifiers.HashSeed($"fill-step:{Js.Str(seed)}") % (n - 1);
            while (Gcd(step, n) != 1) step = step % (n - 1) + 1;
            return FILL_LINES[(int)((start + k * step) % n)];
        }

        internal static double Gcd(double a, double b)
        {
            return Js.Truthy(b) ? Gcd(b, a % b) : a;
        }
    }
}
