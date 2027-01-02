using System.Collections.Generic;

namespace PaidLeave.Sim
{
    public readonly struct QuikFuel
    {
        readonly double left, right, back, front;
        public QuikFuel(double minX, double maxX, double minZ, double maxZ)
        {
            left = minX;
            right = maxX;
            back = minZ;
            front = maxZ;
        }

        public bool Contains(double x, double z, double pad = 0) =>
            x >= left - pad && x <= right + pad && z >= back - pad && z <= front + pad;

        public IEnumerable<(string kind, double x, double z, int turns)> Extra()
        {
            // Keep the entrance, the line to the counter and the aisle between
            // the two original shelf ends open. Local +Z faces the shopper.
            for (int i = 0; i < 4; i++)
                yield return ("shelf", left + 2 + i * 1.08, back + .42, 0);
            yield return ("shelf", right - 4.08, back + 3, 0);
            yield return ("shelf", right - 4.08, back + 5.5, 0);
            for (int i = 1; i <= 2; i++)
                yield return ("fridge", right - .6, back + 1.5 + i * .83, 3);
        }

        public static double DrinkBase(int row) => .15 + row * .37;
        public static double Board(int row, double height) => .04 + row * (height - .1) / 4;
        public static double StockBase(int row, double height) => Board(row, height) + .015;
    }
}
