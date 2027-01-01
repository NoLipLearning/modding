using System;
using System.Collections.Generic;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// Smoke and steam in the air (`Puffs` in render/smokePuffs.ts).
    public interface IPuffs
    {
        Object3D Mesh { get; }
        void Add(double x, double y, double z, double up = 0.6, double vx = 0, double vz = 0, double r = 0.25, double grow = 1.4, double life = 6, double color = 0xd8dadc);
        /// `cuts`: water that blows them apart. `eye`: where it is seen from.
        void Update(double dt, Vector3 eye = null, List<Cut> cuts = null);
        void Clear();
        int Count();
    }

    /// Water in the air (`Drops` in render/water/waterDrops.ts).
    public interface IDrops
    {
        Object3D Mesh { get; }
        /// From, speed, how fat, seconds until it hits something.
        void Throw(double x, double y, double z, double vx, double vy, double vz, double r, double until = 9);
        void Burst(double x, double y, double z, int n, double speed, double r = 0.03);
        void Update(double dt, Vector3 eye = null);
        void Clear();
        int Count();
    }

    /// The flames of a fire that runs along the ground: said anew for every picture, a bit at a time.
    public interface IRunningFire
    {
        Object3D Mesh { get; }
        void Start(double t, List<Cut> cuts);
        void Bit(double x, double y, double z, double high);
    }

    /// Burning hats, tyres and embers. `i`: a number of its own.
    public interface ILicks
    {
        Object3D Mesh { get; }
        void Start(double t);
        void Lick(double x, double y, double z, double big, double i, double tall);
    }

    /// The sheet of water on the ground.
    public interface IWaterSheet
    {
        Object3D Mesh { get; }
        void Draw();
    }

    /// What the Unity version draws itself in place of the plain shapes here; any answer may be null, and then the plain one is made.
    public interface IAirFx
    {
        IPuffs Puffs(int max);
        /// `landed`: where a thrown drop (not one of a burst) ends up, and how fat it was.
        IDrops Drops(int max, Action<double, double, double, double> landed);
        IRunningFire Running();
        ILicks Licks();
        /// `color`: as the paint has it.
        IWaterSheet Water(WaterGrid grid, double lift, Color color);
    }
}
