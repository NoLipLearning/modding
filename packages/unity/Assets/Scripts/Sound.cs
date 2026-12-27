using System;
using System.Linq;
using Newtonsoft.Json.Linq;
using UnityEngine;

namespace PaidLeave
{
    /// The real recorded voices and sounds. Who speaks where comes from the rules.
    public sealed class Sound : MonoBehaviour
    {
        // Unity cannot turn a recording up past full, so everything sits a little lower instead.
        const float Room = 0.6f;
        JObject book;
        AudioSource officer, radio, near, mouth, there;
        AudioClip zap;
        float footAt;

        void Awake()
        {
            book = JObject.Parse(Rules.Text("sound.json"));
            FindFirstObjectByType<AudioListener>().gameObject.AddComponent<Louder>();
            officer = Source("officer");
            near = Source("near");
            radio = Source("radio");
            radio.gameObject.AddComponent<AudioHighPassFilter>().cutoffFrequency = 480;
            radio.gameObject.AddComponent<AudioLowPassFilter>().cutoffFrequency = 3200;
            radio.gameObject.AddComponent<AudioDistortionFilter>().distortionLevel = 0.35f;
            mouth = Source("mouth", true);
            there = Source("there", true);
            var night = Source("night");
            night.clip = Pick("ambience");
            night.loop = true;
            night.volume = 0.2f * Room;
            if (night.clip) night.Play();
            zap = Zap();
        }

        AudioSource Source(string name, bool placed = false)
        {
            var o = new GameObject("sound " + name);
            o.transform.SetParent(transform);
            var s = o.AddComponent<AudioSource>();
            s.playOnAwake = false;
            s.spatialBlend = placed ? 1 : 0;
            s.minDistance = 5;
            s.maxDistance = 70;
            s.dopplerLevel = 0;
            return s;
        }

        public void Hush() { officer.Stop(); radio.Stop(); mouth.Stop(); near.Stop(); }

        static AudioClip File(string name) => Resources.Load<AudioClip>("sound/" + name[..name.LastIndexOf('.')]);

        AudioClip Pick(string name)
        {
            var all = book["sounds"][name];
            return all == null ? null : File((string)all[UnityEngine.Random.Range(0, all.Count())]);
        }

        static float Db(float db) => Mathf.Pow(10, db / 20) * Room;

        /// Says a line; how long the recording is, or 0 when nobody has recorded it.
        public float Say(JToken s, Vector3 head, out AudioClip said)
        {
            said = null;
            foreach (var id in s["clips"])
            {
                var take = book["lines"][(string)id];
                var clip = take == null ? null : File((string)take[0]);
                if (!clip) continue;
                var loud = (float)s["loud"];
                var from = (string)s["at"] switch { "radio" => radio, "officer" => officer, _ => mouth };
                if (from == mouth) mouth.transform.position = head;
                from.clip = clip;
                from.volume = (float)take[1] * (loud > 0 ? loud : 0.55f) * Room;
                from.Play();
                said = clip;
                return clip.length;
            }
            Debug.Log("no recording: " + s["text"]);
            return 0;
        }

        /// The mouth moves with the head.
        public void Head(Vector3 at) => mouth.transform.position = at;

        void Here(string name, float db = -6) { if (Pick(name) is { } s) near.PlayOneShot(s, Db(db)); }

        public void Happened(string what, Vector3 him)
        {
            switch (what)
            {
                case "taser": near.PlayOneShot(zap, Db(-9)); break;
                case "tased":
                    mouth.clip = Pick("taser_scream_short");
                    mouth.volume = Room;
                    mouth.Play();
                    break;
                case "exit":
                    there.transform.position = him;
                    if (Pick("doorOpen") is { } d) there.PlayOneShot(d, Room);
                    break;
                case "cuffed": Here("cuff", 0); break;
            }
        }

        /// The taser: nobody recorded one, so it is made here the way today's game makes it, a fast hard crackle.
        static AudioClip Zap()
        {
            const int rate = 22050;
            var data = new float[rate * 5];
            var dice = new System.Random(5);
            double low = 0;
            for (var i = 0; i < data.Length; i++)
            {
                var t = i / (double)rate;
                var snap = Math.Exp(-(t * 19 % 1) * 26);
                low += (dice.NextDouble() * 2 - 1 - low) * 0.55;
                data[i] = (float)(Math.Clamp((low * snap * 0.9 + Math.Sign(Math.Sin(t * 440)) * snap * 0.12) * Math.Min(1, (5 - t) * 4), -1, 1) * 0.46);
            }
            var clip = AudioClip.Create("zap", data.Length, 1, rate, false);
            clip.SetData(data, 0);
            return clip;
        }

        public void Walking(float speed, float stride)
        {
            if (speed < 0.4f || stride - footAt < Mathf.PI) return;
            footAt = stride;
            Here("step_road", -12);
        }
    }

    /// Turns everything up together at the very end, with a soft ceiling, so shouting never crackles.
    public sealed class Louder : MonoBehaviour
    {
        void OnAudioFilterRead(float[] data, int wide)
        {
            for (var i = 0; i < data.Length; i++) data[i] = (float)Math.Tanh(data[i] * 3.6f);
        }
    }
}
