import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import {
  Check,
  ExternalLink,
  GitBranch,
  Image as ImageIcon,
  Layers,
  RotateCcw,
  Search,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import {
  charactersById,
  realitiesById,
  threadsById,
  titlesById,
  type EntityRef,
} from '../data/index.ts';
import { buildUnifiedGraph, type GraphNode } from '../lib/graph.ts';
import {
  STORY_MAPS,
  computeBeamDurationMs,
  computeCurvedEdgePath,
  computeRisingCascadeLayout,
  shortenGraphLabel,
  type CascadeNodeSlot,
} from '../lib/graphTree.ts';
import { fetchWikiThumbnail } from '../lib/wikiImages.ts';

export interface DoomBackdropOption {
  id: string;
  label: string;
  url: string;
  credit: string;
  imgClass?: string;
}

export const DOOM_BACKDROPS: DoomBackdropOption[] = [
  {
    id: 'throne-tapestry',
    label: 'Throne Tapestry (4K)',
    url: 'https://w.wallhaven.cc/full/7j/wallhaven-7jmmzv.jpg',
    credit: 'Key Art: Marvel Studios · Avengers: Doomsday (Official Promo)',
  },
  {
    id: 'stained-glass',
    label: 'Latverian Stained Glass (4K)',
    url: 'https://w.wallhaven.cc/full/og/wallhaven-ogwwpm.jpg',
    credit: 'Key Art: Marvel Studios · Avengers: Doomsday Stained-Glass Promo',
  },
  {
    id: 'shattered-realities',
    label: 'Shattered Realities (4K)',
    url: 'https://w.wallhaven.cc/full/1q/wallhaven-1qq719.jpg',
    credit: 'Key Art: NetEase Games / Marvel Games · Marvel Rivals',
    imgClass: 'scale-[1.06]',
  },
  {
    id: 'painted-mask',
    label: 'Painted Doom Mask',
    url: 'https://cdn.marvel.com/content/2x/057drd_com_mas_dsk_03_0.webp',
    credit: 'Artwork: Marvel Comics · Doctor Doom Official Character Art',
  },
  {
    id: 'emerald-cloak',
    label: 'Emerald Cloak Splash',
    url: 'https://cdn.marvel.com/content/2x/057drd_com_mas_dsk_04.webp',
    credit: 'Artwork: Marvel Comics · Doctor Doom Classic Splash',
  },
  {
    id: 'god-emperor',
    label: 'God Emperor Doom',
    url: 'https://cdn.marvel.com/u/prod/marvel/i/mg/c/30/5cb73c66beb33/clean.jpg',
    credit: 'Cover Art: Alex Ross · Secret Wars (2015) #7 (Marvel Comics)',
    imgClass: 'object-[50%_46%] scale-110',
  },
  {
    id: 'obsidian-ink',
    label: 'Obsidian Ink Doom',
    url: 'https://w.wallhaven.cc/full/r7/wallhaven-r7pxvq.jpg',
    credit: 'Artwork: Marvel Comics · Classic Doctor Doom Illustration',
  },
];

const BACKDROP_STORAGE_KEY = 'tva_doom_backdrop_v1';
const SOUND_STORAGE_KEY = 'tva_web_sound_v1';
const DEFAULT_CENTER_KEY = 'title:avengers-doomsday';
const PAGE_SIZE = 5;

// D minor pentatonic crystalline scale (D4, F4, G4, A4, C5, D5, F5, A5)
const CHIME_SCALE_HZ = [293.66, 349.23, 392.0, 440.0, 523.25, 587.33, 698.46, 880.0] as const;

const KIND_GROUPS: { kind: GraphNode['kind']; heading: string; shortTag: string }[] = [
  { kind: 'reality', heading: 'Realities & Worlds', shortTag: 'WORLD' },
  { kind: 'title', heading: 'Films & Series', shortTag: 'FILM' },
  { kind: 'character', heading: 'Heroes & Villains', shortTag: 'HERO' },
  { kind: 'thread', heading: 'Story Threads', shortTag: 'PLOT' },
];

type DropletTint = 'emerald' | 'amber' | 'cyan' | 'violet';

function getDropletTint(node: GraphNode, tier: CascadeNodeSlot['tier']): DropletTint {
  if (tier === 'active' || node.key === 'character:doctor-doom') return 'emerald';
  if (node.isTheory || node.kind === 'thread') return 'violet';
  if (node.kind === 'reality') return 'cyan';
  if (node.kind === 'title') return 'amber';
  return 'emerald';
}

function getTintAccentHex(tint: DropletTint): string {
  switch (tint) {
    case 'cyan':
      return '#7dd3fc';
    case 'amber':
      return '#fde68a';
    case 'violet':
      return '#d8b4fe';
    default:
      return '#6ee7b7';
  }
}

function resolveStaticMedallionImage(node: GraphNode): string | null {
  if (node.kind === 'reality') {
    return realitiesById.get(node.ref.id)?.imagePath ?? null;
  }
  return null;
}

function resolveWikiPageForNode(node: GraphNode): string | null {
  if (node.kind === 'character') {
    return charactersById.get(node.ref.id)?.wikiPage ?? null;
  }
  if (node.kind === 'title') {
    return titlesById.get(node.ref.id)?.wikiPage ?? null;
  }
  if (node.kind === 'thread') {
    const originId = threadsById.get(node.ref.id)?.originTitleId;
    return originId ? titlesById.get(originId)?.wikiPage ?? null : null;
  }
  return null;
}

function getMedallionMonogram(node: GraphNode): string {
  if (node.kind === 'reality') {
    return realitiesById.get(node.ref.id)?.code ?? 'E';
  }
  const words = node.label
    .replace(/\([^)]*\)/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length >= 2) {
    return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
  }
  return (node.label.slice(0, 2) || 'MV').toUpperCase();
}

function readStoredBackdropId(): string {
  if (typeof window === 'undefined') return 'throne-tapestry';
  try {
    const saved = window.localStorage.getItem(BACKDROP_STORAGE_KEY);
    if (saved && DOOM_BACKDROPS.some((b) => b.id === saved)) return saved;
  } catch {
    // Ignore storage read failures in restricted environments
  }
  return 'throne-tapestry';
}

