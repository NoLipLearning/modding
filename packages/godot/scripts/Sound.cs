using System;
using System.Collections.Generic;
using System.Text.Json;
using Godot;

namespace PaidLeave;

/// The real recorded voices and sounds. Who speaks where comes from the rules.
public partial class Sound : Node
{
    readonly JsonElement book = JsonDocument.Parse(Rules.Text("res://generated/sound.json")).RootElement;
    readonly RandomNumberGenerator dice = new();
    AudioStreamPlayer officer = null!, radio = null!, near = null!;
    AudioStreamPlayer3D mouth = null!, there = null!;
    float footAt;

    public override void _Ready()
    {
        AudioServer.AddBus();
        AudioServer.SetBusName(1, "Radio");
        AudioServer.AddBusEffect(1, new AudioEffectBandPassFilter { CutoffHz = 1700, Resonance = 0.35f });
        AudioServer.AddBusEffect(1, new AudioEffectDistortion { Mode = AudioEffectDistortion.ModeEnum.Overdrive, Drive = 0.12f, PostGain = 5 });
        AudioServer.AddBusEffect(0, new AudioEffectHardLimiter { CeilingDb = -0.5f });
        AddChild(officer = new());
        AddChild(radio = new() { Bus = "Radio" });
        AddChild(near = new() { MaxPolyphony = 6 });
        AddChild(mouth = new() { UnitSize = 5, MaxDistance = 70 });
        AddChild(there = new() { UnitSize = 5, MaxPolyphony = 6 });
        var night = new AudioStreamPlayer { VolumeDb = -14 };
        AddChild(night);
        if (Pick("ambience") is AudioStreamOggVorbis a) { a.Loop = true; night.Stream = a; night.Play(); }
    }

    public void Hush() { officer.Stop(); radio.Stop(); mouth.Stop(); }

    static AudioStream? File(string name) => GD.Load<AudioStream>($"res://generated/sound/{name}");

    AudioStream? Pick(string name)
    {
        if (!book.GetProperty("sounds").TryGetProperty(name, out var all)) return null;
        return File(all[dice.RandiRange(0, all.GetArrayLength() - 1)].GetString()!);
    }

    /// Says a line; how long the recording is, or 0 when nobody has recorded it.
    public double Say(JsonElement s, Vector3 head)
    {
        foreach (var id in s.GetProperty("clips").EnumerateArray())
        {
            if (!book.GetProperty("lines").TryGetProperty(id.GetString()!, out var take)) continue;
            var clip = File(take[0].GetString()!);
            if (clip == null) continue;
            var loud = s.GetProperty("loud").GetDouble();
            var db = (float)Mathf.LinearToDb(Math.Min(3, take[1].GetDouble() * (loud > 0 ? loud : 0.55)));
            switch (s.GetProperty("at").GetString())
            {
                case "radio": radio.Stream = clip; radio.VolumeDb = db; radio.Play(); break;
                case "officer": officer.Stream = clip; officer.VolumeDb = db; officer.Play(); break;
                default: mouth.Position = head; mouth.Stream = clip; mouth.VolumeDb = db; mouth.Play(); break;
            }
            return clip.GetLength();
        }
        GD.Print("no recording: ", s.GetProperty("text").GetString());
        return 0;
    }

    void Here(string name, float db = -6) { if (Pick(name) is { } s) { near.Stream = s; near.VolumeDb = db; near.Play(); } }
    void There(string name, Vector3 at, float db = 0) { if (Pick(name) is { } s) { there.Position = at; there.Stream = s; there.VolumeDb = db; there.Play(); } }

    public void Happened(string what, Vector3 him, Vector3 me)
    {
        switch (what)
        {
            case "taser": Zap(me); break;
            case "tased":
                mouth.Stop();
                mouth.Position = him;
                mouth.Stream = Pick("taser_scream_short");
                mouth.VolumeDb = 0;
                mouth.Play();
                break;
            case "exit": There("doorOpen", him); break;
            case "cuffed": Here("cuff", 0); break;
        }
    }

    /// The taser: nobody recorded one, so it is made here the way today's game makes it, a fast hard crackle.
    void Zap(Vector3 at)
    {
        const int rate = 22050;
        var data = new byte[rate * 5 * 2];
        double low = 0;
        for (var i = 0; i < data.Length / 2; i++)
        {
            var t = i / (double)rate;
            var into = t * 19 % 1;
            var snap = Math.Exp(-into * 26);
            low += (dice.Randf() * 2 - 1 - low) * 0.55;
            var v = (low * snap * 0.9 + Math.Sign(Math.Sin(t * 440)) * snap * 0.12) * Math.Min(1, (5 - t) * 4);
            var s = (short)(Math.Clamp(v, -1, 1) * 15000);
            data[i * 2] = (byte)(s & 255);
            data[i * 2 + 1] = (byte)(s >> 8);
        }
        near.Stream = new AudioStreamWav { Format = AudioStreamWav.FormatEnum.Format16Bits, MixRate = rate, Data = data };
        near.VolumeDb = -9;
        near.Play();
    }

    public void Walking(float speed, float stride)
    {
        if (speed < 0.4f || stride - footAt < Mathf.Pi) return;
        footAt = stride;
        Here("step_road", -12);
    }
}
