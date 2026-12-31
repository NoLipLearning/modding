// From packages/sim/src/carRadio.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class RadioNow
    {
        public string kind;
        public string song;
        public double block;
        public double at;
        public double? ad;
    }

    public static class CarRadio
    {
        /// <summary>
        /// The patrol car's radio station (plan S6): KPLD, "the station that's legally required to be on".
        /// What it plays follows the shift clock and seed alone, so two officers in the same car (or two
        /// players in co-op) hear the same song or ad at the same moment. Switching it on drops you into
        /// whatever is playing; nothing is rolled.
        /// </summary>
        /// <summary>One block: this many seconds of a song, then an ad.</summary>
        public const double RADIO_BLOCK_S = 60;

        public const double RADIO_SONG_S = 44;

        /// <summary>The station's songs (files sfx/radio_&lt;name&gt;.m4a, made by tools/make-radio-music.py).</summary>
        public static readonly List<string> RADIO_SONGS = new List<string> { "lounge", "oldies" };

        /// <summary>The ads, read by the narrator's voice. Fictional businesses only.</summary>
        public static readonly List<List<string>> RADIO_ADS = new List<List<string>> {
            new List<string> {
                "Honest Dale's Used Cars. Every car has a story, and Dale will not be telling it.",
                "No credit? No problem. No brakes? We'll talk. Honest Dale's, on Route 9.",
            },
            new List<string> {
                "The Alibi Inn. Wherever you were tonight, you were here with us.",
                "Two-for-one wings until close, and our bartender saw nothing. The Alibi Inn.",
            },
            new List<string> {
                "Arrested? Accused? Merely nearby? Call Gary Pruitt, Attorney at Law.",
                "Gary Pruitt. He went to a law school. One eight hundred, not guilty.",
            },
            new List<string> {
                "A message from the Maple Ridge Homeowners Association. Your lawn is too long. We have measured it.",
                "The HOA. Watching, so you can relax. Please do not relax on the lawn.",
            },
            new List<string> {
                "This is KPLD, the station that is legally required to be on in this vehicle.",
                "Proud sponsor of the Paid Leave PD. Drive safe, or at least drive away.",
            },
        };

        /// <summary>Every ad line, for the voice listing.</summary>
        public static readonly List<string> RADIO_AD_LINES = RADIO_ADS.Flat();

        /// <summary>What the station is playing `t` seconds into the shift: a song (and how far in) or an ad.</summary>
        public static RadioNow RadioAt(double seed, double t)
        {
            var block = Math.Floor(Math.Max(0, t) / RADIO_BLOCK_S);
            var at = Math.Max(0, t) - block * RADIO_BLOCK_S;
            var mix = Math.Abs(Js.Or32(seed * 31 + block * 17, 0));
            if (at < RADIO_SONG_S)
                return new RadioNow {
                    kind = "song",
                    song = RADIO_SONGS[(int)(mix % RADIO_SONGS.Count)],
                    block = block,
                    at = at,
                };
            return new RadioNow { kind = "ad", ad = mix % RADIO_ADS.Count, block = block, at = at - RADIO_SONG_S };
        }
    }
}
