using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Front
{
    /// Act out a scene with a friend (Eric, Dec 25): the lobby's picks, the clock over the picture while you act, and the card that
    /// sends the film to the developers afterwards. The rules are in sim/actScene.ts; what is read of them comes in as `actFacts`
    /// (bridge/front/actScene.ts) gives it, null when nobody acts.
    public static class ActSceneUi
    {
        /// Where a scene can be: sim/actScene.ts `ACT_SPOTS`.
        public static readonly IReadOnlyList<(string id, string name)> Spots = new[]
        {
            ("house", "At a front door"), ("donuts", "In the donut shop"), ("motel", "At a motel room"),
            ("bank", "In the bank"), ("station", "At the station"), ("street", "On the sidewalk"),
        };
        public sealed class Role
        {
            /// `Is`: "You are the officer. Sam is ___."
            public string Id, Name, Is, Outfit;
            public int Skin, Top;
        }
        /// Who the others can be: sim/actScene.ts `ACT_ROLES`, with what their sleeves need of the look.
        public static readonly IReadOnlyList<Role> Roles = new[]
        {
            new Role { Id = "drunk", Name = "A drunk", Is = "a drunk", Skin = 0xd1a07e, Top = 0xb9b4a4, Outfit = "tank" },
            new Role { Id = "neighbor", Name = "An angry neighbor", Is = "an angry neighbor", Skin = 0xe0b896, Top = 0x7a3f56, Outfit = "robe" },
            new Role { Id = "clerk", Name = "The person at work", Is = "the person who works here", Skin = 0x8a5a3c, Top = 0x2f7a5d, Outfit = "apron" },
            new Role { Id = "lawyer", Name = "Somebody who knows their rights", Is = "somebody who knows their rights", Skin = 0xe0b896, Top = 0x2f4a7a, Outfit = "polo" },
            new Role { Id = "liar", Name = "A bad liar", Is = "a very bad liar", Skin = 0x6e4630, Top = 0x5a5f66, Outfit = "hoodie" },
        };
        /// The first-person sleeve of whoever plays somebody else: a long sleeve in its colour, else a bare arm.
        public static int Sleeve(Role r) => r.Outfit == "judge" ? 0x222224 : r.Outfit == "robe" || r.Outfit == "hoodie" ? r.Top : r.Skin;

        static string SpotName(string id) => Spots.FirstOrDefault(s => s.id == id).name ?? Spots[0].name;
        /// Who the player in seat `i` is: the first is the officer (null), the next has the role picked, then on down the list.
        public static Role RoleOf(Json act, int i)
        {
            if (act == null || i < 1) return null;
            var at = 0;
            for (var k = 0; k < Roles.Count; k++) if (Roles[k].Id == act["role"]?.Text) at = k;
            return Roles[(at + i - 1) % Roles.Count];
        }
        /// Everyone who is here said yes: it is being filmed right now.
        public static bool Rolling(Json act)
        {
            var (yes, of) = Waiting(act);
            return act != null && !act["ended"].Yes() && of > 0 && yes == of;
        }
        public static (int yes, int of) Waiting(Json act)
        {
            if (act == null) return (0, 0);
            var here = Enumerable.Range(0, act["officers"].Items.Count).Where(i => act["officers"].Items[i]["here"].Yes()).ToList();
            return (here.Count(i => SaidYes(act, i)), here.Count);
        }
        static bool SaidYes(Json act, int i) => act["yes"].Items.Any(y => y.Number == i);

        /// Fills the two lists in the lobby and hands over what is picked: the spot, and the role.
        public static void BindPicks(Action<string, string> start)
        {
            var (spot, role) = (Doc.ById("actSpot"), Doc.ById("actRole"));
            spot.Append(Spots.Select(s => (Node)Doc.Option(s.name, s.id)).ToArray());
            role.Append(Roles.Select(r => (Node)Doc.Option(r.Name, r.Id)).ToArray());
            Doc.ById("coopAct").On("click", () => start(spot.Value, role.Value));
        }

        /// Who is who, for the player in seat `me`.
        public static string CastLine(Json act, int me)
        {
            var others = act["officers"].Items.Select((o, i) => (o, i)).Where(p => p.i != me).Select(p => $"{p.o["name"].Text} is {RoleOf(act, p.i)?.Is ?? "the officer"}").ToList();
            return $"You are {RoleOf(act, me)?.Is ?? "the officer"}. {string.Join(". ", others)}{(others.Count > 0 ? "." : "")}";
        }
        /// The lines over the picture: the ask before it starts, then the clock. Null: not acting.
        public static (string head, string text, bool rolling)? Lines(Json act, int me, string key, bool micOff)
        {
            if (act == null) return null;
            var text = $"{SpotName(act["spot"]?.Text)}. {CastLine(act, me)}";
            if (Rolling(act)) return ("FILMING " + Doc.Mmss(Math.Ceiling(act["left"].Number)), text, true);
            var (yes, of) = Waiting(act);
            if (SaidYes(act, me)) return ("Waiting for the others", $"{yes} of {of} said yes. {text}", false);
            return ($"Press {key} to start the scene",
                $"{text} The picture and everybody's voice are recorded for three minutes. The host can send the film to the people who make the game. Not OK with that? Press Esc and leave.{(micOff ? " Your microphone is off, so nobody will hear you." : "")}",
                false);
        }

        /// One piece of a scene's film. `What` is the caller's own.
        public sealed class Clip
        {
            public double Seconds;
            public object What;
        }
        /// A scene's film, and what has already arrived of it: trying again sends only the rest.
        public sealed class Film
        {
            /// Hands over the pieces when they are ready.
            public Action<Action<IReadOnlyList<Clip>>> Clips;
            public string Spot, Role;
            public readonly Dictionary<Clip, string> Sent = new Dictionary<Clip, string>();
        }
        /// Sends the film, then the words that belong to it. `film` sends one piece and says its number (null: it did not arrive);
        /// `words` gets what to say of the film, and answers why it did not work (null: it did).
        public static void Send(Film a, Action<Clip, Action<string>> film, Action<string, Action<string>> words, Action<(bool ok, string message)?> then)
        {
            void With(IReadOnlyList<Clip> clips)
            {
                if (clips == null || clips.Count == 0)
                {
                    then((false, "There is no film: this browser could not record it."));
                    return;
                }
                void Next(int i)
                {
                    if (i < clips.Count)
                    {
                        if (a.Sent.ContainsKey(clips[i])) Next(i + 1);
                        else film(clips[i], id =>
                        {
                            // Without the film there is nothing to make a call from.
                            if (string.IsNullOrEmpty(id))
                            {
                                then((false, "The film could not be sent. Try again, or save it to your Downloads instead."));
                                return;
                            }
                            a.Sent[clips[i]] = id;
                            Next(i + 1);
                        });
                        return;
                    }
                    words($"{Js.Str(Js.Round(clips.Sum(c => c.Seconds)))} s, Sentry feedback {string.Join(", ", clips.Select(c => a.Sent[c]))}", why => then(why == null
                        ? (true, "Sent. Thank you both.")
                        : (false, $"The film arrived, your words did not. {(why.EndsWith(".", StringComparison.Ordinal) ? why : why + ".")} Press Send it again.")));
                }
                Next(0);
            }
            if (a == null) With(null);
            else a.Clips(With);
        }
    }

    /// The line over the picture while you act.
    public sealed class ActHudUi
    {
        readonly El box = Doc.El("div", "actHud"), head = Doc.El("b"), text = Doc.El("span");
        public ActHudUi()
        {
            box.SetAttribute("role", "status");
            box.Hidden = true;
            box.Append(head, text);
            Doc.Body.Append(box);
        }
        public void Update(Json act, int me, string key, bool micOff)
        {
            var l = ActSceneUi.Lines(act, me, key, micOff);
            if (box.Hidden != (l == null)) box.Hidden = l == null;
            if (!(l is { } is_)) return;
            if (head.TextContent != is_.head) head.TextContent = is_.head;
            if (text.TextContent != is_.text) text.TextContent = is_.text;
            box.ClassList.Toggle("on", is_.rolling);
        }
    }

    /// After the scene. The host decides what happens with the film; everybody else reads that.
    public sealed class ActCardUi
    {
        readonly El card;
        readonly Action<string, Action<(bool ok, string message)?>> send;
        readonly Action<Action<string>> save;
        readonly Action leave;
        /// `send` gets the comment and says how it went (null: it broke). `save` keeps the film on this computer and says how that went.
        public ActCardUi(El card, Action<string, Action<(bool ok, string message)?>> send, Action<Action<string>> save, Action leave)
        {
            (this.card, this.send, this.save, this.leave) = (card, send, save, leave);
            RateCallsUi.KeepKeys(card, "button:not(:disabled), textarea");
        }
        public void Hide()
        {
            card.Hidden = true;
            card.ReplaceChildren();
        }
        void Leave()
        {
            Hide();
            leave();
        }
        void Show(string title, params Node[] more)
        {
            var box = Doc.El("div", "rateCard");
            box.SetAttribute("role", "dialog");
            box.SetAttribute("aria-modal", "true");
            box.SetAttribute("aria-label", title);
            box.Append(Doc.El("div", "eyebrow", "Act out a scene"), Doc.El("h2", "screenTitle", title));
            box.Append(more);
            card.ReplaceChildren(box);
            card.Hidden = false;
        }
        El Back() => RateCallsUi.Button("btn", "Back to the lobby", Leave);
        public void Done()
        {
            var back = Back();
            Show("That's a wrap", Doc.El("p", "note", "The host has the film and can send it to the people who make the game."), back);
            back.Focus();
        }
        public void Ask(double seconds)
        {
            var text = RateCallsUi.Comment("What was it about? Which part was the best?", "What was it about?");
            var status = Doc.El("p", "note", Doc.Mmss(seconds) + " filmed, with your voices. It goes only to the people who make the game.");
            status.SetAttribute("role", "status");
            var row = Doc.El("div", "rateGo");
            void Busy(bool on) { foreach (var b in row.QuerySelectorAll("button")) b.Disabled = on; }
            row.Append(
                RateCallsUi.Button("btn", "Send it", () =>
                {
                    Busy(true);
                    status.TextContent = "Sending the film…";
                    send(text.Value.Trim(), answer =>
                    {
                        var (ok, message) = answer ?? (false, "That did not work. Try again.");
                        if (card.Hidden || !card.Contains(row)) return;
                        status.TextContent = message;
                        if (ok) row.ReplaceChildren(Back());
                        else Busy(false);
                    });
                }),
                RateCallsUi.Button("btn2", "Save it to my Downloads", () => save(m => status.TextContent = m)),
                RateCallsUi.Button("btn2", "Throw it away", Leave));
            Show("That's a wrap", text, row, status);
            text.Focus();
        }
    }
}
