import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  Building2,
  ChevronDown,
  ChevronUp,
  Cloud,
  CloudOff,
  CloudRain,
  Compass,
  Expand,
  Hammer,
  Home,
  Info,
  MousePointer,
  Pause,
  Play,
  RotateCw,
  Route,
  Save,
  Sprout,
  Sun,
  Trees,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  CATALOG_LIST,
  formatRupees,
  LAND_EXPANSION_TIERS,
  STRUCTURE_CATALOG,
} from '../game/catalog';
import {
  ActiveTool,
  BuildCategory,
  CameraPreset,
  CityMemberInfo,
  CityWorldState,
  PlacedStructure,
  PlayerProfile,
  SaveSyncStatus,
  ToastNotice,
  WeatherType,
} from '../game/types';

interface GameHUDProps {
  worldState: CityWorldState;
  activeTool: ActiveTool;
  activeCategory: BuildCategory;
  buildRotation: 0 | 1 | 2 | 3;
  selectedStructure: PlacedStructure | null;
  hoverInfo: { gx: number; gz: number; valid: boolean; reason?: string } | null;
  economyRunning: boolean;
  muted: boolean;
  toasts: ToastNotice[];
  profile: PlayerProfile | null;
  activeCityId: string | null;
  saveVersion: number;
  saveStatus: SaveSyncStatus;
  lastSaveError: string | null;
  pendingCount: number;
  liveMembers: CityMemberInfo[];
  onOpenMultiplayer: () => void;
  onManualSave: () => void;
  onSelectCategory: (cat: BuildCategory) => void;
  onSelectTool: (tool: ActiveTool) => void;
  onRotateBuild: () => void;
  onCameraPreset: (preset: CameraPreset) => void;
  onTimeChange: (hour: number) => void;
  onToggleAutoTime: () => void;
  onWeatherChange: (weather: WeatherType) => void;
  onExpandLand: () => void;
  onRemoveStructure: (id: string) => void;
  onDeselectStructure: () => void;
  onToggleEconomy: () => void;
  onToggleMute: () => void;
  onReturnHome?: () => void;
}

function formatHour(hour: number): string {
  const h = Math.floor(hour) % 24;
  const m = Math.floor((hour - Math.floor(hour)) * 60);
  const period = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  return `${h12}:${String(m).padStart(2, '0')} ${period}`;
}

