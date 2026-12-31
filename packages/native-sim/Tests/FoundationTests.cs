using NativeSim;
static class FoundationTests
{
    public static void Check(string path)
    {
        using var file = new BinaryReader(File.OpenRead(path + ".rng"));
        foreach (uint seed in new uint[] { 0, 1, 7, 2147483648, 4294967295 })
        {
            var rng = new Rng(seed);
            var clock = new Clock();
            for (int i = 0; i < 20000; i++)
            {
                clock.Advance();
                void Equal(double x)
                {
                    if (BitConverter.DoubleToInt64Bits(x) != file.ReadInt64())
                        throw new Exception($"RNG/clock mismatch seed {seed}, tick {i + 1}");
                }
                Equal(rng.Next()); Equal(rng.Range(-8, 3)); Equal(rng.Pick<int>([2, 8, 11]));
                Equal(rng.State); Equal(clock.Time);
            }
        }
        var map = new JsMap<int, string>();
        var set = new JsSet<int>();
        foreach (int k in new[] { 1, 2, 3, 1 }) { map.Set(k, ""); set.Add(k); }
        map.Delete(2); set.Delete(2); map.Set(2, "b"); set.Add(2);
        if (!map.Items().Select(x => x.Key).SequenceEqual([1, 3, 2]) || !set.Items().SequenceEqual([1, 3, 2])
            || !Js.Sort(["2", "10"]).SequenceEqual(["10", "2"])
            || !Js.Sort(new[] { "c", "b", "a" }, (a, b) => 0).SequenceEqual(["c", "b", "a"])
            || Js.Round(-1.5) != -1 || !double.IsNegative(Js.Round(-0.5))
            || Js.Round(Math.BitDecrement(0.5)) != 0) throw new Exception("JS semantics");
        Console.WriteLine("300000 draws, 100000 clock steps, collection and rounding checks passed");
    }
}
