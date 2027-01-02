using System;
using PaidLeave.Models;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Materials;

namespace PaidLeave.Core
{
    internal sealed class DrivingHands
    {
        readonly Group[] hands = new Group[2];
        readonly Mesh[] sleeves = new Mesh[2];
        readonly Vector3 axis = new Vector3(), up = new Vector3(0, 1, 0);
        Group owner;
        Object3D rotor, column;
        int controls, button;
        double pressed = double.NegativeInfinity;

        internal DrivingHands()
        {
            var round = new SphereGeometry(1, 12, 8);
            var leather = Std(0x343944);
            var seam = Std(0x151a23);
            var pad = Std(0x575d65);
            for (int i = 0; i < 2; i++)
            {
                int side = i == 0 ? 1 : -1;
                var palm = hands[i] = new Group { name = i == 0 ? "glove left" : "glove right" };
                void Piece(Material mat, double x, double y, double z, double w, double h, double d, double roll = 0)
                {
                    var part = new Mesh(round, mat);
                    part.position.Set(side * x, y, z);
                    part.scale.Set(w, h, d);
                    part.rotation.z = side * roll;
                    palm.Add(part);
                }
                // Local +Y follows the rim. Four bent fingers wrap over its far edge.
                Piece(seam, .026, -.012, -.021, .042, .065, .036);
                Piece(leather, .023, -.008, -.031, .040, .051, .024);
                Piece(seam, .044, -.046, -.041, .039, .034, .037);
                for (int f = 0; f < 4; f++)
                {
                    double y = .039 - f * .023;
                    Piece(pad, .021, y, -.045, .026, .0107, .019);
                    Piece(leather, .014, y, .006, .032, .0109, .026);
                    Piece(seam, -.017, y, .011, .012, .0106, .019);
                }
                Piece(leather, -.016, .014, -.03, .018, .043, .018, -.56);
                Piece(pad, -.006, .048, -.012, .015, .023, .022, -.33);
                sleeves[i] = new Mesh(new CylinderGeometry(.034, .057, 1, 12), Std(0x222c40));
            }
        }

        internal void Show(Group car, double steer, Vehicle vehicle = null, double now = 0)
        {
            int state = (vehicle?.lights == true ? 1 : 0) | (vehicle?.siren == true ? 2 : 0) | (vehicle?.radio == true ? 4 : 0);
            if (owner != car)
            {
                if (rotor != null)
                {
                    rotor.name = "steering rim";
                    rotor.rotation.z = 0;
                    for (int i = 0; i < 2; i++) { rotor.Remove(hands[i]); column.Remove(sleeves[i]); }
                }
                owner = car;
                column = car?.GetObjectByName("steering column");
                rotor = column?.GetObjectByName("steering rim");
                if (rotor == null) return;
                rotor.name = "driver rotor";
                for (int i = 0; i < 2; i++) { rotor.Add(hands[i]); column.Add(sleeves[i]); }
                controls = state;
                pressed = double.NegativeInfinity;
            }
            if (rotor == null) return;
            if (controls != state) { button = controls ^ state; controls = state; pressed = now; }
            double t = now - pressed;
            double reach = Math.Max(0, Math.Min(1, Math.Min(t, .62 - t) / .26));
            reach *= reach * (3 - 2 * reach);
            double angle = rotor.rotation.z = SteeringGrip.Angle(steer);
            double c = Math.Cos(angle), s = Math.Sin(angle);
            for (int i = 0; i < 2; i++)
            {
                int side = i == 0 ? 1 : -1;
                double k = i == 1 ? reach : 0;
                double a = side * .44;
                double x = side * SteeringGrip.Radius * Math.Cos(a), y = SteeringGrip.Radius * Math.Sin(.44);
                // The dash stays still in the car, so undo the turn for the reaching hand.
                double tx = (button & 4) != 0 ? -.32 : (button & 2) != 0 ? -.42 : -.36;
                double ty = (button & 4) != 0 ? .052 : .013;
                x += (tx * c + ty * s - x) * k;
                y += (ty * c - tx * s - y) * k;
                double z = ((button & 4) != 0 ? .253 : .269) * k - .10 * Math.Sin(k * Math.PI);
                var h = hands[i];
                h.position.Set(x, y, z);
                h.rotation.z = a * (1 - k) - angle * k;
                double r = angle + h.rotation.z;
                double wx = x * c - y * s + side * .044 * Math.Cos(r) + .046 * Math.Sin(r);
                double wy = y * c + x * s + side * .044 * Math.Sin(r) - .046 * Math.Cos(r);
                // Keep the elbow under the dashboard even at full lock. The car carries both ends.
                axis.Set(side * .28, -.49, -.085);
                var arm = sleeves[i];
                arm.position.Set((axis.x + wx) / 2, (axis.y + wy) / 2, (axis.z + z - .041) / 2);
                axis.Set(wx - axis.x, wy - axis.y, z - .041 - axis.z);
                arm.scale.y = Math.Sqrt(axis.LengthSq());
                arm.quaternion.SetFromUnitVectors(up, axis.Normalize());
            }
        }
    }
}
