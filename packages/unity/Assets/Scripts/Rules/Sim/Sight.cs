// From packages/sim/src/sight.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    /// <summary>
    /// What an officer or a camera can really see (Eric, Dec 24: no x-ray through walls). Everything that points
    /// at somebody asks here first: the glow outline, the red circle in the video, the word KNIFE over the hint bar.
    /// Walls, shut doors, furniture and car bodies hide things; car windows do not.
    /// </summary>
    public sealed partial class SightRulesBody
    {
        public Vec3 pos;
        public double yaw;
        public List<double> pose;
        public bool gunOut;
        /// <summary>The gun that is out is a long one.</summary>
        public string big;
        /// <summary>Missing in older recordings.</summary>
        public bool? knifeOut;
        public bool phoneOut;
        /// <summary>Handcuffs on his wrists.</summary>
        public bool? cuffs;
        public double doorAngle;
        /// <summary>Sitting in a car: their own, or the back of the patrol car.</summary>
        public bool? inCar;
        /// <summary>Which way that car points, sitting in it or on the way out (missing in older recordings).</summary>
        public double? seatYaw;
        /// <summary>Their stride, already swung into `pose` (missing while they stand, and in older recordings).</summary>
        public Stride stride;
        /// <summary>45 particle floats while ragdolled, else null.</summary>
        public List<double> ragdoll;
        /// <summary>Limbs taken off, and where each lies.</summary>
        public List<LostLimb> lost;
        public bool? pantsDown;
        /// <summary>Tased where they sit (on the ground the ragdoll shows it).</summary>
        public TasedFrame tased;
        /// <summary>The face they wear (plan C9; missing in older recordings).</summary>
        public string face;
        public string personality;
        public IExpressionCue expression;
        public BodyListening listening;
        public string hold;
        public List<string> wear;
        public XZ gaze;
        /// <summary>The gaze is only somebody listening, not one the scene asked for: they may glance away.</summary>
        public bool? attends;
        public List<string> fingers;
        /// <summary>Arms crossed, wrapped round themselves, signing something or a phone at the ear: drawn with a turn of the shoulder that a pose can't hold.</summary>
        public string folded;
    }

    public sealed partial class Shape23
    {
        public double angle;
    }

    public sealed partial class Shape24
    {
        public string id;
        public Vec3 pos;
        public double yaw;
        public bool lights;
        public bool siren;
        public double speed;
        public bool police;
        public double? color;
        public bool? ambulance;
        public bool? engine;
        public double? flats;
        public double? wear;
        public List<VehicleDents> dents;
        /// <summary>Sliding sideways, and the handbrake on.</summary>
        public double? drift;
        public bool? hand;
        public double? blink;
        public bool? mud;
        /// <summary>Nose (1) or tail (-1) down the hole in the road, by how much (0 to 1).</summary>
        public double? pit;
        /// <summary>Broken windows, one bit each.</summary>
        public double? glass;
        /// <summary>The call's stopped car (drawn by its place, not as traffic), and how far up its window is.</summary>
        public bool? stopped;
        public double? window;
        /// <summary>Drawn as the railway's pickup.</summary>
        public bool? hirail;
        /// <summary>Drawn as the patrol SUV, and how far its rear door is open (radians).</summary>
        public bool? suv;
        public double? rear;
        /// <summary>The ambulance's four doors, and when it blew up.</summary>
        public List<double> leaves;
        public double? wreck;
        /// <summary>Patrol cars: when the trunk was last opened, and the strips left inside (for the model).</summary>
        public double? trunkAt;
        public double? strips;
    }

    public static class SightRules
    {
        /// <summary>Where that part of them is. The hand is the right one: weapons are held there.</summary>
        internal static Vec3 PartOf(Skeleton s, string part)
        {
            if (part == "hand")
            {
                var m = SkeletonRules.Apply(s.handR.R, new Vec3 { x = 0, y = -0.08, z = 0.03 });
                return new Vec3 { x = s.handR.p.x + m.x, y = s.handR.p.y + m.y, z = s.handR.p.z + m.z };
            }
            var v = SkeletonRules.HitVolumes(s).Find(h => h.zone == (part == "head" ? "head" : "torso"));
            return new Vec3 { x = (v.a.x + v.b.x) / 2, y = (v.a.y + v.b.y) / 2, z = (v.a.z + v.b.z) / 2 };
        }

        /// <summary>The far ends of what is in the hand: any of it sticking out past the hip or a door frame is in the picture.</summary>
        internal static readonly List<Vec3> HELD = new List<Vec3> {
            new Vec3 { x = 0, y = -0.2, z = 0.04 },
            new Vec3 { x = 0, y = -0.1, z = 0.16 },
            new Vec3 { x = 0, y = -0.02, z = 0 },
        };

        internal static Vec3 Add(Vec3 a, Vec3 b) => new Vec3 { x = a.x + b.x, y = a.y + b.y, z = a.z + b.z };

        /// <summary>Whether a point can be seen, through car windows too.</summary>
        public static bool ClearView(IRaycastPlace place, Vec3 from, Vec3 to) =>
            Raycast.LineOfSight(place, from, to)
            || Raycast.LineOfSight(place, from, to, true);

        /// <summary>The officer can see some of this suspect: any part of the body, or the hand with the weapon in it.</summary>
        public static bool SeesSuspect(World world, Driver d)
        {
            var eye = Player.EyeOf(world.officer);
            var s = Raycast.SuspectSkeleton(d);
            if (new List<string> { "head", "chest", "hand" }.Exists(p => ClearView(world, eye, PartOf(s, p))))
                return true;
            // Lying behind something low, or half round a corner: a leg sticking out is still them.
            return SkeletonRules.HitVolumes(s).Exists(
                arg => ClearView(
                    world,
                    eye,
                    new Vec3 { x = (arg.a.x + arg.b.x) / 2, y = (arg.a.y + arg.b.y) / 2, z = (arg.a.z + arg.b.z) / 2 }
                )
            );
        }

        /// <summary>The walls, doors and cars of a recording at one moment.</summary>
        internal static IRaycastPlace PlaceAt(Level level, TypesFrame f)
        {
            return new RaycastPlace {
                level = level,
                site = null,
                doors = f.doors.ConvertAll(
                    angle => (IShape23)new Shape23 { angle = angle }
                ).ConvertAll(x1 => (DoorState)x1),
                cars = (f.cars ?? new List<FrameCars>()).Map(
                    (c, i) => (IShape24)new Shape24(c) { id = c.stopped == true ? Points.STOP_CAR : $"car{Js.Str(i)}" }
                ).ConvertAll(x2 => (Vehicle)x2),
                glass = f.glass != null ? f.glass : null,
            };
        }

        /// <summary>Whether nothing solid stands between two points at a recorded moment.</summary>
        public static bool ClearAt(Level level, TypesFrame f, Vec3 from, Vec3 to) =>
            ClearView(PlaceAt(level, f), from, to);

        /// <summary>Whether a camera at `from` has a clear look at that part of a recorded suspect (not whether it points there).</summary>
        public static bool CameraSees(Level level, TypesFrame f, Vec3 from, SightRulesBody body, string part)
        {
            var s = Raycast.DriverSkeletonFromFrame(body);
            var at = PartOf(s, part);
            // The face blur errs on the side of blurring: any corner of the head showing counts.
            var spots = part == "head"
                ? new List<Vec3> {
                    at,
                    Js.Spread(new List<double> { 0.2, -0.2 }.FlatMap(
                        k => new List<Vec3> {
                            new Vec3(at) { x = at.x + k },
                            new Vec3(at) { y = at.y + k },
                            new Vec3(at) { z = at.z + k },
                        }
                    )),
                }
                : part == "hand"
                    ? new List<Vec3> {
                        at,
                        Js.Spread(HELD.ConvertAll(h => Add(s.handR.p, SkeletonRules.Apply(s.handR.R, h)))),
                    }
                    : new List<Vec3> { at };
            var place = PlaceAt(level, f);
            return spots.Exists(
                p => !(part == "hand"
                && Raycast.OwnBodyHides(s, from, p))
                && ClearView(place, from, p)
            );
        }

        /// <summary>Half the bodycam's picture, a little inside its edges, as slopes (74 degrees tall, 16 by 9).</summary>
        internal static readonly double TALL = V8.Tan(37 * Math.PI / 180) * 0.88;

        internal static readonly double WIDE = TALL * 16 / 9;

        /// <summary>Further than this a knife is a few dots.</summary>
        internal const double FAR = 30;

        /// <summary>Whether that part of a recorded suspect is in an officer's bodycam picture: in the frame and not behind anything.</summary>
        public static bool BodycamSees(Level level, TypesFrame f, OfficerFrame o, SightRulesBody body, string part)
        {
            if (!o.alive || o.lying == true) return false;
            var sy = V8.Sin(o.yaw);
            var cy = V8.Cos(o.yaw);
            var sp = V8.Sin(o.pitch);
            var cp = V8.Cos(o.pitch);
            var lean = o.lean * Player.LEAN_OFFSET;
            var eye = new Vec3 {
                x = o.pos.x + cy * lean - sy * 0.18,
                y = o.pos.y + (o.seated == true ? 1.22 + (o.perch ?? 0) : o.crouch ? 0.92 : 1.35),
                z = o.pos.z - sy * lean - cy * 0.18,
            };
            var p = PartOf(Raycast.DriverSkeletonFromFrame(body), part);
            var x = p.x - eye.x;
            var y = p.y - eye.y;
            var z = p.z - eye.z;
            var flat = -x * sy - z * cy;
            var ahead = flat * cp + y * sp;
            if (ahead < 0.15 || ahead > FAR) return false;
            if (Math.Abs(x * cy - z * sy) > ahead * WIDE || Math.Abs(y * cp - flat * sp) > ahead * TALL) return false;
            return CameraSees(level, f, eye, body, part);
        }
    }
}
