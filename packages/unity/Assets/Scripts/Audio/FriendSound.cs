using System;
using System.Collections.Generic;
using PaidLeave.Online;
using PaidLeave.Talk;
using OwnMic = PaidLeave.Online.IMicStream;
using MicIn = PaidLeave.Talk.IMicStream;

namespace PaidLeave.GameSound
{
    /// Friends' voices in the game's own mix, and the player's microphone on the bug clips. Today: `attach` in net/voice.ts and
    /// `addMicToClip` in audio/sfx.ts.
    public sealed class FriendSound : IVoiceSound
    {
        readonly Sfx sfx;
        readonly Action<int, float[]> write;
        /// `write`: puts samples, at the sound card's own rate, on one of the mixer's wires (`Mixer.Wire(line).Write(pcm, 1)`).
        public FriendSound(Engine all, Action<int, float[]> write) => (sfx, this.write) = (all.Sfx, write);

        public bool On => sfx.Graph != null;
        public double Time => sfx.Desk?.Now ?? 0;
        public void Squelch(bool on) => sfx.Squelch(on);

        sealed class Friend : IVoiceSpeaker
        {
            public Node Wire;
            public Gain Air, Shoulder;
            public Filter Wall;
            public Panner From;
            public void Prox(double gain, double at, double slide) => Air.Level.Toward(gain, at, slide);
            public void Muffle(double cutoff, double at, double slide) => Wall.Pitch.Toward(cutoff, at, slide);
            public void Radio(double gain, double at, double slide) => Shoulder.Level.Toward(gain, at, slide);
            public void Place(double x, double y, double z) => (From.X.Value, From.Y.Value, From.Z.Value) = (x, y, z);
            public void Disconnect()
            {
                Wire.Out();
                Air.Out();
                Wall.Out();
                From.Out();
                Shoulder.Out();
            }
        }
        public IVoiceSpeaker Attach(object voice, VoiceRoute route)
        {
            if (!(sfx.FriendGraph() is { } to)) return null;
            var d = sfx.Desk;
            var f = new Friend { Wire = d.Wire(((LinkVoice)voice).Line), Air = d.Gain(route.Prox), From = d.Panner() };
            f.From.Heads = route.Panning == "HRTF";
            f.From.Fade = (Fade)Enum.Parse(typeof(Fade), route.Distance, true);
            f.From.Rolloff = route.Rolloff;
            f.Wall = d.Filter();
            f.Wall.Pass = (Pass)Enum.Parse(typeof(Pass), route.Filter.Substring(0, route.Filter.Length - "pass".Length), true);
            f.Wall.Pitch.Value = route.Cutoff;
            f.Wall.Q.Value = route.Q;
            f.Shoulder = d.Gain(route.Radio);
            f.Wire.To(f.Air).To(f.Wall).To(f.From).To(to.bus);
            f.Wire.To(f.Shoulder).To(to.radio);
            return f;
        }

        // ---- The bug clip ----
        sealed class ClipMic : Sfx.IMic
        {
            readonly FriendSound to;
            readonly MicIn mic;
            readonly Func<bool> live;
            /// Where between two of the microphone's samples the next one for the mixer lies, and the last one that was.
            double next;
            float last;
            public ClipMic(FriendSound to, MicIn mic, Func<bool> live, int line)
            {
                (this.to, this.mic, this.live, Line) = (to, mic, live, line);
                mic.Heard += Hear;
            }
            public bool Plugged => mic.Live;
            public bool Live => live();
            /// The number the mixer knows it by: friends count up from 1, microphones down from -1.
            public int Line { get; }
            void Hear(float[] pcm)
            {
                if (to.sfx.Desk == null) return;
                // A headset may bring half as many samples as the sound card wants.
                var step = mic.Rate / to.sfx.Desk.Rate;
                if (step == 1) { to.write(Line, pcm); return; }
                var all = new List<float>();
                for (; next < pcm.Length; next += step)
                {
                    var i = (int)next;
                    var a = i == 0 ? last : pcm[i - 1];
                    all.Add((float)(a + (pcm[i] - a) * (next - i)));
                }
                next -= pcm.Length;
                last = pcm[pcm.Length - 1];
                to.write(Line, all.ToArray());
            }
        }
        readonly HashSet<MicIn> onClip = new HashSet<MicIn>();
        int lines;
        /// For `Capture` too (`toClip`), with what is held down as `live`.
        public void AddMicToClip(MicIn mic, Func<bool> live) { if (onClip.Add(mic)) sfx.AddMicToClip(new ClipMic(this, mic, live, --lines)); }
        /// It hears the player whenever his teammates can.
        public void AddMicToClip(OwnMic mic, Func<bool> live) => AddMicToClip(((Microphone.Stream)mic).From, live);
        /// Every picture while a clip is recorded.
        public void Update()
        {
            onClip.RemoveWhere(m => !m.Live);
            sfx.UpdateClipMics();
        }
    }

    /// The player's microphone for the voice chat: the one the talk key listens to as well.
    public sealed class Microphone : Online.IMicrophone
    {
        internal sealed class Stream : OwnMic
        {
            public readonly MicIn From;
            public bool Enabled { get; set; } = true;
            static readonly float[] quiet = new float[MicSound.Block];
            public Stream(MicIn from, Action<float[], double> toFriends)
            {
                From = from;
                // Muted, they hear silence, not nothing: the line stays open.
                from.Heard += pcm => toFriends(Enabled ? pcm : pcm.Length == quiet.Length ? quiet : new float[pcm.Length], from.Rate);
            }
        }
        readonly MicSound mic;
        readonly Action<float[], double> toFriends;
        /// `toFriends`: what they are to hear, one channel, so many samples a second.
        public Microphone(MicSound mic, Action<float[], double> toFriends) => (this.mic, this.toFriends) = (mic, toFriends);
        public bool Supported => mic.Here;
        public void Ask(Action<OwnMic> yes, Action<Exception> no) => mic.Ask(m => yes(new Stream(m, toFriends)), why => no(new InvalidOperationException(why)));
    }
}
