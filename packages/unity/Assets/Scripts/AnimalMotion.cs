using Microsoft.ClearScript.JavaScript;
using PaidLeave.Animals;
using System;
using System.Collections.Generic;
namespace PaidLeave
{
    /// The police dog and the raccoons, for the browser code that draws them (render/animalHost.ts): one call a picture for the dog and one for
    /// all the raccoons together. What goes in and out of each is written at its line in `Compute`; everything they remember is kept here.
    public sealed class AnimalMotion
    {
        /// In the order of render/animalHost.ts.
        public enum Op { Level, Walls, DogModel, NewDog, WearDog, Dog, HitDog, ClearDog, DropDog, NewPack, Pack, HitRaccoon, DropPack, Grow, Grown }

        readonly Ground ground = new Ground();
        readonly Dictionary<int, DogBody> dogs = new Dictionary<int, DogBody>();
        readonly Dictionary<int, RaccoonPack> packs = new Dictionary<int, RaccoonPack>();
        DogShape model;
        RaccoonShape grown;
        int made;
        double[] input = new double[1024], output = new double[1024];

        /// Reads `count` numbers from `values`, does `op`, and writes the answer over them. `room`: how many fit in `values`.
        public void Run(int op, object values, int count, int room)
        {
            var buffer = (ITypedArray<double>)values;
            if (input.Length < count) input = new double[count * 2];
            if (output.Length < room) output = new double[room];
            buffer.Read(0, (ulong)count, input, 0);
            var n = Compute((Op)op, input, output);
            if (n > 0) buffer.Write(output, 0, (ulong)Math.Min(n, room), 0);
        }