function readStoredSoundEnabled(): boolean {
  if (typeof window === 'undefined') return true;
  try {
    const saved = window.localStorage.getItem(SOUND_STORAGE_KEY);
    if (saved === 'false' || saved === '0') return false;
    if (saved === 'true' || saved === '1') return true;
  } catch {
    // Ignore storage read failures
  }
  return true;
}

export function ConnectionGraph({
  showTheories,
  focusKey = null,
  onClearFocusKey,
  onSelect,
  onTracePath,
  onOpenPathFinder,
}: {
  showTheories: boolean;
  focusKey?: string | null;
  onClearFocusKey?: () => void;
  onSelect: (ref: EntityRef) => void;
  onTracePath?: (ref: EntityRef) => void;
  onOpenPathFinder?: () => void;
}) {
  const graph = useMemo(() => buildUnifiedGraph(showTheories), [showTheories]);

  const initialFocusValid = Boolean(focusKey && graph.nodes.has(focusKey));
  const [activePresetId, setActivePresetId] = useState<string | null>(
    initialFocusValid ? null : 'colliding-worlds',
  );
  const [activeKey, setActiveKey] = useState<string>(
    initialFocusValid && focusKey ? focusKey : DEFAULT_CENTER_KEY,
  );
  const [awakened, setAwakened] = useState<boolean>(initialFocusValid);
  const [trailKeys, setTrailKeys] = useState<string[]>([]);
  const [childPage, setChildPage] = useState<number>(0);
  const [lastLinkLabel, setLastLinkLabel] = useState<string | null>(null);
  const [beamEpoch, setBeamEpoch] = useState<number>(initialFocusValid ? 1 : 0);
  const [hoveredKey, setHoveredKey] = useState<string | null>(null);
  const [hoveredEdgeKey, setHoveredEdgeKey] = useState<string | null>(null);
  const [openPopover, setOpenPopover] = useState<'search' | 'backdrop' | null>(null);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [backdropId, setBackdropId] = useState<string>(readStoredBackdropId);
  const [failedBackdropIds, setFailedBackdropIds] = useState<Set<string>>(() => new Set());
  const [soundEnabled, setSoundEnabled] = useState<boolean>(readStoredSoundEnabled);
  const [announcement, setAnnouncement] = useState<string>('');
  const [medallionUrls, setMedallionUrls] = useState<Record<string, string>>({});

  const audioCtxRef = useRef<AudioContext | null>(null);
  const attemptedMedallionsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    return () => {
      if (audioCtxRef.current) {
        audioCtxRef.current.close().catch(() => {});
        audioCtxRef.current = null;
      }
    };
  }, []);

  useEffect(() => {
    if (focusKey && graph.nodes.has(focusKey)) {
      setActivePresetId(null);
      setActiveKey(focusKey);
      setTrailKeys([]);
      setChildPage(0);
      setLastLinkLabel(null);
      setAwakened(true);
      setBeamEpoch((e) => e + 1);
      setOpenPopover(null);
    }
  }, [focusKey, graph]);

  useEffect(() => {
    if (!graph.nodes.has(activeKey)) {
      setActiveKey(DEFAULT_CENTER_KEY);
      setTrailKeys([]);
      setChildPage(0);
      setLastLinkLabel(null);
    }
  }, [graph, activeKey]);

  const playChime = useCallback(
    (noteIndex: number, withFifth = false) => {
      if (!soundEnabled || typeof window === 'undefined') return;
      try {
        if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
        const AudioCtor =
          window.AudioContext ||
          (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
        if (!AudioCtor) return;
        if (!audioCtxRef.current) {
          audioCtxRef.current = new AudioCtor();
        }
        const ctx = audioCtxRef.current;
        if (ctx.state === 'suspended') {
          ctx.resume().catch(() => {});
        }
        const clampedIdx = Math.max(0, Math.min(CHIME_SCALE_HZ.length - 1, noteIndex));
        const baseFreq = CHIME_SCALE_HZ[clampedIdx] ?? 293.66;
        const now = ctx.currentTime;

        const playTone = (freq: number, peakGain: number, delaySec: number, durSec: number) => {
          const osc = ctx.createOscillator();
          const gain = ctx.createGain();
          osc.type = 'sine';
          osc.frequency.setValueAtTime(freq, now + delaySec);

          gain.gain.setValueAtTime(0.0001, now + delaySec);
          gain.gain.linearRampToValueAtTime(peakGain, now + delaySec + 0.024);
          gain.gain.exponentialRampToValueAtTime(0.0008, now + delaySec + durSec);

          osc.connect(gain);
          gain.connect(ctx.destination);
          osc.start(now + delaySec);
          osc.stop(now + delaySec + durSec + 0.05);
        };

        playTone(baseFreq, 0.055, 0, 0.92);
        playTone(baseFreq * 2, 0.016, 0.015, 0.72);
        if (withFifth) {
          playTone(baseFreq * 1.5, 0.03, 0.09, 0.96);
        }
      } catch {
        // Safe no-op when audio context is blocked or unavailable
      }
    },
    [soundEnabled],
  );

  const activePreset = useMemo(
    () => (activePresetId ? STORY_MAPS.find((m) => m.id === activePresetId) ?? null : null),
    [activePresetId],
  );

  const visibleTrailKeys = useMemo(() => trailKeys.slice(-3), [trailKeys]);

  const allChildKeys = useMemo(() => {
    const exclude = new Set<string>([activeKey, ...visibleTrailKeys]);
    const ordered: string[] = [];
    const seen = new Set<string>();

    // Prioritize Story Map preset nodes on page 0 when centered on the preset root
    if (activePreset && activeKey === activePreset.centerKey && trailKeys.length === 0) {
      for (const k of activePreset.nodeKeys) {
        if (!exclude.has(k) && !seen.has(k) && graph.nodes.has(k)) {
          seen.add(k);
          ordered.push(k);
        }
      }
    }

    for (const item of graph.adjacency.get(activeKey) ?? []) {
      const k = item.neighborKey;
      if (!exclude.has(k) && !seen.has(k) && graph.nodes.has(k)) {
        seen.add(k);
        ordered.push(k);
      }
    }

    return ordered;
  }, [activeKey, visibleTrailKeys, activePreset, trailKeys.length, graph]);

  const totalPages = Math.max(1, Math.ceil(allChildKeys.length / PAGE_SIZE));
  const safePage = childPage % totalPages;
  const visibleChildKeys = useMemo(
    () => allChildKeys.slice(safePage * PAGE_SIZE, safePage * PAGE_SIZE + PAGE_SIZE),
    [allChildKeys, safePage],
  );
  const remainingChildrenCount = Math.max(0, allChildKeys.length - visibleChildKeys.length);

  const slots = useMemo(
    () => computeRisingCascadeLayout(visibleTrailKeys, activeKey, visibleChildKeys, awakened, graph),
    [visibleTrailKeys, activeKey, visibleChildKeys, awakened, graph],
  );

  // Lazy-fetch Wikipedia thumbnails only for visible portrait medallions
  useEffect(() => {
    let cancelled = false;
    const pending: { key: string; page: string }[] = [];
    for (const s of slots) {
      if (
        resolveStaticMedallionImage(s.node) ||
        medallionUrls[s.node.key] ||
        attemptedMedallionsRef.current.has(s.node.key)
      ) {
        continue;
      }
      const wikiPage = resolveWikiPageForNode(s.node);
      if (wikiPage) {
        attemptedMedallionsRef.current.add(s.node.key);
        pending.push({ key: s.node.key, page: wikiPage });
      }
    }
    if (pending.length === 0) return;

    Promise.all(
      pending.map(async (item) => {
        const url = await fetchWikiThumbnail(item.page);
        return url ? { key: item.key, url } : null;
      }),
    )
      .then((results) => {
        if (cancelled) return;
        const updates: Record<string, string> = {};
        for (const r of results) {
          if (r) updates[r.key] = r.url;
        }
        if (Object.keys(updates).length > 0) {
          setMedallionUrls((prev) => ({ ...prev, ...updates }));
        }
      })
      .catch(() => {});

    return () => {
      cancelled = true;
    };
  }, [slots, medallionUrls]);

  const activeSlot = useMemo(
    () => slots.find((s) => s.tier === 'active') ?? null,
    [slots],
  );
  const trailSlots = useMemo(
    () => slots.filter((s) => s.tier === 'trail'),
    [slots],
  );
  const childSlots = useMemo(
    () => slots.filter((s) => s.tier === 'child'),
    [slots],
  );

  const findLinkLabel = useCallback(
    (fromKey: string, toKey: string): string => {
      const direct = graph.adjacency.get(fromKey)?.find((item) => item.neighborKey === toKey)?.edge;
      if (direct?.label) return direct.label;
      if (activePreset) return activePreset.label;
      return 'Connected in the multiverse';
    },
    [graph, activePreset],
  );

  const childBeams = useMemo(() => {
    if (!awakened || !activeSlot) return [];
    return childSlots.map((child) => {
      const bend = Math.round((child.x - activeSlot.x) * 0.085);
      const curve = computeCurvedEdgePath(activeSlot, child, bend);
      const durationMs = computeBeamDurationMs(activeSlot, child);
      const label = findLinkLabel(activeSlot.node.key, child.node.key);
      return {
        key: `${activeSlot.node.key}->${child.node.key}`,
        child,
        curve,
        durationMs,
        impactDelayMs: Math.round(durationMs * 0.84),
        label,
      };
    });
  }, [awakened, activeSlot, childSlots, findLinkLabel]);

  const trailLinks = useMemo(() => {
    if (!awakened || !activeSlot || trailSlots.length === 0) return [];
    const links: { key: string; curve: { d: string; midX: number; midY: number } }[] = [];
    for (let i = 0; i < trailSlots.length - 1; i++) {
      const a = trailSlots[i]!;
      const b = trailSlots[i + 1]!;
      links.push({
        key: `trail-${a.node.key}-${b.node.key}`,
        curve: computeCurvedEdgePath(a, b, -14),
      });
    }
    const lastTrail = trailSlots[trailSlots.length - 1]!;
    links.push({
      key: `trail-active-${lastTrail.node.key}-${activeSlot.node.key}`,
      curve: computeCurvedEdgePath(lastTrail, activeSlot, (activeSlot.x - lastTrail.x) * 0.08),
    });
    return links;
  }, [awakened, activeSlot, trailSlots]);

  const activeBeamCaption = useMemo(() => {
    if (hoveredEdgeKey) {
      return childBeams.find((b) => b.key === hoveredEdgeKey) ?? null;
    }
    if (hoveredKey) {
      return childBeams.find((b) => b.child.node.key === hoveredKey) ?? null;
    }
    return null;
  }, [hoveredEdgeKey, hoveredKey, childBeams]);

  const activeNode = activeSlot?.node ?? graph.nodes.get(activeKey) ?? null;
  const activeBackdrop = useMemo(
    () => DOOM_BACKDROPS.find((b) => b.id === backdropId) ?? DOOM_BACKDROPS[0]!,
    [backdropId],
  );
  const showBackdropImg = !failedBackdropIds.has(activeBackdrop.id);

  const groupedSearchNodes = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const all = Array.from(graph.nodes.values());
    return KIND_GROUPS.map((group) => ({
      ...group,
      items: all
        .filter((n) => n.kind === group.kind)
        .filter(
          (n) =>
            !q || n.label.toLowerCase().includes(q) || n.sublabel.toLowerCase().includes(q),
        )
        .sort((a, b) => a.label.localeCompare(b.label)),
    })).filter((g) => g.items.length > 0);
  }, [graph.nodes, searchQuery]);

  const handleSelectBackdrop = (nextId: string) => {
    setBackdropId(nextId);
    setOpenPopover(null);
    if (typeof window !== 'undefined') {
      try {
        window.localStorage.setItem(BACKDROP_STORAGE_KEY, nextId);
      } catch {
        // Ignore storage write errors
      }
    }
  };

  const handleToggleSound = () => {
    setSoundEnabled((prev) => {
      const next = !prev;
      if (typeof window !== 'undefined') {
        try {
          window.localStorage.setItem(SOUND_STORAGE_KEY, String(next));
        } catch {
          // Ignore storage write errors
        }
      }
      return next;
    });
  };

  const handleActivateSlot = (slot: CascadeNodeSlot) => {
    setOpenPopover(null);
    setHoveredEdgeKey(null);

    if (!awakened) {
      playChime(0, true);
      setAwakened(true);
      setChildPage(0);
      setBeamEpoch((e) => e + 1);
      setAnnouncement(
        `${slot.node.label} awakened. ${Math.min(PAGE_SIZE, allChildKeys.length)} connected stories illuminated.`,
      );
      return;
    }

    if (slot.tier === 'active') {
      playChime(Math.min(7, trailKeys.length));
      setBeamEpoch((e) => e + 1);
      setAnnouncement(
        `Energy wave sent from ${slot.node.label} to ${childSlots.length} connected nodes.`,
      );
      return;
    }

    if (slot.tier === 'child') {
      const linkLabel = findLinkLabel(activeKey, slot.node.key);
      playChime(Math.min(7, trailKeys.length + 1 + (slot.index % 2)));
      setTrailKeys((prev) => (prev[prev.length - 1] === activeKey ? prev : [...prev, activeKey]));
      setActiveKey(slot.node.key);
      setChildPage(0);
      setLastLinkLabel(linkLabel);
      setHoveredKey(null);
      setBeamEpoch((e) => e + 1);
      setAnnouncement(`${slot.node.label} focused via ${linkLabel}.`);
      return;
    }

    if (slot.tier === 'trail') {
      playChime(Math.max(0, slot.index));
      setTrailKeys((prev) => {
        const idx = prev.lastIndexOf(slot.node.key);
        return idx >= 0 ? prev.slice(0, idx) : [];
      });
      setActiveKey(slot.node.key);
      setChildPage(0);
      setLastLinkLabel(null);
      setHoveredKey(null);
      setBeamEpoch((e) => e + 1);
      setAnnouncement(`Rewound to ${slot.node.label}.`);
    }
  };

  const handleSelectStoryPreset = (presetId: string) => {
    const preset = STORY_MAPS.find((m) => m.id === presetId);
    if (!preset) return;
    playChime(2, true);
    setActivePresetId(preset.id);
    setActiveKey(preset.centerKey);
    setTrailKeys([]);
    setChildPage(0);
    setLastLinkLabel(null);
    setAwakened(true);
    setHoveredKey(null);
    setHoveredEdgeKey(null);
    setOpenPopover(null);
    onClearFocusKey?.();
    setBeamEpoch((e) => e + 1);
    setAnnouncement(`Story map ${preset.label} loaded.`);
  };

  const handleJumpToNode = (nodeKey: string) => {
    const node = graph.nodes.get(nodeKey);
    if (!node) return;
    playChime(3);
    setActivePresetId(null);
    setActiveKey(nodeKey);
    setTrailKeys([]);
    setChildPage(0);
    setLastLinkLabel(null);
    setAwakened(true);
    setHoveredKey(null);
    setHoveredEdgeKey(null);
    setOpenPopover(null);
    setSearchQuery('');
    onClearFocusKey?.();
    setBeamEpoch((e) => e + 1);
    setAnnouncement(`Focused on ${node.label}.`);
  };

  const handleCycleMoreLinks = () => {
    if (totalPages <= 1) return;
    playChime(4);
    setChildPage((p) => (p + 1) % totalPages);
    setBeamEpoch((e) => e + 1);
    setAnnouncement(`Showing next wave of connections for ${activeNode?.label ?? 'selection'}.`);
  };

  const handleResetWeb = () => {
    playChime(0);
    setActivePresetId('colliding-worlds');
    setActiveKey(DEFAULT_CENTER_KEY);
    setTrailKeys([]);
    setChildPage(0);
    setLastLinkLabel(null);
    setAwakened(false);
    setHoveredKey(null);
    setHoveredEdgeKey(null);
    setOpenPopover(null);
    setBeamEpoch(0);
    onClearFocusKey?.();
    setAnnouncement('Multiverse Web reset to starting droplet.');
  };

  return (
    <section
      aria-label="Interactive Multiverse Web"
      className="doom-web-stage relative w-full h-full min-h-[520px] overflow-hidden select-none text-emerald-50"
      onClick={() => setOpenPopover(null)}
    >
      <h1 className="sr-only">Multiverse Web</h1>

      <div role="status" aria-live="polite" className="sr-only">
        {announcement}
      </div>

      {/* Full-Bleed Doctor Doom Artwork Layer + Obsidian-Emerald Contrast Vignette */}
      <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
        {showBackdropImg && (
          <img
            key={activeBackdrop.id}
            src={activeBackdrop.url}
            alt=""
            referrerPolicy="no-referrer"
            onError={() => {
              setFailedBackdropIds((prev) => {
                const next = new Set(prev);
                next.add(activeBackdrop.id);
                return next;
              });
            }}
            className={`w-full h-full object-cover opacity-70 transition-opacity duration-500 ${
              activeBackdrop.imgClass ?? ''
            }`}
          />
        )}
        <div
          className="absolute inset-0"
          style={{
            background:
              'radial-gradient(ellipse 62% 58% at 50% 48%, rgba(2, 10, 8, 0.74) 0%, rgba(2, 11, 8, 0.56) 54%, rgba(1, 5, 4, 0.82) 100%)',
          }}
        />
        <div
          className="absolute inset-0"
          style={{
            background:
              'linear-gradient(180deg, rgba(2, 8, 6, 0.62) 0%, transparent 24%, transparent 74%, rgba(1, 6, 5, 0.78) 100%)',
          }}
        />
      </div>

      {/* Top Floating Forged Glass HUD Bar: Story Maps + Utility Controls */}
      <div
        className="pointer-events-none absolute top-3 inset-x-3 z-20 flex flex-wrap items-center justify-between gap-2"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="pointer-events-auto doom-glass-pill rounded-xl p-1 flex items-center gap-1 max-w-full overflow-x-auto doom-no-scrollbar">
          <div role="group" aria-label="Story Map presets" className="flex items-center gap-1">
            {STORY_MAPS.map((preset) => {
              const isSelectedPreset = awakened && activePresetId === preset.id && trailKeys.length === 0;
              return (
                <button
                  key={preset.id}
                  type="button"
                  aria-pressed={isSelectedPreset}
                  onClick={() => handleSelectStoryPreset(preset.id)}
                  className={`whitespace-nowrap rounded-lg px-3 py-1.5 text-[11px] font-mono-code font-semibold transition-all ${
                    isSelectedPreset
                      ? 'border border-[#d6a34f]/70 bg-gradient-to-b from-[#172b22] to-[#0a1611] text-[#f5d58e] shadow-[0_0_14px_rgba(214,163,79,0.18)]'
                      : 'text-[#e5dcc9]/75 hover:text-[#faf3e3] hover:bg-white/5 border border-transparent'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>
        </div>

        <div className="pointer-events-auto relative flex items-center gap-1 doom-glass-pill rounded-xl p-1">
          <button
            type="button"
            aria-expanded={openPopover === 'search'}
            aria-label="Search and jump to any node"
            title="Search and jump"
            onClick={() => setOpenPopover((p) => (p === 'search' ? null : 'search'))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-code transition-colors whitespace-nowrap ${
              openPopover === 'search'
                ? 'border border-[#d6a34f]/60 bg-[#172b22] text-[#f5d58e]'
                : 'text-[#e5dcc9]/80 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <Search className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">Search</span>
          </button>

          <button
            type="button"
            aria-expanded={openPopover === 'backdrop'}
            aria-label="Switch Doctor Doom backdrop artwork"
            title="Switch backdrop artwork"
            onClick={() => setOpenPopover((p) => (p === 'backdrop' ? null : 'backdrop'))}
            className={`inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-code transition-colors whitespace-nowrap ${
              openPopover === 'backdrop'
                ? 'border border-[#d6a34f]/60 bg-[#172b22] text-[#f5d58e]'
                : 'text-[#e5dcc9]/80 hover:text-white hover:bg-white/5 border border-transparent'
            }`}
          >
            <ImageIcon className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Backdrop</span>
          </button>

          <button
            type="button"
            aria-pressed={soundEnabled}
            aria-label={soundEnabled ? 'Mute chime sounds' : 'Enable chime sounds'}
            title={soundEnabled ? 'Sound on' : 'Sound muted'}
            onClick={handleToggleSound}
            className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#e5dcc9]/80 hover:text-white hover:bg-white/5 transition-colors"
          >
            {soundEnabled ? <Volume2 className="w-3.5 h-3.5 text-emerald-300" /> : <VolumeX className="w-3.5 h-3.5 text-[#e5dcc9]/45" />}
          </button>

          {onOpenPathFinder && (
            <>
              <span aria-hidden="true" className="w-px h-4 bg-[#c58f36]/25 mx-0.5" />
              <button
                type="button"
                onClick={onOpenPathFinder}
                className="inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-[11px] font-mono-code font-semibold text-[#f5d58e] hover:bg-white/5 transition-colors whitespace-nowrap"
              >
                <GitBranch className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">Path Tracer</span>
              </button>
            </>
          )}

          {/* Search Popover */}
          {openPopover === 'search' && (
            <div
              className="doom-glass-pill absolute right-0 top-full mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-2xl overflow-hidden z-30"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setOpenPopover(null);
                }
              }}
            >
              <div className="flex items-center gap-2 px-3 py-2.5 border-b border-emerald-300/15">
                <Search className="w-3.5 h-3.5 text-emerald-300 shrink-0" />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Jump to hero, film, world, thread..."
                  aria-label="Filter multiverse nodes"
                  autoFocus
                  className="w-full bg-transparent text-xs text-emerald-50 placeholder-emerald-100/45 focus:outline-none"
                />
                <button
                  type="button"
                  onClick={() => {
                    setOpenPopover(null);
                    setSearchQuery('');
                  }}
                  aria-label="Close search"
                  className="p-0.5 text-emerald-100/60 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <div className="max-h-72 overflow-y-auto p-1.5 space-y-2">
                {groupedSearchNodes.length === 0 ? (
                  <p className="py-4 text-center text-xs font-mono-code text-emerald-100/60">
                    No matching entries found.
                  </p>
                ) : (
                  groupedSearchNodes.map((group) => (
                    <div key={group.kind}>
                      <div className="px-2 py-1 text-[10px] font-mono-code uppercase tracking-widest text-emerald-300/80 font-bold">
                        {group.heading} ({group.items.length})
                      </div>
                      <div className="space-y-0.5">
                        {group.items.map((n) => (
                          <button
                            key={n.key}
                            type="button"
                            onClick={() => handleJumpToNode(n.key)}
                            className="w-full text-left px-2.5 py-1.5 rounded-lg text-xs hover:bg-emerald-400/15 flex items-center justify-between gap-2 transition-colors"
                          >
                            <span className="truncate font-medium text-emerald-50">{n.label}</span>
                            <span className="text-[10px] font-mono-code text-emerald-200/55 truncate max-w-[110px]">
                              {n.sublabel}
                            </span>
                          </button>
                        ))}
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>
          )}

          {/* Backdrop Switcher Popover */}
          {openPopover === 'backdrop' && (
            <div
              className="doom-glass-pill absolute right-0 top-full mt-2 w-72 max-w-[calc(100vw-2rem)] rounded-2xl overflow-hidden z-30 p-2 space-y-1"
              onKeyDown={(e) => {
                if (e.key === 'Escape') {
                  e.stopPropagation();
                  setOpenPopover(null);
                }
              }}
            >
              <div className="flex items-center justify-between px-2 py-1">
                <span className="text-[10px] font-mono-code uppercase tracking-widest text-emerald-300/85 font-bold">
                  Doctor Doom Backdrop
                </span>
                <button
                  type="button"
                  onClick={() => setOpenPopover(null)}
                  aria-label="Close backdrop switcher"
                  className="p-0.5 text-emerald-100/60 hover:text-white"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              {DOOM_BACKDROPS.map((item) => {
                const selected = item.id === activeBackdrop.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    aria-pressed={selected}
                    onClick={() => handleSelectBackdrop(item.id)}
                    className={`w-full text-left px-2.5 py-2 rounded-xl text-xs flex items-center justify-between gap-2 transition-colors ${
                      selected
                        ? 'bg-emerald-400/20 text-emerald-50 font-semibold border border-emerald-300/35'
                        : 'text-emerald-100/80 hover:bg-emerald-400/10 border border-transparent'
                    }`}
                  >
                    <span className="truncate">{item.label}</span>
                    {selected && <Check className="w-3.5 h-3.5 text-emerald-300 shrink-0" />}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Full-Bleed Interactive SVG Stage */}
      <svg
        viewBox="0 0 1400 880"
        preserveAspectRatio="xMidYMid meet"
        className="relative z-10 w-full h-full block"
      >
        <defs>
          <filter id="doom-beam-glow" x="-40%" y="-40%" width="180%" height="180%">
            <feGaussianBlur stdDeviation="4.5" result="blurSoft" />
            <feGaussianBlur stdDeviation="1.6" result="blurCore" />
            <feMerge>
              <feMergeNode in="blurSoft" />
              <feMergeNode in="blurCore" />
              <feMergeNode in="SourceGraphic" />
            </feMerge>
          </filter>

          <filter id="doom-drop-shadow" x="-30%" y="-30%" width="160%" height="160%">
            <feDropShadow dx="0" dy="8" stdDeviation="8" floodColor="#010705" floodOpacity="0.65" />
          </filter>

          <radialGradient id="drop-glass-emerald" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#ecfdf5" stopOpacity="0.58" />
            <stop offset="32%" stopColor="#34d399" stopOpacity="0.34" />
            <stop offset="76%" stopColor="#064e3b" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#10b981" stopOpacity="0.92" />
          </radialGradient>

          <radialGradient id="drop-glass-amber" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#fffbeb" stopOpacity="0.56" />
            <stop offset="32%" stopColor="#fbbf24" stopOpacity="0.32" />
            <stop offset="76%" stopColor="#78350f" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0.92" />
          </radialGradient>

          <radialGradient id="drop-glass-cyan" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#f0f9ff" stopOpacity="0.56" />
            <stop offset="32%" stopColor="#38bdf8" stopOpacity="0.32" />
            <stop offset="76%" stopColor="#0c4a6e" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#0ea5e9" stopOpacity="0.92" />
          </radialGradient>

          <radialGradient id="drop-glass-violet" cx="34%" cy="28%" r="72%">
            <stop offset="0%" stopColor="#faf5ff" stopOpacity="0.54" />
            <stop offset="32%" stopColor="#c084fc" stopOpacity="0.32" />
            <stop offset="76%" stopColor="#4c1d95" stopOpacity="0.78" />
            <stop offset="100%" stopColor="#a855f7" stopOpacity="0.9" />
          </radialGradient>

          <linearGradient id="drop-rim-highlight" x1="16%" y1="12%" x2="84%" y2="88%">
            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.88" />
            <stop offset="48%" stopColor="#6ee7b7" stopOpacity="0.52" />
            <stop offset="100%" stopColor="#047857" stopOpacity="0.85" />
          </linearGradient>

          <linearGradient id="doom-beam-grad" x1="0%" y1="0%" x2="0%" y2="100%">
            <stop offset="0%" stopColor="#10b981" />
            <stop offset="60%" stopColor="#6ee7b7" />
            <stop offset="100%" stopColor="#ecfdf5" />
          </linearGradient>

          <radialGradient id="medallion-crystal-glaze" cx="50%" cy="46%" r="54%">
            <stop offset="0%" stopColor="#030a08" stopOpacity="0.06" />
            <stop offset="68%" stopColor="#030a08" stopOpacity="0.34" />
            <stop offset="100%" stopColor="#020705" stopOpacity="0.72" />
          </radialGradient>

          {slots.map((slot) => {
            const r = !awakened
              ? 46
              : slot.tier === 'active'
                ? 38
                : slot.tier === 'child'
                  ? 28
                  : 22;
            const clipId = `clip-medallion-${slot.node.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
            return (
              <clipPath key={clipId} id={clipId}>
                <circle r={r - 3} />
              </clipPath>
            );
          })}
        </defs>

        {/* Subtle Rewind Trail Breadcrumb Filaments */}
        {trailLinks.map((link) => (
          <path
            key={link.key}
            d={link.curve.d}
            fill="none"
            stroke="#34d399"
            strokeOpacity="0.36"
            strokeWidth="1.6"
            strokeDasharray="4 6"
            strokeLinecap="round"
            className="pointer-events-none"
          />
        ))}

        {/* Curved Active -> Child Energy Conduits & Traveling Comet Beams */}
        {childBeams.map((beam) => {
          const isHovered =
            hoveredEdgeKey === beam.key || hoveredKey === beam.child.node.key;
          const beamVars = { '--beam-dur': `${beam.durationMs}ms` } as CSSProperties;
          return (
            <g key={beam.key}>
              <path
                d={beam.curve.d}
                fill="none"
                stroke="#34d399"
                strokeOpacity={isHovered ? 0.88 : 0.34}
                strokeWidth={isHovered ? 2.6 : 1.5}
                strokeLinecap="round"
                className="transition-opacity duration-200"
              />
              {beamEpoch > 0 && (
                <g key={`burst-${beamEpoch}-${beam.child.node.key}`} className="pointer-events-none">
                  <path
                    d={beam.curve.d}
                    pathLength={100}
                    fill="none"
                    stroke="url(#doom-beam-grad)"
                    strokeWidth="4.4"
                    strokeLinecap="round"
                    strokeDasharray="24 104"
                    filter="url(#doom-beam-glow)"
                    className="doom-beam-comet"
                    style={beamVars}
                  />
                  <path
                    d={beam.curve.d}
                    pathLength={100}
                    fill="none"
                    stroke="#ecfdf5"
                    strokeWidth="2.1"
                    strokeLinecap="round"
                    strokeDasharray="6 106"
                    className="doom-beam-comet"
                    style={beamVars}
                  />
                </g>
              )}
              <path
                d={beam.curve.d}
                fill="none"
                stroke="transparent"
                strokeWidth={22}
                className="cursor-pointer"
                onMouseEnter={() => setHoveredEdgeKey(beam.key)}
                onMouseLeave={() => setHoveredEdgeKey(null)}
                onClick={(e) => {
                  e.stopPropagation();
                  handleActivateSlot(beam.child);
                }}
              />
            </g>
          );
        })}

        {/* Smoked Crystal Portrait Medallion Nodes */}
        {slots.map((slot) => {
          const tint = getDropletTint(slot.node, slot.tier);
          const accent = getTintAccentHex(tint);
          const radius = !awakened
            ? 46
            : slot.tier === 'active'
              ? 38
              : slot.tier === 'child'
                ? 28
                : 22;
          const isChild = slot.tier === 'child';
          const isActive = slot.tier === 'active';
          const isTrail = slot.tier === 'trail';
          const matchingBeam = isChild
            ? childBeams.find((b) => b.child.node.key === slot.node.key)
            : undefined;
          const impactStyle = matchingBeam
            ? ({ '--impact-delay': `${matchingBeam.impactDelayMs}ms` } as CSSProperties)
            : undefined;
          const shortLabel = shortenGraphLabel(slot.node.label, isTrail ? 16 : 22);
          const imgUrl = resolveStaticMedallionImage(slot.node) ?? medallionUrls[slot.node.key] ?? null;
          const clipId = `clip-medallion-${slot.node.key.replace(/[^a-zA-Z0-9_-]/g, '-')}`;
          const innerR = radius - 3;
          const monogram = getMedallionMonogram(slot.node);
          const ariaHint = !awakened
            ? `${slot.node.label}. Tap to awaken the multiverse web.`
            : isActive
              ? `${slot.node.label}, active center medallion. Tap to send energy wave.`
              : isTrail
                ? `${slot.node.label}, previous step. Tap to rewind.`
                : `${slot.node.label}, connected ${slot.node.kind}. Tap to explore.`;

          return (
            <g
              key={slot.node.key}
              role="button"
              tabIndex={0}
              aria-label={ariaHint}
              className="doom-drop-node cursor-pointer focus:outline-none"
              style={{
                transform: `translate(${slot.x}px, ${slot.y}px)`,
                opacity: isTrail ? 0.86 : 1,
              }}
              onMouseEnter={() => setHoveredKey(slot.node.key)}
              onMouseLeave={() => setHoveredKey(null)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') {
                  e.preventDefault();
                  e.stopPropagation();
                  handleActivateSlot(slot);
                }
              }}
              onClick={(e) => {
                e.stopPropagation();
                handleActivateSlot(slot);
              }}
            >
              <g className="doom-drop-inner">
                {/* Ambient breathing hairline ring */}
                <circle
                  r={radius + (isActive ? 9 : 5)}
                  fill="none"
                  stroke={isActive ? '#d6a34f' : accent}
                  strokeOpacity={isActive ? 0.42 : 0.24}
                  strokeWidth={isActive ? 1.4 : 1}
                  className="doom-drop-breathe pointer-events-none"
                  style={{ animationDelay: `${slot.index * 0.55}s` }}
                />

                {/* Active forged compass filigree ring */}
                {isActive && (
                  <circle
                    r={radius + 5}
                    fill="none"
                    stroke="#d6a34f"
                    strokeOpacity="0.45"
                    strokeWidth="0.9"
                    strokeDasharray="3 5"
                    className="pointer-events-none"
                  />
                )}

                {/* Expanding water click ripple on active medallion */}
                {isActive && beamEpoch > 0 && (
                  <circle
                    key={`click-ripple-${beamEpoch}`}
                    r={radius}
                    fill="none"
                    stroke="#6ee7b7"
                    strokeWidth="2"
                    className="doom-water-ripple pointer-events-none"
                  />
                )}

                {/* Synchronized arrival impact ripple on connected child medallions */}
                {isChild && beamEpoch > 0 && matchingBeam && (
                  <circle
                    key={`impact-ripple-${beamEpoch}-${slot.node.key}`}
                    r={radius}
                    fill="none"
                    stroke="#a7f3d0"
                    strokeWidth="2"
                    className="doom-impact-ripple pointer-events-none"
                    style={impactStyle}
                  />
                )}

                <g
                  key={isChild && beamEpoch > 0 ? `impact-body-${beamEpoch}-${slot.node.key}` : 'body'}
                  className={isChild && beamEpoch > 0 ? 'doom-impact-glow' : undefined}
                  style={isChild && beamEpoch > 0 ? impactStyle : undefined}
                >
                  {/* Dark forged medallion casing */}
                  <circle
                    r={radius}
                    fill="#07100d"
                    filter="url(#doom-drop-shadow)"
                  />

                  {/* Portrait / Reality plate clipped smoothly inside Smoked Crystal lens */}
                  {imgUrl ? (
                    <image
                      href={imgUrl}
                      x={-innerR}
                      y={-innerR}
                      width={innerR * 2}
                      height={innerR * 2}
                      preserveAspectRatio="xMidYMin slice"
                      clipPath={`url(#${clipId})`}
                      className="pointer-events-none"
                    />
                  ) : (
                    <>
                      <circle
                        r={innerR}
                        fill={`url(#drop-glass-${tint})`}
                        fillOpacity="0.65"
                      />
                      <text
                        y={isActive ? 5 : 4}
                        textAnchor="middle"
                        fill="#f5d58e"
                        fillOpacity="0.88"
                        fontSize={isActive ? 15 : isChild ? 11.5 : 9.5}
                        fontWeight="700"
                        letterSpacing="0.06em"
                        fontFamily="Cinzel, Georgia, serif"
                        className="pointer-events-none"
                      >
                        {monogram}
                      </text>
                    </>
                  )}

                  {/* Smoked crystal depth glaze so imagery sits naturally inside the bezel */}
                  <circle
                    r={innerR}
                    fill="url(#medallion-crystal-glaze)"
                    className="pointer-events-none"
                  />

                  {/* Subtle thin curved upper glass catchlight (no cartoon white oval) */}
                  <path
                    d={`M ${-innerR * 0.58} ${-innerR * 0.56} A ${innerR} ${innerR} 0 0 1 ${innerR * 0.58} ${-innerR * 0.56}`}
                    fill="none"
                    stroke="#f8fafc"
                    strokeOpacity="0.32"
                    strokeWidth="1.1"
                    strokeLinecap="round"
                    className="pointer-events-none"
                  />

                  {/* Forged dual metallic bezel rims */}
                  <circle
                    r={radius - 0.8}
                    fill="none"
                    stroke={isActive ? '#d6a34f' : accent}
                    strokeOpacity={isActive ? 0.9 : 0.68}
                    strokeWidth={isActive ? 2 : 1.35}
                    className="pointer-events-none"
                  />
                  <circle
                    r={innerR}
                    fill="none"
                    stroke="#020705"
                    strokeOpacity="0.85"
                    strokeWidth="1.2"
                    className="pointer-events-none"
                  />
                </g>

                {/* Crisp floating node label with dark contrast halo */}
                <text
                  y={radius + (isActive ? 22 : 19)}
                  textAnchor="middle"
                  fill="#faf3e3"
                  fontSize={isActive ? 14.5 : isChild ? 12.5 : 11}
                  fontWeight={isActive ? '700' : '600'}
                  fontFamily="Inter, sans-serif"
                  paintOrder="stroke"
                  stroke="#020806"
                  strokeWidth="5"
                  strokeLinejoin="round"
                  className="pointer-events-none"
                >
                  {shortLabel}
                </text>

                {!awakened && isActive && (
                  <text
                    y={radius + 46}
                    textAnchor="middle"
                    fill="#d6a34f"
                    fillOpacity="0.92"
                    fontSize="12"
                    fontWeight="500"
                    letterSpacing="0.04em"
                    fontFamily="IBM Plex Mono, monospace"
                    paintOrder="stroke"
                    stroke="#020806"
                    strokeWidth="4"
                    strokeLinejoin="round"
                    className="pointer-events-none"
                  >
                    Tap medallion to awaken the web
                  </text>
                )}

                {isTrail && (
                  <text
                    y={-radius - 10}
                    textAnchor="middle"
                    fill="#a7f3d0"
                    fillOpacity="0.72"
                    fontSize="9"
                    fontFamily="IBM Plex Mono, monospace"
                    paintOrder="stroke"
                    stroke="#020806"
                    strokeWidth="3.5"
                    strokeLinejoin="round"
                    className="pointer-events-none"
                  >
                    REWIND
                  </text>
                )}
              </g>
            </g>
          );
        })}

        {/* Floating Plain-English Relationship Pill on Hovered Curve / Target */}
        {activeBeamCaption && (() => {
          const text = activeBeamCaption.label;
          const width = Math.min(280, Math.max(96, text.length * 6.8 + 24));
          return (
            <g className="pointer-events-none">
              <rect
                x={activeBeamCaption.curve.midX - width / 2}
                y={activeBeamCaption.curve.midY - 14}
                width={width}
                height="24"
                rx="12"
                fill="#04120d"
                fillOpacity="0.92"
                stroke="#6ee7b7"
                strokeOpacity="0.65"
                strokeWidth="1"
              />
              <text
                x={activeBeamCaption.curve.midX}
                y={activeBeamCaption.curve.midY + 2}
                textAnchor="middle"
                fill="#ecfdf5"
                fontSize="10.5"
                fontWeight="600"
                fontFamily="Inter, sans-serif"
              >
                {text}
              </text>
            </g>
          );
        })()}
      </svg>

      {/* Bottom-Center Contextual Forged Dock (Shown when Awakened) */}
      {awakened && activeNode && (
        <div
          className="pointer-events-auto doom-glass-pill absolute bottom-7 left-1/2 -translate-x-1/2 z-20 rounded-xl px-3.5 py-2 max-w-[calc(100%-1.5rem)] flex flex-wrap items-center justify-center sm:justify-between gap-2"
          onClick={(e) => e.stopPropagation()}
        >
          <div className="min-w-0 flex items-center gap-2">
            <span className="text-xs sm:text-sm font-bold text-[#faf3e3] truncate max-w-[180px] sm:max-w-[230px]">
              {activeNode.label}
            </span>
            <span className="hidden md:inline text-[11px] font-mono-code text-[#e5dcc9]/70 truncate max-w-[220px]">
              {lastLinkLabel ? `· ${lastLinkLabel}` : `· ${activeNode.sublabel}`}
            </span>
          </div>

          <div className="flex items-center gap-1.5 flex-wrap justify-center">
            {remainingChildrenCount > 0 && (
              <button
                type="button"
                onClick={handleCycleMoreLinks}
                className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-[#0c1d16] px-2.5 py-1.5 text-[11px] font-mono-code font-semibold text-emerald-100 hover:border-emerald-300/60 hover:bg-[#132920] transition-colors whitespace-nowrap shrink-0"
              >
                <Layers className="w-3 h-3 shrink-0" />
                More Links (+{remainingChildrenCount})
              </button>
            )}

            <button
              type="button"
              onClick={() => onSelect(activeNode.ref)}
              className="inline-flex items-center gap-1 rounded-lg border border-[#d6a34f]/75 bg-gradient-to-b from-[#1a2e25] to-[#0d1914] px-3 py-1.5 text-[11px] font-mono-code font-bold text-[#f5d58e] hover:border-[#f5d58e] hover:text-white transition-colors whitespace-nowrap shrink-0"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              Open Dossier
            </button>

            {onTracePath && (
              <button
                type="button"
                onClick={() => onTracePath(activeNode.ref)}
                className="inline-flex items-center gap-1 rounded-lg border border-[#c58f36]/30 bg-[#0b1310] px-2.5 py-1.5 text-[11px] font-mono-code text-[#e5dcc9]/85 hover:border-[#d6a34f]/60 hover:text-white transition-colors whitespace-nowrap shrink-0"
              >
                <GitBranch className="w-3 h-3 shrink-0" />
                <span className="hidden sm:inline">Trace Path</span>
              </button>
            )}

            <button
              type="button"
              onClick={handleResetWeb}
              aria-label="Reset Multiverse Web"
              title="Reset web"
              className="inline-flex items-center justify-center rounded-lg p-1.5 text-[#e5dcc9]/65 hover:text-white hover:bg-white/5 transition-colors shrink-0"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Discreet Bottom-Center Artwork Credit Line */}
      <p className="pointer-events-none absolute bottom-1.5 left-1/2 -translate-x-1/2 z-10 text-[10px] font-mono-code text-emerald-100/55 truncate max-w-[92%] text-center">
        {activeBackdrop.credit}
      </p>
    </section>
  );
}
