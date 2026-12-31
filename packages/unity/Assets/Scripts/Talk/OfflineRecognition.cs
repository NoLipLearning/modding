using System;
using System.Collections.Generic;
using System.Linq;

namespace PaidLeave.Talk
{
    /// What the browser's own speech recognition does, made of the microphone and the listener on this computer: it cuts
    /// what it hears into phrases at the silences and has each one turned into words. New here: the browser game has no
    /// such file. Nothing leaves this computer.
    public sealed class OfflineRecognition : IRecognition
    {
        /// How loud speech is at least, as mic mode has it; how much of it makes a phrase; what goes along of the time before;
        /// and how long a silence ends it. In seconds.
        const double Loud = 0.01, Least = 0.15, Before = 0.3, Silence = 0.6, Window = 0.02;

        readonly IMicSource source;
        readonly IListener listener;
        readonly List<RecognitionResult> results = new List<RecognitionResult>();
        readonly List<float[]> window = new List<float[]>(), phrase = new List<float[]>();
        IMicStream stream;
        bool continuous, speaking, stopped, ended;
        double windowS, phraseS, loudS, quietS;
        int asked;

        public OfflineRecognition(IMicSource source, IListener listener) => (this.source, this.listener) = (source, listener);

        /// The listener knows English only.
        public string Lang { private get; set; }
        public bool Continuous { set => continuous = value; }
        /// It has no opinion before a phrase is over, and only one after.
        public bool InterimResults { private get; set; }
        public int MaxAlternatives { private get; set; }
        public Action<int, IReadOnlyList<RecognitionResult>> OnResult { private get; set; }
        public Action OnEnd { private get; set; }
        public Action<string> OnError { private get; set; }

        public void Start()
        {
            listener.Warm();
            if (listener.State == "failed" || !source.Here) throw new InvalidOperationException("nobody listens here");
            source.Ask(s =>
            {
                if (stopped) { s.Stop(); return; }
                stream = s;
                s.Heard += Take;
            }, name =>
            {
                if (stopped) return;
                stopped = true;
                OnError?.Invoke(name == "NotFoundError" ? "audio-capture" : "not-allowed");
                End();
            });
        }

        public void Stop()
        {
            if (stopped) return;
            Hush();
            if (speaking) Cut();
            if (asked == 0) End();
        }

        public void Abort()
        {
            if (!stopped) Hush();
            End();
        }

        void Hush()
        {
            stopped = true;
            if (stream != null) stream.Heard -= Take;
            stream?.Stop();
        }

        void End()
        {
            if (ended) return;
            ended = true;
            OnEnd?.Invoke();
        }

        void Take(float[] c)
        {
            window.Add(c);
            windowS += c.Length / stream.Rate;
            if (windowS < Window) return;
            var loud = Capture.Rms(window.SelectMany(w => w).ToArray()) >= Loud;
            phrase.AddRange(window);
            phraseS += windowS;
            if (loud) (speaking, loudS, quietS) = (true, loudS + windowS, 0);
            else quietS += windowS;
            window.Clear();
            windowS = 0;
            if (!speaking)
                while (phrase.Count > 0 && phraseS - phrase[0].Length / stream.Rate >= Before)
                {
                    phraseS -= phrase[0].Length / stream.Rate;
                    phrase.RemoveAt(0);
                }
            else if ((quietS >= Silence || phraseS >= Capture.MaxSeconds) && Cut() && !continuous) Stop();
        }

        /// Sends the phrase off to be turned into words: true when it was one.
        bool Cut()
        {
            var samples = Capture.Downsample(phrase, stream.Rate);
            var enough = loudS >= Least;
            phrase.Clear();
            (speaking, phraseS, loudS, quietS) = (false, 0, 0, 0);
            // What was said while the listener was still getting ready would come out as an order much too late.
            if (!enough || listener.State != "ready") return false;
            asked++;
            listener.Hear(new Clip { samples = samples, rate = Capture.Rate, seconds = samples.Length / Capture.Rate }, Say);
            return true;
        }

        void Say(string text)
        {
            asked--;
            if (ended) return;
            if (text == null)
            {
                if (!stopped) Hush();
                OnError?.Invoke("aborted");
                End();
                return;
            }
            if (text != "")
            {
                results.Add(new RecognitionResult { isFinal = true, transcripts = new[] { text } });
                OnResult?.Invoke(results.Count - 1, results);
            }
            if (stopped && asked == 0) End();
        }
    }
}
