using System;
using System.Collections.Generic;
using System.Linq;
using System.Text;
using System.Text.RegularExpressions;

namespace PaidLeave.Talk
{
    /// Something that turns speech into text by itself, as a browser's `SpeechRecognition` does. Unity has none;
    /// OfflineRecognition.cs is one, made of the microphone and the listener on this computer.
    public interface IRecognition
    {
        string Lang { set; }
        /// Goes on after a phrase, until it is stopped.
        bool Continuous { set; }
        /// Also tells what it thinks so far.
        bool InterimResults { set; }
        int MaxAlternatives { set; }
        /// All results so far, and the first one that is new.
        Action<int, IReadOnlyList<RecognitionResult>> OnResult { set; }
        Action OnEnd { set; }
        /// `not-allowed`, `no-speech` and so on.
        Action<string> OnError { set; }
        /// Throws when it can't.
        void Start();
        /// Stops listening, and still tells what was said until now.
        void Stop();
        /// Stops, and says nothing more about it.
        void Abort();
    }

    /// One phrase: the best guess at its words first.
    public sealed class RecognitionResult
    {
        public bool isFinal;
        public IReadOnlyList<string> transcripts;
    }

    public sealed class Heard
    {
        public string text, action;
        public double at;
    }

    /// Voice control (voiceCommands.ts): say an order out loud ("show me your hands", "get on the ground") and the officer
    /// gives it, exactly as if it were picked off the wheel. Off by default: it needs the microphone all the time.
    ///
    /// What a phrase means is a text: an order (`hands`), a line (`ask:name`) or `answer` for the radio.
    public sealed class VoiceCommands
    {
        // As JavaScript reads them: \b, \w and \s know plain letters only. Never IgnoreCase: that asks the computer's language.
        static Regex R(string s) => new Regex(s, RegexOptions.ECMAScript);

