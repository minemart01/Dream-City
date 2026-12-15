import 'dotenv/config';
import express, { type NextFunction, type Request, type Response } from 'express';
import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import path from 'path';
import crypto from 'crypto';
import { fileURLToPath } from 'url';
import { LAND_EXPANSION_TIERS, STRUCTURE_CATALOG } from './src/game/catalog.ts';
import {
  ALLOWED_AVATAR_ICONS,
  ALLOWED_AVATAR_PALETTE,
  evaluateMultiplayerDeletionVotes,
  normalizeGameMode,
  resolveWorldStatus,
  SOLO_DELETE_TTL_MS,
  validateSoloChallengeInput,
} from './src/game/deletionLogic.ts';
import type {
  AvatarIconId,
  CityDeletionRequest,
  CityDeletionVote,
  CityMemberInfo,
  CitySaveLogEntry,
  CitySummary,
  CityWorldState,
  DeletionNotification,
  PendingMutationAction,
  PersistentCitySession,
  PlacedStructure,
  PlayerProfile,
  SoloDeleteChallenge,
  StructureKind,
  WeatherType,
} from './src/game/types.ts';
import {
  canPlaceStructure,
  createInitialCityState,
  placeStructureInState,
  recomputeMetrics,
  removeStructureInState,
} from './src/game/worldState.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT || 3000);
const SUPABASE_URL =
  process.env.SUPABASE_URL || process.env.VITE_SUPABASE_URL || '';
const SUPABASE_SERVICE_ROLE_KEY = process.env.SUPABASE_SERVICE_ROLE_KEY || '';
const SUPABASE_ANON_KEY =
  process.env.SUPABASE_ANON_KEY || process.env.VITE_SUPABASE_ANON_KEY || '';

const isSupabaseAdminReady = Boolean(SUPABASE_URL && SUPABASE_SERVICE_ROLE_KEY);
const isSupabaseClientReady = Boolean(SUPABASE_URL && SUPABASE_ANON_KEY);

const supabaseAdmin: SupabaseClient | null = isSupabaseAdminReady
  ? createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
      auth: {
        persistSession: false,
        autoRefreshToken: false,
      },
    })
  : null;

interface AuthedRequest extends Request {
  authUser?: User;
}

const AVATAR_PALETTE = [
  '#38bdf8',
  '#34d399',
  '#fbbf24',
  '#f472b6',
  '#a78bfa',
  '#fb7185',
];

function pickAvatarColor(userId: string): string {
  let sum = 0;
  for (let i = 0; i < userId.length; i++) sum += userId.charCodeAt(i);
  return AVATAR_PALETTE[sum % AVATAR_PALETTE.length];
}

function generateInviteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const bytes = crypto.randomBytes(6);
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `DC-${code}`;
}

function generateSoloDeleteCode(): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let code = '';
  for (let i = 0; i < 6; i++) {
    code += alphabet[crypto.randomInt(0, alphabet.length)];
  }
  return code;
}

function isValidWeather(w: unknown): w is WeatherType {
  return w === 'sunny' || w === 'cloudy' || w === 'rain';
}

function isValidStructureKind(kind: unknown): kind is StructureKind {
  return typeof kind === 'string' && kind in STRUCTURE_CATALOG;
}

function isValidRotation(rot: unknown): rot is 0 | 1 | 2 | 3 {
  return rot === 0 || rot === 1 || rot === 2 || rot === 3;
}

function isSafeStructureId(id: unknown): id is string {
  return typeof id === 'string' && /^[A-Za-z0-9_-]{6,100}$/.test(id);
}

const cityMutationLocks = new Map<string, Promise<void>>();

async function withCityMutationLock<T>(
  cityId: string,
  task: () => Promise<T>
): Promise<T> {
  const prev = cityMutationLocks.get(cityId) ?? Promise.resolve();
  let release!: () => void;
  const current = new Promise<void>((resolve) => {
    release = resolve;
  });
  cityMutationLocks.set(cityId, current);
  await prev;
  try {
    return await task();
  } finally {
    release();
    if (cityMutationLocks.get(cityId) === current) {
      cityMutationLocks.delete(cityId);
    }
  }
}

async function requireAuth(
  req: AuthedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  if (!supabaseAdmin) {
    res.status(503).json({
      error:
        'Supabase server credentials are not configured yet. Set SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY in environment secrets.',
      code: 'SUPABASE_NOT_CONFIGURED',
    });
    return;
  }

  const authHeader = req.headers.authorization || '';
  const token = authHeader.startsWith('Bearer ')
    ? authHeader.slice(7).trim()
    : '';
  if (!token) {
    res.status(401).json({ error: 'Authentication token required.' });
    return;
  }

  const { data, error } = await supabaseAdmin.auth.getUser(token);
  if (error || !data?.user) {
    res.status(401).json({ error: 'Invalid or expired player session.' });
    return;
  }

  req.authUser = data.user;
  next();
}

interface DbCityRow {
  id: string;
  name: string;
  invite_code: string;
  owner_id: string;
  game_mode?: string;
  max_players: number;
  play_time_seconds?: number;
  last_played_at?: string;
  created_at?: string;
  save_version: number;
  schema_version: number;
  grid_size: number;
  unlocked_radius: number;
  tile_size: number;
  treasury: number | string;
  population: number;
  jobs: number;
  net_income_per_cycle: number;
  time_of_day: number | string;
  auto_cycle_time: boolean;
  weather: WeatherType;
  river_columns: Record<number, number>;
  updated_at: string;
}

interface DbStructureRow {
  id: string;
  city_id: string;
  kind: StructureKind;
  gx: number;
  gz: number;
  rotation: 0 | 1 | 2 | 3;
  width: number;
  depth: number;
  build_cost: number;
  level: number;
  placed_by: string | null;
  placed_at: string;
}

function mapStructuresFromDb(rows: DbStructureRow[]): PlacedStructure[] {
  return rows.map((r) => ({
    id: r.id,
    kind: r.kind,
    gx: r.gx,
    gz: r.gz,
    rotation: r.rotation,
    width: r.width,
    depth: r.depth,
    buildCost: r.build_cost,
    level: r.level,
    placedBy: r.placed_by,
    placedAt: new Date(r.placed_at).getTime(),
  }));
}

