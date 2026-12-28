using System;
using System.IO;
using Microsoft.ClearScript;
using Microsoft.ClearScript.V8;
using UnityEngine;

namespace PaidLeave
{
    /// Lets Unity's speakers play what the game's own sound code asks for: the only file of the sound that knows Unity.
    /// Put it on after `play.js` has been loaded and before the first call opens. It takes Unity's own way of placing
    /// sounds out of it: directions and distance are all worked out in Place.cs.
    public sealed class SoundUnity : MonoBehaviour
    {
        SoundCard card;
        public SoundCard Card => card;
        public Mixer Mixer => card.Mixer;
        double picture;

        public static SoundUnity On(GameObject with, V8ScriptEngine js, bool patient = false)
        {
            AudioSettings.GetDSPBufferSize(out var size, out var count);
            var rate = AudioSettings.outputSampleRate;
            var card = new SoundCard(Path.Combine(Rules.Files, "sound"), rate, Resources.Load<TextAsset>("hrtf")?.bytes, (double)size * count / rate)
            {
                Patient = patient,
                Ahead = Math.Max(0.02, (double)size / rate + 0.012),
            };
            card.Mixer.Log = s => Debug.LogWarning(s);
            js.Execute("globalThis.hosts ??= {}");
            ((ScriptObject)js.Global.GetProperty("hosts")).SetProperty("sound", card);
            // OnAudioFilterRead is only called beside something that plays, or on the listener.
            // Beside both, Unity doesn't know which of the two it is for, so it gets a thing of its own.
            var speaker = new GameObject("Speaker");
            speaker.transform.SetParent(with.transform, false);
            var me = speaker.AddComponent<SoundUnity>();
            me.card = card;
            var source = speaker.AddComponent<AudioSource>();
            (source.spatialBlend, source.loop, source.bypassEffects) = (0, true, false);
            source.Play();
            return me;
        }

        /// For a film: the sound of exactly this many seconds, to go with the pictures.
        public float[] Film(double seconds)
        {
            filming = true;
            card.Warm.Wait();
            picture += seconds * card.Mixer.Rate;
            var some = new float[(int)picture * 2];
            picture -= (int)picture;
            card.Mixer.Fill(some, 2);
            return some;
        }
        volatile bool filming;

        /// How often the speakers asked, and the loudest they got: tells without ears that there is sound.
        public int asked;
        public float loudest;

        void OnAudioFilterRead(float[] data, int channels)
        {
            if (card == null || filming) return;
            card.Mixer.Fill(data, channels);
            asked++;
            foreach (var x in data) if (x > loudest) loudest = x;
        }
    }
}
