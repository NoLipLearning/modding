// From packages/sim/src/animalToss.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class CarThrowResult
    {
        public double push;
        public double up;
    }

    public static class AnimalToss
    {
        /// <summary>
        /// An animal through the air and along the ground (Eric, Dec 24: their falls "aren't as good" as people's).
        /// People land on the hood, ride along and slide off; the raccoons and the K9 went straight through the car.
        /// Now they meet its metal too. `y` is counted from the ground under them.
        /// </summary>
        /// <summary>How thick an animal is to a car (m).</summary>
        internal const double BALL = 0.15;

        /// <summary>What the ground, and a car's paint, leave of a slide each tick.</summary>
        internal const double GRASS = 0.92;

        internal const double PAINT = 0.94;

        /// <summary>The curve of a fast car's nose sends it up no harder than this (m/s): it went six metres up.</summary>
        public const double UP_MOST = 5.6;

        /// <summary>Higher than this it is on a car, not on the ground (m).</summary>
        internal const double UP_ON = 0.45;

        /// <summary>A car slower than this lets it slither off, this hard (m/s, m/s each second).</summary>
        internal const double PARKED = 2.5;

        internal const double SLITHER = 6;

        /// <summary>What a car throws an animal with: most of its own speed, and up over the bumper.</summary>
        public static CarThrowResult CarThrow(double speed, double share = 0.85) =>
            new CarThrowResult { push = Math.Min(12, speed * share), up = Math.Min(5.6, 1.6 + speed * 0.36) };

        /// <summary>One tick. True while it is up on a car: nobody finds their feet there.</summary>
        public static bool Toss(World world, ILoose b)
        {
            b.vy -= 9.8 * Types.DT;
            b.x += b.vx * Types.DT;
            b.y += b.vy * Types.DT;
            b.z += b.vz * Types.DT;
            var on = false;
            // Lying on the road it goes under the car, between the wheels.
            if (b.y > 0.05)
            {
                foreach (var car in world.cars.Each())
                {
                    if (V8.Hypot(b.x - car.pos.x, b.z - car.pos.z) > 5) continue;
                    var c = new CarSolid(RagdollCarSolid.CarSolid(car)) { y = 0 };
                    var ball = new Loose(b) { y = b.y + BALL };
                    if (!RagdollCarSolid.BallOnCar(c, ball, BALL)) continue;
                    b.x = ball.x;
                    b.y = Math.Max(0, ball.y - BALL);
                    b.z = ball.z;
                    b.vx = ball.vx;
                    b.vy = ball.vy;
                    b.vz = ball.vz;
                    b.vy = Math.Min(b.vy, UP_MOST);
                    if (b.y < UP_ON) continue;
                    on = true;
                    var s = V8.Sin(car.yaw);
                    var k = V8.Cos(car.yaw);
                    // The paint drags it along with the car.
                    b.vx = s * car.speed + (b.vx - s * car.speed) * PAINT;
                    b.vz = k * car.speed + (b.vz - k * car.speed) * PAINT;
                    if (Math.Abs(car.speed) > PARKED) continue;
                    var lx = (b.x - car.pos.x) * k - (b.z - car.pos.z) * s;
                    var lz = (b.x - car.pos.x) * s + (b.z - car.pos.z) * k;
                    var nose = lz > 1.2;
                    var way = Js.Or(Js.Sign(lx), 1);
                    b.vx += (nose ? s : k * way) * SLITHER * Types.DT;
                    b.vz += (nose ? k : -s * way) * SLITHER * Types.DT;
                }
            }
            if (b.y <= 0)
            {
                b.y = b.vy = 0;
                b.vx *= GRASS;
                b.vz *= GRASS;
                if (V8.Hypot(b.vx, b.vz) < 0.05) b.vx = b.vz = 0;
            }
            return on;
        }
    }
}
