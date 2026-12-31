namespace PaidLeave.Front
{
    /// What the status line reads of the voice link (net/voice.ts).
    public interface IVoiceState
    {
        /// off, asking, on, denied or unsupported
        string MicState { get; }
        bool SelfMuted { get; }
        bool Talking { get; }
        /// What is wrong, in words, or "".
        string Trouble();
    }
    public static class CoopHudUi
    {
        /// The co-op status line: room, players, ping and the state of your microphone.
        public static string Text(ICoop coop, IVoiceState voice)
        {
            // M mutes and N is the radio (net/voice.ts).
            var mic = voice.MicState == "on" ? voice.SelfMuted ? "mic muted (M)" : "hold N for radio" : voice.MicState == "asking" ? "allow the microphone to talk" : "no microphone";
            var ping = Js.Str(Js.Round(coop.PingMs));
            var trouble = voice.Trouble();
            if (trouble != "" && !voice.Talking) return $"Room {coop.Code} · {ping} ms · {trouble}";
            return $"Room {coop.Code} · {string.Join(", ", coop.Names)} · {ping} ms · {(voice.Talking ? "ON THE RADIO" : mic)}";
        }
    }
}
