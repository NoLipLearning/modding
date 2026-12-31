// From packages/sim/src/civilians/lines.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CivLines
    {
        public Table<List<string>> idle;
        public Table<List<string>> scared;
        public List<string> comply;
        public List<string> come;
        public List<string> stall;
        public List<string> refuseLeave;
        public List<string> confused;
        public List<string> hurt;
    }

    public static class CiviliansLines
    {
        /// <summary>What civilians say. Kept short: they're shouted over a bodycam.</summary>
        public static readonly CivLines CIV_LINES = new CivLines {
            idle = new Table<List<string>> {
                ["calm"] = new List<string> {
                    "They're in there.",
                    "Can you just go help them, please?",
                    "I'm the one who called.",
                },
                ["panic"] = new List<string> {
                    "Oh God, oh God.",
                    "Is somebody gonna get hurt?",
                    "I can't be here. I can't be here.",
                },
                ["freeze"] = new List<string> { "I didn't do anything.", "Okay. Okay." },
                ["film"] = new List<string> {
                    "I'm recording this.",
                    "I'm allowed to film. I looked it up.",
                    "You guys seeing this?",
                },
                ["refuse"] = new List<string> {
                    "I'm not going anywhere.",
                    "I live here too, you know.",
                    "You can't make me leave.",
                },
            },
            scared = new Table<List<string>> {
                ["calm"] = new List<string> {
                    "Oh my God!",
                    "Get down!",
                    "Whoa, whoa, he's got a gun out!",
                    "Everybody get down!",
                    "Oh, come on. Come on.",
                },
                ["panic"] = new List<string> {
                    "No, no, no, no!",
                    "Help! Somebody help!",
                    "Aah! Aah!",
                    "Oh God, oh God, oh God!",
                    "I gotta go! I gotta go!",
                },
                ["freeze"] = new List<string> {
                    "Don't shoot! Don't shoot!",
                    "Please! Please!",
                    "I'm not moving! I'm not moving!",
                    "I'm not with them! I'm not with them!",
                    "I think I peed.",
                },
                ["film"] = new List<string> {
                    "Did you see that? Did you see that?",
                    "I got it. I got it, I got the whole thing.",
                    "Yo! Yo! Did you get that?",
                    "Oh my God, oh my God, keep filming.",
                    "It wasn't recording! It wasn't recording!",
                },
                ["refuse"] = new List<string> {
                    "Are you crazy?",
                    "What are you doing? What are you doing?",
                    "There's kids on this street!",
                    "What is wrong with you people?",
                    "I'm calling the cops! Oh, my God, you are the cops.",
                },
            },
            comply = new List<string> { "Okay, okay.", "Alright.", "I'm going, I'm going." },
            come = new List<string> { "Okay, I'm coming.", "I'm coming. Don't shoot." },
            stall = new List<string> { "Hold on, hold on!", "Why? What did I do?", "No, I wanna see what happens." },
            refuseLeave = new List<string> { "I live here! I'm not leaving!", "I'm staying right here." },
            confused = new List<string> { "Me? What'd I do?", "I'm not the guy! It's not me!" },
            hurt = new List<string> {
                "Aah! I'm shot!",
                "I'm hit! I'm hit!",
                "Aah! I was just standing here!",
                "Ow! Oh my God! Oh my God!",
                "Help! Help me! Somebody!",
                "Why me? I didn't do anything!",
                "Is that blood? Oh God, that's my blood.",
                "Somebody call somebody! Please!",
            },
        };
    }
}
