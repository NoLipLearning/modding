using System;
using System.Collections.Generic;
using static PaidLeave.Animals.Sums;

namespace PaidLeave.Animals
{
    /// Sergeant Biscuit in the picture: follows where the rules say the dog is, with the starts, stops and corners eased, times his paws to
    /// the ground he really covers, and drools. One call a picture gives back everything he is drawn from.
    public sealed class DogBody
    {
        /// In the order of render/animalHost.ts.
        public enum Mode { Stand, Walk, Sniff, Sit, Bark, Pet, Play, Tug, Lean, Drool, Shake, Low, Down, Dead }

        /// What `Update` writes: how he is placed (3), turned (4), whether he lies (1), how far his eyes are open (1), the holes (4 each),
        /// the drool (1 on, 1 tongue, 3 for each run), every joint's place and turn (7 each) and, when he lies, its matrix (16 each).
        public const int Out = 9 + DogFall.Holes * 4 + 8 + Dog.Count * 23;

        readonly Ground ground;
        DogGait gait;
        DogFall fall;
        DogAt p;
        bool warm = true;
        double last = double.NaN, shaken;

        public DogBody(Ground ground) => this.ground = ground;

        /// His model has come in.
        public void Wear(DogShape shape)
        {
            gait = new DogGait(shape.rest, shape.size);
            fall = new DogFall(shape, gait, ground);
            warm = true;
        }
        public void Hit(in Hurt e, in M4 root) => fall?.Hit(e, root);
        public void Clear()
        {
            fall?.Clear();
            warm = true;
        }

        static double Angle(double a) => Atan2(Sin(a), Cos(a));

        /// What his body does for each thing the rules say he is doing.
        static Want For(Mode mode, double speed, double turn, double t, double look)
        {
            var w = new Want
            {
                move = speed < 0.12 ? Move.Stand : speed < 0.75 ? Move.Walk : speed < 1.7 ? Move.Trot : speed < 4 ? Move.Run : Move.Sprint,
                speed = speed, paced = true, turn = turn, happy = 0.35,
            };
            var still = w.move == Move.Stand;
            switch (mode)
            {
                case Mode.Sniff:
                    w.sniff = true;
                    w.happy = 0.55;
                    break;
                case Mode.Sit:
                    // Every few seconds of sitting he tips his head, one way and then the other.
                    var way = (int)Floor(t / 1.7) & 3;
                    w.sit = still;
                    w.tilt = (way == 1 ? 1 : way == 3 ? -1 : 0) * 0.8;
                    w.look = look;
                    w.happy = 0.75;
                    break;
                case Mode.Pet:
                    w.sit = still;
                    w.tilt = Sin(t * 2.6) * 0.45;
                    w.look = look;
                    w.lookUp = 0.9;
                    w.happy = 1;
                    break;
                case Mode.Play:
                    w.bow = still && t % 3.4 < 1.9;
                    w.look = look;
                    w.happy = 1;
                    break;
                case Mode.Tug:
                    // Front end down, back end up, shaking the cloth.
                    w.bow = still;
                    w.lookUp = -1.6;
                    w.tilt = Sin(t * 17) * 0.9 * Max(0, Sin(t * 2.3) + 0.4);
                    w.happy = 1;
                    break;
                case Mode.Lean:
                    // Sat against somebody's leg (it is on his left), head up on their thigh.
                    w.sit = still;
                    w.lean = still ? 1 : 0;
                    w.look = 0.3 + Sin(t * 0.6) * 0.12;
                    w.lookUp = 0.7;
                    w.happy = 0.9;
                    break;
                case Mode.Bark:
                    w.sit = still;
                    w.look = look;
                    w.lookUp = Max(0, Sin(t * 14)) * 0.8;
                    w.happy = 0.2;
                    break;
                case Mode.Drool:
                    // Food: on his feet, eyes on the car and nothing else, tail going like mad.
                    w.lookUp = 0.35 + Sin(t * 2.2) * 0.1;
                    w.happy = 1.35;
                    break;
                case Mode.Shake:
                    // Getting it all out of his coat (the roll of his whole body is in `Update`).
                    w.lookUp = -0.5;
                    w.tilt = Sin(t * 34) * 1.1;
                    w.happy = 0.1;
                    break;
                case Mode.Low:
                    // Hiding from gunfire: down on his haunches, head low, tail still.
                    w.sit = still;
                    w.lookUp = -1.6;
                    w.happy = 0;
                    break;
                case Mode.Walk: break;
                default:
                    w.look = look;
                    w.happy = 0.6;
                    break;
            }
            return w;
        }

