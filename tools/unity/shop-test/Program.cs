using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Text.Json;
using PaidLeave.Sim;

using var doc = JsonDocument.Parse(File.ReadAllText("content/levels/neighborhood.json"));
var level = doc.RootElement;
var inside = level.GetProperty("interior");
var area = inside.GetProperty("rooms").EnumerateArray().Single(r => r.GetProperty("id").GetString() == "gs-store").GetProperty("areas")[0];
double N(JsonElement o, string key) => o.GetProperty(key).GetDouble();
var shop = new QuikFuel(N(area, "minX"), N(area, "maxX"), N(area, "minZ"), N(area, "maxZ"));
int faults = 0;
void Check(bool ok, string why)
{
    if (!ok) { Console.WriteLine(why); faults++; }
}

// Sidewalk scatter from the neighborhood:detail stream, rounded to the nearest millimetre.
Check(shop.Contains(26.869, -27.841, .3) && shop.Contains(32.676, -23.100, .3), "Sidewalk objects enter the store");
Check(shop.Contains(34.396, -27.891, .16), "Leaves enter the store");
Check(shop.Contains(25.95, -25, .16) && !shop.Contains(24, -25.5, .3), "Threshold or exterior mask");
for (int row = 0; row < 4; row++)
{
    double drink = QuikFuel.DrinkBase(row);
    double top = row == 3 ? 1.62 : QuikFuel.DrinkBase(row + 1) - .02;
    Check(drink + .281 < top && drink - .02 >= .13, "Bottle or board clips cabinet");
    double floor = QuikFuel.Board(row, 1.9) + .015;
    Check(Math.Abs(QuikFuel.StockBase(row, 1.9) - floor) < 1e-10, $"Stock unsupported on row {row}");
    Check(floor + .30 < QuikFuel.Board(row + 1, 1.9) - .015, "Stock clips next shelf");
}

var fixtures = new List<(string kind, double x, double z, double hx, double hz)>();
void Add(string kind, double x, double z, bool rotated)
{
    var (w, d) = kind switch { "counter" => (2.4, .62), "fridge" => (.75, .7), "shelf" => (1, .35), _ => throw new Exception(kind) };
    if (rotated) (w, d) = (d, w);
    fixtures.Add((kind, x, z, w / 2, d / 2));
}
foreach (var item in inside.GetProperty("furniture").EnumerateArray())
{
    var p = item.GetProperty("pos");
    double x = N(p, "x"), z = N(p, "z");
    if (x > N(area, "minX") && x < N(area, "maxX") && z > N(area, "minZ") && z < N(area, "maxZ"))
        Add(item.GetProperty("kind").GetString(), x, z, Math.Abs(N(item, "rotY")) > 1);
}
foreach (var f in shop.Extra()) Add(f.kind, f.x, f.z, f.turns % 2 != 0);
Check(fixtures.Distinct().Count() == fixtures.Count, "Duplicate fixture");
Check(fixtures.Count(f => f.kind == "shelf") == 8 && fixtures.Count(f => f.kind == "fridge") == 3, "Incomplete shop");
var points = level.GetProperty("sites").EnumerateArray().Single(s => s.GetProperty("id").GetString() == "gas-station").GetProperty("points");
foreach (var f in fixtures)
{
    Check(f.x - f.hx > N(area, "minX") + .08 && f.x + f.hx < N(area, "maxX") - .08 &&
          f.z - f.hz > N(area, "minZ") + .08 && f.z + f.hz < N(area, "maxZ") - .08, "Fixture touches wall");
    foreach (var other in fixtures)
        if (other != f) Check(Math.Abs(f.x - other.x) >= f.hx + other.hx + .04 ||
            Math.Abs(f.z - other.z) >= f.hz + other.hz + .04, "Overlapping fixtures");
    foreach (var p in points.EnumerateObject())
        Check(Math.Abs(f.x - N(p.Value, "x")) >= f.hx + .35 || Math.Abs(f.z - N(p.Value, "z")) >= f.hz + .35, "Blocked " + p.Name);
}
// Flood the real floor in 10 cm steps, allowing 35 cm either side
// for a person. The entrance lies opposite the storeExit marker.
var open = new Queue<(int x, int z)>();
var seen = new HashSet<(int x, int z)>();
int Cell(double value) => (int)Math.Round(value * 10);
var entry = points.GetProperty("storeExit");
open.Enqueue((Cell(N(area, "minX")) + 5, Cell(N(entry, "z"))));
while (open.Count > 0)
{
    var (ix, iz) = open.Dequeue();
    double x = ix / 10d, z = iz / 10d;
    if (seen.Contains((ix, iz)) || !shop.Contains(x, z, -.42)) continue;
    if (fixtures.Any(f => Math.Abs(f.x - x) < f.hx + .35 && Math.Abs(f.z - z) < f.hz + .35)) continue;
    seen.Add((ix, iz));
    open.Enqueue((ix - 1, iz));
    open.Enqueue((ix + 1, iz));
    open.Enqueue((ix, iz - 1));
    open.Enqueue((ix, iz + 1));
}
int targets = 0;
foreach (var point in points.EnumerateObject())
{
    double x = N(point.Value, "x"), z = N(point.Value, "z");
    if (!shop.Contains(x, z)) continue;
    targets++;
    Check(seen.Contains((Cell(x), Cell(z))), "No route to " + point.Name);
}
Check(targets == 7, "Check the updated scene markers");
Console.WriteLine($"{targets} markers, {fixtures.Count} fixtures, {faults} faults");
return faults == 0 ? 0 : 1;