        /// Phrases for each action, most specific first: the first match wins ("run his license" before
        /// "license", "hands behind your back" before "hands", "get out of here" before "get out").
        static readonly (string action, Regex said)[] Phrases =
        {
            ("shotsFired", R(@"\bshots? fired\b")),
            ("runLicense", R(@"\brun (his |her |their |the |a |that )?licen[cs]e\b")),
            ("plate", R(@"\brun (the |that |this )?(plate|tag)s?\b")),
            ("ems", R(@"\b(e ?m ?s|ambulance|medics?|paramedics?)\b")),
            ("ammo", R(@"\b(low on|out of|need|more|get me|bring me|send)( me)?( some| more)* (ammo|ammunition|bullets|mags|magazines)\b")),
            ("repair", R(@"\b(fix|repair) (my |the |our |this )?(car|cruiser|vehicle|unit|tyres?|tires?)\b|\bfleet services?\b|\bneed (a )?(repairs?|mechanic|tow)\b")),
            ("k9", R(@"\b(k ?9|k nine|canine)\b|\b(send|get|call|bring)( me| in| for)? (the |a )?dog\b")),
            ("backup", R(@"\b(request(ing)?|need|send|call( for)?|get me) (some )?back ?up\b|\bbackup\b")),
            ("behind", R(@"\bhands behind (your |ur )?back\b")),
            ("wheel", R(@"\bhands on (the )?(steering )?wheel\b")),
            ("engine", R(@"\b(turn|shut|switch) (off )?(the )?(engine|car|vehicle)\b|\bengine off\b|\bkill the engine\b")),
            ("leave", R(@"\bleave the area\b|\bget out of here\b|\bgo home\b|\bmove along\b")),
            ("out", R(@"\b(step|get) out\b|\bexit the (car|vehicle)\b|\bout of the (car|vehicle)\b")),
            ("drop", R(@"\bdrop (it|the (gun|weapon|knife)|your (gun|weapon|knife))\b")),
            ("knees", R(@"\b(on|onto|down on) (your|ur) knees\b|\bkneel\b")),
            ("ground", R(@"\b(on|onto|down on) the (ground|floor)\b|\bget down\b|\b(lie|lay) down\b")),
            ("turn", R(@"\bturn around\b|\bface away\b")),
            ("walkback", R(@"\bwalk back(wards)?\b|\bback(wards)? towards? (me|my voice)\b")),
            ("getBack", R(@"\bget back\b|\bstay back\b|\bback up\b|\bback off\b")),
            ("comeHere", R(@"\bcome (here|to me|over here)\b")),
            ("hands", R(@"\b(show|let me see) (me )?(your |ur )?hands\b|\bhands up\b|\bput (your |ur )?hands up\b")),
            ("stop", R(@"\b(don'?t|do not) move\b|\bfreeze\b|\bstop right there\b|^stop$|\bstop\b")),
            ("cuff", R(@"\b(hand)?cuff(s|ing)?\b")),
            ("search", R(@"\bpat (you )?down\b|\bsearch (you|him|her)\b|\bfrisk\b")),
            ("arrest", R(@"\bunder arrest\b|\byou'?re arrested\b")),
            ("sobriety", R(@"\bsobriety\b|\bfield (sobriety )?test\b|\bbeen drinking\b")),
            ("ticket", R(@"\b(write|writing|give|giving) (you )?(a )?(ticket|citation)\b|\bticket\b|\bcitation\b")),
            ("warn", R(@"\bwarning\b|\blet(ting)? you (off|go)\b")),
            ("weapons", R(@"\b(any|got any|have any) (weapons|guns|knives)\b|\bare you armed\b|\banything (sharp|on you)\b")),
            ("whose", R(@"\bwhose (car|vehicle)\b|\bis this your (car|vehicle)\b")),
            ("license", R(@"\blicen[cs]e\b|\bregistration\b|\binsurance\b")),
            ("calm", R(@"\bcalm down\b|\brelax\b|\btake it easy\b|\bit'?s (ok|okay|alright|all right)\b")),
            ("explain", R(@"\bjust (want|need) to talk\b|\bmake sure (every ?one|everybody) is (ok|okay|alright)\b")),
            ("answer", R(@"^(copy|copy that|10-?4|ten-? ?four|en route|on my way|show me en route|responding)\b")),
            // Questions for the person (the call's story questions) and small talk. Last, so an order wins a tie.
            ("ask:license", R(@"\blicen[cs]e\b|\bregistration\b|\bpapers\b|\bid\b")),
            ("ask:name", R(@"\b(what'?s|what is|state|tell me|give me) (your|ur) (full |first |last )?name\b|\bwho are you\b|\byour name\b")),
            ("ask:car", R(@"\bwhose (car|vehicle|truck|ride)\b|\bis this your (car|vehicle|truck)\b|\bthis (car|truck) yours\b")),
            ("ask:from", R(@"\bwhere (are|were|have) you (coming|come|been|going) from\b|\bcoming from\b|\bwhere have you been\b|\bwhere (were|did) you (you )?(come|go) from\b")),
            ("ask:going", R(@"\bwhere (are you|you) (going|headed|heading|off to)\b|\bwhere to\b|\bwhat(?:'s| is) your destination\b|\bheaded (home|to)\b|\bwhere'?s this (trip|drive) going\b")),
            ("ask:drinking", R(@"\b(been|you) drinking\b|\banything to drink\b|\bhave you had a?n?y? ?(drinks?|beers?|alcohol)\b")),
            ("ask:stash", R(@"\banything (illegal|in the (car|vehicle|trunk)|on you|i should know)\b|\bgot anything (on you|in there)\b|\bdrugs\b")),
            ("ask:accuse", R(@"\b(are you|you'?re|you are) lying\b|\bstop lying\b|\bi think you'?re lying\b")),
            ("ask:chat:thanks", R(@"\bthank(s| you)\b|\bappreciate (it|that|your)\b|\bthat'?s (very )?kind\b|\bgood (job|man|boy)\b")),
            ("ask:chat:sorry", R(@"\b(i'?m|i am|so) sorry\b|\bmy (bad|apologies)\b|\bapologi[sz]e\b|\bforgive me\b")),
            ("ask:chat:insult", R(@"\b(idiot|moron|stupid|dumb( ?ass)?|jerk|loser|clown|scumbag|bozo|creep|pig|a-?hole|ass ?hole|dick( ?head)?|shut up|shut your (mouth|face)|piece of (shit|crap|garbage|trash)|fuck(ing)?( you| off)?|shit ?head|bitch)\b")),
            ("ask:chat:small", R(@"\bhow'?s (it going|your (night|day|evening|morning))\b|\bhow are (you|ya)\b|\bnice (car|ride|night|evening|weather|truck|jacket|dog)\b|\bcool (car|ride|truck)\b|\bgood (evening|morning|afternoon|night)\b|\b(hello|hi there|howdy|hey there)\b|\bnice to meet you\b")),
        };

