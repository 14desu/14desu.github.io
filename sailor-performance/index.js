export {
    calculateSailorPerformance,
    calculateShipPerformance,
    MAX_SHIP_SAILORS,
    PERFORMANCE_ABILITY_KEYS,
    PERFORMANCE_SCHEMA_VERSION,
} from "./calculate.js?v=20261215-v2";

export * from "./formulas/index.js?v=20261215-v2";
export { calculateSailorWeightKg, calculateShipSailorWeightKg } from "./formulas/sailor-weight.js?v=20261031-v1";
