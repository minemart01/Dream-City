import { LAND_EXPANSION_TIERS, STRUCTURE_CATALOG } from './catalog.ts';
import type {
  CityMetrics,
  CityTreeProp,
  CityWorldState,
  PendingMutationAction,
  PlacedStructure,
  StructureKind,
} from './types.ts';

export const TILE_SIZE = 4;
export const MAX_GRID_RADIUS = 20; // 40 x 40 tiles = 160 x 160 world units

export function getOrientedFootprint(
  kind: StructureKind,
  rotation: 0 | 1 | 2 | 3
): { width: number; depth: number } {
  const item = STRUCTURE_CATALOG[kind];
  if (rotation % 2 === 1) {
    return { width: item.depth, depth: item.width };
  }
  return { width: item.width, depth: item.depth };
}

export function gridToWorldCenter(
  gx: number,
  gz: number,
  width: number,
  depth: number,
  tileSize = TILE_SIZE
): { x: number; z: number } {
  return {
    x: (gx + width / 2) * tileSize,
    z: (gz + depth / 2) * tileSize,
  };
}

export function worldToGridCoord(
  wx: number,
  wz: number,
  tileSize = TILE_SIZE
): { gx: number; gz: number } {
  return {
    gx: Math.floor(wx / tileSize),
    gz: Math.floor(wz / tileSize),
  };
}

export function isRiverTile(
  gx: number,
  gz: number,
  riverColumns: Record<number, number>
): boolean {
  const center = riverColumns[gz];
  if (center === undefined) return false;
  return gx === center || gx === center + 1;
}

export function buildOccupancyMap(
  structures: PlacedStructure[]
): Map<string, PlacedStructure> {
  const map = new Map<string, PlacedStructure>();
  for (const s of structures) {
    for (let dx = 0; dx < s.width; dx++) {
      for (let dz = 0; dz < s.depth; dz++) {
        map.set(`${s.gx + dx},${s.gz + dz}`, s);
      }
    }
  }
  return map;
}

export function recomputeMetrics(
  structures: PlacedStructure[],
  treasury: number
): CityMetrics {
  let population = 0;
  let jobs = 0;
  let roadCount = 0;
  let farmCount = 0;
  let buildingCount = 0;
  let serviceCount = 0;
  let netIncomePerCycle = 0;

  for (const s of structures) {
    const item = STRUCTURE_CATALOG[s.kind];
    population += item.populationBonus;
    jobs += item.jobsBonus;
    netIncomePerCycle += item.incomePerCycle - item.upkeepPerCycle;

    if (item.category === 'roads') roadCount++;
    else if (item.category === 'farming') farmCount++;
    else if (item.category === 'buildings') buildingCount++;
    else if (item.category === 'services') serviceCount++;
  }

  return {
    treasury,
    population,
    jobs,
    roadCount,
    farmCount,
    buildingCount,
    serviceCount,
    netIncomePerCycle,
  };
}

export function canPlaceStructure(
  state: CityWorldState,
  kind: StructureKind,
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3
): { ok: boolean; reason?: string } {
  const item = STRUCTURE_CATALOG[kind];
  const { width, depth } = getOrientedFootprint(kind, rotation);
  const minBound = -state.unlockedRadius;
  const maxBound = state.unlockedRadius;

  if (
    gx < minBound ||
    gz < minBound ||
    gx + width > maxBound ||
    gz + depth > maxBound
  ) {
    return { ok: false, reason: 'Outside unlocked city boundary — expand land first.' };
  }

  if (state.metrics.treasury < item.cost) {
    return { ok: false, reason: `Need ₹${item.cost.toLocaleString('en-IN')} to build ${item.name}.` };
  }

  const occupancy = buildOccupancyMap(state.structures);

  for (let dx = 0; dx < width; dx++) {
    for (let dz = 0; dz < depth; dz++) {
      const tx = gx + dx;
      const tz = gz + dz;
      const onRiver = isRiverTile(tx, tz, state.riverColumns);
      if (onRiver && !item.isRoad) {
        return { ok: false, reason: 'Only roads can bridge across the river.' };
      }

      const existing = occupancy.get(`${tx},${tz}`);
      if (existing) {
        // Allow upgrading/swapping road type in place if different road kind
        if (item.isRoad && STRUCTURE_CATALOG[existing.kind].isRoad && existing.kind !== kind) {
          continue;
        }
        return { ok: false, reason: 'Tile is already occupied.' };
      }
    }
  }

  return { ok: true };
}

export function makeStructureId(
  kind: StructureKind,
  gx: number,
  gz: number
): string {
  const rand = Math.random().toString(36).slice(2, 8);
  return `str_${kind}_${gx}_${gz}_${Date.now()}_${rand}`;
}

