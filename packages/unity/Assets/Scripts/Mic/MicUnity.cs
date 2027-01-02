using System;
using UnityEngine;

namespace PaidLeave
{
    /// The computer's microphone, for Listener.cs: the only file here that knows Unity. Only ever used from the game's own thread.
    /// On a Mac the game may only ask for it when Player Settings say what for (Microphone Usage Description).
    public sealed class MicUnity : IMic
    {
        AsyncOperation question;
        AudioClip loop;
        bool none, wanted;
        int at;
        float again;
        readonly float[] block = new float[256];

        public int Rate { get; private set; } = 48000;

        public string State
        {
            get
            {
                if (wanted && loop == null && !none && (question == null || question.isDone)) Begin();
                return loop != null ? "on" : none ? "none" : question is { isDone: false } ? "asking" : "denied";
            }
        }

        public void Open()
        {
            (wanted, none) = (true, false);
            var most = 0;
            if (Microphone.devices.Length > 0) Microphone.GetDeviceCaps(null, out _, out most);
            if (most > 0) Rate = Math.Min(48000, most);
            if (!Application.HasUserAuthorization(UserAuthorization.Microphone)) question = Application.RequestUserAuthorization(UserAuthorization.Microphone);
        }

        void Begin()
        {
            wanted = false;
            if (!Application.HasUserAuthorization(UserAuthorization.Microphone)) return;
            none = Microphone.devices.Length == 0;
            if (none) return;
            // Two seconds, over and over: nothing older than that is kept here.
            loop = Microphone.Start(null, true, 2, Rate);
            at = 0;
        }

        public int Read(float[] to)
        {
            if (loop == null) return 0;
            // The computer slept, or the microphone was pulled out: it has to be asked again.
            if (!Microphone.IsRecording(null))
            {
                if (Time.realtimeSinceStartup < again || Microphone.devices.Length == 0) return 0;
                again = Time.realtimeSinceStartup + 2;
                var old = loop;
                if (Microphone.Start(null, true, 2, Rate) is { } anew) (loop, at) = (anew, 0);
                if (loop != old) UnityEngine.Object.Destroy(old);
                return 0;
            }
            var n = 0;
            for (var ahead = (Microphone.GetPosition(null) - at + loop.samples) % loop.samples; ahead >= block.Length && n + block.Length <= to.Length; ahead -= block.Length)
            {
                loop.GetData(block, at);
                Array.Copy(block, 0, to, n, block.Length);
                n += block.Length;
                at = (at + block.Length) % loop.samples;
            }
            return n;
        }

        public void Close()
        {
            wanted = false;
            if (loop == null) return;
            Microphone.End(null);
            UnityEngine.Object.Destroy(loop);
            loop = null;
        }
    }
}
