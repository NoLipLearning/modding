// The Unity side of Ragdolls.cs: hands its calls to Scripts/Limp.cs.
#if UNITY_5_3_OR_NEWER
using System;

namespace PaidLeave.People
{
    public sealed class LimpPhysics : ILimpPhysics, IDisposable
    {
        readonly PaidLeave.Limp limp;
        public LimpPhysics(PaidLeave.Limp limp) => this.limp = limp;
        public void Dispose() => limp.Dispose();
        public string Told => limp.Told;

        public void Room(float[] boxes, double ground) => limp.Room(boxes, ground);
        public void Thing(int id, float[] about, bool stays) => limp.Thing(id, about, stays);
        public void Again() => limp.Again();
        public void Shut(float[] boxes) => limp.Shut(boxes);
        public void Fall(int who, float[] now, float[] was, double dt, int part, double x, double z) => limp.Fall(who, now, was, dt, part, x, z);
        public void Throw(int who, float[] now, float[] was, double dt) => limp.Throw(who, now, was, dt);
        public void Shape(int id, float[] line, double low, double high) => limp.Shape(id, line, low, high);
        public void Wake(double x, double z) => limp.Wake(x, z);
        public void Kick(int id, double x, double y, double z) => limp.Kick(id, x, y, z);
        public bool Clear(int who) => limp.Clear(who);
        public void Stand(float[] at) => limp.Stand(at);
        public void Cars(float[] at) => limp.Cars(at);
        public void Gun(int who, float[] from, float[] to, double turn) => limp.Gun(who, from, to, turn);
        public void Hit(int who, double x, double y, double z, double dx, double dy, double dz) => limp.Hit(who, x, y, z, dx, dy, dz);
        public void Want(int who, float[] at, double hold) => limp.Want(who, at, hold);
        public void Follow(int who) => limp.Follow(who);
        public void Free(int who) => limp.Free(who);
        public void Step() => limp.Step();
        public void Put(int id, double x, double y, double z, double qx, double qy, double qz, double qw) => limp.Put(id, x, y, z, qx, qy, qz, qw);

        /// Left as it was for somebody there is no body for.
        public void Body(int who, float[] to) => limp.Body(who, to);
        public void Things(float[] to) => limp.Things(to);
    }
}
#endif
