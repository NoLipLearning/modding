// How deep people who lie or fly about are in walls, furniture, cars, each other and the floor, in every tick of a scene: Unity's own physics
// (../physx) with Unity's own script (Scripts/Limp.cs), and the bodies as the picture has them (`Ragdolls.Limp`).
using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Runtime.InteropServices;
using PaidLeave.People;
using PaidLeave.Sim;
using V = System.Numerics.Vector3;
using Q = System.Numerics.Quaternion;

static partial class Program
{
    static bool door;
    /// PhysX, if it has been built here (tools/unity/physx/build.sh).
    static bool PhysX()
    {
        var file = Path.Combine(Environment.GetEnvironmentVariable("PHYSX") ?? Path.Combine(Environment.GetEnvironmentVariable("HOME"), ".cache/physx"), "liblimpx.so");
        if (!File.Exists(file)) return false;
        if (!door) NativeLibrary.SetDllImportResolver(typeof(UnityEngine.Rigidbody).Assembly, (name, _, _) => name == "limpx" ? NativeLibrary.Load(file) : IntPtr.Zero);
        return door = true;
    }
}
