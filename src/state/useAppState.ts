import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  TITLES,
  entityExists,
  entityKey,
  parseEntityKey,
  placesById,
  titlesById,
} from '../data/index.ts';
import type { AppView, EntityRef } from '../data/index.ts';
import type { TitleEra } from '../data/types.ts';
import { parseImportedWatchlist, serializeWatchlistBackup } from '../lib/spoiler.ts';

const STORAGE_KEY = 'tva-doomsday-state-v1';
export const THEME_STORAGE_KEY = 'tva_theme_v1';

export type AppTheme = 'light' | 'dark' | 'doom' | 'marvel';
export const VALID_THEMES: readonly AppTheme[] = ['light', 'dark', 'doom', 'marvel'];

export function getThemeMode(theme: AppTheme): 'light' | 'dark' {
  return theme === 'light' ? 'light' : 'dark';
}

export type TimelinePreset = 'all' | 'beginner' | 'essential' | 'key';

function readInitialTheme(): AppTheme {
  try {
    const raw = localStorage.getItem(THEME_STORAGE_KEY);
    if (raw && (VALID_THEMES as readonly string[]).includes(raw)) {
      return raw as AppTheme;
    }
    return 'light';
  } catch {
    return 'light';
  }
}

interface StoredState {
  watchedIds: string[];
  spoilerShield: boolean;
  showTheories: boolean;
  tmdbApiKey: string;
  welcomeExpanded: boolean;
}

const DEFAULT_STORED: StoredState = {
  watchedIds: [],
  spoilerShield: false,
  showTheories: false,
  tmdbApiKey: '',
  welcomeExpanded: false,
};

const VALID_VIEWS = new Set<AppView>([
  'hub',
  'graph',
  'timeline',
  'dossiers',
  'factions',
  'realities',
  'threads',
  'pathfinder',
]);

function readInitialStorage(): StoredState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_STORED;
    const parsed = JSON.parse(raw) as Partial<StoredState>;
    return {
      watchedIds: Array.isArray(parsed.watchedIds)
        ? parsed.watchedIds.filter((id): id is string => typeof id === 'string' && titlesById.has(id))
        : [],
      spoilerShield: Boolean(parsed.spoilerShield),
      showTheories: Boolean(parsed.showTheories),
      tmdbApiKey: typeof parsed.tmdbApiKey === 'string' ? parsed.tmdbApiKey : '',
      welcomeExpanded: Boolean(parsed.welcomeExpanded),
    };
  } catch {
    return DEFAULT_STORED;
  }
}

export function parseInitialUrlSearch(search: string): {
  view: AppView;
  selected: EntityRef | null;
} {
  try {
    const params = new URLSearchParams(search);
    const v = params.get('view') as AppView | null;
    const view = v && VALID_VIEWS.has(v) ? v : 'hub';
    const e = params.get('entity');
    const parsed = e ? parseEntityKey(e) : null;
    const selected = parsed && entityExists(parsed) ? parsed : null;
    return { view, selected };
  } catch {
    return { view: 'hub', selected: null };
  }
}

export function resolveEscapeDismissal(state: {
  settingsOpen: boolean;
  searchOpen: boolean;
  hasSelectedEntity: boolean;
  mobileMenuOpen: boolean;
}): 'settings' | 'search' | 'dossier' | 'mobileMenu' | null {
  if (state.settingsOpen) return 'settings';
  if (state.searchOpen) return 'search';
  if (state.hasSelectedEntity) return 'dossier';
  if (state.mobileMenuOpen) return 'mobileMenu';
  return null;
}

function readInitialUrl(): { view: AppView; selected: EntityRef | null } {
  try {
    return parseInitialUrlSearch(window.location.search);
  } catch {
    return { view: 'hub', selected: null };
  }
}

