using System;
using PaidLeave.Core;
using PaidLeave.Front;
using PaidLeave.GameSound;
using PaidLeave.Replay;
using PaidLeave.Talk;
using UnityEngine;

namespace PaidLeave.Online
{
    /// The co-op room and friends' voices, whole and without the script engine: the line to the server, the room for the menus, the links
    /// between players, the microphone and the sound. Takes the place of Net/NetUnity.cs's lines and bridge/net.ts and voice.ts; never
    /// have both. Every picture: `Begin` first of all, `Update` once the play has moved.
    public sealed class RoomUnity : IAppRoom, IDisposable
    {
        readonly OnlineUnity online;
        readonly VoiceUnity friends;
        readonly Links links;
        readonly FriendSound sound;
        readonly SceneRoom scene;
        public Room Room { get; }
        ICoopRoom IAppRoom.Room => Room;
        IRoomVoice IAppRoom.Voice => Voice;
        public RoomVoice Voice { get; }
        /// For the play: `Pump`, `SendInput`, `Predicted`.
        public Coop Coop => online.Coop;

        /// `screens`: the menus, made after this. `mic`: the one microphone (`TalkUnity.Sound`). `world`: the one on the screen, or null.
        /// `under`: what the friends' speakers hang on. `home`: a film or a check, which reaches nobody outside this computer.
        public RoomUnity(Func<IScreens> screens, IRoomPlay play, Func<IWorld> world, CallBook book, Store store, string rulesNumber,
            Engine engine, Mixer mixer, MicSound mic, Transform under, bool home)
        {
            var rules = new SimRules(book);
            // The room gives its hooks before there is a connection, and the connection its seats before there is a room.
            var hooks = new CoopHooks();
            online = new OnlineUnity(hooks, rules, store, rulesNumber);
            Room = new Room(hooks, screens, play, online.Seats, online.Clock, () => DateTimeOffset.UtcNow.ToUnixTimeMilliseconds());
            Room.Open(online.Coop);

            friends = new VoiceUnity(mixer, under, home);
            links = new Links(new LinkHostUnity(friends));
            sound = new FriendSound(engine, (line, pcm) => mixer.Wire(line).Write(pcm, 1));
            var ice = VoiceMix.IceConfig();
            Voice = new RoomVoice(new Voice(online.Coop, rules, world, () => links.Open(ice),
                new GameSound.Microphone(mic, (pcm, rate) => friends.Say(pcm, pcm.Length, rate)), sound, () => Doc.Focus is { Types: true }));
            Room.Voice = Voice;
            Room.Signal = Voice.Heard;
            scene = new SceneRoom(Room, () => play.Showing != null);
        }

        public void Connect(CarPaint.SprungCars cars, People.Ragdolls falls) => scene.Connect(cars, falls);
        public People.CoopRoom Falls() => scene.Falls();
        public void Key(string code, bool down, bool repeat)
        {
            if (down) Voice.KeyDown(code, repeat);
            else Voice.KeyUp(code);
        }
        public void Blur() => Voice.Blur();

        /// What the player says with the talk key held goes into a film of the play too (`Capture`).
        public void ToClip(Talk.IMicStream mic, Func<bool> live) => sound.AddMicToClip(mic, live);

        /// `now`: the picture's own clock in seconds. Also while no call is on the screen.
        public void Begin(double now)
        {
            online.Ring(now);
            links.Hear();
        }

        /// `playing`: a co-op call is on the screen. `filming`: a clip is recorded.
        public void Update(bool playing, bool filming)
        {
            if (playing) Voice.Update();
            if (filming) sound.Update();
        }

        /// The game is being closed.
        public void Bye() => online.Bye();

        public void Dispose()
        {
            Voice.Stop();
            friends.Dispose();
            online.Dispose();
        }
    }
}
