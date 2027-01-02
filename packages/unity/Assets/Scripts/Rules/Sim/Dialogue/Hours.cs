using System.Collections.Generic;
using System.Linq;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// Lines that only fit the night, now that any call can happen at any hour: by day another line with a recording takes their place, or
    /// they are left out. What a drunk or a stoned driver gets wrong about the hour ("Well, it's dark.") stays: at noon it is funnier.
    public static class Hours
    {
        /// What the officer says instead by day.
        public static readonly Table<string> BY_DAY = new Table<string>
        {
            ["Evening. In a hurry tonight?"] = "What's the hurry?",
            ["Evening. Window, please"] = "Kill the engine and open the window",
            ["How's it going tonight?"] = "Hey there. How's it going?",
            ["You been drinking tonight?"] = "You been drinking?",
            ["How are we doing tonight?"] = "How you doing?",
            ["How's your night going?"] = "Hey there. How's it going?",
            ["I don't know. Late."] = "I don't know.",
            ["Where are you coming from tonight?"] = "Where are you coming from?",
            ["Have you had anything to drink tonight?"] = "Have you had anything to drink?",
            ["Sorry for the trouble tonight."] = "I'm sorry about the hassle.",
            ["Nice evening for it, huh?"] = "How you doing?",
            ["Good evening. How are you doing tonight?"] = "Hey there. How's it going?",
            ["Quiet night out here, isn't it?"] = "How you doing?",
        };

        /// What a driver says in a scene that makes as much sense without it.
        public static readonly List<string> LEFT_OUT = new List<string> { "Like tonight?", "Tonight? Nothing. It went okay.", "Hi, officer. Beautiful night." };

        static readonly Regex Night = Js.Re(@"\b(tonight|last night|good night|(long|slow|quiet|great|beautiful) night|shining that light)\b", "i");
        static readonly Regex Small = Js.Re(@"\b(two in the morning|all-night|the late one)\b", "i");

        /// Whether a line fits the hour. Dusk is late enough for "tonight", not for the small hours.
        public static bool Fits(string time, string line) =>
            (time ?? "night") == "night" || !Small.IsMatch(line) && (time != "day" || !Night.IsMatch(line));

        /// Those that fit; all of them when none does.
        public static List<string> Fitting(string time, List<string> lines)
        {
            if (lines == null || (time ?? "night") == "night") return lines;
            var fit = lines.FindAll(l => Fits(time, l));
            return fit.Count != 0 ? fit : lines;
        }

        public static string Line(World w, string text) =>
            w.time == "day" && w.incident.real == null && text != null ? BY_DAY[text] ?? text : text;

        /// The call as it goes at this hour. Everybody in co-op works it out alike.
        public static IIncident At(IIncident incident, string time)
        {
            if ((time ?? "night") == "night" || incident.real != null) return incident;
            var copy = (IIncident)incident.Copy();
            if (copy.story?.vars != null)
            {
                copy.story = (StoryDef)copy.story.Copy();
                var vars = new Table<List<string>>();
                foreach (var (k, v) in incident.story.vars.Entries()) vars[k] = Fitting(time, v);
                copy.story.vars = vars;
            }
            if (time == "day" && copy.scenes != null) copy.scenes = copy.scenes.ConvertAll(ByDay);
            return copy;
        }

        static SceneScript ByDay(SceneScript scene)
        {
            var copy = (SceneScript)scene.Copy();
            copy.nodes = scene.nodes?.ConvertAll(n =>
            {
                var node = (SceneNode)n.Copy();
                node.steps = n.steps?.FindAll(s => !(s.say is string t && LEFT_OUT.Contains(t))).ConvertAll(s =>
                {
                    if (!(s.say is string t) || BY_DAY[t] == null) return s;
                    var step = (ISceneStep)s.Copy();
                    step.say = BY_DAY[t];
                    return step;
                });
                if (n.fork?.choices == null) return node;
                node.fork = (SceneNodeFork)n.fork.Copy();
                node.fork.choices = n.fork.choices.ConvertAll(c =>
                {
                    if (c.say == null || BY_DAY[c.say] == null) return c;
                    var choice = (SceneChoice)c.Copy();
                    choice.label = choice.say = BY_DAY[c.say];
                    return choice;
                });
                return node;
            });
            return copy;
        }
    }
}
