// From packages/sim/src/pursuitLines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Runner2
    {
        public string what;
        public double color;
    }

    public static class PursuitLines
    {
        /// <summary>Who is in a pursuit and what they say on the radio (see `pursuit.ts`).</summary>
        /// <summary>A whole number from a seed and a salt, the same every time (the pursuit's own dice).</summary>
        public static double Pick(double seed, double salt, double n)
        {
            var h = Js.Ushr(Js.Xor32(seed, Js.Imul(salt + 1, 2654435761d)), 0);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 16)), 2246822507d);
            h = Js.Imul(Js.Xor32(h, Js.Ushr(h, 13)), 3266489909d);
            return Js.Ushr(Js.Xor32(h, Js.Ushr(h, 16)), 0) % n;
        }

        /// <summary>What is being chased, and its paint.</summary>
        public static readonly List<Runner2> RUNNERS = new List<Runner2> {
            new Runner2 { what = "a stolen ice cream van", color = 0xf4e9d2 },
            new Runner2 { what = "a stolen hearse", color = 0x1c1c22 },
            new Runner2 { what = "a driving school car", color = 0xf2c230 },
            new Runner2 { what = "a stolen mobility shop van", color = 0x4fa3d8 },
            new Runner2 { what = "a pizza delivery car with no pizza in it", color = 0xd8402e },
            new Runner2 { what = "the mayor's car", color = 0x23324a },
        };

        /// <summary>What a pursuit with this seed is chasing.</summary>
        public static Runner2 RunnerFor(double seed) => RUNNERS[(int)Pick(seed, 1, RUNNERS.Count)];

        /// <summary>The units in the chase. Unit 14 always leads; one or two of the others tag along.</summary>
        public static readonly List<string> CHASE_CAST = new List<string> { "Unit 14", "Unit 7", "Unit 9", "Unit 22" };

        /// <summary>What each unit says at each point of the chase ({street}, {way}, {what} are filled in).</summary>
        public static readonly Table<Table<List<string>>> PURSUIT_LINES = new Table<Table<List<string>>> {
            ["coming"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "All units, we're still behind {what}. He's coming into town on {street}.",
                },
                ["Unit 7"] = new List<string> { "Seven, he's coming into town on {street}! He is flying! Oh my God!" },
                ["Unit 9"] = new List<string> {
                    "Unit 9, sorry, we're still on him. He's coming in on {street}. Sorry.",
                },
                ["Unit 22"] = new List<string> {
                    "Twenty-two, still with him. Coming in on {street}. Hang on, I got something in my mouth.",
                },
            },
            ["wait"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "He's all over the road. Somebody get in front of him or something." },
                ["Unit 7"] = new List<string> { "He just took out a trash can! He took out two trash cans!" },
                ["Unit 9"] = new List<string> { "He ran another red light. I stopped for it. I'm catching up." },
                ["Unit 22"] = new List<string> { "He's not stopping. No, I'm good, I'm behind him." },
            },
            ["enter"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "{way} on {street}, he's coming to you!" },
                ["Unit 7"] = new List<string> { "He's in town! {way} on {street}! Go, go!" },
                ["Unit 9"] = new List<string> { "We're {way} on {street} now. Is that right? Yeah." },
                ["Unit 22"] = new List<string> { "{way} on {street}." },
            },
            ["turn"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "He's turning! {way} on {street}!" },
                ["Unit 7"] = new List<string> { "He turned, he turned! {way} on {street}!" },
                ["Unit 9"] = new List<string> { "He turned. {way} on {street}. He didn't signal." },
                ["Unit 22"] = new List<string> { "{way} on {street} now. Shit, my drink." },
            },
            ["ten"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "Ten seconds. He's not slowing down." },
            },
            ["seven"] = new Table<List<string>> {
                ["Unit 7"] = new List<string> { "Seven, who's braking? Quit braking in front of me!" },
                ["Unit 9"] = new List<string> { "Unit 9, was that me? I think that was me braking." },
                ["Unit 22"] = new List<string> { "Who's braking? Quit braking." },
            },
            ["three"] = new Table<List<string>> { ["Unit 14"] = new List<string> { "Three!" } },
            ["spiked"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "He hit it! He hit it, he's on the rims!" },
                ["Unit 7"] = new List<string> { "His tires are gone! You got him! You got all of 'em!" },
            },
            ["missed"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "He's past you. He's, oh. Oh no." },
            },
            ["crashed"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He's hit {name}. He's inside {name}.",
                    "He stopped. He's in {name}. The car's in {name}.",
                    "Okay, he's hit {name}. Can we get fire over here?",
                },
            },
            ["hider1"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "Where'd he go? Did anybody see him turn?",
                    "I lost him. How'd I lose him? It's one road.",
                },
            },
            ["hider2"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He was parked! He was just parked there!",
                    "He's behind us. He's been behind us.",
                },
            },
            ["rammer1"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He's stopping. Okay. Good. He's giving up.",
                    "He stopped. Finally. I got this one.",
                },
            },
            ["rammer2"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He hit me! He backed up and hit me!",
                    "Ow. That was my knee. He got my knee.",
                },
            },
            ["polite1"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He's stopped at the intersection. He's got his blinker on.",
                    "Hang on. He's letting somebody go.",
                },
            },
            ["polite2"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He signaled left and went straight.",
                    "Okay, he's going again. Nice stop, though.",
                },
            },
            ["lawn1"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He's on the grass! He's on somebody's grass!",
                    "He's on the lawn. I'm going on the lawn.",
                },
            },
            ["lawn2"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "Somebody's gonna be pissed about that lawn.",
                    "That wasn't us. Put down that was him.",
                },
            },
            ["lot1"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He's cutting through! That's not a road!",
                    "He's pulled in. Is he parking? He's not parking.",
                },
            },
            ["lot2"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "He's back on the road. That didn't even save him any time.",
                    "There was a sign. He did not read the sign.",
                },
            },
            ["wrong1"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> {
                    "Wrong side! He's on the wrong side!",
                    "He's in the other lane. I'm not going in the other lane.",
                },
            },
            ["wrong2"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "Okay, he's back on our side.", "Did you see that? I closed my eyes." },
            },
            ["stopped"] = new Table<List<string>> {
                ["Unit 14"] = new List<string> { "He's stopped. We got him. Put down that Fourteen got him." },
                ["Unit 7"] = new List<string> { "He's stopped! Seven's got him! No, that was us, that was Seven!" },
                ["Unit 9"] = new List<string> { "He stopped. Was that us? I don't think that was us." },
                ["Unit 22"] = new List<string> { "He's stopped. Give me a second, I'm coming." },
            },
        };
    }
}