        /// Answers how many numbers of `o` are the answer.
        public int Compute(Op op, double[] a, double[] o)
        {
            var id = (int)a[0];
            switch (op)
            {
                case Op.Level:
                    ground.Level(a, 0);
                    return 0;
                case Op.Walls:
                    ground.Walls(a, 0);
                    return 0;

                // How many corners his skin has, his size, his joints (3 each), then the corners (3), their joints (4) and how much each pulls (4).
                case Op.DogModel:
                    var at = 2;
                    var joints = Points(a, ref at, Dog.Count);
                    var skin = Points(a, ref at, id);
                    var bones = new int[id * 4];
                    for (var i = 0; i < bones.Length; i++) bones[i] = (int)a[at++];
                    var pulls = new double[id * 4];
                    Array.Copy(a, at, pulls, 0, pulls.Length);
                    model = new DogShape(joints, a[1], skin, bones, pulls);
                    return 0;
                case Op.NewDog:
                    dogs[++made] = new DogBody(ground);
                    o[0] = made;
                    return 1;
                case Op.WearDog:
                    if (dogs.TryGetValue(id, out var dog)) dog.Wear(model);
                    return 0;
                // Which dog, the time, what he does, where the rules have him (x, z, way, how high), whom he looks at (whether, x, z), the cars.
                case Op.Dog:
                    if (!dogs.TryGetValue(id, out dog)) return 0;
                    ground.Traffic(a, 10);
                    return dog.Update(a[1], (DogBody.Mode)(int)a[2], a[3], a[4], a[5], a[6], a[7] != 0, a[8], a[9], o);
                // Which dog, what hit him (11, see `Hurt`), and where he stands in the world (a matrix).
                case Op.HitDog:
                    if (dogs.TryGetValue(id, out dog)) dog.Hit(Hurt.From(a, 1), M4.From(a, 12));
                    return 0;
                case Op.ClearDog:
                    if (dogs.TryGetValue(id, out dog)) dog.Clear();
                    return 0;
                case Op.DropDog:
                    dogs.Remove(id);
                    return 0;

                // How many builds; for each its look (7), joints (3 each), the middle of its skull (3), how many corners its coarsest skin
                // has, and those: the place (3), what it is made of, the joint that moves it most.
                case Op.NewPack:
                    var flocks = new Flock[id];
                    at = 1;
                    for (var k = 0; k < flocks.Length; k++) flocks[k] = NewFlock(a, ref at);
                    packs[++made] = new RaccoonPack(ground, flocks);
                    o[0] = made;
                    return 1;
                // Which pack, the time, the camera (3), whether the call has any, where the four officers hold one (5 each: whether, x, y, z,
                // way), how many numbers the rules say about them, those, and the cars.
                case Op.Pack:
                    if (!packs.TryGetValue(id, out var pack)) return 0;
                    for (var i = 0; i < 4; i++)
                    {
                        var p = 6 + i * 5;
                        pack.perches[i] = new RaccoonPack.Perch { there = a[p] != 0, x = a[p + 1], y = a[p + 2], z = a[p + 3], yaw = a[p + 4] };
                    }
                    var said = (int)a[26];
                    ground.Traffic(a, 27 + said);
                    return pack.Apply(a[1], V3.At(a, 2), a[5] != 0, a, 27, said, o);
                // Which pack, which raccoon, how large the rules say it is, and what hit it.
                case Op.HitRaccoon:
                    if (packs.TryGetValue(id, out pack)) pack.Hit((int)a[1], Hurt.From(a, 3), a[2]);
                    return 0;
                case Op.DropPack:
                    packs.Remove(id);
                    return 0;

                // Grows the skin of a build (its look, 7) with facets of size a[7]. Answers how many corners and triangle corners it has, and
                // where the eyes came out. `Grown` then hands over one list of it, from a[1] on, as many as fit in `o` (a[2]).
                case Op.Grow:
                    var j = new Joints(LookAt(a, 0));
                    for (var i = 0; i < 2; i++) j.at[Joints.Eye + i] = V3.At(a, 8 + i * 3);
                    grown = new RaccoonShape(j, a[7]);
                    (o[0], o[1]) = (grown.kind.Count, grown.tri.Count);
                    j.at[Joints.Eye].To(o, 2);
                    j.at[Joints.Eye + 1].To(o, 5);
                    return 8;
                case Op.Grown:
                    int from = (int)a[1], many = (int)a[2];
                    switch (id)
                    {
                        case 0: return Copy(grown.place, x => x, from, many, o);
                        case 1: return Copy(grown.way, x => x, from, many, o);
                        case 2: return Copy(grown.bone, x => x, from, many, o);
                        case 3: return Copy(grown.weight, x => x, from, many, o);
                        case 4: return Copy(grown.kind, x => x, from, many, o);
                        default: return Copy(grown.tri, x => x, from, many, o);
                    }
            }
            return 0;
        }

        static int Copy<T>(List<T> list, Func<T, double> number, int from, int many, double[] o)
        {
            many = Math.Min(many, list.Count - from);
            for (var i = 0; i < many; i++) o[i] = number(list[from + i]);
            return many;
        }
        static V3[] Points(double[] a, ref int at, int count)
        {
            var points = new V3[count];
            for (var i = 0; i < count; i++, at += 3) points[i] = V3.At(a, at);
            return points;
        }
        static Look LookAt(double[] a, int i) => new Look { head = a[i], belly = a[i + 1], leg = a[i + 2], snout = a[i + 3], ear = a[i + 4], eye = a[i + 5], along = a[i + 6] };

        static Flock NewFlock(double[] a, ref int at)
        {
            var joints = new Joints(LookAt(a, at));
            at += 7;
            Points(a, ref at, Joints.Count).CopyTo(joints.at, 0);
            joints.skull = V3.At(a, at);
            var skin = new V3[(int)a[at + 3]];
            int[] kind = new int[skin.Length], main = new int[skin.Length];
            at += 4;
            for (var i = 0; i < skin.Length; i++, at += 5) (skin[i], kind[i], main[i]) = (V3.At(a, at), (int)Math.Round(a[at + 3]), (int)a[at + 4]);
            return new Flock(joints, skin, main, kind);
        }
    }
}
