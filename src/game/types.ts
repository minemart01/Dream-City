export type BuildCategory =
  | 'roads'
  | 'farming'
  | 'buildings'
  | 'services'
  | 'world';

export type StructureKind =
  | 'road_street'
  | 'road_avenue'
  | 'farm_wheat'
  | 'farm_orchard'
  | 'farm_barn'
  | 'res_cottage'
  | 'res_townhouse'
  | 'res_apartment'
  | 'com_shop'
  | 'com_office'
  | 'svc_park'
  | 'infra_windmill'
  | 'infra_water_tower';

export type ActiveTool =
  | { mode: 'inspect' }
  | { mode: 'bulldoze' }
  | { mode: 'build'; kind: StructureKind };

export type WeatherType = 'sunny' | 'cloudy' | 'rain';

export type CameraPreset = 'isometric' | 'top' | 'street' | 'overview';

export type TileTerrain = 'grass' | 'water' | 'fertile';

export interface StructureCatalogItem {
  kind: StructureKind;
  name: string;
  category: Exclude<BuildCategory, 'world'>;
  cost: number;
  refundRatio: number;
  upkeepPerCycle: number;
  incomePerCycle: number;
  populationBonus: number;
  jobsBonus: number;
  width: number;
  depth: number;
  isRoad?: boolean;
  summary: string;
  accentHex: string;
}

export interface PlacedStructure {
  id: string;
  kind: StructureKind;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3; // 0, 90, 180, 270 degrees clockwise
  width: number;
  depth: number;
  placedAt: number;
  buildCost: number;
  level: number;
  placedBy?: string | null;
}

export interface CityTreeProp {
  id: string;
  x: number;
  z: number;
  scale: number;
  variant: 0 | 1 | 2;
}

export interface CityMetrics {
  treasury: number;
  population: number;
  jobs: number;
  roadCount: number;
  farmCount: number;
  buildingCount: number;
  serviceCount: number;
  netIncomePerCycle: number;
}

export interface CityWorldState {
  cityName: string;
  gridSize: number; // Total underlying grid (e.g. 40x40)
  unlockedRadius: number; // Playable half-extent from center (starts at 12 -> 24x24, expandable to 16 -> 32x32 and 20 -> 40x40)
  tileSize: number; // World units per grid tile (4 units)
  riverColumns: Record<number, number>; // Map gz -> river center gx
  structures: PlacedStructure[];
  metrics: CityMetrics;
  timeOfDay: number; // 0..24 hours (e.g. 10.5 = 10:30 AM)
  autoCycleTime: boolean;
  weather: WeatherType;
}

export interface ToastNotice {
  id: string;
  tone: 'success' | 'warning' | 'error' | 'info';
  message: string;
}

// ---------- Stage 2: Authentication, Persistence & 3-Player Multiplayer ----------

export type GameMode = 'solo' | 'multiplayer';

export type GraphicsQuality = 'low' | 'medium' | 'high';

export type AppLanguage = 'en' | 'hi' | 'es' | 'fr';

export type AvatarIconId =
  | 'city'
  | 'crown'
  | 'trees'
  | 'tractor'
  | 'building'
  | 'compass';

export interface UserSettings {
  theme: 'dark' | 'light';
  musicEnabled: boolean;
  sfxEnabled: boolean;
  graphicsQuality: GraphicsQuality;
  language: AppLanguage;
  cameraSpeed: number;
  invertZoom: boolean;
}

export interface PlayerProfile {
  id: string;
  email: string;
  displayName: string;
  avatarColor: string;
  avatarIcon?: AvatarIconId;
  personalBalance: number;
  totalActions: number;
  totalPlayTimeSeconds?: number;
  isOnline: boolean;
  lastSeenAt: string;
  createdAt?: string;
}

export interface CityMemberInfo {
  playerId: string;
  displayName: string;
  avatarColor: string;
  avatarIcon?: AvatarIconId;
  role: 'owner' | 'member';
  isOnline: boolean;
  lastActiveAt: string;
}

export interface CitySaveLogEntry {
  id: string;
  playerId: string | null;
  playerName?: string;
  saveVersion: number;
  actionType: string;
  summary: string;
  createdAt: string;
}

export interface CitySummary {
  id: string;
  name: string;
  inviteCode: string;
  ownerId: string;
  gameMode: GameMode;
  memberCount: number;
  maxPlayers: number;
  saveVersion: number;
  treasury: number;
  population: number;
  unlockedRadius: number;
  createdAt: string;
  lastPlayedAt: string;
  playTimeSeconds: number;
  status: 'new' | 'played';
  updatedAt: string;
}

export interface PersistentCitySession {
  cityId: string;
  inviteCode: string;
  ownerId: string;
  gameMode?: GameMode;
  maxPlayers?: number;
  playTimeSeconds?: number;
  saveVersion: number;
  schemaVersion: number;
  updatedAt: string;
  members: CityMemberInfo[];
  recentLogs: CitySaveLogEntry[];
  world: CityWorldState;
}

export interface SoloDeleteChallenge {
  challengeId: string;
  cityId: string;
  cityName: string;
  code: string;
  expiresAt: string;
  verified?: boolean;
}

export interface CityDeletionVote {
  playerId: string;
  displayName: string;
  avatarColor: string;
  decision: 'pending' | 'approved' | 'rejected';
  respondedAt: string | null;
}

export interface CityDeletionRequest {
  id: string;
  cityId: string;
  cityName: string;
  requestedBy: string;
  requesterName: string;
  status: 'pending' | 'approved' | 'rejected' | 'cancelled' | 'completed';
  createdAt: string;
  resolvedAt: string | null;
  votes: CityDeletionVote[];
}

export interface DeletionNotification {
  id: string;
  cityId: string;
  cityName: string;
  type: 'pending_approval' | 'approved_deleted' | 'rejected' | 'cancelled';
  message: string;
  createdAt: string;
  request?: CityDeletionRequest;
}

export type SaveSyncStatus =
  | 'local-only'
  | 'saved'
  | 'saving'
  | 'unsaved'
  | 'offline'
  | 'error';

export type PendingMutationAction =
  | {
      opId: string;
      type: 'build';
      kind: StructureKind;
      gx: number;
      gz: number;
      rotation: 0 | 1 | 2 | 3;
      structureId?: string;
    }
  | {
      opId: string;
      type: 'remove';
      structureId: string;
    }
  | {
      opId: string;
      type: 'expand_land';
      targetRadius: number;
    }
  | {
      opId: string;
      type: 'sync_settings';
      timeOfDay: number;
      autoCycleTime: boolean;
      weather: WeatherType;
    }
  | {
      opId: string;
      type: 'cycle_income';
      cycles: number;
    }
  | {
      opId: string;
      type: 'manual_save';
      timeOfDay: number;
      autoCycleTime: boolean;
      weather: WeatherType;
    };
