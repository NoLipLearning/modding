using System;
using System.IO;
using UnityEngine;

namespace PaidLeave.Talk
{
    /// Talking to suspects with your own voice, put together for Unity: the computer's microphone (MicUnity.cs), the listener
    /// (Moonshine.cs) on its own thread, mic mode and voice control. Takes the place of Listener.cs and bridge/mic.ts: never
    /// have both, or two of them share one microphone.
    public sealed class TalkUnity : Core.IAppTalk, IDisposable
    {
        /// `IMic` under the name this folder has for it.
        sealed class Microphone : IMicrophone
        {
            readonly IMic mic;
            public Microphone(IMic mic) => this.mic = mic;
            public string State => mic.State;
            public int Rate => mic.Rate;
            public void Open() => mic.Open();
            public void Close() => mic.Close();
            public int Read(float[] to) => mic.Read(to);
        }

        sealed class Ear : IAsr
        {
            readonly Moonshine model;
            public Ear(string folder)
            {
                model = new Moonshine(folder);
                // The first time takes longest, so that is on silence.
                model.Hear(new float[16000]);
            }
            public string Hear(float[] samples) => model.Hear(samples);
            public void Dispose() => model.Dispose();
        }

        readonly IMic device;
        readonly Timers timers = new Timers(() => Time.realtimeSinceStartupAsDouble * 1000, () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
        readonly ListenWorker worker;

        /// Voice chat asks this one for the microphone too.
        public MicSound Sound { get; }
        public OfflineListener Listener { get; }
        public Mic Mic { get; private set; }
        public VoiceCommands Voice { get; private set; }
        public VoiceStore Voices { get; } = new VoiceStore();

        readonly Store store;
        readonly Action<IMicStream, Func<bool>> toClip;

        /// `folder`: with the listener's files (build/listen.mjs). `toClip`: see Capture.
        public TalkUnity(IMic device, string folder, Store store, Action<IMicStream, Func<bool>> toClip = null)
        {
            (this.device, this.store, this.toClip) = (device, store, toClip);
            Sound = new MicSound(new Microphone(device));
            // The files come with the game, so there is no download to tell of.
            worker = new ListenWorker(_ => File.Exists(Path.Combine(folder, "words.txt")) ? new Ear(folder) : throw new FileNotFoundException("the listener's files are not in " + folder));
            Listener = new OfflineListener(() => worker);
        }

        /// Mic mode. `deps`: the game's part (`PlayDeps.mic`); the clock, the listener and where reports go are filled in here.
        public Mic MakeMic(MicDeps deps)
        {
            deps.offline = Listener;
            deps.timers = timers;
            deps.getItem = store.Get;
            deps.setItem = store.Set;
            return Mic = new Mic(deps, new Capture(Sound, toClip));
        }
        /// Voice control. `onHeard`: what it heard (`PlayDeps.voice`).
        public VoiceCommands MakeVoice(Action<Heard> onHeard) =>
            Voice = new VoiceCommands(onHeard, () => new OfflineRecognition(Sound, Listener), timers);

        /// The clock that `VoiceStore.Stage` and `Claim` want.
        public double Now => timers.Now;

        /// At the start of every picture, before the rules run.
        public void Begin()
        {
            Sound.Pump();
            worker.Pump();
            timers.Run();
        }

        /// From `OnApplicationFocus`.
        public void Focus(bool front)
        {
            if (!front) Mic?.Blur();
        }

        public void Dispose()
        {
            Mic?.Close();
            Voice?.Want(false);
            worker.Dispose();
            device.Close();
        }
    }
}
