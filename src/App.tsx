import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { CityViewport } from './components/CityViewport';
import { GameHUD } from './components/GameHUD';
import { MultiplayerModal } from './components/MultiplayerModal';
import { gameAudio } from './game/audio';
import {
  formatRupees,
  LAND_EXPANSION_TIERS,
  STRUCTURE_CATALOG,
} from './game/catalog';
import type {
  ActiveTool,
  BuildCategory,
  CameraPreset,
  CityMemberInfo,
  CitySummary,
  CityWorldState,
  PendingMutationAction,
  PersistentCitySession,
  PlayerProfile,
  SaveSyncStatus,
  ToastNotice,
  WeatherType,
} from './game/types';
import {
  canPlaceStructure,
  createInitialCityState,
  placeStructureInState,
  removeStructureInState,
} from './game/worldState';
import {
  CityApiError,
  createSharedCity,
  fetchServerHealth,
  joinSharedCity,
  leaveSharedCity,
  listMyCities,
  loadSharedCity,
  mutateSharedCity,
  type ServerHealthStatus,
  syncPlayerProfile,
} from './services/cityApi';
import {
  isSupabaseBrowserConfigured,
  supabase,
} from './services/supabaseClient';

const LAST_CITY_KEY = 'dream_city_last_city_id';
const PENDING_QUEUE_PREFIX = 'dream_city_pending_ops_';

