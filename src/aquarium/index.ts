export { isValidDateKey } from "../utils/date";
export {
  AQUARIUM_COMPANIONS,
  AQUARIUM_ZONES,
  defaultAquariumState,
  getCompanionById,
  getZoneById,
  isAquariumZoneId,
  isCompanionId,
  MAX_EQUIPPED_COMPANIONS,
  type AquariumCompanionDefinition,
  type AquariumCompanionId,
  type AquariumZoneDefinition,
} from "./catalog";
export {
  computeAquariumStats,
  computeNextCompanionProgress,
  computeStreaks,
  getCompletedDayKeys,
  getLoggedDayKeys,
  type AquariumStats,
} from "./stats";
export {
  createAquariumStateFromRecords,
  findNewlyUnlockedCompanion,
  reconcileAquariumProgress,
  syncAquariumForDates,
} from "./sync";
