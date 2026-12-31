using System;
using System.Collections.Generic;

namespace PaidLeave.Three
{
    // What is drawn beyond the town and people (Skins.cs): a camera, pictures that face you, flocks and clouds.

    public class PerspectiveCamera : Object3D
    {
        public double fov = 50, aspect = 1, near = 0.1, far = 2000;
        public PerspectiveCamera(double fov = 50, double aspect = 1, double near = 0.1, double far = 2000) { (this.fov, this.aspect, this.near, this.far) = (fov, aspect, near, far); }
        public void UpdateProjectionMatrix() { }
        protected override Object3D Blank() => new PerspectiveCamera(fov, aspect, near, far);
    }

    /// A picture that always faces you.
    public class Sprite : Mesh
    {
        static readonly BufferGeometry Square = MakeSquare();
        static BufferGeometry MakeSquare()
        {
            var g = new BufferGeometry();
            g.SetIndex(new List<int> { 0, 1, 2, 0, 2, 3 });
            g.SetAttribute("position", new BufferAttribute(new[] { -0.5f, -0.5f, 0, 0.5f, -0.5f, 0, 0.5f, 0.5f, 0, -0.5f, 0.5f, 0 }, 3));
            g.SetAttribute("uv", new BufferAttribute(new[] { 0f, 0, 1, 0, 1, 1, 0, 1 }, 2));
            return g;
        }
        public Sprite(Material material = null) : base(Square, material) { }
        protected override Object3D Blank() => new Sprite(material);
    }

    /// Many of one shape, each a row in a table of bones (raccoons).
    public class Flock : Mesh
    {
        /// Which row each of them is, and how many there are now.
        public float[] rows = Array.Empty<float>();
        public int count, wide, high, version;
        /// Four numbers to a dot, `wide` by `high`.
        public float[] table;
        /// Numbers for the coat, by the name the shader knows them by.
        public readonly Dictionary<string, double[]> coat = new Dictionary<string, double[]>();
        public Flock(BufferGeometry geometry = null, Material material = null) : base(geometry, material) { }
    }

    /// The painters of their own: 1 the light a fire throws on the ground, 2 a cloud (dye, smoke), 3 pepper spray on the lens.
    public class ArtMaterial : Material
    {
        public readonly int art;
        public Color dark = new Color(), light = new Color();
        public double sting;
        public ArtMaterial(int art) { this.art = art; }
    }
}
