// Global reference: level 125, FCS bonus 80 -> 1431000.
export const GLOBAL_ACCURACY_ABILITY_CAP = 1_431_000;

export function calculateGlobalGunAccuracyCapProgressPercent(seamanAdjAbility) {
    if (seamanAdjAbility >= GLOBAL_ACCURACY_ABILITY_CAP) return 100;
    return Math.min(99.9, Math.round(seamanAdjAbility / GLOBAL_ACCURACY_ABILITY_CAP * 1_000) / 10);
}
