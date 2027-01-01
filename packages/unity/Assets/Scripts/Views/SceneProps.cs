using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using PaidLeave.Town;

namespace PaidLeave.Views
{
    /// The loose things a scene script moves about (`props`), drawn where the script last put them.
    public sealed class SceneProps
    {
        readonly Group whole, spilt;
        /// The props of the call on show, listed once when it changes.
        readonly List<(string id, Vec3 at)> props = new List<(string, Vec3)>();
        IIncident listed;

        public SceneProps(Object3D scene)
        {
            whole = Cake(false);
            spilt = Cake(true);
            whole.visible = spilt.visible = false;
            scene.Add(whole, spilt);
        }

        /// A sheet cake in its open box, a corner already gone. `dropped`: what is left of it on the road.
        static Group Cake(bool dropped)
        {
            var g = new Group();
            var card = Style.Toon(0xe9e4d8);
            var icing = Style.Toon(0xf6f1ea);
            var sponge = Style.Toon(0xd9a45a);
            var blue = Style.Toon(0x3c6fd0);
            void Box(Material m, double w, double h, double l, double x, double y, double z, double rx = 0, double rz = 0)
            {
                var b = new Mesh(new BoxGeometry(w, h, l), m);
                b.position.Set(x, y, z);
                b.rotation.Set(rx, 0, rz);
                g.Add(b);
            }
            if (!dropped)
            {
                Box(card, 0.46, 0.02, 0.34, 0, 0.01, 0);
                Box(sponge, 0.4, 0.07, 0.28, 0, 0.055, 0);
                Box(icing, 0.41, 0.03, 0.29, 0, 0.1, 0);
                foreach (var x in new[] { -0.12, 0, 0.12 }) Box(blue, 0.07, 0.012, 0.035, x, 0.12, 0);
                return g;
            }
            // Face down, half out of the box, icing up the road.
            Box(card, 0.46, 0.02, 0.34, -0.1, 0.1, 0.02, 0, 0.5);
            Box(sponge, 0.3, 0.07, 0.27, 0.06, 0.04, 0, 0, 0.1);
            Box(sponge, 0.12, 0.06, 0.13, 0.3, 0.03, 0.12, 0.1, -0.2);
            void Smear(double x, double z, double r, double l)
            {
                var m = new Mesh(new CylinderGeometry(r, r, 0.012, 14), icing);
                m.scale.z = l;
                m.position.Set(x, 0.008, z);
                g.Add(m);
            }
            Smear(0.12, 0.02, 0.24, 0.85);
            Smear(0.34, -0.12, 0.09, 1.5);
            Box(blue, 0.07, 0.012, 0.035, 0.26, 0.018, -0.06);
            Box(blue, 0.06, 0.012, 0.03, 0.36, 0.018, -0.14);
            return g;
        }

        /// `null`: no call on screen.
        public void Apply(IIncident incident, List<SimEvent> events, double t)
        {
            whole.visible = spilt.visible = false;
            if (incident != listed)
            {
                listed = incident;
                props.Clear();
                if (incident != null)
                    foreach (var (id, p) in SceneRules.SceneProps(incident)) props.Add((id, p.at));
            }
            for (var i = 0; i < props.Count; i++)
            {
                var (id, p) = props[i];
                var at = SceneRules.PropAt(incident, events, id, t);
                if (at == null) continue;
                var moved = at.x != p.x || at.y != p.y || at.z != p.z;
                var g = moved ? spilt : whole;
                g.position.Set(at.x, at.y, at.z);
                g.visible = true;
            }
        }
    }
}
