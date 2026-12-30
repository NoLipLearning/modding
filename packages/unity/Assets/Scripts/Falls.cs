using System;
using static System.Math;

namespace PaidLeave
{
    public sealed class Falls : ViewPass
    {
        // Parent-first rigid transforms. Work backwards so each parent is still in world space.
        static readonly int[] Parent =
        {
            -1,
            0,
            1,
            2,
            2,
            4,
            5,
            2,
            7,
            8,
            1,
            10,
            1,
            12
        };
        public override void Compute(int op, double[] data)
        {
            for (int i = Parent.Length - 1; i > 0; i--)
            {
                int p = Parent[i] * 16, b = i * 16;
                for (int c = 0; c < 4; c++)
                {
                    int j = b + 4 * c;
                    double x = data[j], y = data[j + 1], z = data[j + 2];
                    if (c == 3)
                    {
                        x -= data[p + 12];
                        y -= data[p + 13];
                        z -= data[p + 14];
                    }

                    for (int axis = 0; axis < 3; axis++)
                    {
                        int k = p + 4 * axis;
                        data[j + axis] = x * data[k] + y * data[k + 1] + z * data[k + 2];
                    }
                }
            }
        }
    }
}