async function loadFullCitySession(
  cityId: string
): Promise<PersistentCitySession | null> {
  if (!supabaseAdmin) return null;

  const { data: cityRow, error: cityErr } = await supabaseAdmin
    .from('cities')
    .select('*')
    .eq('id', cityId)
    .maybeSingle<DbCityRow>();

  if (cityErr || !cityRow) return null;

  const [structRes, memberRes, logRes] = await Promise.all([
    supabaseAdmin
      .from('city_structures')
      .select('*')
      .eq('city_id', cityId)
      .order('placed_at', { ascending: true }),
    supabaseAdmin
      .from('city_members')
      .select('player_id, role, last_active_at')
      .eq('city_id', cityId)
      .order('joined_at', { ascending: true }),
    supabaseAdmin
      .from('city_save_logs')
      .select('id, player_id, save_version, action_type, summary, created_at')
      .eq('city_id', cityId)
      .order('created_at', { ascending: false })
      .limit(15),
  ]);

  if (structRes.error) {
    throw new Error(`Failed to load city structures: ${structRes.error.message}`);
  }

  const structRows = (structRes.data || []) as DbStructureRow[];
  const memberRows = (memberRes.data || []) as {
    player_id: string;
    role: 'owner' | 'member';
    last_active_at: string;
  }[];
  const logRows = (logRes.data || []) as {
    id: string;
    player_id: string | null;
    save_version: number;
    action_type: string;
    summary: string;
    created_at: string;
  }[];

  const playerIds = Array.from(
    new Set([
      ...memberRows.map((m) => m.player_id),
      ...logRows.map((l) => l.player_id).filter((id): id is string => Boolean(id)),
    ])
  );

  const profileMap = new Map<
    string,
    {
      display_name: string;
      avatar_color: string;
      avatar_icon?: string;
      is_online: boolean;
    }
  >();
  if (playerIds.length > 0) {
    const { data: profiles, error: profErr } = await supabaseAdmin
      .from('player_profiles')
      .select('id, display_name, avatar_color, avatar_icon, is_online')
      .in('id', playerIds);

    if (
      profErr &&
      (profErr.code === 'PGRST204' ||
        profErr.code === '42703' ||
        /avatar_icon/i.test(profErr.message || ''))
    ) {
      const { data: fallbackProfiles } = await supabaseAdmin
        .from('player_profiles')
        .select('id, display_name, avatar_color, is_online')
        .in('id', playerIds);
      for (const p of fallbackProfiles || []) {
        profileMap.set(p.id, p);
      }
    } else {
      for (const p of profiles || []) {
        profileMap.set(p.id, p);
      }
    }
  }

  const structures = mapStructuresFromDb(structRows);
  const treasuryNum = Number(cityRow.treasury);
  const metrics = recomputeMetrics(structures, treasuryNum);

  const world: CityWorldState = {
    cityName: cityRow.name,
    gridSize: cityRow.grid_size,
    unlockedRadius: cityRow.unlocked_radius,
    tileSize: cityRow.tile_size,
    riverColumns: cityRow.river_columns || {},
    structures,
    metrics,
    timeOfDay: Number(cityRow.time_of_day),
    autoCycleTime: Boolean(cityRow.auto_cycle_time),
    weather: cityRow.weather,
  };

  const members: CityMemberInfo[] = memberRows.map((m) => {
    const p = profileMap.get(m.player_id);
    return {
      playerId: m.player_id,
      displayName: p?.display_name || 'Mayor',
      avatarColor: p?.avatar_color || pickAvatarColor(m.player_id),
      avatarIcon: (p?.avatar_icon as AvatarIconId | undefined) || 'city',
      role: m.role,
      isOnline: Boolean(p?.is_online),
      lastActiveAt: m.last_active_at,
    };
  });

  const recentLogs: CitySaveLogEntry[] = logRows.map((l) => ({
    id: l.id,
    playerId: l.player_id,
    playerName: l.player_id
      ? profileMap.get(l.player_id)?.display_name || 'Mayor'
      : 'System',
    saveVersion: l.save_version,
    actionType: l.action_type,
    summary: l.summary,
    createdAt: l.created_at,
  }));

  return {
    cityId: cityRow.id,
    inviteCode: cityRow.invite_code,
    ownerId: cityRow.owner_id,
    gameMode: normalizeGameMode(cityRow.game_mode, cityRow.max_players),
    maxPlayers: cityRow.max_players,
    playTimeSeconds: Number(cityRow.play_time_seconds || 0),
    saveVersion: cityRow.save_version,
    schemaVersion: cityRow.schema_version,
    updatedAt: cityRow.updated_at,
    members,
    recentLogs,
    world,
  };
}

async function ensureMembership(
  cityId: string,
  userId: string
): Promise<boolean> {
  if (!supabaseAdmin) return false;
  const { data } = await supabaseAdmin
    .from('city_members')
    .select('id')
    .eq('city_id', cityId)
    .eq('player_id', userId)
    .maybeSingle();
  return Boolean(data);
}

