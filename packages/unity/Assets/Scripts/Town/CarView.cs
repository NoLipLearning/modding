using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.Town
{
    /// What a standing car is asked for, and what comes back: made by whoever draws the cars (`Loose.car`).
    public sealed class CarParams
    {
        public double color;
        public bool? police;
        public string plate;
        public bool? door;
        public bool? headOn;
        public bool? tailOn;
        /// Body type; by default picked from the plate and colour so the same car always looks the same.
        public string type;
        /// The plate this car wore in traffic: it keeps that car's body and seats once it is pulled over.
        public string was;
    }
    public sealed class CarView
    {
        public Group group;
        public Group door;
        /// The patrol SUV's right rear door: `rotation.y` from 0 (shut) to about 1.15 (open).
        public Group rearDoor;
        /// The ambulance's doors, radians from shut: both back ones (left, right), and the cab's.
        public Action<double, double?> openBack;
        public Action<double, double> openCab;
        /// Winds the driver's window: 0 open to 1 shut (only the work truck's moves; it starts open).
        public Action<double> setWindow;
        /// Takes out the windows that are broken (one bit each, see `PANES` in the sim's `carGlass.ts`).
        public Action<double> setGlass;
        /// Patrol cars: the trunk lid (turns up about its hinge) and what's inside (spike strips first).
        public CarViewTrunk trunk;
        public CarViewLightMats lightMats;
        /// Turns the wheels for so many metres driven (backwards when below zero), the front ones steered (rad).
        public Action<double, double?> roll;
        /// Its own headlight and tail light materials, for a car that flashes when it is unlocked.
        public CarViewLamps lamps;
    }
    public sealed class CarViewTrunk
    {
        public Group lid;
        public Group inside;
        public List<Object3D> strips;
    }
    public sealed class CarViewLightMats
    {
        public MeshToonMaterial red;
        public MeshToonMaterial blue;
    }
    public sealed class CarViewLamps
    {
        public MeshToonMaterial head;
        public MeshToonMaterial tail;
    }
}
