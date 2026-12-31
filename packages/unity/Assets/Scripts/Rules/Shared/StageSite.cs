// From packages/shared/src/stageSite.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class Spot
    {
        public double yaw;
    }

    public sealed partial class Recent
    {
        public Stage stage;
        public Site site;
        public Site @out;
    }

    public sealed partial class HereX
    {
        public List<string> sites;
    }

    public static class SharedStageSite
    {
        /// <summary>The id of the stopped car's prop in a traffic stop's site.</summary>
        internal const string CAR_ID = "sedan";

        /// <summary>Where a piece's (or a person's) offset is measured from, and which way the scene faces there.</summary>
        internal static Spot Anchor(Level level, Site site, string at)
        {
            var prop = site.adds?.props?.Find(p => p.id == (at == "suspectCar" ? CAR_ID : at));
            if (prop != null) return new Spot(prop.pos) { yaw = prop.rotY ?? 0 };
            var p1 = site.points?[at] ?? level.points[at];
            if (p1 == null) throw new Exception($"the stage uses \"{at}\", which place \"{site.id}\" doesn't have");
            return new Spot(p1) { yaw = site.yaw ?? 0 };
        }

        internal static Vec3 Shifted(Spot a, IStagePieceOff off = null)
        {
            off ??= new StagePieceOff();
            var s = V8.Sin(a.yaw);
            var c = V8.Cos(a.yaw);
            var x = off.x ?? 0;
            var z = off.z ?? 0;
            return new Vec3 { x = a.x + x * c + z * s, y = a.y + (off.y ?? 0), z = a.z - x * s + z * c };
        }

        /// <summary>The start point each person of a call is placed at.</summary>
        internal static string StartOf(IIncident incident, string who)
        {
            if (who == "driver") return incident.roles.driver.seat ?? "driverSeat";
            var n = Js.Exec(Js.Re(@"^extra(\d+)$", ""), who);
            if (n != null) return incident.roles.extras?.At(Js.Num(n.At(1)) - 1)?.start;
            return incident.civilians?.Find(c => c.id == who)?.start;
        }

        internal const double KEEP = 3;

        /// <summary>The last few dressed places, newest first. Few, because each keeps its own walking grid alive.</summary>
        internal static readonly List<Recent> recent = new List<Recent>();

        /// <summary>
        /// The place a call happens at with the call's own `stage` pieces standing in it. The same call at
        /// the same place gives the same object back, so the built scene is reused. A call with no stage
        /// gets the plain place.
        /// </summary>
        public static Site DressSite(Level level, Site site, IIncident incident)
        {
            var stage = incident.stage;
            if (site == null || stage == null) return site;
            var hit = recent.Find(r => r.stage == stage && r.site == site);
            if (hit != null) return hit.@out;
            bool Here(IHereX x) => x.sites == null || x.sites.Contains(site.id);
            var props = (site.adds?.props ?? new List<Prop>()).ConvertAll(
                p => stage.car != null
                && p.id == CAR_ID
                    ? new Prop(p) {
                        @params = Js.Make(new Table<object>(p.@params), o1 =>
                        {
                            o1.Merge(stage.car);
                        }),
                    }
                    : p
            );
            var solids = new List<IAabb>(site.adds?.solids ?? new List<IAabb>());
            var colliders = new List<Box>(site.adds?.colliders ?? new List<Box>());
            (stage.pieces ?? new List<StagePiece>()).ForAll(
                (piece, i) =>
                {
                    if (!Here(piece)) return;
                    var a = Anchor(level, site, piece.at);
                    var pos = Shifted(a, piece.off);
                    var rotY = a.yaw + (piece.rotY ?? 0);
                    var id = piece.id ?? $"piece{Js.Str(i)}";
                    props.Add(
                        new Prop {
                            kind = "set",
                            id = id,
                            pos = pos,
                            rotY = rotY,
                            @params = Js.Make(new Table<object>(piece.@params) { ["model"] = piece.kind }, o2 =>
                            {
                                if (Js.Truthy(piece.scale)) {
                                    o2["scale"] = piece.scale;
                                }
                                if (piece.gone == true) {
                                    o2["gone"] = true;
                                }
                                if (piece.at == "suspectCar"
                                && piece.off == null) {
                                    o2["rides"] = true;
                                }
                            }),
                        }
                    );
                    if (piece.solid == null) return;
                    // Collision boxes only lie along the map's axes: turned to the nearest quarter turn.
                    var turned = Math.Abs(Js.Round(rotY / (Math.PI / 2))) % 2 == 1;
                    var w = piece.solid.w;
                    var h = piece.solid.h;
                    var d = piece.solid.d;
                    var hx = (turned ? d : w) / 2;
                    var hz = (turned ? w : d) / 2;
                    solids.Add(new Aabb { minX = pos.x - hx, maxX = pos.x + hx, minZ = pos.z - hz, maxZ = pos.z + hz });
                    colliders.Add(
                        new Box {
                            center = new Vec3 { x = pos.x, y = pos.y + h / 2, z = pos.z },
                            half = new Vec3 { x = hx, y = h / 2, z = hz },
                            tag = "prop",
                        }
                    );
                }
            );
            var points = new Table<Vec3>(site.points);
            foreach (var (who, p) in (stage.people ?? new Table<StagePerson>()).Entries())
            {
                var start = StartOf(incident, who);
                if (!Js.Truthy(start) || !Here(p) || !Js.Truthy(p.at) && p.off == null) continue;
                // A bystander gets a spot of their own: several can share a start point, and it may be the way out.
                var suspect = who == "driver"
                || Js.Re(@"^extra\d+$", "").IsMatch(who);
                points[suspect ? start : SpotOf(who)] = Shifted(Anchor(level, site, p.at ?? start), p.off);
            }
            var @out = new Site(site) {
                points = points,
                adds = new SiteAdds(site.adds) { props = props, solids = solids, colliders = colliders },
            };
            recent.Insert(0, new Recent { stage = stage, site = site, @out = @out });
            recent.SetLength(Math.Min(recent.Count, KEEP));
            return @out;
        }

        /// <summary>The point where the stage has put this bystander.</summary>
        public static string SpotOf(string civilian) => $"spot:{civilian}";

        /// <summary>Everyone a call's stage and acts may name.</summary>
        public static List<string> StagePeople(IIncident inc) =>
            new List<string> {
                "driver",
                Js.Spread((inc.roles.extras ?? new List<IncidentRolesExtras>()).Map((_, i) => $"extra{Js.Str(i + 1)}")),
                Js.Spread((inc.civilians ?? new List<CivilianDef>()).ConvertAll(c => c.id)),
            };
    }
}
