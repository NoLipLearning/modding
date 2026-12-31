using System.Collections.Generic;

namespace PaidLeave.GameSound
{
    /// Something the rules say happened, as far as it can be heard (the names are those of shared/src/events.ts).
    public sealed class Happening
    {
        public string type;
        /// Seconds into the call.
        public double t;
        /// Whose doing it is (an officer's number).
        public int? oi;
        public V3? at, pos, p;
        public string id, cue, how, phase, kind, by, who, target, what, words, later, to;
        public bool dead, burst, body, hit, hard, held;
        public int? man, si;
        public int n, left;
        public double dur;
    }

    /// What of one moment makes a steady noise. Whatever is null isn't there.
    public sealed class Around
    {
        public sealed class Drone { public V3 pos; public double? fixing; }
        public sealed class Fire { public double x, y, z; public bool own; public double? @out; }
        public sealed class Tyre { public double x, z, speed; }
        public sealed class Mess { public string kind; public double age, x, z; }
        public sealed class Jet { public double x, z; public int man; }
        /// A racing drone. The first one's also has what they all share.
        public class Flight { public V3 pos; public double throttle, snow, speed; public bool dead, off; }
        public sealed class Fpv : Flight { public string phase; public double battery; public List<Flight> wing; }
        /// `list`: ten numbers for each one (id, kind, place, speed, state, ...).
        public sealed class Swarm { public string phase; public double at, hp; public int n; public double[] list; public bool gens, deluge; }

        public double t;
        public List<Drone> fleet;
        public List<Fire> fires;
        public List<Tyre> tyres;
        public bool foamy;
        public List<Mess> mess;
        public List<Jet> jets;
        public Fpv fpv;
        public Swarm swarm;
    }

    /// A thing of a call's scene that can be heard, and what an act last did to it.
    public sealed class Piece { public string id, model; public V3 pos; }
    public sealed class PieceState { public string set; public double t; }

    public sealed class Car
    {
        public V3 pos;
        public double yaw, speed, drift;
        /// The handbrake is on; the siren is.
        public bool hand, siren;
    }

    /// Somebody who is falling or down: how high their neck is, and where their hips are.
    public struct Falling { public string id; public double neck; public V3 hips; }
}