function makeOpId(): string {
  return `op_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
}

export default function App() {
  // Stage 1 Core 3D City State
  const [worldState, setWorldState] = useState<CityWorldState>(() =>
    createInitialCityState()
  );
  const [activeCategory, setActiveCategory] = useState<BuildCategory>('roads');
  const [activeTool, setActiveTool] = useState<ActiveTool>({
    mode: 'build',
    kind: 'road_street',
  });
  const [buildRotation, setBuildRotation] = useState<0 | 1 | 2 | 3>(0);
  const [selectedStructureId, setSelectedStructureId] = useState<string | null>(
    null
  );
  const [hoverInfo, setHoverInfo] = useState<{
    gx: number;
    gz: number;
    valid: boolean;
    reason?: string;
  } | null>(null);
  const [cameraRequest, setCameraRequest] = useState<{
    preset: CameraPreset;
    seq: number;
  } | null>(null);
  const [economyRunning, setEconomyRunning] = useState(true);
  const [muted, setMuted] = useState(false);
  const [toasts, setToasts] = useState<ToastNotice[]>([]);

  // Stage 2 Auth, Persistence & 3-Player Multiplayer State
  const [serverHealth, setServerHealth] = useState<ServerHealthStatus | null>(
    null
  );
  const [accessToken, setAccessToken] = useState<string | null>(null);
  const [profile, setProfile] = useState<PlayerProfile | null>(null);
  const [myCities, setMyCities] = useState<CitySummary[]>([]);
  const [activeCity, setActiveCity] = useState<PersistentCitySession | null>(
    null
  );
  const [onlineMemberIds, setOnlineMemberIds] = useState<Set<string>>(
    new Set()
  );
  const [saveStatus, setSaveStatus] = useState<SaveSyncStatus>('local-only');
  const [lastSaveError, setLastSaveError] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<string | null>(null);
  const [pendingQueue, setPendingQueue] = useState<PendingMutationAction[]>(
    []
  );
  const [multiplayerOpen, setMultiplayerOpen] = useState(false);
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authInfo, setAuthInfo] = useState<string | null>(null);

  // Refs for async flushing & Realtime sync without stale closures
  const activeCityRef = useRef<PersistentCitySession | null>(null);
  const accessTokenRef = useRef<string | null>(null);
  const pendingQueueRef = useRef<PendingMutationAction[]>([]);
  const flushingRef = useRef(false);
  const worldStateRef = useRef<CityWorldState>(worldState);
  const realtimeChannelRef = useRef<ReturnType<
    NonNullable<typeof supabase>['channel']
  > | null>(null);

  activeCityRef.current = activeCity;
  accessTokenRef.current = accessToken;
  pendingQueueRef.current = pendingQueue;
  worldStateRef.current = worldState;

  const pushToast = useCallback(
    (message: string, tone: ToastNotice['tone'] = 'info') => {
      const id = `${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-2), { id, tone, message }]);
      window.setTimeout(() => {
        setToasts((prev) => prev.filter((t) => t.id !== id));
      }, 3600);
    },
    []
  );

  const persistPendingQueueBuffer = useCallback(
    (cityId: string | null, ops: PendingMutationAction[]) => {
      if (!cityId) return;
      try {
        if (ops.length === 0) {
          localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${cityId}`);
        } else {
          localStorage.setItem(
            `${PENDING_QUEUE_PREFIX}${cityId}`,
            JSON.stringify(ops)
          );
        }
      } catch {
        // Ignore storage quota errors
      }
    },
    []
  );

  const applyServerSession = useCallback((session: PersistentCitySession) => {
    setActiveCity(session);
    setWorldState(session.world);
    setLastSavedAt(session.updatedAt);
    setSaveStatus('saved');
    setLastSaveError(null);
    try {
      localStorage.setItem(LAST_CITY_KEY, session.cityId);
    } catch {
      // Ignore storage error
    }
  }, []);

  const flushPendingMutations = useCallback(async () => {
    if (flushingRef.current) return;
    const city = activeCityRef.current;
    const token = accessTokenRef.current;
    if (!city || !token) return;

    const queue = pendingQueueRef.current;
    if (queue.length === 0) return;

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      setSaveStatus('offline');
      setLastSaveError(
        'No internet connection. Pending changes will retry once online.'
      );
      return;
    }

    flushingRef.current = true;
    setSaveStatus('saving');
    setLastSaveError(null);

    try {
      let currentSession = city;
      let remaining = [...queue];

      while (remaining.length > 0) {
        const nextOp = remaining[0];
        try {
          currentSession = await mutateSharedCity(
            token,
            currentSession.cityId,
            currentSession.saveVersion,
            nextOp
          );
          remaining = remaining.slice(1);
          setPendingQueue(remaining);
          persistPendingQueueBuffer(currentSession.cityId, remaining);
          applyServerSession(currentSession);

          // Broadcast quick sync ping to online teammates
          realtimeChannelRef.current?.send({
            type: 'broadcast',
            event: 'city-mutated',
            payload: {
              cityId: currentSession.cityId,
              saveVersion: currentSession.saveVersion,
            },
          });
        } catch (err) {
          if (err instanceof CityApiError) {
            if (err.isConflict && err.latestSession) {
              // Refresh authoritative state so older writes never overwrite newer work
              applyServerSession(err.latestSession);
              remaining = remaining.slice(1);
              setPendingQueue(remaining);
              persistPendingQueueBuffer(err.latestSession.cityId, remaining);
              pushToast(
                'Conflict prevented: loaded newer city update from another player.',
                'warning'
              );
              currentSession = err.latestSession;
              continue;
            }

            if (err.isNetworkError || !navigator.onLine) {
              setSaveStatus('offline');
              setLastSaveError(err.message);
              pushToast(
                'Connection lost — unsaved changes queued for retry.',
                'error'
              );
              break;
            }

            // Validation error from server: discard rejected action & restore authoritative state
            remaining = remaining.slice(1);
            setPendingQueue(remaining);
            persistPendingQueueBuffer(currentSession.cityId, remaining);
            setSaveStatus('error');
            setLastSaveError(err.message);
            pushToast(err.message, 'error');
            if (err.latestSession) {
              applyServerSession(err.latestSession);
            } else {
              const refreshed = await loadSharedCity(
                token,
                currentSession.cityId
              ).catch(() => null);
              if (refreshed) applyServerSession(refreshed);
            }
            break;
          }

          setSaveStatus('error');
          setLastSaveError(
            err instanceof Error ? err.message : 'Save failed.'
          );
          pushToast('Failed to save changes. Use Retry Save.', 'error');
          break;
        }
      }
    } finally {
      flushingRef.current = false;
    }
  }, [applyServerSession, persistPendingQueueBuffer, pushToast]);

  const enqueueMutation = useCallback(
    (action: PendingMutationAction) => {
      const city = activeCityRef.current;
      if (!city) return;
      const next = [...pendingQueueRef.current, action];
      setPendingQueue(next);
      persistPendingQueueBuffer(city.cityId, next);
      setSaveStatus(
        typeof navigator !== 'undefined' && !navigator.onLine
          ? 'offline'
          : 'unsaved'
      );
      void flushPendingMutations();
    },
    [flushPendingMutations, persistPendingQueueBuffer]
  );

  // 1. Check backend health on mount
  useEffect(() => {
    fetchServerHealth()
      .then((h) => setServerHealth(h))
      .catch(() => setServerHealth(null));
  }, []);

  // 2. Listen for browser online / offline events
  useEffect(() => {
    const onOffline = () => {
      if (activeCityRef.current) {
        setSaveStatus('offline');
        setLastSaveError(
          'Internet disconnected. Unsaved actions are held safely until reconnected.'
        );
        pushToast('You are offline — saves paused until reconnected.', 'error');
      }
    };
    const onOnline = () => {
      if (activeCityRef.current) {
        pushToast('Connection restored — syncing city saves...', 'info');
        void flushPendingMutations();
      }
    };
    window.addEventListener('offline', onOffline);
    window.addEventListener('online', onOnline);
    return () => {
      window.removeEventListener('offline', onOffline);
      window.removeEventListener('online', onOnline);
    };
  }, [flushPendingMutations, pushToast]);

  // 3. Supabase Auth Session Lifecycle & Auto-Resume Last City
  useEffect(() => {
    if (!supabase) return;

    const bootstrapSession = async (token: string | null) => {
      setAccessToken(token);
      if (!token) {
        setProfile(null);
        setMyCities([]);
        setActiveCity(null);
        setSaveStatus('local-only');
        return;
      }

      try {
        const syncedProfile = await syncPlayerProfile(token, {
          isOnline: true,
        });
        setProfile(syncedProfile);
        const cities = await listMyCities(token);
        setMyCities(cities);

        const lastCityId = localStorage.getItem(LAST_CITY_KEY);
        if (lastCityId && cities.some((c) => c.id === lastCityId)) {
          const loaded = await loadSharedCity(token, lastCityId);
          applyServerSession(loaded);

          // Check if there were queued offline mutations from an interrupted session
          const bufferedRaw = localStorage.getItem(
            `${PENDING_QUEUE_PREFIX}${lastCityId}`
          );
          if (bufferedRaw) {
            try {
              const buffered = JSON.parse(
                bufferedRaw
              ) as PendingMutationAction[];
              if (Array.isArray(buffered) && buffered.length > 0) {
                setPendingQueue(buffered);
                setSaveStatus('unsaved');
                window.setTimeout(() => void flushPendingMutations(), 400);
              }
            } catch {
              localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${lastCityId}`);
            }
          }
        }
      } catch (err) {
        setAuthError(
          err instanceof Error
            ? err.message
            : 'Could not connect to Dream City server.'
        );
      }
    };

    supabase.auth.getSession().then(({ data }) => {
      void bootstrapSession(data.session?.access_token ?? null);
    });

    const { data: sub } = supabase.auth.onAuthStateChange((_event, session) => {
      void bootstrapSession(session?.access_token ?? null);
    });

    return () => {
      sub.subscription.unsubscribe();
    };
  }, [applyServerSession, flushPendingMutations]);

  // 4. Mark player offline cleanly on tab close if signed in
  useEffect(() => {
    const handleBeforeUnload = () => {
      const token = accessTokenRef.current;
      if (!token) return;
      fetch('/api/profile/sync', {
        method: 'POST',
        keepalive: true,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ isOnline: false }),
      }).catch(() => {});
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, []);

  // 5. Supabase Realtime Channel (Presence + Instant 3-Player Sync)
  useEffect(() => {
    const sbClient = supabase;
    if (!sbClient || !activeCity?.cityId || !profile) {
      realtimeChannelRef.current = null;
      setOnlineMemberIds(new Set());
      return;
    }

    const cityId = activeCity.cityId;
    const channel = sbClient.channel(`dream-city:${cityId}`, {
      config: { presence: { key: profile.id } },
    });

    const syncFromRemote = async (incomingVersion?: number) => {
      const token = accessTokenRef.current;
      const current = activeCityRef.current;
      if (!token || !current) return;
      if (
        typeof incomingVersion === 'number' &&
        incomingVersion <= current.saveVersion
      ) {
        return;
      }
      if (pendingQueueRef.current.length > 0 || flushingRef.current) return;
      try {
        const latest = await loadSharedCity(token, cityId);
        if (latest.saveVersion > (activeCityRef.current?.saveVersion ?? 0)) {
          applyServerSession(latest);
          pushToast(
            `City updated to v${latest.saveVersion} by a teammate.`,
            'info'
          );
        }
      } catch {
        // Ignore transient background fetch error
      }
    };

    channel
      .on('presence', { event: 'sync' }, () => {
        const state = channel.presenceState();
        const ids = new Set<string>(Object.keys(state));
        setOnlineMemberIds(ids);
      })
      .on('broadcast', { event: 'city-mutated' }, (msg) => {
        const ver = msg.payload?.saveVersion as number | undefined;
        void syncFromRemote(ver);
      })
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'cities',
          filter: `id=eq.${cityId}`,
        },
        (payload) => {
          const newRow = payload.new as { save_version?: number } | undefined;
          void syncFromRemote(newRow?.save_version);
        }
      )
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'city_members',
          filter: `city_id=eq.${cityId}`,
        },
        () => {
          const token = accessTokenRef.current;
          if (!token) return;
          loadSharedCity(token, cityId)
            .then((latest) => {
              setActiveCity((prev) =>
                prev
                  ? {
                      ...prev,
                      members: latest.members,
                    }
                  : latest
              );
            })
            .catch(() => {});
        }
      )
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED') {
          await channel.track({
            playerId: profile.id,
            displayName: profile.displayName,
            avatarColor: profile.avatarColor,
          });
        }
      });

    realtimeChannelRef.current = channel;

    return () => {
      sbClient.removeChannel(channel);
      realtimeChannelRef.current = null;
    };
  }, [activeCity?.cityId, applyServerSession, profile, pushToast]);

  // 6. Periodic Economy Cycle + Autosave Retry Timer
  useEffect(() => {
    if (!economyRunning) return;
    const timer = window.setInterval(() => {
      if (activeCityRef.current) {
        if (pendingQueueRef.current.length === 0) {
          enqueueMutation({
            opId: makeOpId(),
            type: 'cycle_income',
            cycles: 1,
          });
        }
      } else {
        setWorldState((prev) => {
          const delta = prev.metrics.netIncomePerCycle;
          if (delta === 0) return prev;
          return {
            ...prev,
            metrics: {
              ...prev.metrics,
              treasury: Math.max(0, prev.metrics.treasury + delta),
            },
          };
        });
      }
    }, 10000);
    return () => window.clearInterval(timer);
  }, [economyRunning, enqueueMutation]);

  // Periodic autosave checkpoint every 20 seconds when in a shared city
  useEffect(() => {
    if (!activeCity?.cityId) return;
    const timer = window.setInterval(() => {
      if (pendingQueueRef.current.length > 0) {
        void flushPendingMutations();
      } else if (worldStateRef.current.autoCycleTime) {
        enqueueMutation({
          opId: makeOpId(),
          type: 'sync_settings',
          timeOfDay: worldStateRef.current.timeOfDay,
          autoCycleTime: worldStateRef.current.autoCycleTime,
          weather: worldStateRef.current.weather,
        });
      }
    }, 20000);
    return () => window.clearInterval(timer);
  }, [activeCity?.cityId, enqueueMutation, flushPendingMutations]);

  // Auto day/night visual progression
  useEffect(() => {
    if (!worldState.autoCycleTime) return;
    const timer = window.setInterval(() => {
      setWorldState((prev) => ({
        ...prev,
        timeOfDay: (prev.timeOfDay + 0.08) % 24,
      }));
    }, 250);
    return () => window.clearInterval(timer);
  }, [worldState.autoCycleTime]);

  // Keyboard shortcuts: R to rotate build, Esc to inspect
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.code === 'KeyR') {
        setBuildRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3);
      } else if (e.code === 'Escape') {
        setActiveTool({ mode: 'inspect' });
        setSelectedStructureId(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  // Stage 1 Gameplay Handlers (enhanced with Stage 2 server persistence when in a city)
  const handleSelectCategory = useCallback((cat: BuildCategory) => {
    setActiveCategory(cat);
    if (cat === 'roads') {
      setActiveTool({ mode: 'build', kind: 'road_street' });
    } else if (cat === 'farming') {
      setActiveTool({ mode: 'build', kind: 'farm_wheat' });
    } else if (cat === 'buildings') {
      setActiveTool({ mode: 'build', kind: 'res_cottage' });
    } else if (cat === 'services') {
      setActiveTool({ mode: 'build', kind: 'svc_park' });
    } else {
      setActiveTool({ mode: 'inspect' });
    }
  }, []);

  const handlePlaceAt = useCallback(
    (gx: number, gz: number) => {
      if (activeTool.mode !== 'build') return;
      const check = canPlaceStructure(
        worldState,
        activeTool.kind,
        gx,
        gz,
        buildRotation
      );
      if (!check.ok) {
        gameAudio.playError();
        pushToast(check.reason || 'Cannot build here.', 'error');
        return;
      }

      const result = placeStructureInState(
        worldState,
        activeTool.kind,
        gx,
        gz,
        buildRotation
      );
      if (!result) return;

      const item = STRUCTURE_CATALOG[activeTool.kind];
      gameAudio.playBuild(Boolean(item.isRoad));
      setWorldState(result.nextState);
      setSelectedStructureId(null);
      pushToast(
        `Built ${item.name} (-${formatRupees(item.cost)})`,
        'success'
      );

      if (activeCityRef.current) {
        enqueueMutation({
          opId: makeOpId(),
          type: 'build',
          kind: activeTool.kind,
          gx,
          gz,
          rotation: buildRotation,
        });
      }
    },
    [activeTool, buildRotation, enqueueMutation, pushToast, worldState]
  );

  const handleRemoveStructure = useCallback(
    (id: string) => {
      const result = removeStructureInState(worldState, id);
      if (!result) return;
      gameAudio.playBulldoze();
      setWorldState(result.nextState);
      if (selectedStructureId === id) {
        setSelectedStructureId(null);
      }
      const item = STRUCTURE_CATALOG[result.removed.kind];
      pushToast(
        `Removed ${item.name} (+${formatRupees(result.refund)} refund)`,
        'warning'
      );

      if (activeCityRef.current) {
        enqueueMutation({
          opId: makeOpId(),
          type: 'remove',
          structureId: id,
        });
      }
    },
    [enqueueMutation, pushToast, selectedStructureId, worldState]
  );

  const handleExpandLand = useCallback(() => {
    const idx = LAND_EXPANSION_TIERS.findIndex(
      (t) => t.radius === worldState.unlockedRadius
    );
    if (idx < 0 || idx >= LAND_EXPANSION_TIERS.length - 1) return;
    const nextTier = LAND_EXPANSION_TIERS[idx + 1];
    if (worldState.metrics.treasury < nextTier.cost) {
      gameAudio.playError();
      pushToast(
        `Need ${formatRupees(nextTier.cost)} to expand city land.`,
        'error'
      );
      return;
    }
    gameAudio.playExpand();
    setWorldState((prev) => ({
      ...prev,
      unlockedRadius: nextTier.radius,
      metrics: {
        ...prev.metrics,
        treasury: prev.metrics.treasury - nextTier.cost,
      },
    }));
    pushToast(`City expanded to ${nextTier.label}!`, 'success');

    if (activeCityRef.current) {
      enqueueMutation({
        opId: makeOpId(),
        type: 'expand_land',
        targetRadius: nextTier.radius,
      });
    }
  }, [
    enqueueMutation,
    pushToast,
    worldState.metrics.treasury,
    worldState.unlockedRadius,
  ]);

  const handleToggleMute = useCallback(() => {
    setMuted((prev) => {
      const next = !prev;
      gameAudio.muted = next;
      return next;
    });
  }, []);

  // Stage 2 Auth & City Lobby Handlers
  const handleLogin = async (email: string, password: string) => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email,
        password,
      });
      if (error) throw error;
      setAuthInfo('Signed in successfully.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Sign in failed.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRegister = async (
    email: string,
    password: string,
    displayName: string
  ) => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const { data, error } = await supabase.auth.signUp({
        email,
        password,
        options: {
          data: { display_name: displayName },
        },
      });
      if (error) throw error;
      if (data.session) {
        setAuthInfo('Player account created and signed in!');
      } else {
        setAuthInfo(
          'Account registered! Check your email inbox to confirm your address, then sign in.'
        );
      }
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Registration failed.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleResetPassword = async (email: string) => {
    if (!supabase) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: window.location.origin,
      });
      if (error) throw error;
      setAuthInfo('Password reset link sent to your email.');
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not send reset email.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleLogout = async () => {
    if (!supabase) return;
    setAuthBusy(true);
    try {
      if (accessToken) {
        await syncPlayerProfile(accessToken, { isOnline: false }).catch(
          () => {}
        );
      }
      await supabase.auth.signOut();
      localStorage.removeItem(LAST_CITY_KEY);
      setActiveCity(null);
      setProfile(null);
      setMyCities([]);
      setWorldState(createInitialCityState());
      setSaveStatus('local-only');
      setPendingQueue([]);
      setAuthInfo('Signed out.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleUpdateDisplayName = async (displayName: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const updated = await syncPlayerProfile(accessToken, {
        displayName,
        isOnline: true,
      });
      setProfile(updated);
      setAuthInfo('Display name updated.');
      if (activeCity) {
        const refreshed = await loadSharedCity(accessToken, activeCity.cityId);
        applyServerSession(refreshed);
      }
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to update name.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleRefreshCities = async () => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const list = await listMyCities(accessToken);
      setMyCities(list);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not load saved cities.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleCreateCity = async (name: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const session = await createSharedCity(accessToken, name);
      applyServerSession(session);
      const list = await listMyCities(accessToken);
      setMyCities(list);
      pushToast(`Created ${name} (${session.inviteCode})`, 'success');
      setMultiplayerOpen(false);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Failed to create shared city.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleJoinCity = async (inviteCode: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    setAuthInfo(null);
    try {
      const session = await joinSharedCity(accessToken, inviteCode);
      applyServerSession(session);
      const list = await listMyCities(accessToken);
      setMyCities(list);
      pushToast(`Joined ${session.world.cityName}!`, 'success');
      setMultiplayerOpen(false);
    } catch (err) {
      setAuthError(
        err instanceof Error ? err.message : 'Could not join shared city.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleOpenCity = async (cityId: string) => {
    if (!accessToken) return;
    setAuthBusy(true);
    setAuthError(null);
    try {
      const session = await loadSharedCity(accessToken, cityId);
      applyServerSession(session);
      pushToast(
        `Loaded ${session.world.cityName} (Save v${session.saveVersion})`,
        'success'
      );
      setMultiplayerOpen(false);
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to load city.');
    } finally {
      setAuthBusy(false);
    }
  };

  const handleManualSave = useCallback(async () => {
    if (!activeCityRef.current) return;
    if (pendingQueueRef.current.length > 0) {
      await flushPendingMutations();
      return;
    }
    enqueueMutation({
      opId: makeOpId(),
      type: 'manual_save',
      timeOfDay: worldStateRef.current.timeOfDay,
      autoCycleTime: worldStateRef.current.autoCycleTime,
      weather: worldStateRef.current.weather,
    });
  }, [enqueueMutation, flushPendingMutations]);

  const handleExitToLobby = async () => {
    if (accessToken && activeCity) {
      await leaveSharedCity(accessToken, activeCity.cityId, false).catch(
        () => {}
      );
    }
    localStorage.removeItem(LAST_CITY_KEY);
    setActiveCity(null);
    setPendingQueue([]);
    setSaveStatus('local-only');
    setWorldState(createInitialCityState());
    if (accessToken) {
      const list = await listMyCities(accessToken).catch(() => []);
      setMyCities(list);
    }
  };

  const handleLeaveCityPermanently = async () => {
    if (!accessToken || !activeCity) return;
    setAuthBusy(true);
    try {
      await leaveSharedCity(accessToken, activeCity.cityId, true);
      localStorage.removeItem(LAST_CITY_KEY);
      localStorage.removeItem(`${PENDING_QUEUE_PREFIX}${activeCity.cityId}`);
      setActiveCity(null);
      setPendingQueue([]);
      setSaveStatus('local-only');
      setWorldState(createInitialCityState());
      const list = await listMyCities(accessToken);
      setMyCities(list);
      setAuthInfo('Left the shared city group.');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Failed to leave city.');
    } finally {
      setAuthBusy(false);
    }
  };

  const liveMembers: CityMemberInfo[] = useMemo(() => {
    if (!activeCity) return [];
    return activeCity.members.map((m) => ({
      ...m,
      isOnline:
        onlineMemberIds.has(m.playerId) ||
        m.playerId === profile?.id ||
        m.isOnline,
    }));
  }, [activeCity, onlineMemberIds, profile?.id]);

  const selectedStructure = useMemo(
    () =>
      worldState.structures.find((s) => s.id === selectedStructureId) ?? null,
    [selectedStructureId, worldState.structures]
  );

  return (
    <main className="relative w-screen h-screen overflow-hidden bg-slate-950">
      <CityViewport
        worldState={worldState}
        activeTool={activeTool}
        buildRotation={buildRotation}
        selectedStructureId={selectedStructureId}
        cameraRequest={cameraRequest}
        onPlaceAt={handlePlaceAt}
        onRemoveStructure={handleRemoveStructure}
        onSelectStructure={setSelectedStructureId}
        onHoverTileChange={setHoverInfo}
      />

      <GameHUD
        worldState={worldState}
        activeTool={activeTool}
        activeCategory={activeCategory}
        buildRotation={buildRotation}
        selectedStructure={selectedStructure}
        hoverInfo={hoverInfo}
        economyRunning={economyRunning}
        muted={muted}
        toasts={toasts}
        profile={profile}
        activeCityId={activeCity?.cityId ?? null}
        saveVersion={activeCity?.saveVersion ?? 1}
        saveStatus={saveStatus}
        lastSaveError={lastSaveError}
        pendingCount={pendingQueue.length}
        liveMembers={liveMembers}
        onOpenMultiplayer={() => {
          setAuthError(null);
          setAuthInfo(null);
          setMultiplayerOpen(true);
        }}
        onManualSave={() => void handleManualSave()}
        onSelectCategory={handleSelectCategory}
        onSelectTool={(tool) => {
          setActiveTool(tool);
          if (tool.mode !== 'inspect') setSelectedStructureId(null);
        }}
        onRotateBuild={() =>
          setBuildRotation((r) => ((r + 1) % 4) as 0 | 1 | 2 | 3)
        }
        onCameraPreset={(preset) =>
          setCameraRequest((prev) => ({ preset, seq: (prev?.seq ?? 0) + 1 }))
        }
        onTimeChange={(hour) => {
          setWorldState((prev) => ({ ...prev, timeOfDay: hour }));
          if (activeCityRef.current) {
            enqueueMutation({
              opId: makeOpId(),
              type: 'sync_settings',
              timeOfDay: hour,
              autoCycleTime: worldStateRef.current.autoCycleTime,
              weather: worldStateRef.current.weather,
            });
          }
        }}
        onToggleAutoTime={() => {
          const nextAuto = !worldStateRef.current.autoCycleTime;
          setWorldState((prev) => ({
            ...prev,
            autoCycleTime: nextAuto,
          }));
          if (activeCityRef.current) {
            enqueueMutation({
              opId: makeOpId(),
              type: 'sync_settings',
              timeOfDay: worldStateRef.current.timeOfDay,
              autoCycleTime: nextAuto,
              weather: worldStateRef.current.weather,
            });
          }
        }}
        onWeatherChange={(weather: WeatherType) => {
          setWorldState((prev) => ({ ...prev, weather }));
          if (activeCityRef.current) {
            enqueueMutation({
              opId: makeOpId(),
              type: 'sync_settings',
              timeOfDay: worldStateRef.current.timeOfDay,
              autoCycleTime: worldStateRef.current.autoCycleTime,
              weather,
            });
          }
        }}
        onExpandLand={handleExpandLand}
        onRemoveStructure={handleRemoveStructure}
        onDeselectStructure={() => setSelectedStructureId(null)}
        onToggleEconomy={() => setEconomyRunning((v) => !v)}
        onToggleMute={handleToggleMute}
      />

      <MultiplayerModal
        open={multiplayerOpen}
        onClose={() => setMultiplayerOpen(false)}
        supabaseConfigured={isSupabaseBrowserConfigured}
        serverHealth={serverHealth}
        profile={profile}
        myCities={myCities}
        activeCity={activeCity}
        liveMembers={liveMembers}
        saveStatus={saveStatus}
        lastSaveError={lastSaveError}
        lastSavedAt={lastSavedAt}
        pendingCount={pendingQueue.length}
        busy={authBusy}
        authError={authError}
        authInfo={authInfo}
        onLogin={handleLogin}
        onRegister={handleRegister}
        onResetPassword={handleResetPassword}
        onLogout={handleLogout}
        onUpdateDisplayName={handleUpdateDisplayName}
        onRefreshCities={handleRefreshCities}
        onCreateCity={handleCreateCity}
        onJoinCity={handleJoinCity}
        onOpenCity={handleOpenCity}
        onManualSave={handleManualSave}
        onExitToLobby={handleExitToLobby}
        onLeaveCityPermanently={handleLeaveCityPermanently}
      />
    </main>
  );
}
