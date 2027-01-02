using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    using Mesh = PaidLeave.Three.Mesh;

    /// Springs, loose parts and tyres of the cars, worked out somewhere else (`elsewhere.cars` of the browser's version).
    public interface ICarSprings
    {
        /// All cars of this picture, before any of them is placed.
        void Picture(IReadOnlyList<FrameCars> cars, double t);
        /// How car `i` sits on its springs.
        (double heave, double pitch, double roll) Sits(int i);
        /// What lies loose on its dash: for each thing how far along, how far off it, how far turned, how far tipped. Or null.
        float[] Dash(int i);
        /// Car `i` is placed, and its body rocks by `by` of what `Sits` said: now its wheels and its loose parts.
        void Placed(int i, Group car, double by);
        /// The rubber left on the road since the last picture: from, to (x, z), how dark (0 to 1, -1 a rut in a lawn), how wide.
        void Marks(Action<double, double, double, double, double, double> lay);
        void Clear();
        /// Asked before anything is cut off a car: is its new metal still on its way?
        Func<Object3D, bool> Bending { set; }
    }

    /// The cars of a world, drawn from each frame (carViews.ts). It only reads the frame. Police cars get a light bar that strobes while the
    /// lights are on and real headlights; ambient traffic is plain paint with glowing lamps only.
    public sealed class MovingCars
    {
        /// Police cars a call can have at once: yours and Unit 14's.
        const int POLICE_CARS = 2;

        sealed class Rig
        {
            public PointLight red, blue, cabin;
            public SpotLight head;
        }
        sealed class Live
        {
            public string key;
            public CarView view;
            public Rig rig;
            public CarMotion motion = new CarMotion();
            public AxleTurn wheels;
            public (double x, double z)[] tyres, ruts;
            /// Where it was in the last picture, so its wheels turn by what it drove.
            public (double x, double z, double yaw)? at;
            /// How far its front wheels are turned (rad).
            public double steer;
            /// Dents already in its panels, and its indicator lamps (made when first used).
            public int dented;
            public bool flat;
            public List<Mesh> blinkers;
            public DashSlide dash;
            public readonly SmashFx.Wreck wreck = new SmashFx.Wreck();
        }

        readonly Group root = new Group { name = "cars" };
        readonly List<Live> live = new List<Live>();
        readonly Stack<Rig> spare = new Stack<Rig>();
        readonly SkidMarks skids, ruts;
        readonly ICarSprings springs;
        readonly CarDents dents = new CarDents();

        /// Pale smoke off the back tyres of a car that slides, and lumps of lawn thrown up by one that crosses it: called for every picture
        /// it does so in. Whoever draws smoke and chips hangs in here.
        public Action<FrameCars, double> smokes, digs;

        /// With `Smash.On`: hoods, trunk lids, light bars and ladders that come off. Or null.
        LoosePanels panels;

        /// For checks: the hoods, lids and bars off their cars that do not lie still yet.
        public IEnumerable<string> Restless => panels?.Restless() ?? Array.Empty<string>();
        public LoosePanels Panels(Func<World> world) => panels = new LoosePanels(root, world) { bending = dents.Bending };
        /// What flies, breaks and steams in a crash, with `Smash.On`.
        public SmashFx smash;

        public MovingCars(Object3D parent, ICarSprings springs = null)
        {
            this.springs = springs;
            if (springs != null) springs.Bending = dents.Bending;
            parent.Add(root);
            skids = new SkidMarks(root, false, springs != null);
            ruts = new SkidMarks(root, true, springs != null);
            // In the scene from the start at zero brightness: a light joining it mid-call is a freeze.
            for (var i = 0; i < POLICE_CARS; i++) Park(LightRig());
        }

        static Rig LightRig()
        {
            var r = new Rig
            {
                red = new PointLight(new Color(0xff2014), 0, 15, 2), blue = new PointLight(new Color(0x2a50ff), 0, 15, 2),
                head = new SpotLight(new Color(0xfff4e0), 0, 40, 0.5, 0.6, 2),
                // A dim warm dome light, on only while you sit inside.
                cabin = new PointLight(new Color(0xffdfb4), 0, 2.6, 2),
            };
            r.red.position.Set(0.3, 1.9, -0.2);
            r.blue.position.Set(-0.3, 1.9, -0.2);
            r.head.position.Set(0, 0.8, 2.2);
            r.head.target.position.Set(0, 0, 14);
            r.cabin.position.Set(0, 1.32, 0.15);
            return r;
        }
        static void Hang(Rig r, Object3D on)
        {
            foreach (var o in new Object3D[] { r.red, r.blue, r.head, r.head.target, r.cabin }) on.Add(o);
        }
        void Park(Rig r)
        {
            r.red.intensity = r.blue.intensity = r.head.intensity = r.cabin.intensity = 0;
            Hang(r, root);
            spare.Push(r);
        }

        void Drop(Live l)
        {
            if (l.rig != null) Park(l.rig);
            root.Remove(l.view.group);
            dents.Forget(l.view.group);
            panels?.Forget(l.view.group);
            // Only what is this car's own: the other shapes are shared by every car of its type.
            l.view.group.Traverse(o => { if (o.userData.ContainsKey("ownShape")) (o as Mesh)?.geometry?.Dispose(); });
        }

        internal Group PatrolAt(double x, double z)
        {
            Group nearest = null;
            double best = 2.25;
            foreach (var car in live)
            {
                if (car.at is not { } p || !(car.key == "suv" || car.key.StartsWith("police:"))) continue;
                double dx = p.x - x, dz = p.z - z, distance = dx * dx + dz * dz;
                if (distance >= best) continue;
                best = distance;
                nearest = car.view.group;
            }
            return nearest;
        }

        static string KindOf(FrameCars c) =>
            c.ambulance == true ? (c.engine == true ? "fireEngine" : c.wreck != null ? "ambulanceWreck" : "ambulance")
            : c.hirail == true ? "railTruck"
            : c.police ? (c.suv == true ? "suv" : "police") : "car";
        /// What folds like which (`Creases`): an ordinary car by its body.
        static string BodyOf(FrameCars c) => KindOf(c) is var kind && kind == "car" ? PaintedCars.TypeOf(PaintedCars.Common(c.color ?? 0x6e7378)) : kind;
        static string KeyOf(FrameCars c)
        {
            var kind = KindOf(c);
            return kind == "police" ? $"police:{PaintedCars.CurrentLivery}" : kind == "car" ? $"car{c.color ?? 0x6e7378}" : kind;
        }

        Live Add(FrameCars c)
        {
            var kind = KindOf(c);
            var l = new Live { key = KeyOf(c), view = PaintedCars.OnTheRoad(kind, c.color ?? 0x6e7378, root) };
            l.wheels = new AxleTurn(l.view.group);
            if (l.view.dash != null) l.dash = new DashSlide(l.view.dash);
            // More police cars than light rigs (the line of cars in a pursuit): the extra ones make do with glowing bars.
            if ((kind == "police" || kind == "suv") && spare.Count > 0)
            {
                l.rig = spare.Pop();
                l.rig.head.intensity = 120 * TimeOfDay.LampLevel();
                Hang(l.rig, l.view.group);
            }
            return l;
        }

        /// Sliding hard enough to squeal (carAudio.ts, `tyresSlide`).
        public static bool TyresSlide(FrameCars c) =>
            (Math.Abs(c.drift ?? 0) > 0.14 && Math.Abs(c.speed) > 2.5) || (c.hand == true && Math.Abs(c.speed) > 4);

        /// Blown up: off the ground with it, and down again (boomFx.ts, `wreckPose`).
        static (double up, double nose, double lean) WreckPose(double age)
        {
            double Hop(double from, double lasts, double high)
            {
                var k = (age - from) / lasts;
                return k <= 0 || k >= 1 ? 0 : 4 * high * k * (1 - k);
            }
            var down = Math.Max(0, Math.Min(1, age / 0.7));
            return (Hop(0, 0.7, 1.15) + Hop(0.7, 0.32, 0.16) - 0.16 * down, -Hop(0, 0.7, 0.24) + 0.03 * down, Hop(0.05, 0.65, 0.16) + 0.06 * down);
        }

        /// Places the cars from a frame and runs their light bars at time `t`. `eye`: where you look from.
        public void Apply(IReadOnlyList<FrameCars> cars, double t, (double x, double z)? eye = null)
        {
            var many = cars?.Count ?? 0;
            for (; live.Count > many; live.RemoveAt(live.Count - 1)) Drop(live[live.Count - 1]);
            for (var i = 0; i < many; i++)
            {
                var c = cars[i];
                var l = i < live.Count ? live[i] : null;
                // (Fewer dents than are drawn: a replay went back to before the crash. New tyres in place of flat ones: the springs took
                // the rubber off those.)
                var same = l != null && l.key == KeyOf(c) && !(springs != null && l.flat && !((c.flats ?? 0) != 0));
                if (same && l.dented <= (c.dents?.Count ?? 0)) continue;
                if (l != null) Drop(l);
                l = Add(c);
                if (i < live.Count) live[i] = l; else live.Add(l);
            }
            dents.Picture();
            var ph = t * 1.6 % 1;
            var on = Math.Sin(t * 44) > -0.2;
            springs?.Picture(cars ?? Array.Empty<FrameCars>(), t);
            springs?.Marks((ax, az, bx, bz, dark, wide) => (dark < 0 ? ruts : skids).Lay(ax, az, bx, bz, dark, wide));
            for (var i = 0; i < many; i++) One(cars[i], live[i], i, t, eye, ph, on);
            panels?.Step(t);
            smash?.Apply(t);
        }

        void One(FrameCars c, Live l, int i, double t, (double x, double z)? eye, double ph, bool on)
        {
            bool van = c.ambulance == true, engine = c.engine == true, mud = c.mud == true;
            // On flat tyres the car sits on its rims, down at whichever corners have gone. (With springs each wheel goes down by itself.)
            var flats = (int)(c.flats ?? 0);
            l.flat = flats != 0;
            if (springs != null) flats = 0;
            int Bit(int n) => (flats >> n) & 1;
            var m = l.motion.Step(c.speed, c.yaw, t);
            var far = eye is { } e ? Js.Hypot(e.x - c.pos.x, e.z - c.pos.z) : double.PositiveInfinity;
            var seated = far < (van ? 1.5 : 1.3);
            var body = springs?.Sits(i) ?? (m.heave, m.pitch, m.roll);
            var sway = engine ? 0.5 : seated ? 0.45 : van ? 0.8 : 1;
            if (l.dash != null)
            {
                if (springs?.Dash(i) is { } slid) l.dash.Put(slid);
                else l.dash.Update(m, t);
            }
            var slides = TyresSlide(c);
            l.tyres = skids.Track(c, springs == null && !mud && (slides || m.Skidding(c.speed)), l.tyres);
            l.ruts = ruts.Track(c, springs == null && mud, l.ruts);
            if (slides) smokes?.Invoke(c, t);
            if (mud) digs?.Invoke(c, t);
            smash?.Before(c, l.view, l.wreck, l.at is { } o && Js.Hypot(o.x - c.pos.x, o.z - c.pos.z) < 4, t);
            var went = AxleTurn.Drove(l.at, (c.pos.x, c.pos.z), c.yaw);
            l.steer = AxleTurn.Steered(l.steer, went, c.yaw - (l.at?.yaw ?? c.yaw), engine ? 4.2 : 2.8);
            l.wheels.Roll(went, l.steer);
            // (Dented before it came into the picture.)
            var old = l.at is not { } had || Js.Hypot(had.x - c.pos.x, had.z - c.pos.z) > 3;
            l.at = (c.pos.x, c.pos.z, c.yaw);
            var hurt = c.dents?.Count ?? 0;
            if (hurt > l.dented)
            {
                var anew = c.dents.GetRange(l.dented, hurt - l.dented);
                if (Smash.On) dents.Fold(l.view.group, anew, BodyOf(c));
                else dents.Hit(l.view.group, anew, engine ? FireCrewRules.ENGINE_HALF.z : van ? VehicleRules.AMBULANCE_HALF.z : (double?)null);
                panels?.Hit(l.view, c, anew, t, old);
                l.dented = hurt;
            }
            var blink = c.blink ?? 0;
            if (blink != 0 && l.blinkers == null)
            {
                l.blinkers = PaintedCars.Blinkers(l.view.group);
                if (Smash.On && hurt > 0) dents.Late(l.view.group, l.blinkers, c.dents, BodyOf(c));
            }
            if (l.blinkers != null) foreach (var b in l.blinkers) b.visible = blink != 0 && Convert.ToDouble(b.userData["side"]) == blink && t * 1.5 % 1 < 0.55;

            var sits = Terrain.CarSits(new XZ { x = c.pos.x, z = c.pos.z }, c.yaw);
            var w = c.wreck is { } blew ? WreckPose(t - blew) : (up: 0, nose: 0, lean: 0);
            var g = l.view.group;
            g.position.Set(c.pos.x, sits.y + (flats != 0 ? -0.035 : 0) + (c.hirail == true ? PaintedCars.RAIL_TOP : 0) + body.Item1 * sway - Math.Abs(c.pit ?? 0) * 0.45 + w.up, c.pos.z);
            g.rotation.order = "YXZ";
            g.rotation.Set(
                (Bit(0) + Bit(1) - Bit(2) - Bit(3)) * 0.012 + body.Item2 * sway - sits.nose + (c.pit ?? 0) * RoadworkRules.PIT_TILT + w.nose,
                c.yaw,
                (Bit(1) + Bit(3) - Bit(0) - Bit(2)) * 0.02 + body.Item3 * sway + sits.left + w.lean);
            springs?.Placed(i, g, sway);
            panels?.Placed(l.view, c, t);
            if (c.wreck != null) return;
            smash?.After(c, l.view, l.wreck, t);

            var v = l.view;
            if (v.beacon != null) v.beacon.emissiveIntensity = 0.4 + 9 * Math.Pow(Math.Max(0, Math.Sin(t * 7)), 3);
            if (v.rearDoor != null) v.rearDoor.rotation.y = c.rear ?? 0;
            double Leaf(int n, double or) => c.leaves != null && n < c.leaves.Count ? c.leaves[n] : or;
            v.openBack?.Invoke(Leaf(0, c.rear ?? 0), Leaf(1, c.rear ?? 0));
            v.openCab?.Invoke(Leaf(2, 0), Leaf(3, 0));
            v.setGlass?.Invoke((int)(c.glass ?? 0) | l.wreck.broken);
            if (v.lid != null)
            {
                // Up fast, a moment's hold, then down (TRUNK_OPEN_S seconds in all, as the rules have it).
                var since = c.trunkAt is { } at ? t - at : double.PositiveInfinity;
                var open = since < 0 || since >= Spikes.TRUNK_OPEN_S ? 0 : Math.Min(1, Math.Min(since / 0.35, (Spikes.TRUNK_OPEN_S - since) / 0.5));
                v.lid.rotation.x = -open * 1.25;
                v.inside.visible = open > 0.05 || panels?.Open(g) == true;
                for (var n = 0; n < v.strips.Count; n++) v.strips[n].visible = n < (c.strips ?? 0);
            }
            int red = c.lights && ph < 0.5 && on ? 1 : 0, blue = c.lights && ph >= 0.5 && on ? 1 : 0;
            if (l.rig != null)
            {
                // Seen from the driver's seat the bar is on the roof above you: it tints the cabin, it doesn't flood it. Stood at the SUV's
                // open door, it mustn't paint the face you are talking to.
                var k = seated ? 0.2 : (c.rear ?? 0) != 0 && far < 4 ? 0.12 : 1;
                var (r, b) = c.lights ? Views.Flashing.Bar(t) : (0, 0);
                l.rig.red.intensity = r * 80 * k;
                l.rig.blue.intensity = b * 95 * k;
                l.rig.cabin.intensity = seated ? 1.3 : 0;
            }
            if (v.red == null) return;
            if (van)
            {
                // Red and white, out of step with the police bars.
                var fast = Math.Sin(t * 31) > 0;
                v.red.emissiveIntensity = c.lights && fast ? 9 : 0;
                v.blue.emissiveIntensity = c.lights && !fast && on ? 6 : 0;
            }
            else (v.red.emissiveIntensity, v.blue.emissiveIntensity) = (red * 9, blue * 11);
        }

        public void Clear()
        {
            foreach (var l in live) Drop(l);
            live.Clear();
            springs?.Clear();
            smash?.Clear();
            skids.Clear();
            ruts.Clear();
        }
    }
}
