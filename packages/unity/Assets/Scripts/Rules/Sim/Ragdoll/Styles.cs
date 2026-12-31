// From packages/sim/src/ragdoll/styles.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class RagdollStyles
    {
        /// <summary>The "floppy" style; must stay equal to content/physics/ragdoll.json (a test checks).</summary>
        public static readonly RagdollStyle DEFAULT_RAGDOLL_STYLE = new RagdollStyle {
            impulse = 1.8,
            gravity = 1,
            damping = 0.992,
            limitLoose = 0.25,
            bounce = 0.15,
            spin = 0.6,
            twitch = 1,
            stiffDuration = 0.9,
            maxSpeed = 12,
            dramaChance = 0.3,
            dramaBoost = 2.6,
        };
    }
}
