import type { AquariumState, AquariumZoneId } from "../types";

export const MAX_EQUIPPED_COMPANIONS = 6;

export type AquariumZoneDefinition = {
  id: AquariumZoneId;
  requiredCompanions: number;
  /** 水彩海底場景背景圖路徑（900×675 WebP） */
  backdropImage: string;
};

export const AQUARIUM_ZONES: readonly AquariumZoneDefinition[] = [
  {
    id: "sunlit_shallows",
    requiredCompanions: 0,
    backdropImage: "art/zones/sunlit_shallows.webp",
  },
  {
    id: "pastel_coral",
    requiredCompanions: 3,
    backdropImage: "art/zones/pastel_coral.webp",
  },
  {
    id: "emerald_kelp",
    requiredCompanions: 6,
    backdropImage: "art/zones/emerald_kelp.webp",
  },
  {
    id: "aurora_abyss",
    requiredCompanions: 9,
    backdropImage: "art/zones/aurora_abyss.webp",
  },
] as const;

export type AquariumCompanionId =
  | "gray_shark_cat"
  | "clownfish_cat"
  | "turtle_cat"
  | "octopus_cat"
  | "orca_cat"
  | "otter_cat"
  | "seal_cat"
  | "penguin_cat"
  | "manta_cat"
  | "dolphin_cat"
  | "narwhal_cat"
  | "aurora_whale_cat";

export type AquariumCompanionDefinition = {
  id: AquariumCompanionId;
  requiredDays: number;
  image: string;
};

/**
 * 全部 12 隻海洋頭套貓咪皆為多變動作去背水彩實圖 WebP（384×384 透明背景）。
 */
export const AQUARIUM_COMPANIONS: readonly AquariumCompanionDefinition[] = [
  {
    id: "gray_shark_cat",
    requiredDays: 1,
    image: "art/companions/gray_shark_cat.webp",
  },
  {
    id: "clownfish_cat",
    requiredDays: 3,
    image: "art/companions/clownfish_cat.webp",
  },
  {
    id: "turtle_cat",
    requiredDays: 5,
    image: "art/companions/turtle_cat.webp",
  },
  {
    id: "octopus_cat",
    requiredDays: 7,
    image: "art/companions/octopus_cat.webp",
  },
  {
    id: "orca_cat",
    requiredDays: 9,
    image: "art/companions/orca_cat.webp",
  },
  {
    id: "otter_cat",
    requiredDays: 12,
    image: "art/companions/otter_cat.webp",
  },
  {
    id: "seal_cat",
    requiredDays: 15,
    image: "art/companions/seal_cat.webp",
  },
  {
    id: "penguin_cat",
    requiredDays: 18,
    image: "art/companions/penguin_cat.webp",
  },
  {
    id: "manta_cat",
    requiredDays: 21,
    image: "art/companions/manta_cat.webp",
  },
  {
    id: "dolphin_cat",
    requiredDays: 24,
    image: "art/companions/dolphin_cat.webp",
  },
  {
    id: "narwhal_cat",
    requiredDays: 27,
    image: "art/companions/narwhal_cat.webp",
  },
  {
    id: "aurora_whale_cat",
    requiredDays: 30,
    image: "art/companions/aurora_whale_cat.webp",
  },
] as const;

const ZONE_ID_SET = new Set<string>(AQUARIUM_ZONES.map((zone) => zone.id));
const COMPANION_ID_SET = new Set<string>(
  AQUARIUM_COMPANIONS.map((companion) => companion.id),
);

export const defaultAquariumState: AquariumState = {
  dailyProgress: {},
  activeZone: "sunlit_shallows",
  equippedCompanionIds: [],
  dismissedCompanionIds: [],
  lastSeenUnlockedCount: 0,
};

export function isAquariumZoneId(value: unknown): value is AquariumZoneId {
  return typeof value === "string" && ZONE_ID_SET.has(value);
}

export function isCompanionId(value: unknown): value is AquariumCompanionId {
  return typeof value === "string" && COMPANION_ID_SET.has(value);
}

export function getCompanionById(
  id: string,
): AquariumCompanionDefinition | undefined {
  return AQUARIUM_COMPANIONS.find((companion) => companion.id === id);
}

export function getZoneById(id: AquariumZoneId): AquariumZoneDefinition {
  return AQUARIUM_ZONES.find((zone) => zone.id === id) ?? AQUARIUM_ZONES[0];
}
