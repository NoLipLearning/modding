// From packages/sim/src/driver/yelps.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class DriverYelps
    {
        /// <summary>
        /// Yelps and screams, by what just happened to the person. Mostly raw noise and plain panic, the
        /// way people sound on real footage; a funny one only now and then. Kept short: they cut across
        /// whatever was being said.
        /// </summary>
        /// <summary>A bullet that didn't kill, by where it landed.</summary>
        public static readonly Table<List<string>> SHOT_YELPS = new Table<List<string>> {
            ["leg"] = new List<string> {
                "Aah! My leg!",
                "Aah! My leg! My leg!",
                "Ow! You shot me! You shot me in the leg!",
                "Aah, God! Oh, God!",
                "What'd you do that for? What'd you do that for?",
                "My knee! Oh God, my knee!",
            },
            ["arm"] = new List<string> {
                "Aah! My arm!",
                "Ow! Jesus! Ow!",
                "Aah! You shot me!",
                "Ow! Ow! Okay! Okay!",
                "My hand! That's my hand!",
            },
            ["torso"] = new List<string> {
                "Aah! Aah, God!",
                "Oh God. Oh God. Oh God.",
                "Aah! I'm shot! I'm shot!",
                "Ow. Ow. Oh, that's bad.",
                "I'm bleeding. I'm bleeding, man, I'm bleeding.",
                "Wait. Wait, wait. Wait.",
            },
            ["head"] = new List<string> {
                "Aah! Aah!",
                "Aah! My ear!",
                "My face! My face!",
                "Ow! What the hell!",
                "I can't hear! I can't hear anything!",
            },
        };

        /// <summary>Punched by the officer.</summary>
        public static readonly List<string> HIT_LINES = new List<string> {
            "Ow! My face!",
            "Okay! Okay!",
            "You hit me! He hit me!",
            "Ow, my nose! Is it bleeding?",
            "What the hell, man!",
            "Ow! Stop! Stop!",
            "My tooth. I think that's my tooth.",
            "Okay, okay, okay!",
            "I wasn't even doing anything!",
            "Ow! Can you do that?",
            "Don't hit me! Don't hit me!",
        };

        /// <summary>The short grunt when a second punch lands before he can find words.</summary>
        public static readonly List<string> GRUNTS = new List<string> {
            "Ugh!",
            "Oof!",
            "Ow, my teeth!",
            "Agh!",
            "Gah!",
            "Ow! Ow!",
            "My ribs!",
            "Not the face! Not the face!",
        };

        /// <summary>Fifty thousand volts. In order, so no dice are spent. Every other one is just a scream.</summary>
        public static readonly List<string> TASE_SCREAMS = new List<string> {
            "Aah! Turn it off! Turn it off!",
            "Aah! Aah! Aah!",
            "Aah! My teeth! My teeth!",
            "Aah! Stop! Stop! Stop!",
            "Aah! Mom! Mom!",
            "Okay! Okay! Okay!",
            "Aah! I'm not moving! I'm not moving!",
            "Aah! I'm done! I'm done!",
            "Not the nipples! Not the nipples!",
            "Aah! Please! Please!",
            "Aah! Take it out! Take it out!",
            "Ow! Ow! Ow! Ow!",
            "Aah! I'll sign it! I'll sign it!",
            "Aah! Fuck! Not again! Not again!",
            "Aah! I peed! Oh my God, I peed!",
            "Aah! Why? Why?",
        };

        /// <summary>Pepper spray.</summary>
        public static readonly List<string> SPRAY_LINES = new List<string> {
            "Aah! My eyes! My eyes!",
            "Okay! Okay, stop! I give up!",
            "What is that? What is that? I can't see!",
            "Aah, it burns! It burns!",
            "I can't breathe! I can't breathe!",
            "Water! Get me some water!",
            "It's in my mouth! Aah, it's in my mouth!",
            "I was leaving! I was leaving!",
            "Okay. Okay. I'm done.",
        };

        /// <summary>Fighting to get back up.</summary>
        public static readonly List<string> STRUGGLE_LINES = new List<string> {
            "Get off me!",
            "I didn't do nothing!",
            "No! No! I'm not going!",
            "You can't do this!",
            "Get your hands off me!",
            "I'm getting up! I'm getting up!",
            "I'm not resisting! I'm not resisting!",
            "Let go! Let go of me!",
            "What did I do? What did I do?",
            "Somebody film this! Somebody film this!",
            "Get off! I got kids, man!",
        };

        /// <summary>An officer is on his back with the cuffs out.</summary>
        public static readonly List<string> PINNED_LINES = new List<string> {
            "You're hurting me!",
            "I can't breathe, man!",
            "Get off my back!",
            "Ow! My arm!",
            "Ow, my shoulder! My shoulder!",
            "Your knee! Get your knee off!",
            "I'm not resisting!",
            "Ow, ow, ow, ow!",
            "They're too tight! They're too tight!",
            "Okay! I'm not moving! I'm not moving!",
        };

        public static readonly List<string> GIVE_UP_LINES = new List<string> {
            "Okay! Okay! I'm done!",
            "Alright! Alright! I'm not fighting you!",
            "Okay, you got me. You got me.",
            "I'm done. I'm done. I'm tired, man.",
            "Okay, I quit! I quit!",
        };

        /// <summary>A gunman who took a round in a shootout.</summary>
        public static readonly List<string> SHOOTER_HIT = new List<string> {
            "I'm hit!",
            "Agh! He got me!",
            "Aah! I'm shot! I'm shot!",
            "He hit me! I'm bleeding!",
            "Agh! My side!",
        };

        /// <summary>A gunman who sees there are police on two sides of him.</summary>
        public static readonly List<string> SHOOTER_FLANKED = new List<string> {
            "They're on both sides!",
            "There's another one! Behind us!",
            "They got around us!",
        };

        /// <summary>Everything here that only happens when the player uses force, for the voice tool.</summary>
        public static readonly List<string> YELP_LINES = new List<string>(SHOT_YELPS.Values().Flat()) {
            Js.Spread(HIT_LINES),
            Js.Spread(GRUNTS),
            Js.Spread(TASE_SCREAMS),
            Js.Spread(SPRAY_LINES),
            Js.Spread(STRUGGLE_LINES),
            Js.Spread(PINNED_LINES),
            Js.Spread(GIVE_UP_LINES),
            Js.Spread(SHOOTER_HIT),
            Js.Spread(SHOOTER_FLANKED),
        };

        /// <summary>
        /// What this person yells in this call (`pain` in the incident), or the shared lines. Picking from
        /// either costs the same dice. `who` is a bystander's id; without it, the suspect whose turn it is.
        /// </summary>
        public static List<string> PainOf(World world, string kind, List<string> shared, string who = null)
        {
            var id = who ?? (Js.Truthy(world.si) ? $"extra{Js.Str(world.si)}" : "driver");
            var pain = world.incident.pain;
            var type = id == "driver" ? pain?[$"type:{world.driver.personality?.id}"] : null;
            return (type?[kind] ?? pain?[id]?[kind]) ?? shared;
        }

        static readonly System.Text.RegularExpressions.Regex KNELT = new System.Text.RegularExpressions.Regex(
            @"\bknee off|\boff my (neck|back)|\bkneel on|\bon my chest|can't breathe", System.Text.RegularExpressions.RegexOptions.IgnoreCase
        );
        static readonly System.Text.RegularExpressions.Regex LAIN = new System.Text.RegularExpressions.Regex(
            @"\bdown\b|\bground|\bfloor|\bunder me|\blay|\bget up|\blet me up|\byou're on\b|squish|squash|\bheavy|\bcurb|\bconcrete|\bgrass|\bshoe\b|\bglass",
            System.Text.RegularExpressions.RegexOptions.IgnoreCase
        );

        /// <summary>
        /// What somebody who is held can say: nothing about a knee on him while nobody kneels on him, and nothing about the ground while he stands.
        /// </summary>
        public static List<string> Fitting(List<string> lines, bool knelt, bool standing = false)
        {
            List<string> Left(List<string> from) => from.FindAll(l => (knelt || !KNELT.IsMatch(l)) && (!standing || !LAIN.IsMatch(l)));
            var left = Left(lines);
            return left.Count > 0 ? left : Left(STRUGGLE_LINES);
        }

        /// <summary>One from a list with no dice spent: the same tick gives the same yelp on every machine.</summary>
        public static string Yelp(World world, List<string> list, double salt = 0)
        {
            return list[(int)((world.tick * 7 + salt) % list.Count)];
        }
    }
}
