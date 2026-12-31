// From packages/sim/src/cast.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CastType
    {
        public string id;
        /// <summary>What dispatch or the menu calls them.</summary>
        public string name;
        /// <summary>Clothes that sell the type at a glance (colours: [tops, bottoms]).</summary>
        public CastTypeWear wear;
        /// <summary>A type whose name says man or woman; the rest can be either (a horde rolls it, a suspect is a man).</summary>
        public string sex;
        /// <summary>Shouted when squaring up or winding a punch.</summary>
        public List<string> swing;
        /// <summary>Said when a punch lands on them.</summary>
        public List<string> hurt;
        /// <summary>Horde chatter.</summary>
        public List<string> taunt;
    }

    public sealed partial class CastTypeWear
    {
        public string outfit;
        public string hat;
        public string build;
        public bool? glasses;
        public List<double> tops;
        public List<double> bottoms;
    }

    public static class Cast
    {
        public static readonly List<CastType> CAST = new List<CastType> {
            new CastType {
                id = "sovereign",
                name = "Sovereign citizen",
                wear = new CastTypeWear {
                    outfit = "polo",
                    glasses = true,
                    tops = new List<double> { 0xe8e0b0, 0xffffff },
                    bottoms = new List<double> { 0xc8b48a },
                },
                swing = new List<string> { "I don't consent to this!", "I'm a private citizen! Back up!" },
                hurt = new List<string> {
                    "That's assault! I'm invoicing you for that!",
                    "Am I being detained? Am I being detained?",
                },
                taunt = new List<string> {
                    "You've got no authority here!",
                    "That flag's got a fringe on it! Look it up!",
                    "Say your name and your badge number! Say it!",
                },
            },
            new CastType {
                id = "hoa",
                name = "HOA president",
                wear = new CastTypeWear {
                    outfit = "cardigan",
                    glasses = true,
                    tops = new List<double> { 0x9a8a6a, 0x5a3a3a },
                    bottoms = new List<double> { 0x4a3d2c },
                },
                swing = new List<string> { "You're trespassing!", "I'll write you up! I'll write everybody up!" },
                hurt = new List<string> { "Ow! I'm on the board!", "My grass! Get off my grass!" },
                taunt = new List<string> {
                    "You can't park that there!",
                    "Did you get approval for this? You didn't!",
                    "I've sent you two letters!",
                },
            },
            new CastType {
                id = "crypto",
                name = "Crypto guy",
                wear = new CastTypeWear {
                    outfit = "hoodie",
                    hat = "beanie",
                    tops = new List<double> { 0x1c1c20, 0x2d3138 },
                    bottoms = new List<double> { 0x24262c },
                },
                swing = new List<string> { "I'm up forty percent, man! Back off!", "You're gonna feel so stupid!" },
                hurt = new List<string> { "Ow! My phone! It's all on my phone!", "Not the hands! I need my hands!" },
                taunt = new List<string> {
                    "It's coming back! It always comes back!",
                    "I tried to get you in early!",
                    "I don't even need this job!",
                },
            },
            new CastType {
                id = "pastor",
                name = "Youth pastor with a secret",
                wear = new CastTypeWear {
                    outfit = "polo",
                    tops = new List<double> { 0xa8d0e8, 0x9ad0a0 },
                    bottoms = new List<double> { 0x2b3552 },
                },
                swing = new List<string> { "God forgive me!", "I don't want to hit you! I'm gonna hit you!" },
                hurt = new List<string> { "Ow! Shoot! Darn it!", "Leave my phone alone! Give me my phone!" },
                taunt = new List<string> {
                    "There's nothing in the van!",
                    "We can pray on it! Let's just pray on it!",
                    "I was counseling her!",
                },
            },
            new CastType {
                id = "streamer",
                name = "Livestreamer",
                wear = new CastTypeWear {
                    outfit = "jogger",
                    hat = "cap",
                    tops = new List<double> { 0xd23a3a, 0x2f7ad0, 0xf0a020 },
                    bottoms = new List<double> { 0x24262c },
                },
                swing = new List<string> { "Chat, watch this! Watch this!", "Are you getting this? Get this!" },
                hurt = new List<string> {
                    "Ow! Did that get clipped? Somebody clip that!",
                    "He hit me! Chat, he hit me!",
                },
                taunt = new List<string> {
                    "We're live! You're live right now!",
                    "Say hi! Say hi to everybody!",
                    "Four hundred people are watching you!",
                },
            },
            new CastType {
                id = "gymbro",
                name = "Gym bro",
                sex = "m",
                wear = new CastTypeWear {
                    outfit = "tank",
                    build = "stocky",
                    tops = new List<double> { 0xd8d0b8, 0x30a060 },
                    bottoms = new List<double> { 0x5a5a60 },
                },
                swing = new List<string> { "Come on! Let's go! Let's go!", "I'll fold you up, bro!" },
                hurt = new List<string> {
                    "Ow! My shoulder! That's my bad shoulder!",
                    "Not the face, bro! Not the face!",
                },
                taunt = new List<string> {
                    "Bro, how much do you weigh?",
                    "I had like four scoops!",
                    "You're so small! Look at you!",
                },
            },
            new CastType {
                id = "wedding",
                name = "Drunk wedding guest",
                sex = "m",
                wear = new CastTypeWear {
                    outfit = "suit",
                    tops = new List<double> { 0x23262e, 0x2a3450 },
                    bottoms = new List<double> { 0x23262e, 0x2a3450 },
                },
                swing = new List<string> { "You weren't even invited!", "Hold my jacket! Somebody hold my jacket!" },
                hurt = new List<string> {
                    "Ow! This is a rental! This is a rental!",
                    "I gave the toast! I did the whole toast!",
                },
                taunt = new List<string> {
                    "Where's the DJ? Play it again!",
                    "I'm the best man! Ask anybody!",
                    "It's an open bar! It's still open!",
                },
            },
            new CastType {
                id = "grandma",
                name = "Grandmother with a shotgun",
                sex = "f",
                wear = new CastTypeWear {
                    outfit = "robe",
                    glasses = true,
                    build = "slim",
                    tops = new List<double> { 0xe8a0b8, 0x8a5a8a },
                    bottoms = new List<double> { 0x5a5a60 },
                },
                swing = new List<string> { "Get off my porch!", "I raised six boys! Come here!" },
                hurt = new List<string> { "Ow! My hip!", "Does your mother know you do this?" },
                taunt = new List<string> {
                    "You wipe your feet!",
                    "I told you kids last time!",
                    "I'll get the other gun!",
                },
            },
        };

        /// <summary>A hash roll in [0,1) that never touches the run's own dice.</summary>
        internal static double HashRoll(double seed, string who)
        {
            var h = Js.Ushr(Js.Xor32(seed, 2246822507d), 0);
            for (int i = 0; i < who.Length; i++) h = Js.Ushr(Js.Imul(Js.Xor32(h, who.CodeAt(i)), 2246822507d), 0);
            h = Js.Xor32(h, Js.Ushr(h, 13));
            h = Js.Ushr(Js.Imul(h, 3266489909d), 0);
            h = Js.Xor32(h, Js.Ushr(h, 16));
            return Js.Ushr(h, 0) / 4294967296d;
        }

        /// <summary>How often a call's suspect is one of the cast instead of an ordinary person.</summary>
        public const double CAST_CHANCE = 0.4;

        /// <summary>
        /// Who someone is cast as this run, or null for an ordinary person. Horde slots `h&lt;n&gt;` always get a
        /// type (in turn, so a wave is a mix); the main suspect sometimes does. Fresh each seed.
        /// </summary>
        public static CastType CastFor(double seed, string who)
        {
            var m = Js.Exec(Js.Re(@"^h(\d+)$", ""), who);
            if (m != null)
                return CAST[(int)((Js.Num(m.At(1)) + Math.Floor(HashRoll(seed, "horde") * CAST.Count)) % CAST.Count)];
            if (who != "driver") return null;
            if (HashRoll(seed, "cast?") >= CAST_CHANCE) return null;
            var t = CAST[(int)Math.Floor(HashRoll(seed, "cast") * CAST.Count)];
            // Every rolled suspect is a man with a man's own voice, so the grandmother only turns up in the horde.
            return t.sex == "f" ? null : t;
        }

        /// <summary>A rolled look dressed as a cast type: clothes change, skin and hair stay as rolled.</summary>
        public static ILook DressAs(ILook look, CastType t, double seed, string who)
        {
            var r = HashRoll(seed, $"wear:{who}");
            var w = t.wear;
            var @out = new Look(look) {
                outfit = w.outfit,
                top = w.tops[(int)Math.Floor(r * w.tops.Count)],
                bottom = w.bottoms[(int)Math.Floor(r * 7 % 1 * w.bottoms.Count)],
            };
            if (Js.Truthy(w.hat)) @out.hat = w.hat;
            else @out.hat = null;
            if (Js.Truthy(w.build)) @out.build = w.build;
            if (w.glasses == true) @out.glasses = true;
            if (Js.Truthy(t.sex)) @out.sex = t.sex;
            return @out;
        }

        /// <summary>Every new cast line, for the next voice run.</summary>
        public static readonly List<string> CAST_LINES = CAST.FlatMap(
            t => new List<string>(t.swing) { Js.Spread(t.hurt), Js.Spread(t.taunt) }
        );
    }
}
