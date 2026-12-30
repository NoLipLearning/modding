using NativeSim;
static class Vectors
{
    public static void Check(string file)
    {
        using var input = new BinaryReader(File.OpenRead(file));
        string[] names = ["sin", "cos", "tan", "atan2", "exp", "hypot2", "hypot3"];
        int[] misses = new int[7], baseline = new int[7];
        for (int i = 0; i < 100000; i++)
        {
            double x = input.ReadDouble(), y = input.ReadDouble(), z = input.ReadDouble();
            double[] actual = [V8.sin(x), V8.cos(x), V8.tan(x), V8.atan2(y, x), V8.exp(x), V8.Hypot(x, y), V8.Hypot(x, y, z)];
            double[] system = [Math.Sin(x), Math.Cos(x), Math.Tan(x), Math.Atan2(y, x), Math.Exp(x), double.Hypot(x, y), double.Hypot(double.Hypot(x, y), z)];
            for (int j = 0; j < 7; j++)
            {
                long bits = input.ReadInt64();
                if (BitConverter.DoubleToInt64Bits(system[j]) != bits) baseline[j]++;
                if (BitConverter.DoubleToInt64Bits(actual[j]) != bits && misses[j]++ == 0)
                    Console.WriteLine($"{names[j]} {x:R} {y:R} {z:R} got {actual[j]:R} expected {BitConverter.Int64BitsToDouble(bits):R}");
            }
        }
        Console.WriteLine("100000 each " + string.Join(" ", names));
        Console.WriteLine("System differences " + string.Join(" ", baseline));
        Console.WriteLine("Port differences " + string.Join(" ", misses));
        if (misses.Sum() != 0) throw new Exception("Math divergence");
    }
}