async function createServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Health & Config Inspection (public-safe, no secrets returned)
  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      supabaseClientConfigured: isSupabaseClientReady,
      supabaseAdminConfigured: isSupabaseAdminReady,
      serverTime: new Date().toISOString(),
    });
  });

  // Sync / Update Player Profile
  app.post('/api/profile/sync', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const rawName =
        typeof req.body?.displayName === 'string'
          ? req.body.displayName.trim().slice(0, 40)
          : '';
      const rawAvatarColor =
        typeof req.body?.avatarColor === 'string' &&
        (ALLOWED_AVATAR_PALETTE as readonly string[]).includes(req.body.avatarColor)
          ? req.body.avatarColor
          : '';
      const rawAvatarIcon =
        typeof req.body?.avatarIcon === 'string' &&
        (ALLOWED_AVATAR_ICONS as readonly string[]).includes(req.body.avatarIcon)
          ? (req.body.avatarIcon as AvatarIconId)
          : undefined;
      const isOnline =
        typeof req.body?.isOnline === 'boolean' ? req.body.isOnline : true;

      const { data: existing } = await supabaseAdmin!
        .from('player_profiles')
        .select('*')
        .eq('id', user.id)
        .maybeSingle();

      const fallbackName =
        (user.user_metadata?.display_name as string | undefined) ||
        (user.email ? user.email.split('@')[0] : 'Mayor');
      const displayName = rawName || existing?.display_name || fallbackName;
      const avatarColor =
        rawAvatarColor || existing?.avatar_color || pickAvatarColor(user.id);
      const avatarIcon =
        rawAvatarIcon ||
        (existing?.avatar_icon as AvatarIconId | undefined) ||
        'city';

      let { data: saved, error } = await supabaseAdmin!
        .from('player_profiles')
        .upsert(
          {
            id: user.id,
            display_name: displayName,
            avatar_color: avatarColor,
            avatar_icon: avatarIcon,
            is_online: isOnline,
            last_seen_at: new Date().toISOString(),
          },
          { onConflict: 'id' }
        )
        .select('*')
        .single();

      if (
        error &&
        (error.code === 'PGRST204' ||
          error.code === '42703' ||
          /avatar_icon/i.test(error.message || ''))
      ) {
        if (rawAvatarIcon) {
          res.status(503).json({
            error:
              'Database column avatar_icon is missing or schema cache is stale. Run supabase/migrations/003_add_avatar_icon_to_player_profiles.sql in Supabase SQL Editor.',
          });
          return;
        }
        const retry = await supabaseAdmin!
          .from('player_profiles')
          .upsert(
            {
              id: user.id,
              display_name: displayName,
              avatar_color: avatarColor,
              is_online: isOnline,
              last_seen_at: new Date().toISOString(),
            },
            { onConflict: 'id' }
          )
          .select('*')
          .single();
        saved = retry.data;
        error = retry.error;
      }

      if (error || !saved) {
        res.status(500).json({ error: error?.message || 'Failed to sync profile.' });
        return;
      }

      const profile: PlayerProfile = {
        id: saved.id,
        email: user.email || '',
        displayName: saved.display_name,
        avatarColor: saved.avatar_color,
        avatarIcon: (saved.avatar_icon as AvatarIconId | undefined) || 'city',
        personalBalance: Number(saved.personal_balance),
        totalActions: saved.total_actions,
        totalPlayTimeSeconds: Number(saved.total_play_time_seconds || 0),
        isOnline: saved.is_online,
        lastSeenAt: saved.last_seen_at,
        createdAt: saved.created_at || user.created_at,
      };

      res.json({ profile });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Profile sync failed.',
      });
    }
  });

  // List cities the authenticated player belongs to
  app.get('/api/cities', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const { data: memberships, error: memErr } = await supabaseAdmin!
        .from('city_members')
        .select('city_id')
        .eq('player_id', user.id);

      if (memErr) {
        res.status(500).json({ error: memErr.message });
        return;
      }

      const cityIds = (memberships || []).map((m) => m.city_id);
      if (cityIds.length === 0) {
        res.json({ cities: [] });
        return;
      }

      const { data: cityRows, error: cErr } = await supabaseAdmin!
        .from('cities')
        .select(
          'id, name, invite_code, owner_id, game_mode, max_players, save_version, treasury, population, unlocked_radius, created_at, last_played_at, play_time_seconds, updated_at'
        )
        .in('id', cityIds)
        .order('updated_at', { ascending: false });

      if (cErr) {
        res.status(500).json({ error: cErr.message });
        return;
      }

      const { data: allMembers } = await supabaseAdmin!
        .from('city_members')
        .select('city_id')
        .in('city_id', cityIds);

      const countMap = new Map<string, number>();
      for (const m of allMembers || []) {
        countMap.set(m.city_id, (countMap.get(m.city_id) || 0) + 1);
      }

      const summaries: CitySummary[] = (cityRows || []).map((c) => {
        const playTimeSeconds = Number(c.play_time_seconds || 0);
        const gameMode = normalizeGameMode(c.game_mode, c.max_players);
        return {
          id: c.id,
          name: c.name,
          inviteCode: c.invite_code,
          ownerId: c.owner_id,
          gameMode,
          memberCount: countMap.get(c.id) || 1,
          maxPlayers: c.max_players,
          saveVersion: c.save_version,
          treasury: Number(c.treasury),
          population: c.population,
          unlockedRadius: c.unlocked_radius,
          createdAt: c.created_at || c.updated_at,
          lastPlayedAt: c.last_played_at || c.updated_at,
          playTimeSeconds,
          status: resolveWorldStatus(playTimeSeconds, c.save_version),
          updatedAt: c.updated_at,
        };
      });

      res.json({ cities: summaries });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load cities.',
      });
    }
  });

  // Create a new Solo or Multiplayer city (initialized with Stage 1 starter town & farmland)
  app.post('/api/cities', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const rawName =
        typeof req.body?.name === 'string'
          ? req.body.name.trim().slice(0, 60)
          : '';
      if (rawName.length < 2) {
        res
          .status(400)
          .json({ error: 'City name must be at least 2 characters.' });
        return;
      }

      const gameMode = req.body?.gameMode === 'solo' ? 'solo' : 'multiplayer';
      const maxPlayers = gameMode === 'solo' ? 1 : 3;

      const starter = createInitialCityState();
      starter.cityName = rawName;

      const inviteCode = generateInviteCode();
      const nowIso = new Date().toISOString();
      const { data: createdCity, error: cityErr } = await supabaseAdmin!
        .from('cities')
        .insert({
          name: rawName,
          invite_code: inviteCode,
          owner_id: user.id,
          game_mode: gameMode,
          max_players: maxPlayers,
          play_time_seconds: 0,
          last_played_at: nowIso,
          save_version: 1,
          schema_version: 1,
          grid_size: starter.gridSize,
          unlocked_radius: starter.unlockedRadius,
          tile_size: starter.tileSize,
          treasury: starter.metrics.treasury,
          population: starter.metrics.population,
          jobs: starter.metrics.jobs,
          net_income_per_cycle: starter.metrics.netIncomePerCycle,
          time_of_day: starter.timeOfDay,
          auto_cycle_time: starter.autoCycleTime,
          weather: starter.weather,
          river_columns: starter.riverColumns,
          world_snapshot: starter,
          last_saved_by: user.id,
        })
        .select('id')
        .single();

      if (cityErr || !createdCity) {
        res.status(500).json({ error: cityErr?.message || 'Could not create city.' });
        return;
      }

      const cityId = createdCity.id as string;

      const { error: memberErr } = await supabaseAdmin!
        .from('city_members')
        .insert({
          city_id: cityId,
          player_id: user.id,
          role: 'owner',
        });

      if (memberErr) {
        await supabaseAdmin!.from('cities').delete().eq('id', cityId);
        res.status(500).json({ error: memberErr.message });
        return;
      }

      const structurePayload = starter.structures.map((s) => ({
        id: `${cityId.slice(0, 8)}_${s.id}`,
        city_id: cityId,
        kind: s.kind,
        gx: s.gx,
        gz: s.gz,
        rotation: s.rotation,
        width: s.width,
        depth: s.depth,
        build_cost: s.buildCost,
        level: s.level,
        placed_by: user.id,
      }));

      const { error: structErr } = await supabaseAdmin!
        .from('city_structures')
        .insert(structurePayload);

      if (structErr) {
        await supabaseAdmin!.from('cities').delete().eq('id', cityId);
        res.status(500).json({ error: structErr.message });
        return;
      }

      await supabaseAdmin!.from('city_save_logs').insert({
        city_id: cityId,
        player_id: user.id,
        save_version: 1,
        action_type: 'create_city',
        summary: `Founded ${rawName} with starter farmland and settlement.`,
        payload: { inviteCode },
      });

      const session = await loadFullCitySession(cityId);
      res.status(201).json({ session });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to create city.',
      });
    }
  });

  // Join an existing shared city via invite code (max 3 players enforced)
  app.post('/api/cities/join', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const rawCode =
        typeof req.body?.inviteCode === 'string'
          ? req.body.inviteCode.trim().toUpperCase()
          : '';
      if (!rawCode) {
        res.status(400).json({ error: 'Invite code is required.' });
        return;
      }

      const { data: cityRow, error: findErr } = await supabaseAdmin!
        .from('cities')
        .select('id, name, game_mode, max_players, save_version')
        .eq('invite_code', rawCode)
        .maybeSingle();

      if (findErr || !cityRow) {
        res.status(404).json({ error: 'No city found with that invite code.' });
        return;
      }

      if (cityRow.game_mode === 'solo' || cityRow.max_players === 1) {
        res.status(403).json({
          error: 'This is a Solo World and cannot be joined by other players.',
        });
        return;
      }

      const alreadyMember = await ensureMembership(cityRow.id, user.id);
      if (!alreadyMember) {
        const { count } = await supabaseAdmin!
          .from('city_members')
          .select('id', { count: 'exact', head: true })
          .eq('city_id', cityRow.id);

        if ((count || 0) >= cityRow.max_players) {
          res.status(409).json({
            error: 'This shared city already has the maximum of 3 players.',
          });
          return;
        }

        const { error: joinErr } = await supabaseAdmin!
          .from('city_members')
          .insert({
            city_id: cityRow.id,
            player_id: user.id,
            role: 'member',
          });

        if (joinErr) {
          res.status(409).json({ error: joinErr.message });
          return;
        }

        await supabaseAdmin!.from('city_save_logs').insert({
          city_id: cityRow.id,
          player_id: user.id,
          save_version: cityRow.save_version,
          action_type: 'join_city',
          summary: 'Joined the shared city.',
          payload: {},
        });
      }

      const session = await loadFullCitySession(cityRow.id);
      res.json({ session });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to join city.',
      });
    }
  });

  // Load full saved city state
  app.get('/api/cities/:cityId', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const isMember = await ensureMembership(cityId, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'You are not a member of this city.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await Promise.all([
        supabaseAdmin!
          .from('city_members')
          .update({ last_active_at: nowIso })
          .eq('city_id', cityId)
          .eq('player_id', user.id),
        supabaseAdmin!
          .from('cities')
          .update({ last_played_at: nowIso })
          .eq('id', cityId),
      ]);

      const session = await loadFullCitySession(cityId);
      if (!session) {
        res.status(404).json({ error: 'City not found.' });
        return;
      }
      res.json({ session });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load city.',
      });
    }
  });

  // Track active play time cleanly without altering world save_version
  app.post('/api/cities/:cityId/playtime', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const delta = Math.max(
        1,
        Math.min(120, Math.floor(Number(req.body?.secondsDelta) || 0))
      );

      const isMember = await ensureMembership(cityId, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'Not authorized for this city.' });
        return;
      }

      const [{ data: cityRow }, { data: profRow }] = await Promise.all([
        supabaseAdmin!
          .from('cities')
          .select('play_time_seconds')
          .eq('id', cityId)
          .maybeSingle(),
        supabaseAdmin!
          .from('player_profiles')
          .select('total_play_time_seconds')
          .eq('id', user.id)
          .maybeSingle(),
      ]);

      const nextCityTime = Number(cityRow?.play_time_seconds || 0) + delta;
      const nextProfileTime = Number(profRow?.total_play_time_seconds || 0) + delta;
      const nowIso = new Date().toISOString();

      await Promise.all([
        supabaseAdmin!
          .from('cities')
          .update({
            play_time_seconds: nextCityTime,
            last_played_at: nowIso,
          })
          .eq('id', cityId),
        supabaseAdmin!
          .from('player_profiles')
          .update({
            total_play_time_seconds: nextProfileTime,
            last_seen_at: nowIso,
          })
          .eq('id', user.id),
      ]);

      res.json({
        playTimeSeconds: nextCityTime,
        totalPlayTimeSeconds: nextProfileTime,
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to track playtime.',
      });
    }
  });

  // ---------- Stage 2.5 Secure World Deletion Endpoints ----------

  // Step 1 (Solo): Generate temporary short-lived server verification code
  app.post('/api/cities/:cityId/delete/solo/request', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;

      const { data: cityRow, error: cityErr } = await supabaseAdmin!
        .from('cities')
        .select('id, name, owner_id, game_mode, max_players')
        .eq('id', cityId)
        .maybeSingle();

      if (cityErr || !cityRow) {
        res.status(404).json({ error: 'World not found.' });
        return;
      }
      if (cityRow.owner_id !== user.id) {
        res.status(403).json({ error: 'Only the world owner can delete this world.' });
        return;
      }

      const { count: memberCount } = await supabaseAdmin!
        .from('city_members')
        .select('id', { count: 'exact', head: true })
        .eq('city_id', cityId);

      const mode = normalizeGameMode(cityRow.game_mode, cityRow.max_players);
      if (mode === 'multiplayer' && (memberCount || 0) > 1) {
        res.status(400).json({
          error:
            'This multiplayer world has other players. Use the multiplayer consensus deletion workflow instead.',
        });
        return;
      }

      const nowIso = new Date().toISOString();
      // Reuse existing valid unconsumed challenge if created recently (< 60s) to prevent duplicate request spam
      const { data: existingChallenge } = await supabaseAdmin!
        .from('solo_delete_challenges')
        .select('id, code, expires_at, verified_at, created_at')
        .eq('city_id', cityId)
        .eq('owner_id', user.id)
        .is('consumed_at', null)
        .gt('expires_at', nowIso)
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();

      if (
        existingChallenge &&
        Date.now() - new Date(existingChallenge.created_at).getTime() < 45000
      ) {
        const challenge: SoloDeleteChallenge = {
          challengeId: existingChallenge.id,
          cityId: cityRow.id,
          cityName: cityRow.name,
          code: existingChallenge.code,
          expiresAt: existingChallenge.expires_at,
          verified: Boolean(existingChallenge.verified_at),
        };
        res.json({ challenge });
        return;
      }

      const code = generateSoloDeleteCode();
      const expiresAt = new Date(Date.now() + SOLO_DELETE_TTL_MS).toISOString();

      const { data: inserted, error: insErr } = await supabaseAdmin!
        .from('solo_delete_challenges')
        .insert({
          city_id: cityId,
          owner_id: user.id,
          code,
          expires_at: expiresAt,
        })
        .select('id, code, expires_at')
        .single();

      if (insErr || !inserted) {
        res.status(500).json({
          error: insErr?.message || 'Could not generate deletion verification code.',
        });
        return;
      }

      const challenge: SoloDeleteChallenge = {
        challengeId: inserted.id,
        cityId: cityRow.id,
        cityName: cityRow.name,
        code: inserted.code,
        expiresAt: inserted.expires_at,
        verified: false,
      };
      res.status(201).json({ challenge });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to request world deletion.',
      });
    }
  });

  // Step 2 (Solo): Verify entered code against server challenge
  app.post('/api/cities/:cityId/delete/solo/verify', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const challengeId =
        typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
      const enteredCode =
        typeof req.body?.code === 'string' ? req.body.code : '';

      const { data: ch } = await supabaseAdmin!
        .from('solo_delete_challenges')
        .select('id, city_id, owner_id, code, expires_at, verified_at, consumed_at')
        .eq('id', challengeId)
        .maybeSingle();

      const check = validateSoloChallengeInput(
        ch
          ? {
              id: ch.id,
              cityId: ch.city_id,
              ownerId: ch.owner_id,
              code: ch.code,
              expiresAt: ch.expires_at,
              verifiedAt: ch.verified_at,
              consumedAt: ch.consumed_at,
            }
          : null,
        {
          userId: user.id,
          cityId,
          enteredCode,
        }
      );

      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }

      const nowIso = new Date().toISOString();
      await supabaseAdmin!
        .from('solo_delete_challenges')
        .update({ verified_at: nowIso })
        .eq('id', challengeId)
        .is('consumed_at', null);

      res.json({ verified: true, challengeId });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Verification failed.',
      });
    }
  });

  // Step 3 (Solo): Final deletion confirmation after verified code
  app.post('/api/cities/:cityId/delete/solo/confirm', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const challengeId =
        typeof req.body?.challengeId === 'string' ? req.body.challengeId : '';
      const enteredCode =
        typeof req.body?.code === 'string' ? req.body.code : '';

      const { data: ch } = await supabaseAdmin!
        .from('solo_delete_challenges')
        .select('id, city_id, owner_id, code, expires_at, verified_at, consumed_at')
        .eq('id', challengeId)
        .maybeSingle();

      const check = validateSoloChallengeInput(
        ch
          ? {
              id: ch.id,
              cityId: ch.city_id,
              ownerId: ch.owner_id,
              code: ch.code,
              expiresAt: ch.expires_at,
              verifiedAt: ch.verified_at,
              consumedAt: ch.consumed_at,
            }
          : null,
        {
          userId: user.id,
          cityId,
          enteredCode,
          requireVerified: true,
        }
      );

      if (!check.ok) {
        res.status(check.status).json({ error: check.error });
        return;
      }

      const { count: memberCount } = await supabaseAdmin!
        .from('city_members')
        .select('id', { count: 'exact', head: true })
        .eq('city_id', cityId);
      const { data: cityRow } = await supabaseAdmin!
        .from('cities')
        .select('game_mode, max_players')
        .eq('id', cityId)
        .maybeSingle();

      if (
        cityRow &&
        normalizeGameMode(cityRow.game_mode, cityRow.max_players) === 'multiplayer' &&
        (memberCount || 0) > 1
      ) {
        res.status(409).json({
          error:
            'Another player joined this world. Multiplayer consensus deletion is now required.',
        });
        return;
      }

      // Atomically consume challenge to prevent duplicate deletions
      const { data: consumed, error: consumeErr } = await supabaseAdmin!
        .from('solo_delete_challenges')
        .update({ consumed_at: new Date().toISOString() })
        .eq('id', challengeId)
        .is('consumed_at', null)
        .select('id')
        .maybeSingle();

      if (consumeErr || !consumed) {
        res.status(409).json({
          error: 'Deletion request was already processed.',
        });
        return;
      }

      const { error: delErr } = await supabaseAdmin!
        .from('cities')
        .delete()
        .eq('id', cityId)
        .eq('owner_id', user.id);

      if (delErr) {
        res.status(500).json({ error: delErr.message });
        return;
      }

      res.json({ ok: true, deletedCityId: cityId });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'World deletion failed.',
      });
    }
  });

  // Fetch pending multiplayer deletion requests + resolved deletion notices for authenticated player
  app.get('/api/deletions/pending', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const { data: memberships } = await supabaseAdmin!
        .from('city_members')
        .select('city_id')
        .eq('player_id', user.id);

      const cityIds = (memberships || []).map((m) => m.city_id as string);

      let requests: CityDeletionRequest[] = [];
      if (cityIds.length > 0) {
        const { data: reqRows } = await supabaseAdmin!
          .from('city_deletion_requests')
          .select('*')
          .in('city_id', cityIds)
          .eq('status', 'pending')
          .order('created_at', { ascending: false });

        if (reqRows && reqRows.length > 0) {
          const reqIds = reqRows.map((r) => r.id as string);
          const { data: voteRows } = await supabaseAdmin!
            .from('city_deletion_votes')
            .select('*')
            .in('request_id', reqIds);

          const pIds = Array.from(
            new Set([
              ...reqRows.map((r) => r.requested_by as string),
              ...(voteRows || []).map((v) => v.player_id as string),
            ])
          );
          const profileMap = new Map<
            string,
            { display_name: string; avatar_color: string }
          >();
          if (pIds.length > 0) {
            const { data: profs } = await supabaseAdmin!
              .from('player_profiles')
              .select('id, display_name, avatar_color')
              .in('id', pIds);
            for (const p of profs || []) {
              profileMap.set(p.id, p);
            }
          }

          requests = reqRows.map((r) => {
            const votes: CityDeletionVote[] = (voteRows || [])
              .filter((v) => v.request_id === r.id)
              .map((v) => {
                const prof = profileMap.get(v.player_id);
                return {
                  playerId: v.player_id,
                  displayName: prof?.display_name || 'Mayor',
                  avatarColor: prof?.avatar_color || pickAvatarColor(v.player_id),
                  decision: v.decision,
                  respondedAt: v.responded_at,
                };
              });
            return {
              id: r.id,
              cityId: r.city_id,
              cityName: r.city_name,
              requestedBy: r.requested_by,
              requesterName:
                profileMap.get(r.requested_by)?.display_name || 'Mayor',
              status: r.status,
              createdAt: r.created_at,
              resolvedAt: r.resolved_at,
              votes,
            };
          });
        }
      }

      const { data: noticeRows } = await supabaseAdmin!
        .from('city_deletion_notices')
        .select('*')
        .eq('recipient_id', user.id)
        .is('read_at', null)
        .order('created_at', { ascending: false })
        .limit(10);

      const notifications: DeletionNotification[] = [
        ...requests.map((r) => ({
          id: `req_${r.id}`,
          cityId: r.cityId,
          cityName: r.cityName,
          type: 'pending_approval' as const,
          message: `${r.requesterName} requested to delete "${r.cityName}".`,
          createdAt: r.createdAt,
          request: r,
        })),
        ...(noticeRows || []).map((n) => ({
          id: n.id as string,
          cityId: n.city_id as string,
          cityName: n.city_name as string,
          type: n.notice_type as 'approved_deleted' | 'rejected' | 'cancelled',
          message: n.message as string,
          createdAt: n.created_at as string,
        })),
      ];

      res.json({ requests, notifications });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to load deletion requests.',
      });
    }
  });

  app.post('/api/deletions/notices/:noticeId/read', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      await supabaseAdmin!
        .from('city_deletion_notices')
        .update({ read_at: new Date().toISOString() })
        .eq('id', req.params.noticeId)
        .eq('recipient_id', user.id);
      res.json({ ok: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to dismiss notice.',
      });
    }
  });

  // Create a pending multiplayer deletion request (notifies all other members; never deletes immediately)
  app.post('/api/cities/:cityId/delete/multiplayer/request', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;

      const isMember = await ensureMembership(cityId, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'Only city members can request deletion.' });
        return;
      }

      const { data: cityRow } = await supabaseAdmin!
        .from('cities')
        .select('id, name, game_mode, max_players')
        .eq('id', cityId)
        .maybeSingle();

      if (!cityRow) {
        res.status(404).json({ error: 'City not found.' });
        return;
      }

      const { data: memberRows } = await supabaseAdmin!
        .from('city_members')
        .select('player_id')
        .eq('city_id', cityId);

      const otherMembers = (memberRows || [])
        .map((m) => m.player_id as string)
        .filter((pid) => pid !== user.id);

      if (otherMembers.length === 0) {
        res.status(400).json({
          error:
            'No other players are in this world yet. Use solo confirmation code deletion instead.',
        });
        return;
      }

      const { data: existingPending } = await supabaseAdmin!
        .from('city_deletion_requests')
        .select('id')
        .eq('city_id', cityId)
        .eq('status', 'pending')
        .maybeSingle();

      if (existingPending) {
        res.status(409).json({
          error: 'A deletion request for this multiplayer world is already pending approval.',
        });
        return;
      }

      const { data: createdReq, error: reqErr } = await supabaseAdmin!
        .from('city_deletion_requests')
        .insert({
          city_id: cityId,
          city_name: cityRow.name,
          requested_by: user.id,
          status: 'pending',
        })
        .select('*')
        .single();

      if (reqErr || !createdReq) {
        res.status(409).json({
          error: reqErr?.message || 'Could not create deletion request.',
        });
        return;
      }

      const votePayloads = otherMembers.map((pid) => ({
        request_id: createdReq.id,
        city_id: cityId,
        player_id: pid,
        decision: 'pending',
      }));

      const { error: voteErr } = await supabaseAdmin!
        .from('city_deletion_votes')
        .insert(votePayloads);

      if (voteErr) {
        await supabaseAdmin!
          .from('city_deletion_requests')
          .delete()
          .eq('id', createdReq.id);
        res.status(500).json({ error: voteErr.message });
        return;
      }

      const { data: profs } = await supabaseAdmin!
        .from('player_profiles')
        .select('id, display_name, avatar_color')
        .in('id', [user.id, ...otherMembers]);
      const profileMap = new Map<
        string,
        { display_name: string; avatar_color: string }
      >();
      for (const p of profs || []) profileMap.set(p.id, p);

      const request: CityDeletionRequest = {
        id: createdReq.id,
        cityId,
        cityName: cityRow.name,
        requestedBy: user.id,
        requesterName: profileMap.get(user.id)?.display_name || 'Mayor',
        status: 'pending',
        createdAt: createdReq.created_at,
        resolvedAt: null,
        votes: otherMembers.map((pid) => ({
          playerId: pid,
          displayName: profileMap.get(pid)?.display_name || 'Mayor',
          avatarColor: profileMap.get(pid)?.avatar_color || pickAvatarColor(pid),
          decision: 'pending',
          respondedAt: null,
        })),
      };

      res.status(201).json({ request });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to initiate deletion request.',
      });
    }
  });

  // Respond to a pending multiplayer deletion request (requester cannot self-approve; requires all other members)
  app.post('/api/cities/:cityId/delete/multiplayer/respond', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const requestId =
        typeof req.body?.requestId === 'string' ? req.body.requestId : '';
      const decision =
        req.body?.decision === 'approved' || req.body?.decision === 'rejected'
          ? req.body.decision
          : null;

      if (!requestId || !decision) {
        res.status(400).json({ error: 'Valid requestId and decision are required.' });
        return;
      }

      const isMember = await ensureMembership(cityId, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'Not authorized for this city.' });
        return;
      }

      const { data: reqRow } = await supabaseAdmin!
        .from('city_deletion_requests')
        .select('*')
        .eq('id', requestId)
        .eq('city_id', cityId)
        .maybeSingle();

      if (!reqRow) {
        res.status(404).json({ error: 'Deletion request not found.' });
        return;
      }
      if (reqRow.status !== 'pending') {
        res.status(409).json({
          error: `This deletion request is already ${reqRow.status}.`,
        });
        return;
      }
      if (reqRow.requested_by === user.id) {
        res.status(403).json({
          error: 'The requester cannot approve or reject their own deletion request.',
        });
        return;
      }

      const { data: voteRow } = await supabaseAdmin!
        .from('city_deletion_votes')
        .select('*')
        .eq('request_id', requestId)
        .eq('player_id', user.id)
        .maybeSingle();

      if (!voteRow) {
        res.status(403).json({ error: 'No pending approval slot for your account.' });
        return;
      }
      if (voteRow.decision !== 'pending') {
        res.status(409).json({ error: 'You have already responded to this request.' });
        return;
      }

      const nowIso = new Date().toISOString();
      await supabaseAdmin!
        .from('city_deletion_votes')
        .update({ decision, responded_at: nowIso })
        .eq('id', voteRow.id)
        .eq('decision', 'pending');

      const { data: allVotes } = await supabaseAdmin!
        .from('city_deletion_votes')
        .select('player_id, decision')
        .eq('request_id', requestId);

      const outcome = evaluateMultiplayerDeletionVotes(
        reqRow.requested_by,
        (allVotes || []).map((v) => ({
          playerId: v.player_id as string,
          decision: v.decision as 'pending' | 'approved' | 'rejected',
        }))
      );

      const { data: responderProfile } = await supabaseAdmin!
        .from('player_profiles')
        .select('display_name')
        .eq('id', user.id)
        .maybeSingle();
      const responderName = responderProfile?.display_name || 'A teammate';

      const { data: allMembers } = await supabaseAdmin!
        .from('city_members')
        .select('player_id')
        .eq('city_id', cityId);
      const memberIds = (allMembers || []).map((m) => m.player_id as string);

      if (outcome === 'rejected') {
        await supabaseAdmin!
          .from('city_deletion_requests')
          .update({ status: 'rejected', resolved_at: nowIso })
          .eq('id', requestId)
          .eq('status', 'pending');

        if (memberIds.length > 0) {
          await supabaseAdmin!.from('city_deletion_notices').insert(
            memberIds.map((pid) => ({
              recipient_id: pid,
              city_id: cityId,
              city_name: reqRow.city_name,
              notice_type: 'rejected',
              message: `${responderName} rejected deletion of "${reqRow.city_name}". The world remains safe.`,
            }))
          );
        }

        res.json({ ok: true, status: 'rejected', deletedCityId: null });
        return;
      }

      if (outcome === 'approved_all') {
        const { data: lockedReq } = await supabaseAdmin!
          .from('city_deletion_requests')
          .update({ status: 'completed', resolved_at: nowIso })
          .eq('id', requestId)
          .eq('status', 'pending')
          .select('id')
          .maybeSingle();

        if (!lockedReq) {
          res.status(409).json({ error: 'Deletion request already completed.' });
          return;
        }

        if (memberIds.length > 0) {
          await supabaseAdmin!.from('city_deletion_notices').insert(
            memberIds.map((pid) => ({
              recipient_id: pid,
              city_id: cityId,
              city_name: reqRow.city_name,
              notice_type: 'approved_deleted',
              message: `All members approved deleting "${reqRow.city_name}". The world was permanently removed.`,
            }))
          );
        }

        const { error: delErr } = await supabaseAdmin!
          .from('cities')
          .delete()
          .eq('id', cityId);

        if (delErr) {
          res.status(500).json({ error: delErr.message });
          return;
        }

        res.json({ ok: true, status: 'completed', deletedCityId: cityId });
        return;
      }

      res.json({ ok: true, status: 'pending', deletedCityId: null });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to submit deletion response.',
      });
    }
  });

  // Requester can cancel their own pending deletion request
  app.post('/api/cities/:cityId/delete/multiplayer/cancel', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const requestId =
        typeof req.body?.requestId === 'string' ? req.body.requestId : '';

      const { data: reqRow } = await supabaseAdmin!
        .from('city_deletion_requests')
        .select('*')
        .eq('id', requestId)
        .eq('city_id', cityId)
        .maybeSingle();

      if (!reqRow || reqRow.requested_by !== user.id) {
        res.status(403).json({ error: 'Only the requester can cancel this request.' });
        return;
      }
      if (reqRow.status !== 'pending') {
        res.status(409).json({ error: 'Only pending requests can be cancelled.' });
        return;
      }

      await supabaseAdmin!
        .from('city_deletion_requests')
        .update({ status: 'cancelled', resolved_at: new Date().toISOString() })
        .eq('id', requestId);

      res.json({ ok: true, status: 'cancelled' });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to cancel deletion request.',
      });
    }
  });

  // Leave city membership (permanent=true removes slot; otherwise just disconnects cleanly)
  app.post('/api/cities/:cityId/leave', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const permanent = Boolean(req.body?.permanent);

      const isMember = await ensureMembership(cityId, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'You are not a member of this city.' });
        return;
      }

      if (!permanent) {
        await supabaseAdmin!
          .from('city_members')
          .update({ last_active_at: new Date().toISOString() })
          .eq('city_id', cityId)
          .eq('player_id', user.id);
        res.json({ ok: true, permanent: false });
        return;
      }

      const { data: members } = await supabaseAdmin!
        .from('city_members')
        .select('player_id, role, joined_at')
        .eq('city_id', cityId)
        .order('joined_at', { ascending: true });

      const remaining = (members || []).filter((m) => m.player_id !== user.id);

      if (remaining.length > 0) {
        const nextOwner = remaining[0];
        await supabaseAdmin!
          .from('cities')
          .update({ owner_id: nextOwner.player_id })
          .eq('id', cityId)
          .eq('owner_id', user.id);

        await supabaseAdmin!
          .from('city_members')
          .update({ role: 'owner' })
          .eq('city_id', cityId)
          .eq('player_id', nextOwner.player_id);
      }

      await supabaseAdmin!
        .from('city_members')
        .delete()
        .eq('city_id', cityId)
        .eq('player_id', user.id);

      const { data: cityRow } = await supabaseAdmin!
        .from('cities')
        .select('save_version')
        .eq('id', cityId)
        .maybeSingle();

      await supabaseAdmin!.from('city_save_logs').insert({
        city_id: cityId,
        player_id: user.id,
        save_version: cityRow?.save_version || 1,
        action_type: 'leave_city',
        summary: 'Left the shared city group.',
        payload: {},
      });

      res.json({ ok: true, permanent: true });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Failed to leave city.',
      });
    }
  });

  // Server-Validated Atomic Mutation Endpoint (Serialized per city + Conflict-Protected via save_version)
  app.post('/api/cities/:cityId/mutate', requireAuth, async (req: AuthedRequest, res) => {
    try {
      const user = req.authUser!;
      const cityId = req.params.cityId;
      const expectedVersion = Number(req.body?.expectedVersion);
      const action = req.body?.action as PendingMutationAction | undefined;

      if (!action || typeof action.type !== 'string') {
        res.status(400).json({ error: 'Invalid mutation payload.' });
        return;
      }

      const isMember = await ensureMembership(cityId, user.id);
      if (!isMember) {
        res.status(403).json({ error: 'Not authorized to modify this city.' });
        return;
      }

      await withCityMutationLock(cityId, async () => {
        const currentSession = await loadFullCitySession(cityId);
        if (!currentSession) {
          res.status(404).json({ error: 'City not found.' });
          return;
        }

        // Conflict Protection: reject stale writes except pure settings sync
        if (
          Number.isFinite(expectedVersion) &&
          expectedVersion !== currentSession.saveVersion &&
          action.type !== 'sync_settings'
        ) {
          res.status(409).json({
            conflict: true,
            error:
              'Another player saved a newer city update. Synced to latest saved state.',
            session: currentSession,
          });
          return;
        }

        let nextWorld = currentSession.world;
        let logSummary = '';
        const actionType = action.type;

        let insertedStructureId: string | null = null;
        let replacedRoadRows: DbStructureRow[] = [];
        let deletedStructureBackup: Omit<DbStructureRow, 'placed_at'> | null = null;

        if (action.type === 'build') {
          if (
            !isValidStructureKind(action.kind) ||
            !Number.isInteger(action.gx) ||
            !Number.isInteger(action.gz) ||
            !isValidRotation(action.rotation)
          ) {
            res.status(400).json({ error: 'Invalid building placement parameters.' });
            return;
          }

          const check = canPlaceStructure(
            nextWorld,
            action.kind,
            action.gx,
            action.gz,
            action.rotation
          );
          if (!check.ok) {
            res.status(400).json({ error: check.reason || 'Placement rejected.' });
            return;
          }

          const result = placeStructureInState(
            nextWorld,
            action.kind,
            action.gx,
            action.gz,
            action.rotation
          );
          if (!result) {
            res.status(400).json({ error: 'Could not place structure.' });
            return;
          }

          const requestedId = isSafeStructureId(action.structureId)
            ? action.structureId
            : null;
          const idAlreadyInCity = requestedId
            ? result.nextState.structures.some((s) => s.id === requestedId)
            : false;
          const placedId =
            requestedId && !idAlreadyInCity
              ? requestedId
              : `${cityId.slice(0, 8)}_${result.placed.id}`;

          result.placed.id = placedId;
          result.placed.placedBy = user.id;
          nextWorld = result.nextState;

          // Replace road in place if upgrading street <-> avenue (store backup for rollback safety)
          const item = STRUCTURE_CATALOG[action.kind];
          if (item.isRoad) {
            const { data: existingRoads } = await supabaseAdmin!
              .from('city_structures')
              .select('*')
              .eq('city_id', cityId)
              .eq('gx', action.gx)
              .eq('gz', action.gz)
              .in('kind', ['road_street', 'road_avenue']);

            replacedRoadRows = (existingRoads || []) as DbStructureRow[];

            if (replacedRoadRows.length > 0) {
              const { error: delRoadErr } = await supabaseAdmin!
                .from('city_structures')
                .delete()
                .eq('city_id', cityId)
                .in(
                  'id',
                  replacedRoadRows.map((r) => r.id)
                );

              if (delRoadErr) {
                res.status(500).json({ error: delRoadErr.message });
                return;
              }
            }
          }

          const { error: insertErr } = await supabaseAdmin!
            .from('city_structures')
            .insert({
              id: placedId,
              city_id: cityId,
              kind: result.placed.kind,
              gx: result.placed.gx,
              gz: result.placed.gz,
              rotation: result.placed.rotation,
              width: result.placed.width,
              depth: result.placed.depth,
              build_cost: result.placed.buildCost,
              level: result.placed.level,
              placed_by: user.id,
            });

          if (insertErr) {
            if (replacedRoadRows.length > 0) {
              await supabaseAdmin!
                .from('city_structures')
                .insert(replacedRoadRows);
            }
            res.status(500).json({ error: insertErr.message });
            return;
          }

          insertedStructureId = placedId;
          logSummary = `Built ${item.name} at (${action.gx}, ${action.gz}) for ₹${item.cost.toLocaleString('en-IN')}.`;
        } else if (action.type === 'remove') {
          if (typeof action.structureId !== 'string' || !action.structureId) {
            res.status(400).json({ error: 'Missing structureId.' });
            return;
          }

          const result = removeStructureInState(nextWorld, action.structureId);
          if (!result) {
            res.status(404).json({
              error: 'Structure was already removed by another player.',
              session: currentSession,
            });
            return;
          }

          deletedStructureBackup = {
            id: result.removed.id,
            city_id: cityId,
            kind: result.removed.kind,
            gx: result.removed.gx,
            gz: result.removed.gz,
            rotation: result.removed.rotation,
            width: result.removed.width,
            depth: result.removed.depth,
            build_cost: result.removed.buildCost,
            level: result.removed.level,
            placed_by: result.removed.placedBy ?? user.id,
          };

          nextWorld = result.nextState;
          const { error: delErr } = await supabaseAdmin!
            .from('city_structures')
            .delete()
            .eq('city_id', cityId)
            .eq('id', action.structureId);

          if (delErr) {
            res.status(500).json({ error: delErr.message });
            return;
          }

          const item = STRUCTURE_CATALOG[result.removed.kind];
          logSummary = `Removed ${item.name} (+₹${result.refund.toLocaleString('en-IN')} refund).`;
        } else if (action.type === 'expand_land') {
          const currentIdx = LAND_EXPANSION_TIERS.findIndex(
            (t) => t.radius === nextWorld.unlockedRadius
          );
          const nextTier = LAND_EXPANSION_TIERS[currentIdx + 1];
          if (!nextTier || nextTier.radius !== action.targetRadius) {
            res.status(400).json({ error: 'Invalid land expansion tier.' });
            return;
          }
          if (nextWorld.metrics.treasury < nextTier.cost) {
            res.status(400).json({
              error: `Need ₹${nextTier.cost.toLocaleString('en-IN')} to expand.`,
            });
            return;
          }

          nextWorld = {
            ...nextWorld,
            unlockedRadius: nextTier.radius,
            metrics: {
              ...nextWorld.metrics,
              treasury: nextWorld.metrics.treasury - nextTier.cost,
            },
          };
          logSummary = `Expanded city territory to ${nextTier.label} (-₹${nextTier.cost.toLocaleString('en-IN')}).`;
        } else if (action.type === 'cycle_income') {
          const cycles = Math.max(1, Math.min(5, Math.floor(Number(action.cycles) || 1)));
          const delta = nextWorld.metrics.netIncomePerCycle * cycles;
          nextWorld = {
            ...nextWorld,
            metrics: {
              ...nextWorld.metrics,
              treasury: Math.max(0, nextWorld.metrics.treasury + delta),
            },
          };
          logSummary = `Collected ${cycles} economy cycle (${delta >= 0 ? '+' : ''}₹${delta.toLocaleString('en-IN')}).`;
        } else if (
          action.type === 'sync_settings' ||
          action.type === 'manual_save'
        ) {
          const timeOfDay =
            typeof action.timeOfDay === 'number' &&
            Number.isFinite(action.timeOfDay)
              ? ((action.timeOfDay % 24) + 24) % 24
              : nextWorld.timeOfDay;
          const weather = isValidWeather(action.weather)
            ? action.weather
            : nextWorld.weather;
          const autoCycleTime = Boolean(action.autoCycleTime);

          nextWorld = {
            ...nextWorld,
            timeOfDay,
            weather,
            autoCycleTime,
          };
          logSummary =
            action.type === 'manual_save'
              ? 'Manual city checkpoint saved.'
              : `Updated world settings (${weather}, ${Math.floor(timeOfDay)}:00).`;
        } else {
          res.status(400).json({ error: 'Unknown mutation action.' });
          return;
        }

        const nextVersion = currentSession.saveVersion + 1;
        const { data: updatedCity, error: updErr } = await supabaseAdmin!
          .from('cities')
          .update({
            save_version: nextVersion,
            unlocked_radius: nextWorld.unlockedRadius,
            treasury: nextWorld.metrics.treasury,
            population: nextWorld.metrics.population,
            jobs: nextWorld.metrics.jobs,
            net_income_per_cycle: nextWorld.metrics.netIncomePerCycle,
            time_of_day: nextWorld.timeOfDay,
            auto_cycle_time: nextWorld.autoCycleTime,
            weather: nextWorld.weather,
            world_snapshot: nextWorld,
            last_saved_by: user.id,
          })
          .eq('id', cityId)
          .eq('save_version', currentSession.saveVersion)
          .select('save_version, updated_at')
          .maybeSingle();

        if (updErr || !updatedCity) {
          // Compensate any city_structures write so structures and cities never diverge on CAS conflict
          if (insertedStructureId) {
            await supabaseAdmin!
              .from('city_structures')
              .delete()
              .eq('city_id', cityId)
              .eq('id', insertedStructureId);
          }
          if (replacedRoadRows.length > 0) {
            await supabaseAdmin!
              .from('city_structures')
              .insert(replacedRoadRows);
          }
          if (deletedStructureBackup) {
            await supabaseAdmin!
              .from('city_structures')
              .insert(deletedStructureBackup);
          }

          const fresh = await loadFullCitySession(cityId);
          res.status(409).json({
            conflict: true,
            error: 'Concurrent city save detected. Refreshed latest saved state.',
            session: fresh,
          });
          return;
        }

        await supabaseAdmin!.from('city_save_logs').insert({
          city_id: cityId,
          player_id: user.id,
          save_version: nextVersion,
          action_type: actionType,
          summary: logSummary,
          payload: { opId: action.opId },
        });

        const { data: prof } = await supabaseAdmin!
          .from('player_profiles')
          .select('total_actions')
          .eq('id', user.id)
          .maybeSingle();

        await supabaseAdmin!
          .from('player_profiles')
          .update({
            total_actions: (prof?.total_actions || 0) + 1,
            last_seen_at: new Date().toISOString(),
          })
          .eq('id', user.id);

        const refreshed = await loadFullCitySession(cityId);
        if (!refreshed) {
          res.status(500).json({ error: 'City saved, but failed to reload updated session.' });
          return;
        }
        res.json({ session: refreshed });
      });
    } catch (err) {
      res.status(500).json({
        error: err instanceof Error ? err.message : 'Mutation failed.',
      });
    }
  });

  // Frontend Serving: Vite dev middleware in dev, dist/ static in production
  const isProd = process.env.NODE_ENV === 'production';
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Dream City server listening on http://0.0.0.0:${PORT}`);
  });
}

createServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
