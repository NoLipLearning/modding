using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using Light = PaidLeave.Three.Light;

namespace PaidLeave.Town
{
    /// The lamps a place on the map can ask for, hung in the town from the start and dark until then.
    public sealed class SpareLamps
    {
        /// One that fits, lit as `l` says; null when there is none left (then a new one has to be made).
        public Func<Sim.Light, Light> take;
        /// Dark again, for the next call.
        public Action<Light> giveBack;
    }

    public static partial class SpareLampss
    {
        internal static string KeyOf(Sim.Light l) => $"{l.kind}{(l.shadow == true ? "+shadow" : "")}";
        /// The most lamps of each kind that any one place on this map adds when a call happens there.
        public static JsMap<string, double> LampsNeeded(Level level)
        {
            var most = new JsMap<string, double>();
            foreach (var s in level.sites ?? new List<Site>())
            {
                var here = new JsMap<string, double>();
                foreach (var l in s.adds?.lights ?? new List<Sim.Light>())
                    here.Set(KeyOf(l), here.Get(KeyOf(l)) + 1);
                foreach (var (k, n) in here)
                    most.Set(k, Math.Max(n, most.Get(k)));
            }
            return most;
        }
        /// Every shader is written for a fixed number of lamps. A call that brought its own (the police car's light bar,
        /// the lamps in a flat) changed that number, so the graphics card had to build all of them again: the town stood
        /// still for three seconds on arrival (Eric's reports 588 and 589). A dark lamp costs next to nothing.
        public static SpareLamps CreateSpareLamps(Level level, Object3D root)
        {
            var free = new JsMap<string, List<Light>>();
            var home = new JsMap<Light, string>();
            void Park(Light lamp)
            {
                lamp.intensity = 0;
                lamp.name = "spareLamp";
                lamp.position.Set(0, -60, 0);
                // Nothing to draw a shadow of: the last picture of one is kept, and only made when there is none.
                lamp.shadow.autoUpdate = false;
            }
            foreach (var (key, n) in LampsNeeded(level))
            {
                for (var i = 0; i < n; i++)
                {
                    Light lamp = key.StartsWith("spot") ? (Light)new SpotLight() : new PointLight();
                    lamp.castShadow = key.EndsWith("+shadow");
                    lamp.shadow.bias = -0.0004;
                    lamp.shadow.needsUpdate = true;
                    lamp.distance = 1;
                    Park(lamp);
                    root.Add(lamp);
                    if (lamp is SpotLight spot)
                        root.Add(spot.target);
                    home.Set(lamp, key);
                    free.Set(key, new List<Light>((free.Get(key) ?? new List<Light>())) { lamp });
                }
            }
            return new SpareLamps { take = l =>
                {
                    var lamp = free.Get(KeyOf(l))?.Pop();
                    if (lamp == null)
                        return null;
                    lamp.color.Set(Js.Paint(l.color));
                    lamp.intensity = l.intensity;
                    lamp.distance = l.range;
                    lamp.decay = 2;
                    if (lamp is SpotLight spot)
                    {
                        spot.angle = l.angle ?? 0.5;
                        spot.penumbra = l.penumbra ?? 0.5;
                    }
                    lamp.shadow.autoUpdate = true;
                    lamp.shadow.needsUpdate = true;
                    return lamp;
                }, giveBack = lamp =>
                {
                    var key = home.Get(lamp);
                    if (!Js.Truthy(key) || free.Get(key)?.Has(lamp) == true)
                        return;
                    Park(lamp);
                    free.Set(key, new List<Light>((free.Get(key) ?? new List<Light>())) { lamp });
                } };
        }
    }
}
