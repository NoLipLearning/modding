// The Unity side of Ragdolls.cs: hands its calls to Scripts/Limp.cs.
#if UNITY_5_3_OR_NEWER
using System;
using Microsoft.ClearScript.JavaScript;
using Microsoft.ClearScript.V8;

namespace PaidLeave.People
{
    public sealed class LimpPhysics : ILimpPhysics, IDisposable
    {
        readonly PaidLeave.Limp limp;
        /// `Limp.Body` and `Limp.Things` only write into a JavaScript Float32Array, so they are given one and it is copied out.
        readonly V8ScriptEngine js;
        readonly bool ownJs;
        readonly ITypedArray<float> fifteen;
        ITypedArray<float> things;

        public LimpPhysics(PaidLeave.Limp limp, V8ScriptEngine js = null)
        {
            this.limp = limp;
            ownJs = js == null;
            this.js = js ?? PaidLeave.Rules.Engine();
            fifteen = Array(45);
        }

        ITypedArray<float> Array(int n) => (ITypedArray<float>)js.Evaluate("new Float32Array(" + n + ")");

        public void Dispose()
        {
            if (ownJs) js.Dispose();
        }

        public void Room(float[] boxes, double ground) => limp.Room(boxes, ground);
        public void Thing(int id, float[] about, bool stays) => limp.Thing(id, about, stays);
        public void Again() => limp.Again();
        public void Fall(int who, float[] now, float[] was, double dt, int part, double x, double z) => limp.Fall(who, now, was, dt, part, x, z);
        public void Throw(int who, float[] now, float[] was, double dt) => limp.Throw(who, now, was, dt);
        public void Shape(int id, float[] line, double low, double high) => limp.Shape(id, line, low, high);
        public void Cars(float[] at) => limp.Cars(at);
        public void Gun(int who, float[] from, float[] to, double turn) => limp.Gun(who, from, to, turn);
        public void Hit(int who, double x, double y, double z, double dx, double dy, double dz) => limp.Hit(who, x, y, z, dx, dy, dz);
        public void Want(int who, float[] at, double hold) => limp.Want(who, at, hold);
        public void Follow(int who) => limp.Follow(who);
        public void Free(int who) => limp.Free(who);
        public void Step() => limp.Step();
        public void Put(int id, double x, double y, double z, double qx, double qy, double qz, double qw) => limp.Put(id, x, y, z, qx, qy, qz, qw);

        public void Body(int who, float[] to)
        {
            // Left as it was for somebody there is no body for.
            fifteen.Write(to, 0, (ulong)to.Length, 0);
            limp.Body(who, fifteen);
            fifteen.Read(0, (ulong)to.Length, to, 0);
        }

        public void Things(float[] to)
        {
            if (things == null || things.Length != (ulong)to.Length) things = Array(to.Length);
            limp.Things(things);
            things.Read(0, (ulong)to.Length, to, 0);
        }
    }
}
#endif