export const GameHUD: React.FC<GameHUDProps> = ({
  worldState,
  activeTool,
  activeCategory,
  buildRotation,
  selectedStructure,
  hoverInfo,
  economyRunning,
  muted,
  toasts,
  profile,
  activeCityId,
  saveVersion,
  saveStatus,
  lastSaveError,
  pendingCount,
  liveMembers,
  onOpenMultiplayer,
  onManualSave,
  onSelectCategory,
  onSelectTool,
  onRotateBuild,
  onCameraPreset,
  onTimeChange,
  onToggleAutoTime,
  onWeatherChange,
  onExpandLand,
  onRemoveStructure,
  onDeselectStructure,
  onToggleEconomy,
  onToggleMute,
  onReturnHome,
}) => {
  const [dockCollapsed, setDockCollapsed] = useState(false);
  const [showGuideModal, setShowGuideModal] = useState(false);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.code === 'KeyH') {
        setDockCollapsed((v) => !v);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, []);

  const currentTierIdx = LAND_EXPANSION_TIERS.findIndex(
    (t) => t.radius === worldState.unlockedRadius
  );
  const nextExpansion =
    currentTierIdx >= 0 && currentTierIdx < LAND_EXPANSION_TIERS.length - 1
      ? LAND_EXPANSION_TIERS[currentTierIdx + 1]
      : null;

  const currentSizeLabel =
    LAND_EXPANSION_TIERS[currentTierIdx]?.label ??
    `${worldState.unlockedRadius * 2} × ${worldState.unlockedRadius * 2} Plots`;

  const filteredItems = CATALOG_LIST.filter(
    (item) => item.category === activeCategory
  );

  const selectedCatalogItem = selectedStructure
    ? STRUCTURE_CATALOG[selectedStructure.kind]
    : null;

  return (
    <>
      {/* Top Compact Status Strip */}
      <header className="pointer-events-none fixed top-4 left-4 right-4 z-20 flex flex-wrap items-center justify-between gap-3">
        <div className="pointer-events-auto flex flex-wrap items-center gap-4 rounded-xl bg-slate-950/92 px-4 py-2.5 border border-white/10 shadow-xl">
          <div className="flex items-center gap-2.5 pr-3 border-r border-white/10">
            {onReturnHome && (
              <button
                type="button"
                onClick={onReturnHome}
                className="p-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors"
                title="Return to Home Page"
                aria-label="Return to Home Page"
              >
                <Home className="w-4 h-4" />
              </button>
            )}
            <span className="font-display text-base font-extrabold tracking-tight text-white whitespace-nowrap max-w-[160px] truncate">
              {worldState.cityName}
            </span>
            <span className="text-xs text-slate-400 whitespace-nowrap">
              {activeCityId ? (
                <span
                  className={
                    saveStatus === 'saved'
                      ? 'text-emerald-400'
                      : saveStatus === 'saving'
                      ? 'text-sky-300'
                      : saveStatus === 'offline' || saveStatus === 'error'
                      ? 'text-rose-400 font-semibold'
                      : 'text-amber-300'
                  }
                  title={lastSaveError || undefined}
                >
                  {saveStatus === 'saved'
                    ? `Saved v${saveVersion}`
                    : saveStatus === 'saving'
                    ? 'Saving...'
                    : saveStatus === 'offline'
                    ? `Offline (${pendingCount} unsaved)`
                    : saveStatus === 'error'
                    ? `Save Failed (${pendingCount} unsaved)`
                    : `Unsaved (${pendingCount})`}
                </span>
              ) : (
                'Local Preview'
              )}
            </span>
          </div>

          <div className="flex items-center gap-5 text-xs">
            <div>
              <span className="text-slate-400 mr-1.5">Treasury</span>
              <span className="font-mono-num text-sm font-bold text-amber-400">
                {formatRupees(worldState.metrics.treasury)}
              </span>
              <span className="font-mono-num text-emerald-400 ml-1.5">
                {worldState.metrics.netIncomePerCycle >= 0 ? '+' : ''}
                {formatRupees(worldState.metrics.netIncomePerCycle)}/cycle
              </span>
            </div>

            <div className="hidden sm:block">
              <span className="text-slate-400 mr-1.5">Population</span>
              <span className="font-mono-num text-sm font-semibold text-white">
                {worldState.metrics.population}
              </span>
              <span className="text-slate-500 mx-1.5">·</span>
              <span className="text-slate-400 mr-1.5">Jobs</span>
              <span className="font-mono-num text-sm font-semibold text-sky-300">
                {worldState.metrics.jobs}
              </span>
            </div>

            <div className="hidden md:block">
              <span className="text-slate-400 mr-1.5">Land</span>
              <span className="font-mono-num text-slate-200 font-medium">
                {currentSizeLabel}
              </span>
            </div>

            <div className="hidden lg:block">
              <span className="font-mono-num text-slate-200">
                {formatHour(worldState.timeOfDay)}
              </span>
              <span className="text-slate-500 mx-1.5">·</span>
              <span className="capitalize text-slate-300">
                {worldState.weather}
              </span>
            </div>
          </div>
        </div>

        {/* Top-right compact utility controls */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5 rounded-xl bg-slate-950/92 p-1.5 border border-white/10 shadow-xl">
          {activeCityId && (
            <button
              type="button"
              onClick={onManualSave}
              disabled={saveStatus === 'saving'}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors whitespace-nowrap ${
                saveStatus === 'offline' || saveStatus === 'error'
                  ? 'bg-rose-600 text-white hover:bg-rose-500'
                  : 'bg-slate-800 text-slate-200 hover:bg-slate-700'
              }`}
              title={lastSaveError || 'Save city checkpoint to Supabase'}
            >
              {saveStatus === 'offline' ? (
                <CloudOff className="w-3.5 h-3.5" />
              ) : saveStatus === 'error' ? (
                <AlertTriangle className="w-3.5 h-3.5" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>
                {saveStatus === 'error' || saveStatus === 'offline'
                  ? 'Retry Save'
                  : saveStatus === 'saving'
                  ? 'Saving'
                  : 'Save'}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMultiplayer}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold bg-sky-500 text-slate-950 hover:bg-sky-400 transition-colors whitespace-nowrap"
          >
            <Users className="w-3.5 h-3.5" />
            <span>
              {activeCityId
                ? `Team (${liveMembers.filter((m) => m.isOnline).length}/${liveMembers.length || 1})`
                : profile
                ? 'City Lobby'
                : 'Sign In / Multiplayer'}
            </span>
          </button>

          <button
            type="button"
            onClick={onToggleEconomy}
            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap ${
              economyRunning
                ? 'bg-emerald-600 text-white hover:bg-emerald-500'
                : 'bg-slate-800 text-slate-300 hover:bg-slate-700'
            }`}
            title={economyRunning ? 'Pause cycle income' : 'Resume cycle income'}
          >
            {economyRunning ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
            <span>{economyRunning ? 'Running' : 'Paused'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleMute}
            className="p-2 rounded-lg text-slate-300 hover:text-white hover:bg-slate-800 transition-colors"
            title={muted ? 'Unmute sound effects' : 'Mute sound effects'}
            aria-label={muted ? 'Unmute sound effects' : 'Mute sound effects'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={() => setShowGuideModal(true)}
            className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium text-slate-200 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
          >
            <Info className="w-3.5 h-3.5" />
            <span>Guide</span>
          </button>
        </div>
      </header>

      {/* Toast Feedback Stack (Top Center-Right, unobtrusive) */}
      {toasts.length > 0 && (
        <div className="pointer-events-none fixed top-20 right-4 z-30 flex flex-col gap-2 max-w-xs">
          {toasts.map((t) => (
            <div
              key={t.id}
              className={`rounded-lg px-3.5 py-2 text-xs font-medium shadow-lg border ${
                t.tone === 'error'
                  ? 'bg-rose-950/95 border-rose-500/40 text-rose-100'
                  : t.tone === 'warning'
                  ? 'bg-amber-950/95 border-amber-500/40 text-amber-100'
                  : t.tone === 'success'
                  ? 'bg-emerald-950/95 border-emerald-500/40 text-emerald-100'
                  : 'bg-slate-900/95 border-white/15 text-slate-100'
              }`}
            >
              {t.message}
            </div>
          ))}
        </div>
      )}

      {/* Hover Tile Status Readout directly above bottom dock */}
      {hoverInfo && activeTool.mode !== 'inspect' && !dockCollapsed && (
        <div className="pointer-events-none fixed bottom-[216px] sm:bottom-[206px] left-1/2 -translate-x-1/2 z-20">
          <div
            className={`px-3 py-1 rounded-lg text-xs font-medium border shadow-md whitespace-nowrap ${
              hoverInfo.valid
                ? 'bg-slate-950/92 border-emerald-500/40 text-emerald-300'
                : 'bg-slate-950/92 border-rose-500/40 text-rose-300'
            }`}
          >
            <span className="font-mono-num mr-2">
              Plot ({hoverInfo.gx}, {hoverInfo.gz})
            </span>
            <span>
              {hoverInfo.reason
                ? hoverInfo.reason
                : activeTool.mode === 'build'
                ? 'Click to build'
                : 'Hover a structure to remove'}
            </span>
          </div>
        </div>
      )}

      {/* Collapsible Bottom Control Dock */}
      <section
        className={`fixed bottom-4 left-1/2 -translate-x-1/2 z-20 w-[94vw] max-w-[940px] transition-transform duration-200 ${
          dockCollapsed ? 'translate-y-[calc(100%-34px)]' : 'translate-y-0'
        }`}
      >
        {/* Dock Collapse Handle */}
        <div className="flex justify-center mb-1.5">
          <button
            type="button"
            onClick={() => setDockCollapsed((v) => !v)}
            className="flex items-center gap-1.5 rounded-t-lg rounded-b-md bg-slate-950/92 px-3.5 py-1 text-xs font-medium text-slate-300 hover:text-white border border-white/10 shadow-md transition-colors"
          >
            {dockCollapsed ? (
              <>
                <ChevronUp className="w-3.5 h-3.5" />
                <span>Show Build Dock (H)</span>
              </>
            ) : (
              <>
                <ChevronDown className="w-3.5 h-3.5" />
                <span>Hide Dock (H)</span>
              </>
            )}
          </button>
        </div>

        {/* Main Dock Body */}
        <div className="rounded-2xl bg-slate-950/94 border border-white/10 shadow-2xl p-3 space-y-2.5">
          {/* Selected Structure Inspector Row */}
          {selectedStructure && selectedCatalogItem && (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-900/90 border border-sky-500/30 px-3.5 py-2 text-xs">
              <div className="flex flex-wrap items-center gap-3">
                <span className="font-display font-bold text-sm text-white">
                  {selectedCatalogItem.name}
                </span>
                <span className="text-slate-400 capitalize">
                  {selectedCatalogItem.category}
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-slate-300">
                  Plot ({selectedStructure.gx}, {selectedStructure.gz})
                </span>
                <span className="text-slate-600">·</span>
                <span className="font-mono-num text-emerald-400">
                  +{formatRupees(selectedCatalogItem.incomePerCycle)} income
                </span>
                <span className="font-mono-num text-amber-300">
                  -{formatRupees(selectedCatalogItem.upkeepPerCycle)} upkeep
                </span>
                {selectedCatalogItem.populationBonus > 0 && (
                  <span className="font-mono-num text-sky-300">
                    +{selectedCatalogItem.populationBonus} residents
                  </span>
                )}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => onRemoveStructure(selectedStructure.id)}
                  className="flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-500 text-white font-medium transition-colors whitespace-nowrap"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>
                    Remove (+
                    {formatRupees(
                      Math.round(
                        selectedStructure.buildCost *
                          selectedCatalogItem.refundRatio
                      )
                    )}
                    )
                  </span>
                </button>
                <button
                  type="button"
                  onClick={onDeselectStructure}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                  aria-label="Close inspector"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
          )}

          {/* Top Controls & Category Tabs */}
          <div className="flex flex-wrap items-center justify-between gap-2">
            {/* Primary Tool & Build Category Switcher */}
            <div className="flex items-center gap-1 overflow-x-auto dock-scroll">
              <button
                type="button"
                onClick={() => onSelectTool({ mode: 'inspect' })}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTool.mode === 'inspect'
                    ? 'bg-sky-500 text-slate-950 font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <MousePointer className="w-3.5 h-3.5" />
                <span>Inspect</span>
              </button>

              <button
                type="button"
                onClick={() => onSelectTool({ mode: 'bulldoze' })}
                className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTool.mode === 'bulldoze'
                    ? 'bg-rose-500 text-white font-semibold'
                    : 'bg-slate-900 text-slate-300 hover:text-white hover:bg-slate-800'
                }`}
              >
                <Hammer className="w-3.5 h-3.5" />
                <span>Demolish</span>
              </button>

              {activeTool.mode === 'build' &&
                !STRUCTURE_CATALOG[activeTool.kind].isRoad && (
                  <button
                    type="button"
                    onClick={onRotateBuild}
                    className="flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium bg-amber-500/20 text-amber-300 border border-amber-500/30 hover:bg-amber-500/30 transition-colors whitespace-nowrap shrink-0"
                    title="Rotate building 90 degrees (R)"
                  >
                    <RotateCw className="w-3.5 h-3.5" />
                    <span>{buildRotation * 90}°</span>
                  </button>
                )}

              <div className="h-5 w-px bg-white/10 mx-1 shrink-0" />

              {(
                [
                  { id: 'roads', label: 'Roads', Icon: Route },
                  { id: 'farming', label: 'Farming', Icon: Sprout },
                  { id: 'buildings', label: 'Buildings', Icon: Building2 },
                  { id: 'services', label: 'Services', Icon: Trees },
                  { id: 'world', label: 'World & Land', Icon: Compass },
                ] as const
              ).map(({ id, label, Icon }) => {
                const isActive = activeCategory === id;
                return (
                  <button
                    key={id}
                    type="button"
                    onClick={() => onSelectCategory(id)}
                    className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      isActive
                        ? 'bg-white text-slate-950 font-semibold'
                        : 'text-slate-300 hover:text-white hover:bg-slate-800'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{label}</span>
                  </button>
                );
              })}
            </div>

            {/* Camera View Presets */}
            <div className="hidden md:flex items-center gap-1 bg-slate-900 rounded-lg p-1 border border-white/5">
              {(
                [
                  { id: 'isometric', label: 'Iso' },
                  { id: 'top', label: 'Top' },
                  { id: 'street', label: 'Street' },
                  { id: 'overview', label: 'Valley' },
                ] as const
              ).map((cam) => (
                <button
                  key={cam.id}
                  type="button"
                  onClick={() => onCameraPreset(cam.id)}
                  className="px-2.5 py-1 rounded-md text-xs font-medium text-slate-300 hover:text-white hover:bg-slate-800 transition-colors whitespace-nowrap"
                >
                  {cam.label}
                </button>
              ))}
            </div>
          </div>

          {/* Dock Content Area */}
          {activeCategory !== 'world' ? (
            <div className="flex items-stretch gap-2.5 overflow-x-auto dock-scroll pb-1">
              {filteredItems.map((item) => {
                const selected =
                  activeTool.mode === 'build' && activeTool.kind === item.kind;
                const canAfford = worldState.metrics.treasury >= item.cost;

                return (
                  <button
                    key={item.kind}
                    type="button"
                    onClick={() =>
                      onSelectTool({ mode: 'build', kind: item.kind })
                    }
                    className={`flex flex-col justify-between text-left min-w-[164px] max-w-[180px] shrink-0 rounded-xl p-2.5 border transition-colors ${
                      selected
                        ? 'bg-emerald-500/18 border-emerald-400 text-white'
                        : 'bg-slate-900/90 border-white/10 text-slate-200 hover:border-white/25 hover:bg-slate-800/90'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-display text-xs font-bold leading-snug">
                        {item.name}
                      </span>
                      <span
                        className="w-2.5 h-2.5 rounded-sm shrink-0 mt-0.5"
                        style={{ backgroundColor: item.accentHex }}
                      />
                    </div>

                    <p className="text-[11px] text-slate-400 line-clamp-2 mt-1 leading-tight">
                      {item.summary}
                    </p>

                    <div className="flex items-center justify-between gap-2 mt-2 pt-1.5 border-t border-white/10 text-[11px]">
                      <span
                        className={`font-mono-num font-bold ${
                          canAfford ? 'text-amber-300' : 'text-rose-400'
                        }`}
                      >
                        {formatRupees(item.cost)}
                      </span>
                      <span className="font-mono-num text-slate-400">
                        {item.width}×{item.depth}
                      </span>
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            /* World, Time, Weather & Land Expansion Panel */
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
              {/* Day & Night Time Control */}
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-display font-semibold text-white">
                    Day & Night Cycle
                  </span>
                  <button
                    type="button"
                    onClick={onToggleAutoTime}
                    className={`px-2 py-0.5 rounded text-[11px] font-medium transition-colors ${
                      worldState.autoCycleTime
                        ? 'bg-sky-500 text-slate-950'
                        : 'bg-slate-800 text-slate-300 hover:text-white'
                    }`}
                  >
                    {worldState.autoCycleTime ? 'Auto On' : 'Manual'}
                  </button>
                </div>
                <input
                  type="range"
                  min={0}
                  max={23.75}
                  step={0.25}
                  value={worldState.timeOfDay}
                  onChange={(e) => onTimeChange(parseFloat(e.target.value))}
                  className="w-full accent-amber-400 cursor-pointer"
                  aria-label="Time of day"
                />
                <div className="flex items-center justify-between gap-1.5">
                  <button
                    type="button"
                    onClick={() => onTimeChange(9.5)}
                    className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    Morning
                  </button>
                  <button
                    type="button"
                    onClick={() => onTimeChange(18.0)}
                    className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    Sunset
                  </button>
                  <button
                    type="button"
                    onClick={() => onTimeChange(22.0)}
                    className="flex-1 py-1 rounded bg-slate-800 hover:bg-slate-700 text-slate-200"
                  >
                    Night
                  </button>
                </div>
              </div>

              {/* Weather System */}
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 space-y-2">
                <span className="block font-display font-semibold text-white">
                  Weather Conditions
                </span>
                <div className="grid grid-cols-3 gap-1.5 pt-1">
                  {(
                    [
                      { id: 'sunny', label: 'Sunny', Icon: Sun },
                      { id: 'cloudy', label: 'Cloudy', Icon: Cloud },
                      { id: 'rain', label: 'Rain', Icon: CloudRain },
                    ] as const
                  ).map(({ id, label, Icon }) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => onWeatherChange(id)}
                      className={`flex flex-col items-center justify-center gap-1 py-2.5 rounded-lg border transition-colors ${
                        worldState.weather === id
                          ? 'bg-sky-500/20 border-sky-400 text-white'
                          : 'bg-slate-800/80 border-white/5 text-slate-300 hover:text-white'
                      }`}
                    >
                      <Icon className="w-4 h-4" />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>
              </div>

              {/* Land Expansion */}
              <div className="rounded-xl bg-slate-900/90 border border-white/10 p-3 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between">
                    <span className="font-display font-semibold text-white">
                      City Territory
                    </span>
                    <span className="font-mono-num text-slate-300">
                      {currentSizeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-400 mt-1">
                    Expand the municipal border to unlock more farmland and city blocks.
                  </p>
                </div>

                {nextExpansion ? (
                  <button
                    type="button"
                    onClick={onExpandLand}
                    disabled={worldState.metrics.treasury < nextExpansion.cost}
                    className="mt-2 flex items-center justify-center gap-1.5 w-full py-2 px-3 rounded-lg bg-amber-500 hover:bg-amber-400 disabled:bg-slate-800 disabled:text-slate-500 text-slate-950 font-semibold transition-colors"
                  >
                    <Expand className="w-3.5 h-3.5" />
                    <span>
                      Expand to {nextExpansion.label} ({formatRupees(nextExpansion.cost)})
                    </span>
                  </button>
                ) : (
                  <div className="mt-2 py-2 px-3 rounded-lg bg-emerald-500/15 border border-emerald-500/30 text-emerald-300 text-center font-medium">
                    Maximum Stage 1 Territory Unlocked
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </section>

      {/* Controls & Stage Roadmap Modal */}
      {showGuideModal && (
        <div className="fixed inset-0 z-40 flex items-center justify-center bg-slate-950/75 p-4">
          <div className="w-full max-w-xl rounded-2xl bg-slate-900 border border-white/15 shadow-2xl p-6 space-y-5 text-sm text-slate-200 max-h-[90vh] overflow-y-auto">
            <div className="flex items-start justify-between gap-4">
              <div>
                <h2 className="font-display text-xl font-bold text-white">
                  Dream City — Stage 1 & 2 Guide
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  3D cartoon city builder with Supabase permanent save and 3-player cooperative cities.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                aria-label="Close modal"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3.5 space-y-1.5">
                <h3 className="font-display font-bold text-white">Camera & Controls</h3>
                <p className="text-slate-300">Left-drag: Orbit camera</p>
                <p className="text-slate-300">Right-drag or WASD / Arrows: Pan</p>
                <p className="text-slate-300">Scroll / Pinch: Zoom in & out</p>
                <p className="text-slate-300">Q / E: Rotate camera</p>
                <p className="text-slate-300">R: Rotate building 90°</p>
                <p className="text-slate-300">H: Hide/Show dock · Esc: Inspect</p>
              </div>

              <div className="rounded-xl bg-slate-950/70 border border-white/10 p-3.5 space-y-1.5">
                <h3 className="font-display font-bold text-white">Completed (Stages 1 & 2)</h3>
                <p className="text-emerald-300">• 3D valley, river, bridges & forest</p>
                <p className="text-emerald-300">• Auto-tiling roads, farms & buildings</p>
                <p className="text-emerald-300">• Supabase Auth & player profiles</p>
                <p className="text-emerald-300">• Shared 3-player cities & Realtime sync</p>
                <p className="text-emerald-300">• Versioned save, autosave & retry queue</p>
              </div>
            </div>

            <div className="rounded-xl bg-slate-950/70 border border-amber-500/25 p-3.5 text-xs space-y-1.5">
              <h3 className="font-display font-bold text-amber-300">
                Upcoming Stages (Not Yet Implemented)
              </h3>
              <p className="text-slate-300">
                Next up in <strong>Stage 3+</strong>: project-wise financial ledgers, city bank & loans, citizen simulation, traffic congestion, work assignments, team task board, and rewarded-ad tracking.
              </p>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={() => setShowGuideModal(false)}
                className="px-4 py-2 rounded-lg bg-white text-slate-950 font-semibold text-xs hover:bg-slate-200 transition-colors"
              >
                Back to City
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
};
