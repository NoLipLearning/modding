// From packages/sim/src/fireCrewLines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Yell
    {
        public double man;
        public string when;
        public string text;
    }

    public sealed partial class FireRadio
    {
        public string bin;
        public string fire;
        public string lost;
    }

    public static class FireCrewLines
    {
        internal static List<Yell> Y(double man, string when, List<string> texts = null) =>
            texts.ConvertAll(text => new Yell { man = man, when = when, text = text });

        public static readonly List<Yell> FIRE_YELLS = new List<Yell> {
            Js.Spread(Y(
                0,
                "arrive",
                new List<string> { "Go, go, go, go!", "Everybody out! Everybody off the truck!" }
            )),
            Js.Spread(Y(
                0,
                "work",
                new List<string> { "The fire! Hit the fire!", "Left! Your left! No, your left!", "Why is he on the ground?", "Who is on that hose?", "More water! I want more water!" }
            )),
            Js.Spread(Y(0, "flare", new List<string> { "What was in the bucket? What was in the bucket?" })),
            Js.Spread(Y(
                0,
                "out",
                new List<string> { "It's out! It's out!", "Stop! Turn it off! It is out!", "Guys! There's no fire! There is no fire!" }
            )),
            Js.Spread(Y(
                0,
                "pack",
                new List<string> { "Back on the truck! Move!", "Great work. Nobody write anything down." }
            )),
            Js.Spread(Y(
                1,
                "work",
                new List<string> { "I got it! I got it! I don't got it!", "I can't see shit!", "Which one is the fire?" }
            )),
            Js.Spread(Y(1, "out", new List<string> { "I'm still seeing orange!" })),
            Js.Spread(Y(
                2,
                "work",
                new List<string> { "Hold it! Hold it down!", "It's pulling me! It's pulling me!", "Aim lower!" }
            )),
            Js.Spread(Y(
                3,
                "work",
                new List<string> { "Get out of the way! Get out of the way!", "Sorry! Sorry! Sorry!", "Is it working?" }
            )),
            Js.Spread(Y(3, "out", new List<string> { "I am not stopping!" })),
            Js.Spread(Y(
                4,
                "work",
                new List<string> { "I'm right behind you!", "Quit turning around!", "My boots are full!" }
            )),
            Js.Spread(Y(
                5,
                "work",
                new List<string> { "Turn it off! Turn it off!", "Somebody grab my legs!", "I can't let go!", "Oh God, oh God, oh God!" }
            )),
            Js.Spread(Y(5, "pack", new List<string> { "I think I'm gonna be sick." })),
            Js.Spread(Y(6, "arrive", new List<string> { "Where do we fill these?" })),
            Js.Spread(Y(6, "work", new List<string> { "Bucket! Coming through! Bucket!", "Behind you! Bucket!" })),
            Js.Spread(Y(6, "flare", new List<string> { "That was not water!", "Wrong bucket! Wrong bucket!" })),
            Js.Spread(Y(
                7,
                "work",
                new List<string> { "Hot! Hot! Hot! Hot!", "There's a hole in mine!", "Watch out! Watch out!" }
            )),
            Js.Spread(Y(7, "flare", new List<string> { "Dude!" })),
            Js.Spread(Y(
                8,
                "work",
                new List<string> { "Pull the pin! I pulled the pin!", "It's in my mouth!", "Is this one expired?" }
            )),
            Js.Spread(Y(9, "arrive", new List<string> { "Holy shit, it's a fire!" })),
            Js.Spread(Y(
                9,
                "work",
                new List<string> { "Fire! Fire! Fire!", "It's so hot! Why is it so hot?", "We're all gonna die!", "Somebody call the fire department!" }
            )),
            Js.Spread(Y(9, "left", new List<string> { "Wait! Wait for me!", "Hey! Hey! I live there!" })),
            Js.Spread(Y(
                10,
                "work",
                new List<string> { "I'm going in!", "Stand back! Stand back!", "Almost through!" }
            )),
            Js.Spread(Y(10, "out", new List<string> { "I'm not done!" })),
            Js.Spread(Y(11, "arrive", new List<string> { "Hold on! My boots!" })),
            Js.Spread(Y(
                11,
                "work",
                new List<string> { "What do I do? What do I do?", "I'm here! I'm here! What do we got?", "It's Kevin's hose! Kevin has the hose!" }
            )),
            Js.Spread(Y(
                0,
                "smoke",
                new List<string> { "Who has the air? Does anybody have air?", "I can't see any of you!" }
            )),
            Js.Spread(Y(1, "smoke", new List<string> { "It's in my lungs! It's in my lungs!" })),
            Js.Spread(Y(3, "smoke", new List<string> { "Oh, that is nasty!" })),
            Js.Spread(Y(4, "smoke", new List<string> { "My mask is in the truck!" })),
            Js.Spread(Y(6, "smoke", new List<string> { "I'm gonna throw up!" })),
            Js.Spread(Y(8, "smoke", new List<string> { "I swallowed it! I swallowed some!" })),
            Js.Spread(Y(9, "smoke", new List<string> { "Is this bad for you?", "I can't see! Am I dead?" })),
            Js.Spread(Y(10, "smoke", new List<string> { "I quit smoking for this?" })),
            Js.Spread(Y(11, "smoke", new List<string> { "Where did everybody go?" })),
            Js.Spread(Y(
                0,
                "spread",
                new List<string> { "Why is there more of it?", "That is a second fire! Who made a second fire?" }
            )),
            Js.Spread(Y(1, "spread", new List<string> { "It moved! It's over here now!" })),
            Js.Spread(Y(3, "spread", new List<string> { "That one was out! I put that one out!" })),
            Js.Spread(Y(6, "spread", new List<string> { "I've only got the one bucket!" })),
            Js.Spread(Y(8, "spread", new List<string> { "It's back! It came back!" })),
            Js.Spread(Y(9, "spread", new List<string> { "It's following me! It's following me!" })),
            Js.Spread(Y(11, "spread", new List<string> { "There's another one! Behind you!" })),
            Js.Spread(Y(
                0,
                "swap",
                new List<string> { "Switch! Everybody switch!", "Other side! Other side!", "Go around! Go around!" }
            )),
            Js.Spread(Y(1, "swap", new List<string> { "We just did this!" })),
            Js.Spread(Y(2, "swap", new List<string> { "Slow down! Slow down!" })),
            Js.Spread(Y(3, "swap", new List<string> { "Which way? Which way?" })),
            Js.Spread(Y(4, "swap", new List<string> { "Whoa! Whoa! I'm still holding it!" })),
            Js.Spread(Y(5, "swap", new List<string> { "I'm so dizzy!" })),
            Js.Spread(Y(8, "swap", new List<string> { "I'm stuck in the hose!" })),
            Js.Spread(Y(
                0,
                "truck",
                new List<string> { "The truck! It's going for the truck!", "Cut it off! Cut it off!" }
            )),
            Js.Spread(Y(1, "truck", new List<string> { "Not the truck! Not the truck!" })),
            Js.Spread(Y(3, "truck", new List<string> { "I can't hit it! It's too fast!" })),
            Js.Spread(Y(5, "truck", new List<string> { "Somebody move the truck!" })),
            Js.Spread(Y(6, "truck", new List<string> { "My lunch is in there!" })),
            Js.Spread(Y(8, "truck", new List<string> { "I'm coming! I'm coming!" })),
            Js.Spread(Y(10, "truck", new List<string> { "Stomp on it! Stomp on it!" })),
            Js.Spread(Y(0, "saved", new List<string> { "Okay! Okay! Truck's fine!" })),
            Js.Spread(Y(8, "saved", new List<string> { "Got it! I got it!" })),
            Js.Spread(Y(9, "saved", new List<string> { "Is it dead? Is it dead?" })),
            Js.Spread(Y(
                0,
                "lost",
                new List<string> { "The truck's on fire! The truck is on fire!", "Nope! Nope! Everybody in!" }
            )),
            Js.Spread(Y(1, "lost", new List<string> { "Get in! Just get in!" })),
            Js.Spread(Y(3, "lost", new List<string> { "Drive! Drive! Drive!" })),
            Js.Spread(Y(6, "lost", new List<string> { "Can we call somebody? Who do we call?" })),
            Js.Spread(Y(10, "lost", new List<string> { "Leave it! It's theirs now!" })),
            Js.Spread(Y(9, "alone", new List<string> { "I did it! I did it!", "Did anybody see that?" })),
            Js.Spread(Y(0, "lend", new List<string> { "Who gave the cop a hose?" })),
            Js.Spread(Y(1, "lend", new List<string> { "Take it! Take it, take it!" })),
            Js.Spread(Y(3, "lend", new List<string> { "Oh, thank God. Here." })),
            Js.Spread(Y(5, "lend", new List<string> { "Yes! Have it! It's yours!" })),
            Js.Spread(Y(0, "lean", new List<string> { "Get low! Get low!" })),
            Js.Spread(Y(1, "lean", new List<string> { "Lean into it! No, into it!" })),
            Js.Spread(Y(2, "lean", new List<string> { "Let up! Let up on it!" })),
            Js.Spread(Y(3, "lean", new List<string> { "You gotta lean!" })),
            Js.Spread(Y(4, "lean", new List<string> { "Whoa, whoa, whoa!" })),
            Js.Spread(Y(5, "lean", new List<string> { "Don't let go! I let go!" })),
            Js.Spread(Y(0, "flung", new List<string> { "Everybody does that once." })),
            Js.Spread(Y(1, "flung", new List<string> { "Did you lean?" })),
            Js.Spread(Y(3, "flung", new List<string> { "Dead? No? Okay." })),
            Js.Spread(Y(5, "flung", new List<string> { "See? See? It does that!" })),
            Js.Spread(Y(1, "back", new List<string> { "You have fun?" })),
            Js.Spread(Y(3, "back", new List<string> { "Yeah, no, okay. Fine." })),
            Js.Spread(Y(5, "back", new List<string> { "No, no, no, you keep it!" })),
            Js.Spread(Y(0, "mine", new List<string> { "Okay. Give me the hose.", "The hose, officer." })),
            Js.Spread(Y(
                0,
                "police",
                new List<string> { "The fire! Not my guys, the fire!", "He's one of ours! He's got a hat on!" }
            )),
            Js.Spread(Y(6, "police", new List<string> { "Officer! Officer, that's me!" })),
            Js.Spread(Y(8, "police", new List<string> { "Really? Really?" })),
            Js.Spread(Y(10, "police", new List<string> { "I'm calling the cops!" })),
            Js.Spread(Y(11, "police", new List<string> { "I just got here!" })),
            Js.Spread(Y(2, "hit", new List<string> { "Gah! My eyes!" })),
            Js.Spread(Y(4, "hit", new List<string> { "Who did that?" })),
            Js.Spread(Y(8, "hit", new List<string> { "I'm drowning!" })),
            Js.Spread(Y(11, "hit", new List<string> { "What was that? What was that?" })),
        };

        /// <summary>
        /// What anybody else says, standing in it. A cough comes first, so these are what you get out between
        /// two of them. Said by suspects and bystanders alike.
        /// </summary>
        public static readonly List<string> SMOKE_LINES = new List<string> {
            "It's going right in my mouth!",
            "It's in my eyes! It's in my eyes!",
            "Can we do this somewhere else?",
            "Oh my God, that smells.",
            "Where'd you go? I can't see you.",
            "What is that? Is that plastic?",
            "I have asthma!",
            "That's in my hair now. That's just in my hair.",
            "Can I at least stand upwind?",
            "I think I just ate some of that.",
            "Is anybody else tasting pennies?",
            "You guys are making it worse!",
        };

        /// <summary>Men and women on the crew, by number (everyone in the game has one, for their body and their voice).</summary>
        public static readonly List<string> FIRE_SEX = new List<string> {
            "m",
            "m",
            "f",
            "f",
            "m",
            "m",
            "m",
            "f",
            "m",
            "m",
            "f",
            "m",
        };

        /// <summary>What dispatch says when it sends them.</summary>
        public static readonly FireRadio FIRE_RADIO = new FireRadio {
            bin = "Engine 1, trash can fire. Send whoever is awake.",
            fire = "Engine 1, respond to a fire. Police are on scene, so expect it to be worse.",
            lost = "All units, that's Engine 1 going past you. Yes, it's on fire. They know.",
        };
    }
}
