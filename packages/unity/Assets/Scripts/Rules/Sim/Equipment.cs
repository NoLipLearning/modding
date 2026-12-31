// From packages/sim/src/equipment.ts
using System;
using System.Collections.Generic;
using System.Text.RegularExpressions;

namespace PaidLeave.Sim
{
    public static class EquipmentRules
    {
        /// <summary>Default loadout numbers; must stay equal to content/equipment/default.json (a test checks).</summary>
        public static readonly Equipment DEFAULT_EQUIPMENT = new Equipment {
            pistol = new EquipmentPistol {
                magSize = 15,
                mags = 5,
                fireInterval = 0.16,
                reloadTime = 1.6,
                reloadReadyAt = 1.3,
                spreadHip = 0.05,
                spreadAim = 0.004,
                spreadMove = 0.012,
                range = 250,
                damage = new EquipmentPistolDamage { head = 160, torso = 42, arm = 20, leg = 26 },
            },
            taser = new EquipmentTaser {
                spareCartridges = 4,
                range = 9,
                fireInterval = 0.5,
                reloadTime = 2,
                reloadReadyAt = 1.8,
                tasedFor = 5.5,
            },
            pepper = new EquipmentPepper { charges = 5, range = 3.4, cone = 0.32, fireInterval = 1.2 },
            beanbag = new EquipmentBeanbag {
                shells = 5,
                spareShells = 10,
                fireInterval = 0.9,
                shellTime = 0.5,
                spread = 0.01,
                range = 40,
                knockDownRange = 15,
                downFor = 4,
                headDamage = 70,
            },
            shotgun = new EquipmentShotgun {
                shells = 6,
                spareShells = 18,
                fireInterval = 1,
                shellTime = 0.5,
                pellets = 8,
                cone = 0.04,
                range = 60,
                damage = new EquipmentPistolDamage { head = 48, torso = 24, arm = 12, leg = 14 },
                falloff = new List<double> { 8, 20 },
                farScale = 0.25,
                limbRange = 4,
            },
            rifle = new EquipmentRifle {
                magSize = 20,
                mags = 4,
                fireInterval = 0.25,
                reloadTime = 2.2,
                reloadReadyAt = 1.8,
                spreadHip = 0.03,
                spreadAim = 0.001,
                spreadMove = 0.02,
                range = 400,
                damage = new EquipmentPistolDamage { head = 480, torso = 126, arm = 60, leg = 78 },
                pierce = new EquipmentRiflePierce {
                    tags = new List<string> { "door", "furniture", "car", "fence", "wall:inner", "person" },
                    max = 2,
                    keep = 0.6,
                },
            },
            suspectPistol = new EquipmentSuspectPistol {
                damage = new List<double> { 24, 36 },
                fireInterval = new List<double> { 0.75, 1.4 },
                baseHit = 0.62,
                hitFalloff = 0.022,
                movingPenalty = 0.16,
                crouchPenalty = 0.12,
                hitRange = new List<double> { 0.12, 0.8 },
            },
        };
    }
}
