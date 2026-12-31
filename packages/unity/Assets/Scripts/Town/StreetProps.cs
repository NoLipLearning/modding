using System;
using System.Collections.Generic;
using PaidLeave.Sim;
using PaidLeave.Three;
using static PaidLeave.Town.Batches;
using static PaidLeave.Town.Style;
using Regex = System.Text.RegularExpressions.Regex;
using RegexOptions = System.Text.RegularExpressions.RegexOptions;

namespace PaidLeave.Town
{
    using Side = PaidLeave.Three.Side;
    public static partial class StreetProps
    {
        internal static readonly JsMap<string, MeshToonMaterial> paints = new JsMap<string, MeshToonMaterial>();
        /// The shared white material that takes its colour from the corners, for props seen from both sides or one.
        internal static MeshToonMaterial PropPaint(bool flat, Side side)
        {
            var key = $"{Js.Str(flat)}:{Js.Str(side)}";
            var m = paints.Get(key);
            if (m == null)
            {
                m = ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = !flat, side = side });
                m.vertexColors = true;
                paints.Set(key, m);
            }
            return m;
        }
        internal static MeshToonMaterial lampPaint;
        /// Lamps and screens of props, each shining in the colour in its corners (`loadStreetProp` gives them 1.2).
        internal static MeshToonMaterial Shining()
        {
            if (lampPaint != null)
                return lampPaint;
            var m = ToonUnique(new ToonOpts { color = 0xffffff, raw = true, side = Side.Double });
            m.vertexColors = true;
            m.self = new double[] { 0, 0, 1.2, 0, 0 };
            return (lampPaint = m);
        }
        internal static bool IsLamp(Material m) => new Regex(@"^(lamp_|screen)").Test(m.name) && m.map == null && m.emissiveMap == null && !m.transparent;
        /// Street props that never move, glued together. Each comes out of Blender in three to eight colours, and
        /// every colour of every bench and bin was a draw of its own: half of what a view of Main Street cost.
        /// Here all the plain colours in a map tile are one draw and all the lamps and screens another; glass keeps its own material.
        public static void GlueProps(List<Object3D> placed, Object3D root)
        {
            var piles = new JsMap<Material, List<BufferGeometry>>();
            foreach (var prop in placed)
            {
                prop.UpdateMatrixWorld(true);
                prop.Traverse(o =>
                    {
                        var m = o as Mesh;
                        if (!(m is Mesh) || !m.visible || Js.IsList(m.material))
                            return;
                        bool? flat = PlainFlat(m.material, m.material.side);
                        var own = m.material;
                        var lamp = flat == null && IsLamp(own);
                        Material mat = lamp ? Shining() : flat == null ? own : (Material)PropPaint(flat.Value, own.side);
                        // A copy: the shape itself is shared by every prop of this kind.
                        var g = PlainCopy(m.geometry).ApplyMatrix4(m.matrixWorld);
                        if (lamp || flat != null)
                            Paint(g, own.color);
                        var pile = piles.Get(mat);
                        if (pile != null)
                            pile.Push(g);
                        else
                            piles.Set(mat, new List<BufferGeometry> { g });
                });
            }
            foreach (var (mat, geos) in piles)
            {
                foreach (var tile in Tiles(geos, mat.transparent ? double.PositiveInfinity : 0))
                {
                    BufferGeometry merged = tile.Count == 1 ? tile[0] : BufferGeometry.Merge(tile);
                    if (merged == null)
                        continue;
                    var m = new Mesh(merged, mat);
                    m.name = "streetProps";
                    m.castShadow = m.receiveShadow = true;
                    root.Add(m);
                }
            }
        }
        /// Like `propPaint`, and each corner also carries the light it gives off itself. A new one for every level, because
        /// daylight turns the glow of a level's materials down for good (`dimLit`).
        internal static MeshToonMaterial GlowPaint(bool flat)
        {
            var m = ToonUnique(new ToonOpts { color = 0xffffff, raw = true, smooth = !flat, emissive = 0xffffff, emissiveIntensity = 1 });
            m.vertexColors = true;
            m.self = new double[] { 0, 1, 0, 0, 0 };
            return m;
        }
        /// From here on nobody can make out a can on the sidewalk (m, from the middle of its map tile).
        public static readonly double LITTER_FAR = 80;
        /// The bottles, cans and lost phones on the sidewalks. They were a draw for every colour in every map tile, seen
        /// from anywhere: a quarter of what a street view cost. Now one draw a tile, and none for the far ones.
        public static void GlueLitter(List<StreetPropsPart> parts, Object3D root)
        {
            var piles = new JsMap<Material, List<BufferGeometry>>();
            var glows = new JsMap<bool, Material>();
            foreach (var each_ in parts)
            {
                var mat = each_.mat;
                var geo = each_.geo;
                bool? flat = PlainFlat(mat, Side.Front, true);
                var own = mat as MeshToonMaterial;
                var g = PlainCopy(geo);
                if (flat != null)
                {
                    Paint(g, own.emissive.Clone().MultiplyScalar(own.emissiveIntensity));
                    g.SetAttribute("glow", g.attributes["color"]);
                    Paint(g, own.color);
                }
                if (flat != null && !glows.Has(flat.Value))
                    glows.Set(flat.Value, GlowPaint(flat.Value));
                Material to = flat == null ? mat : glows.Get(flat.Value);
                var pile = piles.Get(to);
                if (pile != null)
                    pile.Push(g);
                else
                    piles.Set(to, new List<BufferGeometry> { g });
            }
            foreach (var (mat, geos) in piles)
            {
                foreach (var tile in Tiles(geos, 0))
                {
                    var merged = BufferGeometry.Merge(tile);
                    if (merged == null)
                        continue;
                    var m = new Mesh(merged, mat);
                    m.name = "litter";
                    m.castShadow = m.receiveShadow = !mat.transparent;
                    root.Add(RoomUpClose(m, LITTER_FAR));
                }
            }
        }
        /// From here on a furnished room is empty: at this distance its window is a few pixels (m, from its middle).
        public static readonly double ROOM_FAR = 60;
        /// Set pieces that are the inside of a building with walls of its own (`setKit.ts`).
        public static readonly JsSet<string> ROOMS = new JsSet<string>(new List<string> { "stationWest", "stationLobby", "stationEast", "courtRoom", "courtChambers",
            "jailRoom", "bankLobby", "bankTellers", "bankOffice", "bankVault", "queueRope" });
        /// Something whose own (0, 0, 0) is where it stands, not drawn from further than `far`.
        public static LOD UpClose(Object3D thing, double? farIn = null)
        {
            var far = farIn ?? ROOM_FAR;
            var lod = new LOD().AddLevel(thing, 0, 0.06).AddLevel(new Group(), far, 0.06);
            return lod;
        }
        /// Wraps a placed room so that it is not drawn from far away; three.js picks for each camera by itself.
        public static LOD RoomUpClose(Object3D room, double? farIn = null)
        {
            var far = farIn ?? ROOM_FAR;
            room.UpdateMatrixWorld(true);
            var mid = new Box3().SetFromObject(room).GetCenter(new Vector3());
            var near = new Group().Add(room);
            var lod = UpClose(near, far);
            lod.position.Set(mid.x, 1.4, mid.z);
            near.position.Copy(lod.position).Negate();
            return lod;
        }
    }

    public sealed class StreetPropsPart
    {
        public Material mat;
        public BufferGeometry geo;
    }

}
