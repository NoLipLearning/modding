using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Talk
{
    public struct Guess
    {
        public string action;
        public double score;
    }

    /// What a heard phrase does.
    public sealed class Verdict
    {
        /// `match`: understood, say `action` (`guess` marks a near miss that was safe to accept).
        /// `what`: not understood, the suspect says "...what?".
        /// `menu`: still not understood, pick one of `options`.
        public string kind, action;
        public bool guess;
        public List<string> options;
    }

    /// Mic mode: what a heard phrase means, and what to do when it is not clear (mic/intent.ts, the "miss ladder").
    ///
    /// Exact phrases ("show me your hands") win at once. A near miss never wins on a guess alone for a
    /// scary order (arrest, cuff, search, drop...): it goes to a menu so a mumble can't arrest someone.
    public static class Intent
    {
        /// Orders that must be matched by their real words, never by a close guess.
        public static readonly HashSet<string> Scary = new HashSet<string>
        {
            "arrest", "cuff", "search", "drop", "ground", "knees", "shotsFired", "ask:chat:insult",
        };

        /// Example phrases for the near-miss guesser (a few per order the traffic stop uses).
        static readonly (string action, string example)[] Examples =
        {
            ("hands", "show me your hands"),
            ("hands", "hands up where i can see them"),
            ("wheel", "hands on the wheel"),
            ("license", "license and registration please"),
            ("license", "let me see your license"),
            ("out", "step out of the car"),
            ("out", "get out of the vehicle"),
            ("engine", "turn off the engine"),
            ("stop", "stop right there"),
            ("stop", "do not move"),
            ("calm", "calm down sir"),
            ("calm", "take it easy"),
            ("explain", "i just want to talk"),
            ("sobriety", "have you been drinking"),
            ("weapons", "do you have any weapons"),
            ("whose", "whose car is this"),
            ("warn", "i will let you off with a warning"),
            ("ticket", "i am writing you a ticket"),
            ("comeHere", "come here"),
            ("turn", "turn around"),
            ("ammo", "i am low on ammo"),
            ("repair", "my car needs fixing"),
        };

        /// Close enough that a word counts as said: equal, or one slip in a longer word.
        static bool Near(string a, string b)
        {
            if (a == b) return true;
            if (a.Length < 4 || b.Length < 4 || Math.Abs(a.Length - b.Length) > 1) return false;
            // One letter off, added or dropped.
            int i = 0, j = 0, slips = 0;
            while (i < a.Length && j < b.Length)
            {
                if (a[i] == b[j]) { i++; j++; continue; }
                if (++slips > 1) return false;
                if (a.Length >= b.Length) i++;
                if (b.Length >= a.Length) j++;
            }
            return slips + (a.Length - i) + (b.Length - j) <= 1;
        }

        static readonly HashSet<string> Stop = new HashSet<string>
        {
            "the", "a", "an", "you", "your", "i", "to", "of", "me", "please", "sir", "ma", "am", "it", "is", "and",
        };
        static List<string> Words(string s) => VoiceCommands.Normalize(s).Split(' ').Where(w => w != "" && !Stop.Contains(w)).ToList();

        /// 0..1: how many of an example's words were heard (Dice score, so extra chatter costs a little).
        public static double PhraseScore(string heard, string example)
        {
            List<string> h = Words(heard), e = Words(example);
            if (h.Count == 0 || e.Count == 0) return 0;
            var hit = e.Count(w => h.Exists(x => Near(x, w)));
            return 2.0 * hit / (h.Count + e.Count);
        }

        /// The best guesses among the orders the game allows right now, best first (at most `n`).
        public static List<Guess> Guesses(string heard, Func<string, bool> allowed, int n = 3)
        {
            var best = new List<Guess>();
            foreach (var (action, example) in Examples)
            {
                if (!allowed(action)) continue;
                var score = PhraseScore(heard, example);
                var at = best.FindIndex(g => g.action == action);
                if (at < 0) best.Add(new Guess { action = action, score = score });
                else if (score > best[at].score) best[at] = new Guess { action = action, score = score };
            }
            // OrderBy leaves equals in the order they came, as JavaScript's sort does.
            return best.Where(g => g.score >= 0.34).OrderByDescending(g => g.score).Take(n).ToList();
        }

        /// Decides what a heard phrase does. `misses` is how many times in a row nothing was understood
        /// (the ladder: "...what?", then the menu). `allowed` says which orders make sense now.
        public static Verdict Interpret(string text, Func<string, bool> allowed, int misses)
        {
            var exact = VoiceCommands.MatchVoiceAll(text).Find(a => allowed(a));
            if (exact != null) return new Verdict { kind = "match", action = exact };
            var g = Guesses(text, allowed);
            if (g.Count > 0 && !Scary.Contains(g[0].action) && g[0].score >= 0.75 && (g.Count < 2 || g[0].score - g[1].score >= 0.15))
                return new Verdict { kind = "match", action = g[0].action, guess = true };
            if (misses >= 1 && g.Count > 0) return new Verdict { kind = "menu", options = g.Select(x => x.action).ToList() };
            return new Verdict { kind = "what" };
        }
    }
}