export function placeStructureInState(
  state: CityWorldState,
  kind: StructureKind,
  gx: number,
  gz: number,
  rotation: 0 | 1 | 2 | 3,
  explicitId?: string
): { nextState: CityWorldState; placed: PlacedStructure } | null {
  const check = canPlaceStructure(state, kind, gx, gz, rotation);
  if (!check.ok) return null;

  const item = STRUCTURE_CATALOG[kind];
  const { width, depth } = getOrientedFootprint(kind, rotation);

  let nextStructures = [...state.structures];
  // If replacing a road kind with another road kind at (gx, gz), remove old road first
  if (item.isRoad) {
    nextStructures = nextStructures.filter(
      (s) => !(s.gx === gx && s.gz === gz && STRUCTURE_CATALOG[s.kind].isRoad)
    );
  }

  const placed: PlacedStructure = {
    id: explicitId || makeStructureId(kind, gx, gz),
    kind,
    gx,
    gz,
    rotation,
    width,
    depth,
    placedAt: Date.now(),
    buildCost: item.cost,
    level: 1,
  };

  nextStructures.push(placed);
  const nextTreasury = state.metrics.treasury - item.cost;

  return {
    placed,
    nextState: {
      ...state,
      structures: nextStructures,
      metrics: recomputeMetrics(nextStructures, nextTreasury),
    },
  };
}

export function removeStructureInState(
  state: CityWorldState,
  structureId: string
): { nextState: CityWorldState; removed: PlacedStructure; refund: number } | null {
  const target = state.structures.find((s) => s.id === structureId);
  if (!target) return null;

  const item = STRUCTURE_CATALOG[target.kind];
  const refund = Math.round(target.buildCost * item.refundRatio);
  const nextStructures = state.structures.filter((s) => s.id !== structureId);
  const nextTreasury = state.metrics.treasury + refund;

  return {
    removed: target,
    refund,
    nextState: {
      ...state,
      structures: nextStructures,
      metrics: recomputeMetrics(nextStructures, nextTreasury),
    },
  };
}

export function applyMutationActionToWorld(
  state: CityWorldState,
  action: PendingMutationAction
): { nextState: CityWorldState; applied: boolean; reason?: string } {
  if (action.type === 'build') {
    const check = canPlaceStructure(
      state,
      action.kind,
      action.gx,
      action.gz,
      action.rotation
    );
    if (!check.ok) {
      return { nextState: state, applied: false, reason: check.reason };
    }
    const res = placeStructureInState(
      state,
      action.kind,
      action.gx,
      action.gz,
      action.rotation,
      action.structureId
    );
    if (!res) {
      return {
        nextState: state,
        applied: false,
        reason: 'Could not place structure.',
      };
    }
    return { nextState: res.nextState, applied: true };
  }

  if (action.type === 'remove') {
    const res = removeStructureInState(state, action.structureId);
    if (!res) {
      return {
        nextState: state,
        applied: false,
        reason: 'Structure was already removed.',
      };
    }
    return { nextState: res.nextState, applied: true };
  }

  if (action.type === 'expand_land') {
    const currentIdx = LAND_EXPANSION_TIERS.findIndex(
      (t) => t.radius === state.unlockedRadius
    );
    const nextTier = LAND_EXPANSION_TIERS[currentIdx + 1];
    if (!nextTier || nextTier.radius !== action.targetRadius) {
      return {
        nextState: state,
        applied: false,
        reason: 'Land expansion tier already applied.',
      };
    }
    if (state.metrics.treasury < nextTier.cost) {
      return {
        nextState: state,
        applied: false,
        reason: 'Insufficient treasury for land expansion.',
      };
    }
    return {
      applied: true,
      nextState: {
        ...state,
        unlockedRadius: nextTier.radius,
        metrics: {
          ...state.metrics,
          treasury: state.metrics.treasury - nextTier.cost,
        },
      },
    };
  }

  if (action.type === 'cycle_income') {
    const cycles = Math.max(1, Math.min(5, Math.floor(Number(action.cycles) || 1)));
    const delta = state.metrics.netIncomePerCycle * cycles;
    return {
      applied: true,
      nextState: {
        ...state,
        metrics: {
          ...state.metrics,
          treasury: Math.max(0, state.metrics.treasury + delta),
        },
      },
    };
  }

  if (action.type === 'sync_settings' || action.type === 'manual_save') {
    return {
      applied: true,
      nextState: {
        ...state,
        timeOfDay: action.timeOfDay,
        autoCycleTime: action.autoCycleTime,
        weather: action.weather,
      },
    };
  }

  return { nextState: state, applied: false, reason: 'Unknown mutation action.' };
}

export function applyMutationQueueToWorld(
  baseWorld: CityWorldState,
  queue: PendingMutationAction[]
): CityWorldState {
  let current = baseWorld;
  for (const op of queue) {
    const res = applyMutationActionToWorld(current, op);
    if (res.applied) {
      current = res.nextState;
    }
  }
  return current;
}

