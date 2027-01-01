// From packages/shared/src/voiceCast.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// Per-person voices (Eric, Dec 21: "each person should have their own unique voice"). `slots` binds a speaker
    /// slot to an actor, `seconds` lists each take the actor has (actor/role/key), `sexes` says whether an actor is
    /// a man's or a woman's voice so a body of the other sex hears it pitched. Made by tools/voice-studio.
    /// </summary>
    public sealed partial class VoiceCast
    {
        public Table<string> slots;
        public Table<double?> seconds;
        public Table<string> sexes;
    }

    public static class SharedVoiceCast
    {
        internal static readonly VoiceCast JsonCast = Content.Load<VoiceCast>("voices/cast.json");

        public static readonly VoiceCast voiceCast = JsonCast;

        /// <summary>
        /// `si`: 0 is the main suspect, 1 the first of the others ("extra1", as the calls and the cast sheet name
        /// him). Stable within a call, even if the bystanders speak in a different order on replay.
        /// </summary>
        public static string SuspectSlot(string incident, double si = 0, string personality = null) =>
            incident
            + "/"
            + (Js.Truthy(si) ? "extra" + Js.Str(si) : "driver")
            + (!Js.Truthy(si) && Js.Truthy(personality) ? "#" + personality : "");

        /// <summary>The body a slot names, without the rolled personality ("traffic-stop/driver#stoner" -&gt; "traffic-stop/driver").</summary>
        public static string BodySlot(string slot) => slot.SplitBy("#")[0];

        /// <summary>`personality`: the main suspect's rolled type, so each kind of traffic-stop driver can have his own voice.</summary>
        public static string SpeakerSlot(string incident, SimEvent e, string personality = null)
        {
            if (e.type == "radio")
                return Js.Truthy(e.from)
                    ? ((string)e.from).ToLowerInvariant().Replace1(Js.Re(@"\s+", "g"), "")
                    : "dispatch";
            if (e.type == "react" && !Js.Same(e.who, "officer")) return SuspectSlot(incident, e.si ?? 0, personality);
            if (e.type != "speak") return null;
            if (Js.Same(e.who, "driver")) return SuspectSlot(incident, e.si ?? 0, personality);
            if (Js.Same(e.who, "civilian")) return Js.Truthy(e.civ) ? incident + "/" + e.civ : null;
            if (Js.Same(e.who, "medic") || Js.Same(e.who, "dispatch")) return (string)e.who;
            return null;
        }

        public static string ActorFor(string slot = null, VoiceCast cast = null)
        {
            cast ??= voiceCast;
            if (!Js.Truthy(slot)) return null;
            if (cast.slots.Has(slot)) return cast.slots[slot];
            var body = BodySlot(slot);
            if (cast.slots.Has(body)) return cast.slots[body];
            // The shared walk-ons (walk-ons.json) can turn up on any call, so each has one voice under "walkon/<id>".
            var walkOn = "walkon/" + body.SplitBy("/").At(1);
            return cast.slots.Has(walkOn) ? cast.slots[walkOn] : null;
        }

        /// <summary>The take key a bound actor would use for this line, whether or not it is recorded yet.</summary>
        public static string ActorKey(string slot, string role, string key, VoiceCast cast = null)
        {
            cast ??= voiceCast;
            // The narrator is nobody on the scene, so he comes without a slot.
            var actor = ActorFor(slot ?? (role == "narrator" ? role : null), cast);
            return Js.Truthy(actor) && role != "officer" ? actor + "/" + role + "/" + key : null;
        }

        /// <summary>
        /// The actor's own recording of this line, if there is one. A line the actor has no take of yet plays in the
        /// role's shared voice instead of going silent (Eric, Dec 21: rare lines are made later, most-heard first).
        /// </summary>
        public static string ActorTake(string slot, string role, string key, VoiceCast cast = null)
        {
            cast ??= voiceCast;
            var take = ActorKey(slot, role, key, cast);
            return Js.Truthy(take) && Js.Truthy(cast.seconds[take]) ? take : null;
        }
    }
}