export function useAppState() {
  const [stored, setStored] = useState<StoredState>(readInitialStorage);
  const [theme, setTheme] = useState<AppTheme>(readInitialTheme);
  const initialUrl = useMemo(readInitialUrl, []);
  const [activeView, setActiveView] = useState<AppView>(initialUrl.view);
  const [selectedEntity, setSelectedEntity] = useState<EntityRef | null>(initialUrl.selected);
  const [graphFocusKey, setGraphFocusKey] = useState<string | null>(null);
  const [pathOriginKey, setPathOriginKey] = useState<string>('title:x-men-2000');
  const [pathTargetKey, setPathTargetKey] = useState<string>('title:avengers-doomsday');
  const [timelinePreset, setTimelinePreset] = useState<TimelinePreset>('all');

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(stored));
    } catch {
      // Ignore storage quota errors
    }
  }, [stored]);

  useEffect(() => {
    try {
      document.documentElement.dataset.theme = theme;
      document.documentElement.dataset.themeMode = getThemeMode(theme);
      localStorage.setItem(THEME_STORAGE_KEY, theme);
    } catch {
      // Ignore SSR or storage quota errors
    }
  }, [theme]);

  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      params.set('view', activeView);
      if (selectedEntity) {
        params.set('entity', entityKey(selectedEntity));
      } else {
        params.delete('entity');
      }
      const next = `${window.location.pathname}?${params.toString()}`;
      window.history.replaceState(null, '', next);
    } catch {
      // Ignore history API restrictions
    }
  }, [activeView, selectedEntity]);

  const watchedSet = useMemo(() => new Set(stored.watchedIds), [stored.watchedIds]);

  const toggleWatched = useCallback((titleId: string) => {
    if (!titlesById.has(titleId)) return;
    setStored((prev) => {
      const exists = prev.watchedIds.includes(titleId);
      const watchedIds = exists
        ? prev.watchedIds.filter((id) => id !== titleId)
        : [...prev.watchedIds, titleId];
      return { ...prev, watchedIds };
    });
  }, []);

  const markEraWatched = useCallback((era: TitleEra, watched: boolean) => {
    const eraIds = TITLES.filter((t) => t.era === era).map((t) => t.id);
    setStored((prev) => {
      const nextSet = new Set(prev.watchedIds);
      for (const id of eraIds) {
        if (watched) nextSet.add(id);
        else nextSet.delete(id);
      }
      return { ...prev, watchedIds: Array.from(nextSet) };
    });
  }, []);

  const toggleSpoilerShield = useCallback(() => {
    setStored((prev) => ({ ...prev, spoilerShield: !prev.spoilerShield }));
  }, []);

  const toggleTheories = useCallback(() => {
    setStored((prev) => ({ ...prev, showTheories: !prev.showTheories }));
  }, []);

  const cycleTheme = useCallback(() => {
    setTheme((prev) => {
      const idx = VALID_THEMES.indexOf(prev);
      return VALID_THEMES[(idx + 1) % VALID_THEMES.length]!;
    });
  }, []);

  const setTmdbApiKey = useCallback((tmdbApiKey: string) => {
    setStored((prev) => ({ ...prev, tmdbApiKey }));
  }, []);

  const toggleWelcomeExpanded = useCallback(() => {
    setStored((prev) => ({ ...prev, welcomeExpanded: !prev.welcomeExpanded }));
  }, []);

  const openBeginnerWatchPath = useCallback(() => {
    setTimelinePreset('beginner');
    setActiveView('timeline');
  }, []);

  const exportBackupJson = useCallback(() => {
    return serializeWatchlistBackup(stored.watchedIds);
  }, [stored.watchedIds]);

  const importBackupJson = useCallback((rawJson: string) => {
    const validIds = new Set(titlesById.keys());
    const result = parseImportedWatchlist(rawJson, validIds);
    if (!result.ok) return result;
    setStored((prev) => ({ ...prev, watchedIds: result.watchedIds }));
    return result;
  }, []);

  const resetProgress = useCallback(() => {
    setStored((prev) => ({ ...prev, watchedIds: [] }));
  }, []);

  const toGraphRef = useCallback((ref: EntityRef): EntityRef => {
    if (ref.kind !== 'place') return ref;
    return { kind: 'reality', id: placesById.get(ref.id)?.realityId ?? 'earth-616' };
  }, []);

  const focusInGraph = useCallback(
    (ref: EntityRef) => {
      setGraphFocusKey(entityKey(toGraphRef(ref)));
      setSelectedEntity(null);
      setActiveView('graph');
    },
    [toGraphRef],
  );

  const traceFromEntity = useCallback(
    (ref: EntityRef) => {
      const key = entityKey(toGraphRef(ref));
      setPathOriginKey(key);
      setPathTargetKey(
        key === 'title:avengers-doomsday' ? 'character:doctor-doom' : 'title:avengers-doomsday',
      );
      setSelectedEntity(null);
      setActiveView('pathfinder');
    },
    [toGraphRef],
  );

  return {
    activeView,
    setActiveView,
    selectedEntity,
    setSelectedEntity,
    graphFocusKey,
    setGraphFocusKey,
    pathOriginKey,
    setPathOriginKey,
    pathTargetKey,
    setPathTargetKey,
    watchedIds: stored.watchedIds,
    watchedSet,
    spoilerShield: stored.spoilerShield,
    showTheories: stored.showTheories,
    theme,
    tmdbApiKey: stored.tmdbApiKey,
    welcomeExpanded: stored.welcomeExpanded,
    timelinePreset,
    setTimelinePreset,
    toggleWatched,
    markEraWatched,
    toggleSpoilerShield,
    toggleTheories,
    setTheme,
    cycleTheme,
    setTmdbApiKey,
    toggleWelcomeExpanded,
    openBeginnerWatchPath,
    exportBackupJson,
    importBackupJson,
    resetProgress,
    focusInGraph,
    traceFromEntity,
  };
}