export function computeRoadMask(
  gx: number,
  gz: number,
  roadCoords: Set<string>
): number {
  let mask = 0;
  if (roadCoords.has(`${gx},${gz - 1}`)) mask |= 1; // North (-Z)
  if (roadCoords.has(`${gx + 1},${gz}`)) mask |= 2; // East (+X)
  if (roadCoords.has(`${gx},${gz + 1}`)) mask |= 4; // South (+Z)
  if (roadCoords.has(`${gx - 1},${gz}`)) mask |= 8; // West (-X)
  return mask;
}

export function createInitialCityState(): CityWorldState {
  // Gentle meandering river along the eastern valley
  const riverColumns: Record<number, number> = {};
  for (let gz = -26; gz <= 26; gz++) {
    riverColumns[gz] = Math.round(6 + Math.sin(gz * 0.16) * 1.4);
  }

  const starter: PlacedStructure[] = [];
  let seq = 1;
  const add = (
    kind: StructureKind,
    gx: number,
    gz: number,
    rotation: 0 | 1 | 2 | 3 = 0
  ) => {
    const item = STRUCTURE_CATALOG[kind];
    const { width, depth } = getOrientedFootprint(kind, rotation);
    starter.push({
      id: `starter_${seq++}_${kind}`,
      kind,
      gx,
      gz,
      rotation,
      width,
      depth,
      placedAt: 0,
      buildCost: item.cost,
      level: 1,
    });
  };

  // Main East-West avenue (including bridge across river at gx = 6,7)
  for (let gx = -7; gx <= 9; gx++) {
    add(gx >= -3 && gx <= 4 ? 'road_avenue' : 'road_street', gx, 0, 0);
  }
  // North-South village lane
  for (let gz = -4; gz <= 4; gz++) {
    if (gz !== 0) add('road_street', -2, gz, 0);
  }
  // Farm spur road
  for (let gz = 1; gz <= 3; gz++) {
    add('road_street', 3, gz, 0);
  }

  // Starter Farmland on fertile flats
  add('farm_wheat', 0, -4, 0);
  add('farm_wheat', 2, -4, 0);
  add('farm_barn', 0, -2, 0);
  add('farm_orchard', 4, 1, 0);

  // Starter Rural Settlement & Services
  add('res_cottage', -4, -1, 0);
  add('res_cottage', -5, -1, 0);
  add('res_townhouse', -3, 1, 2);
  add('com_shop', -1, 1, 2);
  add('svc_park', -5, 1, 0);
  add('infra_windmill', -7, -3, 0);
  add('infra_water_tower', 3, -2, 0);

  const startingTreasury = 48500;

  return {
    cityName: 'Dream City',
    gridSize: MAX_GRID_RADIUS * 2,
    unlockedRadius: 12,
    tileSize: TILE_SIZE,
    riverColumns,
    structures: starter,
    metrics: recomputeMetrics(starter, startingTreasury),
    timeOfDay: 10.5, // Sunny morning
    autoCycleTime: false,
    weather: 'sunny',
  };
}

export function generateValleyTrees(state: CityWorldState): CityTreeProp[] {
  const occupancy = buildOccupancyMap(state.structures);
  const trees: CityTreeProp[] = [];
  const outerMax = 28;

  for (let gz = -outerMax; gz < outerMax; gz++) {
    for (let gx = -outerMax; gx < outerMax; gx++) {
      if (isRiverTile(gx, gz, state.riverColumns)) continue;
      // Keep riverbank clear by 1 tile on either side for clean visuals
      const rc = state.riverColumns[gz];
      if (rc !== undefined && (gx === rc - 1 || gx === rc + 2)) continue;
      if (occupancy.has(`${gx},${gz}`)) continue;

      // Deterministic pseudo-random distribution
      const hash = Math.abs(Math.sin(gx * 12.9898 + gz * 78.233) * 43758.5453);
      const frac = hash - Math.floor(hash);

      const insidePlayable =
        gx >= -state.unlockedRadius &&
        gx < state.unlockedRadius &&
        gz >= -state.unlockedRadius &&
        gz < state.unlockedRadius;

      // Sparse scenic trees inside playable area, lush forest perimeter outside
      const threshold = insidePlayable ? 0.94 : 0.62;
      if (frac > threshold) {
        const jitterX = (((hash * 17) % 1) - 0.5) * 1.4;
        const jitterZ = (((hash * 31) % 1) - 0.5) * 1.4;
        trees.push({
          id: `tree_${gx}_${gz}`,
          x: (gx + 0.5) * TILE_SIZE + jitterX,
          z: (gz + 0.5) * TILE_SIZE + jitterZ,
          scale: 0.85 + ((hash * 7) % 0.45),
          variant: (Math.floor(hash * 10) % 3) as 0 | 1 | 2,
        });
      }
    }
  }

  return trees;
}