        /// Where the rules have him at time `t`, doing `mode`; `eyes` is who he looks at when he can. Answers how many numbers it wrote.
        public int Update(double t, Mode mode, double x, double z, double yaw, double up, bool seen, double eyesX, double eyesZ, double[] o)
        {
            var dt = t - last;
            last = t;
            var far = Hypot(x - p.x, z - p.z);
            // First sight, a rewind or a jump in time: put him there, settled into what he is doing.
            var jump = !(dt >= 0 && dt < 0.4) || far > 4 || warm;
            if (jump) p = new DogAt { x = x, z = z, yaw = yaw };
            p.up = up;
            var down = mode == Mode.Down || mode == Mode.Dead;
            var n = jump ? 0 : Math.Max(1, (int)Math.Ceiling(dt * 120));
            var h = n > 0 ? dt / n : 0;
            // Thrown about he is where the rules have him, or he would trail behind the car he lies on.
            double w = down ? 40 : 9, wy = 7;
            for (var i = 0; i < n; i++)
            {
                p.vx += (w * w * (x - p.x) - 2 * w * p.vx) * h;
                p.vz += (w * w * (z - p.z) - 2 * w * p.vz) * h;
                p.vyaw += (wy * wy * Angle(yaw - p.yaw) - 2 * wy * p.vyaw) * h;
                p.x += p.vx * h;
                p.z += p.vz * h;
                p.yaw += p.vyaw * h;
            }
            // The caller lifts him by the ground at (x, z); he is drawn a step behind it, on the ground that is there.
            var lifted = ground.Height(x, z);
            var at = new V3(p.x, ground.Height(p.x, p.z) - lifted, p.z);
            var turned = ground.Slope(p.x, p.z, DogFall.Reach) * Turn.Round(V3.Up, p.yaw);
            // From his nose to his tail and back: slow to start, a blur in the middle, and done.
            shaken = mode == Mode.Shake ? shaken + (jump ? 0 : dt) : 0;
            var lying = false;
            if (gait != null)
            {
                var still = fall.Before(t, down, p, jump);
                var speed = Max(0, p.vx * Sin(p.yaw) + p.vz * Cos(p.yaw));
                var look = seen ? Max(-0.9, Min(0.9, Angle(Atan2(eyesX - p.x, eyesZ - p.z) - p.yaw))) : 0;
                var want = For(mode, speed, Max(-1, Min(1, p.vyaw * 0.35)), t, look);
                want.hurt = fall.Lame();
                if (still) { }
                else if (jump) for (var i = 0; i < 30; i++) gait.Step(0.05, want);
                else if (dt > 0) gait.Step(dt, want);
                warm = false;
                fall.After(t, jump ? 0 : dt, p, down);
                lying = fall.Lying;
                if (lying) (at, turned) = (new V3(fall.Spot.x, ground.Height(fall.Spot.x, fall.Spot.z) - lifted, fall.Spot.z), Turn.None);
                else turned *= Turn.Round(new V3(0, 0, 1), Sin(t * 34) * 0.62 * Sin(Pi * Min(1, Max(0, (shaken - 0.45) / 1.0))));
            }
            at.To(o, 0);
            Put(turned, o, 3);
            o[7] = lying ? 1 : 0;
            if (gait == null) return 8;
            o[8] = gait.Open;
            fall.Paint(t, o, 9);
            var k = Drool(t, mode == Mode.Drool, o, 9 + DogFall.Holes * 4);
            for (var i = 0; i < Dog.Count; i++, k += 7)
            {
                gait.at[i].To(o, k);
                Put(gait.turned[i], o, k + 3);
            }
            if (lying) foreach (var m in fall.Drawn) k = m.To(o, k);
            return k;
        }
        static void Put(in Turn q, double[] o, int i) => (o[i], o[i + 1], o[i + 2], o[i + 3]) = (q.x, q.y, q.z, q.w);

        // Smelling food: his tongue hangs out, and drool runs from both corners of his mouth, stretches and drips.
        const double Period = 2.4;
        /// The part of each run spent stretching; then the drop falls.
        const double Hang = 0.72, Long = 0.15, Falls = 0.42;
        /// Whether it shows, how long the tongue is, and for each side: how long the thread is, whether the drop shows and how far under
        /// the corner of his mouth it is.
        static int Drool(double t, bool on, double[] o, int i)
        {
            o[i] = on ? 1 : 0;
            if (on)
            {
                o[i + 1] = 0.038 + Sin(t * 19) * 0.004;
                for (var side = 0; side < 2; side++)
                {
                    var u = t / Period + (side == 0 ? 0 : 0.43);
                    var f = u - Floor(u);
                    var falling = f > Hang;
                    var strand = falling ? 0.02 : 0.02 + (Long - 0.02) * Square(f / Hang);
                    var v = falling ? (f - Hang) / (1 - Hang) * 1.6 : 0;
                    var y = falling ? Long + (Falls - Long) * v * v : strand;
                    var k = i + 2 + side * 3;
                    (o[k], o[k + 1], o[k + 2]) = (strand, y < Falls ? 1 : 0, Min(Falls, y));
                }
            }
            return i + 8;
        }
    }
}
