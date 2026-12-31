using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave.Front;
using PaidLeave.Replay;
using Json = PaidLeave.Front.Json;

namespace PaidLeave.Online
{
    public enum MicState { Off, Asking, On, Denied, Unsupported }

    /// `Cutoff` is the low-pass filter on the in-the-air voice (the radio is never muffled).
    public struct Mix { public double Prox, Radio, Cutoff; }

    /// How loud a teammate is, without the links and the sound itself.
    public static class VoiceMix
    {
        /// Full volume within this many metres of a teammate; silent past `Far` (unless they key the radio).
        public const double Near = 2.5, Far = 22;

        /// Proximity voice: full up close, fading with distance, gone across the scene.
        public static double ProximityGain(double dist)
        {
            if (dist <= Near) return 1;
            if (dist >= Far) return 0;
            var k = (dist - Near) / (Far - Near);
            return (1 - k) * (1 - k);
        }

        /// Which side of a pair of players rings (the other answers), so they never both do.
        public static bool CallsFirst(string myId, string theirId)
        {
            double N(string id)
            {
                var n = Js.Num(new string(id.Where(c => c >= '0' && c <= '9').ToArray()));
                return double.IsNaN(n) ? 0 : n;
            }
            double a = N(myId), b = N(theirId);
            return a < b || a == b && string.CompareOrdinal(myId, theirId) < 0;
        }

        /// Through a wall or a closed door a voice drops to this share of its volume...
        public const double MuffledGain = 0.45;
        /// ...and loses everything above this pitch (Hz): you hear that someone talks, not every word.
        public const double MuffledCutoff = 650;
        /// The low-pass filter's setting in the open: wide enough to change nothing.
        public const double OpenCutoff = 20000;

        /// One teammate's mix: their voice in the air by distance, quieter and muffled with a wall in the way, and on the radio
        /// while they hold the key. A muted player, or one who is down, is silent on both. `volume`: yours for them.
        public static Mix TeammateMix(double dist, bool radio, bool muted, bool alive, bool walled = false, double volume = 1)
        {
            var cutoff = walled ? MuffledCutoff : OpenCutoff;
            if (muted || !alive) return new Mix { Cutoff = cutoff };
            var v = ClampVolume(volume);
            return new Mix { Prox = ProximityGain(dist) * (walled ? MuffledGain : 1) * v, Radio = radio ? v : 0, Cutoff = cutoff };
        }

        /// True when a wall, a closed door or a car stands between two officers' heads.
        public static bool WalledOff(IRules rules, IWorld world, IOfficer a, IOfficer b)
        {
            V3 At(IOfficer h) => new V3(h.Pos.x, h.Crouch ? 1.0 : 1.6, h.Pos.z);
            return !rules.LineOfSight(world, At(a), At(b));
        }

        /// A free public STUN server: enough for most home networks.
        public const string Stun = "stun:stun.l.google.com:19302";

        /// The address book for finding a path between two players. STUN only, unless a relay (TURN) address is given: strict
        /// networks (some offices, some mobile carriers) need one, and it costs money, so it stays off until Eric picks one (plan O7).
        public static Json IceConfig(string url = null, string user = null, string pass = null)
        {
            var servers = Json.List(new[] { Json.Object(("urls", Stun)) });
            url = Text.Trim(url ?? "");
            if (url != "")
                servers.Add(Json.Object(
                    ("urls", Json.List(url.Split(',').Select(Text.Trim).Where(u => u != "").Select(u => (Json)u))),
                    ("username", string.IsNullOrEmpty(user) ? null : (Json)user),
                    ("credential", string.IsNullOrEmpty(pass) ? null : (Json)pass)));
            return Json.Object(("iceServers", servers));
        }

        /// A teammate's volume as you set it: 0 (silent) to 2 (twice as loud).
        public static double ClampVolume(double v) => double.IsNaN(v) || double.IsInfinity(v) ? 1 : Math.Min(2, Math.Max(0, v));

        /// How loud the mic is from an analyser's bytes (128 = silence): 0 to 1.
        public static double MicLevel(IReadOnlyList<byte> bytes)
        {
            if (bytes.Count == 0) return 0;
            double sum = 0;
            foreach (var b in bytes)
            {
                var v = (b - 128) / 128.0;
                sum += v * v;
            }
            // Speech sits around 0.05 to 0.2: stretch it so talking fills most of the bar.
            return Math.Min(1, Math.Sqrt(sum / bytes.Count) * 4);
        }

        /// Above this level the mic test says it hears you.
        public const double HeardLevel = 0.12;

        /// What is wrong with voice, in words, or "" when nothing is. `peers`: each teammate's name and the state of the link.
        /// `installed`: the words the game in Unity uses (build/said.mjs); false gives those of the browser game.
        public static string VoiceTrouble(MicState mic, IEnumerable<(string name, string state)> peers, bool installed = true)
        {
            if (mic == MicState.Denied)
                return installed ? "Mic blocked: allow it in the settings of this computer, then start the game again" : "Mic blocked: allow it in the address bar, then rejoin";
            if (mic == MicState.Unsupported)
                return (installed ? "No microphone" : "This browser can’t use a microphone") + ": you can hear your team, they can’t hear you";
            var failed = peers.Where(p => p.state == "failed").Select(p => p.name).ToList();
            return failed.Count > 0 ? $"No voice link to {string.Join(", ", failed)}: a network is blocking it. Try another network or a voice app" : "";
        }
    }
}
