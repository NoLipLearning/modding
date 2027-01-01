using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Models;
using PaidLeave.Three;
using PaidLeave.Town;
using Js = PaidLeave.Town.Js;

namespace PaidLeave.CarPaint
{
    /// What a car is to look like, by the names a level file gives them (`Js.Read<CarLook>`).
    public sealed class CarLook
    {
        public double color;
        public bool police, headOn, tailOn;
        /// The driver's door can open.
        public bool door;
        public string plate;
        /// `sedan`, `pickup`, `hatch`, `workTruck` or `patrolSuv`; by default picked from the plate and colour, so the same car always
        /// looks the same.
        public string type;
        /// The plate this car wore in traffic: it keeps that car's body and seats once it is pulled over.
        public string was;
    }

    /// A vehicle that has been put together. `group` is all of it; the rest is what moves or lights up, null where it has no such thing.
    public sealed class CarView
    {
        public Group group;
        /// The driver's door, about its hinge.
        public Group door;
        /// The patrol SUV's right rear door: `rotation.y` from 0 (shut) to about 1.15 (open).
        public Group rearDoor;
        /// The ambulance's doors, radians from shut: both back ones (left, right), and the cab's.
        public Action<double, double> openBack, openCab;
        /// Winds the driver's window: 0 open to 1 shut (only the work truck's moves; it starts open).
        public Action<double> setWindow;
        /// Takes out the windows that are broken (one bit each, see `CarPanes.Pane`).
        public Action<int> setGlass;
        /// The six corners of such a window in the world, whole and where it is now; null if the car has none there.
        public Func<int, IReadOnlyList<Vector3>> pane;
        /// Patrol cars: the trunk lid (turns up about its hinge) and what's inside (spike strips first).
        public Group lid, inside;
        public List<Group> strips;
        /// The light bar: red and blue, or an ambulance's red and white. Dark until its `emissiveIntensity` is turned up.
        public MeshToonMaterial red, blue;
        /// Its own headlight and tail light materials.
        public MeshToonMaterial head, tail;
        /// The rail truck's orange light.
        public MeshToonMaterial beacon;
        /// What lies loose on a patrol car's dashboard: a ticket, a coffee and two donuts, where they lie at rest.
        public List<Group> dash;
    }

    /// The bare body of a car, for one that never drives and is poured into the town's own batch (`stillCars.ts`).
    public sealed class CarBody
    {
        public Table<BufferGeometry> body, door;
        /// The patrol SUV's right rear door, about its own hinge.
        public Table<BufferGeometry> rearDoor;
        /// Its wheels: the parts are in `body`, under the axle's key.
        public List<Axle> axles;
    }

    /// Every vehicle, whole: its shapes (Cars/Models) with their paint, lettering and pictures. As `car.ts`, `ambulance.ts`,
    /// `fireEngine.ts` and `railKit.ts` of the browser's version put them together: `node tools/unity/carpaint/compare.mjs`.
    /// The parent may be null.
    public static partial class PaintedCars
    {
        /// The merged shapes of a body type (shared by every car of it).
        public static CarBody Body(string type, bool police)
        {
            var name = $"{type}{(police ? " police" : "")}";
            var car = CarParts.Of($"car {name}");
            return new CarBody { body = car.parts, axles = car.axles, door = CarParts.Of($"door {name}").parts, rearDoor = type == "patrolSuv" ? CarParts.Of("rear door patrolSuv").parts : null };
        }

        /// A vehicle on the road, as `carViews.ts` has them. `kind`: `car`, `police`, `suv`, `ambulance`, `ambulanceWreck`, `fireEngine`
        /// or `railTruck`; the colour is for `car` alone. Its head lamps are lit; the lights that shine on the road are not part of it.
        public static CarView OnTheRoad(string kind, double color = 0x6e7378, Object3D parent = null)
        {
            switch (kind)
            {
                case "ambulance": return Ambulance(parent);
                case "ambulanceWreck": { var v = Ambulance(parent); Burn(v.group); return v; }
                case "fireEngine": return FireEngine(parent);
                case "railTruck": return RailTruck(parent);
                case "car": return Car(Common(color), parent);
                case "police":
                case "suv":
                    var car = Car(new CarLook { color = 0x101216, police = true, headOn = true, plate = "HC-0012", type = kind == "suv" ? "patrolSuv" : null }, parent);
                    car.dash = DashStuff(car.group);
                    return car;
                default: throw new ArgumentException($"no such vehicle: {kind}");
            }
        }

        /// An ordinary car in traffic, by its colour.
        internal static CarLook Common(double color) => new CarLook { color = color, headOn = true, plate = $"KX-{Js.Str(color % 9000 + 1000)}" };

        static BoxGeometry lampGeo;
        static MeshBasicMaterial lampPaint;
        /// Four indicator lamps, for a car that blinks: `userData.side` says which are its left ones (1) and its right ones (-1).
        public static List<Mesh> Blinkers(Object3D car)
        {
            lampPaint ??= new MeshBasicMaterial { color = 0xff9a1f };
            lampGeo ??= new BoxGeometry(0.16, 0.13, 0.08);
            var all = new List<Mesh>();
            foreach (var x in Shapes.Kit.Sides)
                foreach (var z in new[] { -2.36, 2.3 })
                {
                    var m = new Mesh(lampGeo, lampPaint);
                    m.position.Set(x * 0.82, 0.72, z);
                    m.userData["side"] = x;
                    car.Add(m);
                    all.Add(m);
                }
            return all;
        }
    }
}
