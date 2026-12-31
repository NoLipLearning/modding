using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    using CarLook = PaidLeave.CarPaint.CarLook;
    using CarView = PaidLeave.CarPaint.CarView;
    using PaintedCars = PaidLeave.CarPaint.PaintedCars;
    using Terrain = PaidLeave.Town.Terrain;
    using TimeOfDay = PaidLeave.Town.TimeOfDay;
    using Moments = PaidLeave.GameSound.Moments;
    using Heard = PaidLeave.GameSound.Car;

    /// Where the rubber that somebody else works out is laid: from, to (x, z), how dark (0 to 1, -1 a rut in a lawn), how wide.
    public interface ICarMarks { void Lay(double ax, double az, double bx, double bz, double dark, double wide); }

    /// Somebody else's physics for the look of the cars: their springs, their wheels and what tears off them.
    public interface ICarPhysics
    {
        /// All cars of this picture, before any of them is placed.
        void Picture(IReadOnlyList<FrameCars> cars, double t);
        Sits Sits(int i);
        /// What lies loose on the dash of car `i` (how far along, how far off it, turned, tipped for each), or null.
        IReadOnlyList<float> Dash(int i);
        /// Car `i` is placed, and its body rocks by `by` of what `Sits` said: now its wheels and its loose parts.
        void Placed(int i, Object3D group, double by);
        /// The rubber left on the road since the last picture.
        void Marks(ICarMarks to);
        void Clear();
    }

    /// The cars of a world, drawn from each frame. Police cars get a light bar that strobes while the lights are on and real
    /// headlights; ambient traffic is plain paint with glowing lamps only.
    public sealed class CarViews : ICarMarks
    {
        /// Police cars a call can have at once: yours and Unit 14's.
        const int POLICE_CARS = 2;

        enum Kind { None, FireEngine, AmbulanceWreck, Ambulance, RailTruck, Suv, Police, Car }
        struct Key
        {
            public Kind kind; public double color; public string livery;
            public bool Is(in Key o) => kind == o.kind && color == o.color && livery == o.livery;
        }

        sealed class Rig { public PointLight red, blue, cabin; public SpotLight head; }

        sealed class Live
        {
            public Key key;
            public CarView view;
            public Rig rig;
            /// Body lean and bounce (drawn only).
            public MotionState motion;
            /// Where the rear tyres were while skidding.
            public readonly SkidMarks.Rear tyres = new SkidMarks.Rear(), ruts = new SkidMarks.Rear();
            /// Where it was in the last picture, so its wheels turn by what it drove.
            public bool was;
            public double x, z, yaw;
            /// How far its front wheels are turned (rad).
            public double steer;
            /// Dents already in its panels, and its indicator lamps (made when first used).
            public int dented;
            public bool flat;
            public List<Mesh> blinkers;
            public DashStuff dash;
            public Wheels wheels;
        }

        readonly Group root = new Group { name = "cars" };
        readonly List<Live> live = new List<Live>();
        readonly SkidMarks skids, ruts;
        readonly TyreSmoke smoke;
        readonly Clods clods;
        readonly List<Rig> spare = new List<Rig>();
        readonly ICarPhysics lent;
        readonly IDents dents;
        readonly Heard heard = new Heard();
        static readonly FrameCars[] none = new FrameCars[0];

        /// `lent`: somebody else moves springs, wheels and loose parts (null: as in the browser). `dents`: who bends the tall cars
        /// beside the picture (null: here, at once). `puffs`: who moves the tyre smoke (null: here).
        public CarViews(Object3D scene, ICarPhysics lent = null, IDents dents = null, TyreSmoke.IPuffs puffs = null)
        {
            this.lent = lent;
            this.dents = dents;
            scene.Add(root);
            skids = new SkidMarks(root, false, lent != null);
            ruts = new SkidMarks(root, true, lent != null);
            smoke = new TyreSmoke(root, puffs);
            clods = new Clods(root);
            // Light bars for every police car a call can have, in the scene from the start at zero brightness: a light joining the
            // scene mid-call makes every material rebuild its shader.
            for (var i = 0; i < POLICE_CARS; i++) Park(LightRig());
        }

        static Rig LightRig()
        {
            var red = new PointLight(new Color(0xff2014), 0, 15, 2);
            red.position.Set(0.3, 1.9, -0.2);
            var blue = new PointLight(new Color(0x2a50ff), 0, 15, 2);
            blue.position.Set(-0.3, 1.9, -0.2);
            var head = new SpotLight(new Color(0xfff4e0), 0, 40, 0.5, 0.6, 2);
            head.position.Set(0, 0.8, 2.2);
            head.target.position.Set(0, 0, 14);
            // A dim warm dome light, on only while you sit inside.
            var cabin = new PointLight(new Color(0xffdfb4), 0, 2.6, 2);
            cabin.position.Set(0, 1.32, 0.15);
            return new Rig { red = red, blue = blue, head = head, cabin = cabin };
        }

        void Park(Rig r)
        {
            r.red.intensity = r.blue.intensity = r.head.intensity = r.cabin.intensity = 0;
            root.Add(r.red, r.blue, r.head, r.head.target, r.cabin);
            spare.Add(r);
        }

        void Drop(Live l)
        {
            root.Remove(l.view.group);
            if (l.rig != null) Park(l.rig);
        }

        static Key KeyOf(FrameCars c)
        {
            if (c.ambulance == true)
                return new Key { kind = c.engine == true ? Kind.FireEngine : c.wreck != null ? Kind.AmbulanceWreck : Kind.Ambulance };
            if (c.hirail == true) return new Key { kind = Kind.RailTruck };
            if (c.police) return c.suv == true ? new Key { kind = Kind.Suv } : new Key { kind = Kind.Police, livery = PaintedCars.CurrentLivery };
            return new Key { kind = Kind.Car, color = c.color ?? 0x6e7378 };
        }

        Live Add(FrameCars c)
        {
            var l = new Live { key = KeyOf(c) };
            if (c.engine == true) l.view = PaintedCars.OnTheRoad("fireEngine", parent: root);
            else if (c.ambulance == true) l.view = PaintedCars.OnTheRoad(c.wreck != null ? "ambulanceWreck" : "ambulance", parent: root);
            else if (c.hirail == true) l.view = PaintedCars.OnTheRoad("railTruck", parent: root);
            else if (!c.police)
                l.view = PaintedCars.Car(new CarLook { color = c.color ?? 0x6e7378, police = false, headOn = true, plate = SharedLevel.TrafficPlate(c.color) }, root);
            else
            {
                l.view = PaintedCars.OnTheRoad(c.suv == true ? "suv" : "police", parent: root);
                // More police cars than light rigs: the extra ones make do with glowing bars.
                if (spare.Count > 0)
                {
                    l.rig = spare[spare.Count - 1];
                    spare.RemoveAt(spare.Count - 1);
                }
                l.dash = new DashStuff(l.view.dash);
                if (l.rig != null)
                {
                    l.rig.head.intensity = 120 * TimeOfDay.LampLevel();
                    l.view.group.Add(l.rig.red, l.rig.blue, l.rig.head, l.rig.head.target, l.rig.cabin);
                }
            }
            l.wheels = new Wheels(l.view.group);
            return l;
        }

        void ICarMarks.Lay(double ax, double az, double bx, double bz, double dark, double wide) => (dark < 0 ? ruts : skids).Lay(ax, az, bx, bz, dark, wide);

        static double Leaf(FrameCars c, int i, double or) => c.leaves != null && i < c.leaves.Count ? c.leaves[i] : or;

        /// Places the cars from a frame and runs their light bars at time `t`. `eye`: where it is seen from, or null.
        public void Apply(IReadOnlyList<FrameCars> cars, double t, Vector3 eye = null)
        {
            var list = cars ?? none;
            while (live.Count > list.Count)
            {
                var gone = live[live.Count - 1];
                live.RemoveAt(live.Count - 1);
                Drop(gone);
            }
            for (var i = 0; i < list.Count; i++)
            {
                var c = list[i];
                // (Fewer dents than are drawn: a replay went back to before the crash.)
                // (New tyres in place of flat ones: the somebody else took the rubber off those.)
                var same = i < live.Count && live[i].key.Is(KeyOf(c)) && !(lent != null && live[i].flat && !(c.flats is double f && f != 0));
                if (same && live[i].dented <= (c.dents?.Count ?? 0)) continue;
                if (i < live.Count)
                {
                    Drop(live[i]);
                    live[i] = Add(c);
                }
                else live.Add(Add(c));
            }
            var ph = t * 1.6 % 1;
            var on = Math.Sin(t * 44) > -0.2;
            lent?.Picture(list, t);
            lent?.Marks(this);
            for (var i = 0; i < list.Count; i++)
            {
                var c = list[i];
                var l = live[i];
                var view = l.view;
                // On flat tyres the car sits on its rims, down at whichever corners have gone.
                var fl = lent != null ? 0 : (int)(c.flats ?? 0);
                l.flat = c.flats is double flats && flats != 0;
                int b0 = fl & 1, b1 = fl >> 1 & 1, b2 = fl >> 2 & 1, b3 = fl >> 3 & 1;
                // The body pitches, leans and bobs with the driving (gentler around you in the seat).
                var m = CarMotion.StepMotion(l.motion ??= CarMotion.NewMotion(), c.speed, c.yaw, t);
                var far = 0.0;
                if (eye != null)
                {
                    double dx = eye.x - c.pos.x, dz = eye.z - c.pos.z;
                    far = Math.Sqrt(dx * dx + dz * dz);
                }
                var seated = eye != null && far < (c.ambulance == true ? 1.5 : 1.3);
                var body = lent != null ? lent.Sits(i) : new Sits { heave = m.heave, pitch = m.pitch, roll = m.roll };
                var sway = c.engine == true ? 0.5 : seated ? 0.45 : c.ambulance == true ? 0.8 : 1;
                var slid = l.dash != null ? lent?.Dash(i) : null;
                if (slid != null) l.dash.Put(slid);
                else l.dash?.Update(m, t);
                (heard.speed, heard.drift, heard.hand) = (c.speed, c.drift ?? 0, c.hand == true);
                var slides = Moments.TyresSlide(heard);
                var mud = c.mud == true;
                skids.Track(c.pos, c.yaw, lent == null && !mud && (slides || CarMotion.Skidding(m, c.speed)), l.tyres);
                if (slides) smoke.From(c.pos.x, c.pos.z, c.yaw, t);
                ruts.Track(c.pos, c.yaw, lent == null && mud, l.ruts);
                if (mud) clods.Throw(c.pos.x, c.pos.z, c.yaw, c.speed, t);
                var went = l.was ? Wheels.Drove(l.x, l.z, c.pos.x, c.pos.z, c.yaw) : 0;
                l.steer = Wheels.Steered(l.steer, went, c.yaw - (l.was ? l.yaw : c.yaw), c.engine == true ? 4.2 : Wheels.BASE);
                l.wheels.Roll(went, l.steer);
                (l.was, l.x, l.z, l.yaw) = (true, c.pos.x, c.pos.z, c.yaw);
                var hurt = c.dents?.Count ?? 0;
                if (hurt > l.dented)
                {
                    Dents.DentCar(view.group, c.dents.GetRange(l.dented, hurt - l.dented),
                        c.engine == true ? FireCrewRules.ENGINE_HALF : c.ambulance == true ? VehicleRules.AMBULANCE_HALF : null, dents);
                    l.dented = hurt;
                }
                var blinks = c.blink is double blink && blink != 0;
                if (blinks) l.blinkers ??= PaintedCars.Blinkers(view.group);
                if (l.blinkers != null)
                    foreach (var lamp in l.blinkers)
                        lamp.visible = blinks && (lamp.position.x > 0 ? 1 : -1) == c.blink && t * 1.5 % 1 < 0.55;
                var sits = Terrain.CarSits(c.pos, c.yaw);
                // Blown up: off the ground with it, and down again.
                var wrecked = c.wreck != null;
                var w = wrecked ? BoomFx.WreckPose(t - c.wreck.Value) : default;
                var pit = c.pit ?? 0;
                view.group.position.Set(
                    c.pos.x,
                    sits.y + (fl != 0 ? -0.035 : 0) + (c.hirail == true ? PaintedCars.RAIL_TOP : 0) + body.heave * sway - Math.Abs(pit) * 0.45 + w.up,
                    c.pos.z);
                view.group.rotation.order = "YXZ";
                view.group.rotation.Set(
                    (b0 + b1 - b2 - b3) * 0.012 + body.pitch * sway - sits.nose + pit * RoadworkRules.PIT_TILT + w.nose,
                    c.yaw,
                    (b1 + b3 - b0 - b2) * 0.02 + body.roll * sway + sits.left + w.lean);
                lent?.Placed(i, view.group, sway);
                if (wrecked) continue;
                if (view.beacon != null) view.beacon.emissiveIntensity = 0.4 + 9 * Math.Pow(Math.Max(0, Math.Sin(t * 7)), 3);
                if (view.rearDoor != null) view.rearDoor.rotation.y = c.rear ?? 0;
                view.openBack?.Invoke(Leaf(c, 0, c.rear ?? 0), Leaf(c, 1, c.rear ?? 0));
                view.openCab?.Invoke(Leaf(c, 2, 0), Leaf(c, 3, 0));
                view.setGlass?.Invoke((int)(c.glass ?? 0));
                if (view.lid != null)
                {
                    // Up fast, a moment's hold, then down (TRUNK_OPEN_S seconds in all, as the rules have it).
                    var since = c.trunkAt == null ? double.PositiveInfinity : t - c.trunkAt.Value;
                    var open = since < 0 || since >= Spikes.TRUNK_OPEN_S ? 0 : Math.Min(1, Math.Min(since / 0.35, (Spikes.TRUNK_OPEN_S - since) / 0.5));
                    view.lid.rotation.x = -open * 1.25;
                    view.inside.visible = open > 0.05;
                    for (var n = 0; n < view.strips.Count; n++) view.strips[n].visible = n < (c.strips ?? 0);
                }
                var r = c.lights && ph < 0.5 && on ? 1 : 0;
                var b = c.lights && ph >= 0.5 && on ? 1 : 0;
                // Seen from the driver's seat the bar is on the roof above you: it tints the cabin, it doesn't flood it.
                // Stood at the SUV's open door, the bar mustn't paint the face you are talking to.
                var atDoor = c.rear is double rear && rear != 0 && eye != null && far < 4;
                var k = seated ? 0.2 : atDoor ? 0.12 : 1;
                if (l.rig != null)
                {
                    l.rig.red.intensity = r * 80 * k;
                    l.rig.blue.intensity = b * 95 * k;
                    l.rig.cabin.intensity = seated ? 1.3 : 0;
                }
                if (view.red != null && c.ambulance == true)
                {
                    // Red and white, out of step with the police bars.
                    var fast = Math.Sin(t * 31) > 0;
                    view.red.emissiveIntensity = c.lights && fast ? 9 : 0;
                    view.blue.emissiveIntensity = c.lights && !fast && on ? 6 : 0;
                }
                else if (view.red != null)
                {
                    view.red.emissiveIntensity = r * 9;
                    view.blue.emissiveIntensity = b * 11;
                }
            }
            clods.Apply(t);
            smoke.Apply(t, eye);
        }

        public void Clear()
        {
            foreach (var l in live) Drop(l);
            live.Clear();
            lent?.Clear();
            skids.Clear();
            ruts.Clear();
            smoke.Clear();
        }
    }
}