        /// Lower case, no punctuation but apostrophes, single spaces.
        public static string Normalize(string text)
        {
            var s = new StringBuilder(text.Length);
            var gap = false;
            void Put(char c)
            {
                if (gap && s.Length > 0) s.Append(' ');
                gap = false;
                s.Append(c);
            }
            foreach (var said in text)
            {
                // Some listeners write the curly one.
                var c = said == '\u2019' ? '\'' : said;
                if (c >= 'a' && c <= 'z' || c >= '0' && c <= '9' || c == '\'' || c == '-') Put(c);
                else if (c >= 'A' && c <= 'Z') Put((char)(c | 32));
                // The two letters from elsewhere that JavaScript makes a plain small one of: the Kelvin sign and the Turkish I with its dot.
                else if (c == '\u212a') Put('k');
                else if (c == '\u0130') { Put('i'); gap = true; }
                else gap = true;
            }
            return s.ToString();
        }

        /// Every action a heard phrase could mean, most specific first ("license" is an order and a question).
        public static List<string> MatchVoiceAll(string text)
        {
            var t = Normalize(text);
            return t == "" ? new List<string>() : Phrases.Where(p => p.said.IsMatch(t)).Select(p => p.action).ToList();
        }

        /// The action a heard phrase asks for, or null when it isn't one the game knows.
        public static string MatchVoice(string text)
        {
            var t = Normalize(text);
            if (t == "") return null;
            foreach (var (action, said) in Phrases) if (said.IsMatch(t)) return action;
            return null;
        }

        readonly Action<Heard> onHeard;
        readonly Func<IRecognition> make;
        readonly ITimers timers;
        IRecognition rec;
        bool on;

        /// Listens while `Want(true)` is called, and hands each finished phrase to `onHeard` with what it means. Starts again
        /// when a listening session ends (a browser's does, after silence). `make`: null when nothing here can listen.
        public VoiceCommands(Action<Heard> onHeard, Func<IRecognition> make, ITimers timers) =>
            (this.onHeard, this.make, this.timers) = (onHeard, make, timers);

        void Begin()
        {
            if (make == null || Blocked || rec != null) return;
            var r = make();
            r.Lang = "en-US";
            r.Continuous = true;
            r.InterimResults = false;
            r.MaxAlternatives = 1;
            r.OnResult = (from, results) =>
            {
                for (var i = from; i < results.Count; i++)
                {
                    if (!results[i].isFinal) continue;
                    var text = results[i].transcripts.FirstOrDefault() ?? "";
                    var said = JsText.Trim(text);
                    if (said != "") onHeard(new Heard { text = said, action = MatchVoice(text), at = timers.Now });
                }
            };
            r.OnError = e =>
            {
                // The player said no to the microphone: stop asking until the game starts again.
                if (e == "not-allowed" || e == "service-not-allowed") Blocked = true;
            };
            r.OnEnd = () =>
            {
                if (rec == r) rec = null;
                if (on && !Blocked) timers.SetTimeout(Begin, 250);
            };
            rec = r;
            try { r.Start(); }
            catch { rec = null; }
        }

        /// Call every frame: listen while `yes`, stop otherwise. Cheap when nothing changes.
        public void Want(bool yes)
        {
            if (yes == on) return;
            on = yes;
            if (on) Begin();
            else
            {
                var r = rec;
                rec = null;
                r?.Stop();
            }
        }
        public bool Listening => on && rec != null;
        /// The microphone was refused.
        public bool Blocked { get; private set; }
    }
}
