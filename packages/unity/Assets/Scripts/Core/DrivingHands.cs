using System;
using PaidLeave.Items;
using PaidLeave.Models;
using PaidLeave.Three;

namespace PaidLeave.Core
{
    /// One pair per local bodycam. The car carries both grips through pitch, roll and bumps.
    internal sealed class DrivingHands
    {
        /// Hands on the wheel. Off until they look right: `--new-wheel`. (The tool is put away in the car either way.)
        internal static bool On;
        readonly Group column = new Group();
        readonly Group[] palms = new Group[2];
        readonly Mesh[] sleeves = new Mesh[2];
        readonly Vector3 wrist = new Vector3(), axis = new Vector3(), up = new Vector3(0, 1, 0);
        Group owner;

        internal DrivingHands()
        {
            column.position.Set(SteeringGrip.X, SteeringGrip.Y, SteeringGrip.Z);
            column.rotation.x = SteeringGrip.Tilt;
            var curl = HandSculpt.Curl(48, 73, 47);
            var shape = new HandShape {
                fingers = new[] { curl, curl, curl, curl },
                thumb = HandSculpt.HAND_SHAPES["supportLeft"].thumb,
            };
            for (int i = 0; i < 2; i++)
            {
                var palm = palms[i] = new Group();
                var hand = new Mesh(HandSculpt.HandGeometry(shape, i == 0), HandSculpt.HandMaterial());
                hand.rotation.Set(Math.PI / 2, i == 0 ? -Math.PI / 2 : Math.PI / 2, 0);
                palm.Add(hand);
                var arm = sleeves[i] = new Mesh(new CylinderGeometry(.038, .063, 1, 12), PaidLeave.Town.Materials.Std(0x222c40));
                column.Add(palm, arm);
            }
        }

        internal void Show(Group car, double steer)
        {
            if (owner != car)
            {
                owner?.Remove(column);
                owner = car;
                owner?.Add(column);
            }
            if (car == null) return;
            for (int i = 0; i < 2; i++)
            {
                int side = i == 0 ? 1 : -1;
                var rim = SteeringGrip.Point(side, steer);
                double scale = 1 + .036 / SteeringGrip.Radius;
                wrist.Set(rim.x * scale, rim.y * scale, -.079);
                palms[i].position.Copy(wrist);
                palms[i].rotation.z = SteeringGrip.Angle(steer);
                var arm = sleeves[i];
                axis.Set(side * .245, -.24, -.32);
                arm.position.LerpVectors(axis, wrist, .5);
                axis.Set(wrist.x - axis.x, wrist.y - axis.y, wrist.z - axis.z);
                arm.scale.y = Math.Sqrt(axis.LengthSq()) + .02;
                arm.quaternion.SetFromUnitVectors(up, axis.Normalize());
            }
        }
    }
}
