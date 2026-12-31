using System;
using PaidLeave.Core;
using PaidLeave.Front;

namespace PaidLeave.Online
{
    /// Friends' voices as the menus know them, on `Voice`, and the keys that go with them.
    public sealed class RoomVoice : IRoomVoice
    {
        readonly Voice voice;
        public RoomVoice(Voice voice) => this.voice = voice;

        /// For `Room.Signal`.
        public void Heard(string from, Json data) => voice.OnSignal(from, data);

        // A key goes to the game only while nobody writes; `Voice` asks that itself.
        public void KeyDown(string code, bool repeat = false) => voice.KeyDown(code, repeat);
        public void KeyUp(string code) => voice.KeyUp(code);
        /// The window went behind another one.
        public void Blur() => voice.Blur();

        public void Start() => voice.Start();
        public void Stop() => voice.Stop();
        public void Sync() => voice.Sync();
        public void Update() => voice.Update();

        public string MicState => voice.MicState.ToString().ToLowerInvariant();
        public bool SelfMuted => voice.SelfMuted;
        public bool Talking => voice.Talking;
        public string Trouble() => voice.Trouble();
        public void Mute(string id, bool on) => voice.Mute(id, on);
        public bool Muted(string id) => voice.Muted(id);
        public void SetVolume(string id, double v) => voice.SetVolume(id, v);
        public double Volume(string id) => voice.Volume(id);
    }
}
