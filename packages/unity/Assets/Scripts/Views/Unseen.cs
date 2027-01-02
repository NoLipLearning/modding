using System;
using System.Collections.Generic;
using PaidLeave.Three;

namespace PaidLeave.Views
{
    /// Faces nobody can see are not moved in every picture (render/unseen.ts). Where the picture is taken from is only certain
    /// when it is about to be drawn, so whoever was left out waits here until then, and whoever is in the picture after all gets
    /// their face first. Only for what is drawn: nothing in the rules may ask this.
    public static class Unseen
    {
        static readonly Vector3 eye = new Vector3(), to = new Vector3();
        static bool looking;
        static readonly List<(Object3D root, Object3D neck, Action move)> left = new List<(Object3D, Object3D, Action)>();
        /// Whoever is this far (m) behind the lens is not in its picture, whichever way they lie or reach.
        const double BEHIND = 4;
        /// From here on (m) a face is a dot or two.
        const double FAR = 70;

        static void From(Object3D camera)
        {
            camera.GetWorldPosition(eye);
            var e = camera.matrixWorld.elements;
            double x = e[8], y = e[9], z = e[10], length = Math.Sqrt(x * x + y * y + z * z);
            var k = length == 0 ? 0 : -1 / length;
            to.Set(x * k, y * k, z * k);
        }

        static bool Out(double x, double y, double z)
        {
            double dx = x - eye.x, dy = y - eye.y, dz = z - eye.z;
            return dx * to.x + dy * to.y + dz * to.z < -BEHIND || Math.Sqrt(dx * dx + dy * dy + dz * dz) > FAR;
        }

        /// Behind the lens altogether, not only too far off to tell.
        public static bool Behind(Object3D root)
        {
            var p = root.position;
            return (p.x - eye.x) * to.x + (p.y - eye.y) * to.y + (p.z - eye.z) * to.z < -BEHIND;
        }

        /// A new picture begins, most likely taken from here.
        public static void Lens(Object3D camera)
        {
            From(camera);
            looking = true;
            left.Clear();
        }

        /// Is the picture taken elsewhere (`unseen`)? By where they are now, and by where their head was drawn last (a fall
        /// leaves the root behind).
        public static bool Is(Object3D root, Object3D neck)
        {
            if (!looking || !(root.parent is Scene)) return false;
            var p = root.position;
            var e = neck.matrixWorld.elements;
            return !root.visible || (Out(p.x, p.y, p.z) && Out(e[12], e[13], e[14]));
        }

        /// Leaves somebody out, unless the picture turns out to show them. Keep `move` and hand in the same one each time.
        public static void LeaveOut(Object3D root, Object3D neck, Action move) => left.Add((root, neck, move));

        /// The picture is drawn now, from here: right before everything is put in its place.
        public static void DrawnFrom(Object3D camera)
        {
            if (!looking) return;
            From(camera);
            // Somebody who is posed after all may leave their face out in turn (Core/Glances.cs): the list can grow while it is gone through.
            for (var i = 0; i < left.Count && i < 2000; i++) if (!Is(left[i].root, left[i].neck)) left[i].move();
            left.Clear();
            looking = false;
        }
    }
}
