using System;
using System.Collections.Generic;
using System.Linq;
using PaidLeave;
using PaidLeave.Three;
using Vector3 = PaidLeave.Three.Vector3;

/// Watches every picture for light that flashes: more than three times in any second can set off a seizure (WCAG 2.3.1). Each light in the
/// scene by itself, and the brightness of the whole picture. (Bulbs and flames may flicker: they are small, and no lights.)
sealed class Flickers
{
    sealed class One { public double low, high, top; public bool up; public readonly Queue<double> rises = new(); public int most; }
    readonly Dictionary<object, One> all = new();
    double t;
    public bool On;
    /// The most flashes in a second, and of what.
    public int Most;
    public string What = "nothing";
    /// The brightest the whole picture was blown out.
    public double Blown;

    public void Clear() { all.Clear(); (Most, What, Blown) = (0, "nothing", 0); }

    public void Seen(Scene scene, double flash, double dt)
    {
        t += dt;
        Blown = Math.Max(Blown, flash);
        Look(this, "the whole picture", flash, 0.1);
        if (!On) return;
        scene.Traverse(o =>
        {
            if (o is Light l && (l is PointLight || l is SpotLight)) Look(l, $"{l.GetType().Name} reaching {l.distance} m", l.visible ? l.intensity : 0, 0.5);
        });
    }

    /// A rise counts when it is a fifth of the brightest it has been, after it had fallen as much.
    void Look(object who, string name, double v, double least)
    {
        if (!all.TryGetValue(who, out var s)) { all[who] = s = new One { low = v, high = v, top = v }; return; }
        s.top = Math.Max(s.top, v);
        var step = Math.Max(least, s.top * 0.2);
        if (s.up) { s.high = Math.Max(s.high, v); if (v < s.high - step) (s.up, s.low) = (false, v); return; }
        s.low = Math.Min(s.low, v);
        if (v <= s.low + step) return;
        (s.up, s.high) = (true, v);
        s.rises.Enqueue(t);
        while (s.rises.Peek() < t - 1) s.rises.Dequeue();
        if (s.rises.Count > Most) (Most, What) = (s.rises.Count, name);
    }

    /// Guns by themselves: automatic fire, a fast finger, and two people at once, by day and by night.
    public static void Guns(Action<bool, string> want)
    {
        foreach (var time in new[] { "day", "night" })
            foreach (var gap in new[] { 0.06, 0.1, 0.15, 0.25, 0.4 })
            {
                PaidLeave.Town.TimeOfDay.SetRenderTime(time);
                var (scene, watch) = (new Scene(), new Flickers { On = true });
                var guns = new PaidLeave.Views.FlashLights(scene);
                scene.Traverse(o => { if (o is PointLight { soft: false }) want(false, "the light of a shot makes lamps of the hands that hold the gun"); });
                var (next, n, top, far) = (0.5, 0, 0.0, 0.0);
                for (var at = 0.0; at < 6; at += 1 / 60.0)
                {
                    // Bursts of a second and a half with a breath between them.
                    if (at >= next) { guns.Flash(new Vector3(n++ % 2 * 8, 1.4, 0), 1, null); next = at % 2 > 1.5 ? at + 0.5 : at + gap; }
                    watch.Seen(scene, 0, 1 / 60.0);
                    scene.Traverse(o => { if (o is PointLight l) (top, far) = (Math.Max(top, l.intensity), Math.Max(far, l.distance)); });
                    guns.Update(1 / 60.0);
                }
                want(watch.Most <= 3 && top > 0 && far <= 8 && (time != "day" || top <= 5), $"a shot every {gap} s by {time}: its light flashes {watch.Most} times a second at most, {top:0} strong, {far} m far");
            }
    }
}
