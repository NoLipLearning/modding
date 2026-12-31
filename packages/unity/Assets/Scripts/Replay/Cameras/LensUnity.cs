using UnityEngine;

namespace PaidLeave.Replay
{
    /// The game's own space (right-handed, metres) to Unity's and back: x the other way round, as in Stage.cs.
    public static class LensUnity
    {
        public static Vector3 Ours(V3 p) => new Vector3(-(float)p.x, (float)p.y, (float)p.z);
        public static V3 Theirs(Vector3 p) => new V3(-(double)p.x, p.y, p.z);

        /// Puts a lens on a camera of Unity's. Theirs looks down its -z.
        public static void Put(this Camera eye, Lens l)
        {
            eye.transform.SetPositionAndRotation(Ours(l.pos), Quaternion.LookRotation(Ours(l.turn * new V3(0, 0, -1)), Ours(l.turn * new V3(0, 1, 0))));
            eye.fieldOfView = (float)l.fov;
        }
        public static Lens Read(Camera eye)
        {
            Transform t = eye.transform;
            return new Lens
            {
                pos = Theirs(t.position), turn = Quat.Axes(Theirs(t.right), Theirs(t.up), Theirs(t.forward) * -1),
                fov = eye.fieldOfView, aspect = eye.aspect, near = eye.nearClipPlane, far = eye.farClipPlane,
            };
        }
    }
}
