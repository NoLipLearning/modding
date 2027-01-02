using System;
using System.IO;
using UnityEngine;

namespace PaidLeave
{
    /// Lets Unity's speakers play what the game's own sound code asks for: the only file of the sound that knows Unity.
    /// It takes Unity's own way of placing
    /// sounds out of it: directions and distance are all worked out in Place.cs.
    public sealed class SoundUnity : MonoBehaviour
    {
        SoundCard card;
        public SoundCard Card => card;
        public Mixer Mixer => card.Mixer;
        double picture;
        AudioSource source;
        Speaking speaking;
        int tries;
        volatile int rate;
        /// How often the speakers had stopped asking and were started again.
        public int Stood => speaking.Stood;

        public static SoundUnity On(GameObject with, bool patient = false)
        {
            AudioSettings.GetDSPBufferSize(out var size, out var count);
            var rate = AudioSettings.outputSampleRate;
            var card = new SoundCard(Path.Combine(Rules.Files, "sound"), rate, Resources.Load<TextAsset>("hrtf")?.bytes, (double)size * count / rate)
            {
                Patient = patient,
                Ahead = Math.Max(0.02, (double)size / rate + 0.012),
            };
            card.Mixer.Log = s => Debug.LogWarning(s);
            // OnAudioFilterRead is only called beside something that plays, or on the listener.
            // Beside both, Unity doesn't know which of the two it is for, so it gets a thing of its own.
            var speaker = new GameObject("Speaker");
            speaker.transform.SetParent(with.transform, false);
            var me = speaker.AddComponent<SoundUnity>();
            me.card = card;
            me.speaking = new Speaking(card.Mixer);
            (me.rate, me.film) = (rate, patient);
            var source = me.source = speaker.AddComponent<AudioSource>();
            (source.spatialBlend, source.loop, source.bypassEffects) = (0, true, false);
            source.Play();
            AudioSettings.OnAudioConfigurationChanged += me.Changed;
            return me;
        }
        void OnDestroy() => AudioSettings.OnAudioConfigurationChanged -= Changed;

        /// Other speakers, or the same after a sleep: Unity has stopped everything that played, and tells it only here.
        void Changed(bool other)
        {
            rate = AudioSettings.outputSampleRate;
            Debug.Log($"SPEAKERS changed, {rate} a second");
            source.Play();
        }
        void Update()
        {
            if (film) return;
            if (!speaking.Turn(Time.unscaledDeltaTime)) { if (speaking.Asked != had) (had, tries) = (speaking.Asked, 0); return; }
            if (++tries == 1) Debug.Log("SPEAKERS stand still, and are started again");
            source.Stop();
            // Starting it again was not enough: the whole sound of Unity anew, once.
            if (tries == 3) AudioSettings.Reset(AudioSettings.GetConfiguration());
            else source.Play();
        }
        int had;

        /// For a film: the sound of exactly this many seconds, to go with the pictures.
        public float[] Film(double seconds)
        {
            filming = true;
            card.Warm.Wait();
            picture += seconds * card.Mixer.Rate;
            var some = new float[(int)picture * 2];
            picture -= (int)picture;
            card.Mixer.Fill(some, 2);
            foreach (var x in some) if (x > loudest) loudest = x;
            return some;
        }
        volatile bool filming;
        /// This is a film: the sound goes by its pictures, and nobody needs the speakers.
        bool film;

        /// How often the speakers asked, and the loudest they got: tells without ears that there is sound.
        public int asked;
        public float loudest;

        void OnAudioFilterRead(float[] data, int channels)
        {
            if (card == null || filming) return;
            speaking.Ask(data, channels, rate);
            asked++;
            foreach (var x in data) if (x > loudest) loudest = x;
        }
    }
}
