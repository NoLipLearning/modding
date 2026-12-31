using Newtonsoft.Json.Linq;
using PaidLeave.Talk;

class talkLine : IPart
{
    /// The rules' own answers, as the old code got them. Asking for something it did not ask for fails.
    sealed class Rules : ITalkRules
    {
        readonly JToken now;
        readonly HashSet<string> enabled;
        public Rules(JToken now)
        {
            this.now = now;
            enabled = now["enabled"]!.Select(x => (string)x!).ToHashSet();
            BackAnswers = now["back"]!.Select(b => ((string)b["label"]!, (string)b["say"]!)).ToList();
            ConversationTurns = now["turns"]!.Select(x => (string)x!).ToList();
        }
        public IReadOnlyList<(string label, string say)> BackAnswers { get; }
        public IReadOnlyList<string> ConversationTurns { get; }
        public string LineLabel(string id) => (string)now["lines"]![id]!["label"]!;
        public string LineText(string id) => (string)now["lines"]![id]!["text"]!;
        public bool MicLineEnabled(string id) => enabled.Contains(id);
    }

    public object Run(string name, JToken input)
    {
        var rules = new Rules(input);
        return new JArray(input["words"]!.Select(s => Conversation.ContextualAction(rules, (string)s!)));
    }
}
