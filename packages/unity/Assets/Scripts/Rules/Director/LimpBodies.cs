// From packages/director/src/limpBodies.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public sealed partial class ListAll
    {
        public List<double> body;
        public List<double> ragdoll;
    }

    public static class DirectorLimpBodies
    {
        /// <summary>The neck and the hips in a limp body's list of numbers (x, y, z).</summary>
        public const double NECK = 3;

        public const double HIPS = 6;

        /// <summary>Everybody lying about as a limp body, whoever they are.</summary>
        public static IEnumerable<(string, List<double>)> LimpBodies(TypesFrame f)
        {
            List<(string, List<double>)> List(string name, List<IListAll> all = null)
            {
                all ??= new List<IListAll>();
                return all.FlatMap(
                    (x, i) =>
                    {
                        var b = x?.body ?? x?.ragdoll;
                        return b != null
                            ? new List<(string, List<double>)> { ($"{name}:{Js.Str(i)}", b) }
                            : new List<(string, List<double>)>();
                    }
                );
            }
            foreach (var each1 in List(
                "officer",
                new List<IListAll> {
                    f.officer,
                    Js.Spread((f.others ?? new List<OfficerFrame>()).ConvertAll<IListAll>(x2 => x2)),
                }
            )) yield return each1;
            foreach (var each3 in List(
                "suspect",
                new List<IListAll> {
                    f.driver,
                    Js.Spread((f.extras ?? new List<SightRulesBody>()).ConvertAll<IListAll>(x4 => x4)),
                }
            )) yield return each3;
            foreach (var each5 in List("civ", f.civilians?.ConvertAll<IListAll>(x6 => x6))) yield return each5;
            foreach (var each7 in List("walker", f.walkers?.ConvertAll<IListAll>(x8 => x8))) yield return each7;
            foreach (var each9 in List("medic", f.ems?.medics?.ConvertAll<IListAll>(x10 => x10))) yield return each9;
            foreach (var each11 in List("handler", new List<IListAll> { f.k9?.handler })) yield return each11;
            foreach (var m in f.fireCrew?.men ?? new List<FrameFireCrewMen>())
                if (m.body != null) yield return ($"fire:{Js.Str(m.i)}", m.body);
        }
    }
}
