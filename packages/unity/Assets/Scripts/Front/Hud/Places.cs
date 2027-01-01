namespace PaidLeave.Front
{
    /// A place in the world, in metres.
    public readonly struct Vec3
    {
        public readonly double X, Y, Z;
        public Vec3(double x, double y, double z) => (X, Y, Z) = (x, y, z);
    }

    /// A rectangle on the screen.
    public sealed class Box
    {
        public double X0, Y0, X1, Y1;
        public Box(double x0, double y0, double x1, double y1) => (X0, Y0, X1, Y1) = (x0, y0, x1, y1);
    }

    /// Where a place in the world lands on the screen (1280 x 720), or null when it is behind the camera.
    public delegate (double x, double y)? Project(Vec3 p);

    /// Reads facts from the old rules. What is not there is 0, false or C# null.
    static class HudRead
    {
        public static bool Has(Json j) => !(j is null) && j.Is != Json.Kind.Null;
        public static double Num(this Json j, string name, double or = 0) => j[name] is { IsNumber: true } v ? v.Number : or;
        public static double? Maybe(this Json j, string name) => j[name] is { IsNumber: true } v ? v.Number : (double?)null;
        public static bool Flag(this Json j, string name) => j[name] is { IsTrue: true };
        public static string Str(this Json j, string name) => j[name]?.Text;
        public static Vec3 Place(this Json j, string name) => Place(j[name]);
        public static Vec3 Place(Json p) => !Has(p) ? default : new Vec3(p.Num("x"), p.Num("y"), p.Num("z"));
        public static double Hypot(double x, double y) => System.Math.Sqrt(x * x + y * y);
        public static double Hypot(double x, double y, double z) => System.Math.Sqrt(x * x + y * y + z * z);
    }
}
