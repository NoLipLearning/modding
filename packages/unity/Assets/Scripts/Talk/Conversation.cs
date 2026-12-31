using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Talk
{
    /// What the talk needs to know of the rules, about the suspect the officer is facing right now (sim/src/menu.ts,
    /// dialogue/checkin.ts and dialogue/unasked.ts; a line is `ask:...` or an order).
    public interface ITalkRules
    {
        /// The quick answers to what the person just asked (`backAnswers`): none when nothing is open.
        IReadOnlyList<(string label, string say)> BackAnswers { get; }
        /// The turns the talk can take now (`conversationTurns`): `open`, `listen`, `detail`, `resume`...
        IReadOnlyList<string> ConversationTurns { get; }
        string LineLabel(string id);
        string LineText(string id);
        bool MicLineEnabled(string id);
    }

    /// Matches only the words that make sense for this speaker at this point in the exchange (mic/conversation.ts).
    public static class Conversation
    {
        static readonly Regex Marks = R("['-]"), Before = R("^(hey |okay |ok |please )"), After = R(@" (buddy|please|sir|maam)\z"),
            The = R("^the "), About = R("^(what about |tell me about |what |which |whats with |whats |explain )");
        static Regex R(string s) => new Regex(s, RegexOptions.CultureInvariant);

        static string Key(string s) =>
            After.Replace(Before.Replace(Marks.Replace(VoiceCommands.Normalize(s.Replace('\u2019', '\'')), ""), ""), "");

        static readonly Dictionary<string, string> Fixed = Table(new Dictionary<string, string[]>
        {
            ["promise"] = new[] { "ill hear you out", "i promise ill listen", "i wont interrupt" },
            ["resume"] = new[] { "where were we", "you were saying", "please continue", "finish what you were saying" },
            ["open"] = new[]
            {
                "you okay", "are you okay", "you alright", "are you alright", "everything okay", "everything all right",
                "whats going on", "how are you doing", "is everything alright", "whats wrong",
            },
            ["story"] = new[] { "tell me the whole story", "start from the beginning", "give me the long version" },
            ["detail"] = new[] { "what do you mean", "what do you mean by that", "what about that", "tell me about that", "can you explain that" },
            ["listen"] = new[]
            {
                "go ahead", "keep going", "go on", "tell me more", "im listening", "and then", "what happened next", "finish your thought",
            },
            ["close"] = new[] { "lets move on", "move on", "never mind", "thats enough", "okay then", "back to it" },
            ["heard"] = new[] { "i understand", "i hear you", "i get it", "that makes sense", "i see", "fair enough" },
            ["help"] = new[] { "need a hand", "do you need help", "anything i can do", "how can i help", "want some help", "can i help" },
        });
        static Dictionary<string, string> Table(Dictionary<string, string[]> aliases)
        {
            var all = new Dictionary<string, string>();
            foreach (var a in aliases) foreach (var phrase in a.Value) all[Key(phrase)] = a.Key;
            return all;
        }

        /// The line these words are, or null when they are none that can be said now.
        public static string ContextualAction(ITalkRules w, string words)
        {
            var text = Key(words);
            if (text == "") return null;
            string Valid(string id) => w.MicLineEnabled(id) ? id : null;
            var answers = w.BackAnswers;
            for (var i = 0; i < answers.Count; i++)
                if (text == Key(answers[i].say) || text == Key(answers[i].label)) return Valid($"ask:back:{i}");
            var allowed = w.ConversationTurns;
            Fixed.TryGetValue(text, out var alias);
            if (allowed.Contains("resume") && (alias == "listen" || alias == "resume")) return Valid("ask:check:resume");
            if (alias != null && allowed.Contains(alias == "story" ? "open" : alias)) return Valid($"ask:check:{alias}");
            foreach (var turn in allowed)
            {
                var action = $"ask:check:{turn}";
                var label = Key(w.LineLabel(action));
                if (text == Key(w.LineText(action)) || text == label) return Valid(action);
                if (turn == "detail" && The.Replace(About.Replace(text, ""), "") == The.Replace(label, "")) return Valid(action);
            }
            return null;
        }
    }
}
