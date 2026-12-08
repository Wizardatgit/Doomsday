import { useEffect, useRef, useState, type CSSProperties } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  CheckSquare,
  ExternalLink,
  GitBranch,
  Globe2,
  MapPin,
  Maximize2,
  Network,
  Sparkles,
  Square,
  X,
} from 'lucide-react';
import {
  CHARACTERS,
  THREADS,
  TITLES,
  charactersById,
  factionsById,
  formatTitleWithYear,
  getCharacterChipLabel,
  placesById,
  realitiesById,
  threadsById,
  titlesById,
} from '../data/index.ts';
import type { EntityRef, LoreConfidence, SourceCitation } from '../data/types.ts';
import { personTmdbQuery, titleTmdbQuery } from '../lib/tmdb.ts';
import { useDialogA11y } from '../lib/useDialogA11y.ts';
import { fetchWikiImageMeta, fetchWikiThumbnail, type WikiImageMeta } from '../lib/wikiImages.ts';
import { EntityVisual, FactionEmblemIcon, useImageLightbox } from './TvaArt.tsx';
import { Redactable } from './Redactable.tsx';

const CONFIDENCE_BADGE: Record<LoreConfidence, { label: string; cls: string }> = {
  official: {
    label: 'Official / Released Record',
    cls: 'border-[#047857] bg-[#047857]/10 text-[#065f46]',
  },
  reported: {
    label: 'Trade Reported',
    cls: 'border-[#b45309] bg-[#b45309]/10 text-[#92400e]',
  },
  theory: {
    label: 'Unconfirmed Theory',
    cls: 'border-[#7e22ce] bg-[#7e22ce]/10 text-[#6b21a8]',
  },
};

/** Validates that an external citation URL strictly uses https:// and is non-empty. */
export function isSafeHttpsUrl(url: string): boolean {
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

function isWikipediaUrl(url: string): boolean {
  try {
    const host = new URL(url).hostname.toLowerCase();
    return host === 'wikipedia.org' || host.endsWith('.wikipedia.org');
  } catch {
    return false;
  }
}

function getEntityDisplayName(ref: EntityRef): string {
  switch (ref.kind) {
    case 'character':
      return getCharacterChipLabel(ref.id);
    case 'title':
      return titlesById.get(ref.id)?.title ?? ref.id;
    case 'reality':
      return realitiesById.get(ref.id)?.name ?? ref.id;
    case 'place':
      return placesById.get(ref.id)?.name ?? ref.id;
    case 'thread':
      return threadsById.get(ref.id)?.title ?? ref.id;
  }
}

function SourceCitationsBlock({
  confidence,
  sources,
  isTheory,
}: {
  confidence?: LoreConfidence;
  sources?: SourceCitation[];
  isTheory?: boolean;
}) {
  const badgeKey: LoreConfidence = confidence ?? (isTheory ? 'theory' : 'official');
  const badge = CONFIDENCE_BADGE[badgeKey];
  const links: SourceCitation[] = (sources ?? []).filter(
    (s) => isSafeHttpsUrl(s.url) && !isWikipediaUrl(s.url),
  );

  return (
    <div className="border-t border-[#d6c5a3] pt-3.5 space-y-2">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
          Archival Verification &amp; Sources
        </span>
        <span className={`tva-ink-stamp ${badge.cls}`}>{badge.label}</span>
      </div>
      {links.length > 0 ? (
        <div className="flex flex-wrap gap-1.5">
          {links.map((src) => (
            <a
              key={src.url}
              href={src.url}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 rounded border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1 text-[11px] font-mono-code text-[#9a3412] hover:border-[#b45309] hover:underline"
            >
              <ExternalLink className="w-3 h-3 shrink-0" />
              {src.label}
            </a>
          ))}
        </div>
      ) : (
        <p className="text-[11px] text-[#61503e]">
          {isTheory
            ? 'Unconfirmed fan theory clearly separated from official Marvel Studios canon.'
            : 'Verified against official released Marvel film & series continuity.'}
        </p>
      )}
    </div>
  );
}

/** Shows native-resolution original Marvel comics/MCU scan when Wikimedia resolution is under 600px. */
function OriginalMarvelInset({
  wikiPage,
  preferGenuineWiki,
  title,
  code,
  accentColor,
}: {
  wikiPage?: string;
  preferGenuineWiki?: boolean;
  title: string;
  code: string;
  accentColor: string;
}) {
  const { openLightbox } = useImageLightbox();
  const [meta, setMeta] = useState<WikiImageMeta | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setMeta(null);
    setFailed(false);
    if (!preferGenuineWiki || !wikiPage) return;
    let active = true;
    fetchWikiImageMeta(wikiPage).then((res) => {
      if (active && res && res.width > 0 && res.width < 600) {
        setMeta(res);
      }
    });
    return () => {
      active = false;
    };
  }, [wikiPage, preferGenuineWiki]);

  if (!meta || failed) return null;

  return (
    <div className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-3 flex items-center gap-3">
      <button
        type="button"
        onClick={() =>
          openLightbox({
            url: meta.url,
            code: `${code} · ORIGINAL SCAN`,
            title,
            subtitle: `Native Marvel Archival Reference (${meta.width}×${meta.height})`,
            accentColor,
          })
        }
        className="shrink-0 rounded-sm border border-[#cbb895] bg-[#140f0c] p-1 hover:border-[#b45309] transition-colors cursor-zoom-in"
        title="Inspect native-resolution Marvel reference"
      >
        <img
          src={meta.url}
          alt={`${title} archival reference`}
          referrerPolicy="no-referrer"
          loading="lazy"
          onError={() => setFailed(true)}
          className="w-20 max-h-24 object-contain"
        />
      </button>
      <div className="min-w-0 space-y-0.5">
        <div className="text-[11px] font-mono-code uppercase tracking-widest text-[#9a3412] font-bold">
          Original Marvel Archival Scan
        </div>
        <p className="text-xs text-[#61503e] leading-snug">
          Displayed at crisp native resolution ({meta.width}×{meta.height}px) rather than stretched across the widescreen header. Click thumbnail to inspect.
        </p>
      </div>
    </div>
  );
}

/** Renders archival personnel roster cards with rectangular portrait frames and TVA crest fallbacks. */
function CastMedallionGrid({
  heading,
  characterIds,
  onNavigate,
  emptyMessage,
}: {
  heading: string;
  characterIds: readonly string[];
  onNavigate: (ref: EntityRef) => void;
  emptyMessage?: string;
}) {
  const [thumbs, setThumbs] = useState<Record<string, string>>({});
  const [failedIds, setFailedIds] = useState<Set<string>>(() => new Set());
  const idsKey = characterIds.join('|');

  useEffect(() => {
    let active = true;
    const ids = idsKey ? idsKey.split('|') : [];
    const candidates = ids.filter((id) => Boolean(charactersById.get(id)?.wikiPage));
    if (candidates.length === 0) return;

    Promise.all(
      candidates.map(async (id) => {
        const page = charactersById.get(id)?.wikiPage;
        if (!page) return null;
        const url = await fetchWikiThumbnail(page);
        return url ? { id, url } : null;
      }),
    )
      .then((results) => {
        if (!active) return;
        const next: Record<string, string> = {};
        for (const r of results) {
          if (r) next[r.id] = r.url;
        }
        if (Object.keys(next).length > 0) {
          setThumbs((prev) => ({ ...prev, ...next }));
        }
      })
      .catch(() => {});

    return () => {
      active = false;
    };
  }, [idsKey]);

  if (characterIds.length === 0) {
    return emptyMessage ? (
      <div className="rounded-xl border border-[#d6c5a3] bg-[#fffaf0] p-3 text-xs text-[#61503e]">
        {emptyMessage}
      </div>
    ) : null;
  }

  return (
    <div className="space-y-2.5">
      <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
        {heading} ({characterIds.length})
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
        {characterIds.map((cId) => {
          const ch = charactersById.get(cId);
          if (!ch) return null;
          const faction = factionsById.get(ch.factionId);
          const color = faction?.color ?? '#9a3412';
          const thumbUrl = thumbs[cId];
          const showThumb = Boolean(thumbUrl && !failedIds.has(cId));
          return (
            <button
              key={cId}
              type="button"
              onClick={() => onNavigate({ kind: 'character', id: cId })}
              className="group flex items-center gap-2.5 rounded-xl border border-[#cbb895] bg-[#fffaf0] px-2.5 py-2 text-left hover:border-[#9a3412] hover:-translate-y-0.5 transition-all"
            >
              {showThumb ? (
                <img
                  src={thumbUrl}
                  alt={ch.name}
                  referrerPolicy="no-referrer"
                  loading="lazy"
                  onError={() =>
                    setFailedIds((prev) => {
                      const next = new Set(prev);
                      next.add(cId);
                      return next;
                    })
                  }
                  className="w-10 h-12 rounded-[3px] object-cover object-top shrink-0 border border-[#cbb895] bg-[#140f0c]"
                  style={{ borderBottomColor: color, borderBottomWidth: '2px' }}
                />
              ) : (
                <span
                  className="w-10 h-12 rounded-[3px] shrink-0 border bg-[#1b1511] flex flex-col items-center justify-center gap-0.5"
                  style={{ borderColor: `${color}66` }}
                >
                  <FactionEmblemIcon emblem={faction?.emblem ?? 'tva'} color={color} className="w-4 h-4" />
                  <span className="text-[7px] font-mono-code font-bold text-[#e6d5b5] leading-none">
                    {ch.catalogCode}
                  </span>
                </span>
              )}
              <span className="min-w-0 flex-1">
                <span className="block text-xs font-bold text-[#1d1610] group-hover:text-[#9a3412] truncate">
                  {getCharacterChipLabel(cId)}
                </span>
                <span className="block text-[11px] text-[#61503e] truncate">
                  {ch.alias} · {ch.actor}
                </span>
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Resolves 1-2 unique reality artwork plates for Plot Thread split-world headers. */
function getThreadBackdropPlates(titleIds: readonly string[]): string[] {
  const seen = new Set<string>();
  const plates: string[] = [];
  for (const tid of titleIds) {
    const rId = titlesById.get(tid)?.realityId;
    const plate = rId ? realitiesById.get(rId)?.imagePath : undefined;
    if (plate && !seen.has(plate)) {
      seen.add(plate);
      plates.push(plate);
      if (plates.length >= 2) break;
    }
  }
  if (plates.length === 0) {
    return ['./places/latveria-doom.jpg', './places/tva-yggdrasil.jpg'];
  }
  return plates;
}

export function DossierDrawer({
  selected,
  onClose,
  onSelect,
  onFocusGraph,
  onTracePath,
  watchedSet,
  onToggleWatched,
  spoilerShield,
  showTheories,
  tmdbApiKey,
}: {
  selected: EntityRef | null;
  onClose: () => void;
  onSelect: (ref: EntityRef) => void;
  onFocusGraph: (ref: EntityRef) => void;
  onTracePath: (ref: EntityRef) => void;
  watchedSet: Set<string>;
  onToggleWatched: (titleId: string) => void;
  spoilerShield: boolean;
  showTheories: boolean;
  tmdbApiKey: string;
}) {
  const [history, setHistory] = useState<EntityRef[]>([]);
  const navigatingInternalRef = useRef(false);
  const drawerRef = useRef<HTMLElement>(null);
  const { openLightbox } = useImageLightbox();
  useDialogA11y(drawerRef, Boolean(selected));

  useEffect(() => {
    if (!selected) {
      setHistory([]);
      navigatingInternalRef.current = false;
      return;
    }
    if (!navigatingInternalRef.current) {
      setHistory([]);
    }
    navigatingInternalRef.current = false;
    if (drawerRef.current) {
      drawerRef.current.scrollTop = 0;
    }
  }, [selected?.kind, selected?.id]);

  if (!selected) return null;

  const handleNavigate = (next: EntityRef) => {
    if (next.kind === selected.kind && next.id === selected.id) return;
    setHistory((prev) => [...prev.slice(-11), selected]);
    navigatingInternalRef.current = true;
    onSelect(next);
  };

  const handleBack = () => {
    if (history.length === 0) return;
    const prev = history[history.length - 1]!;
    setHistory((h) => h.slice(0, -1));
    navigatingInternalRef.current = true;
    onSelect(prev);
  };

  const prevRef = history.length > 0 ? history[history.length - 1]! : null;
  const prevName = prevRef ? getEntityDisplayName(prevRef) : null;

  return (
    <div
      className="tva-backdrop-fade fixed inset-0 z-40 flex justify-end bg-black/60 backdrop-blur-[2px]"
      onClick={onClose}
    >
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-label={`Case file dossier: ${selected.kind} ${selected.id}`}
        tabIndex={-1}
        className="tva-drawer-slide w-full max-w-2xl h-full overflow-y-auto bg-[#f7efe0] border-l-2 border-[#bfa982] shadow-2xl flex flex-col text-[#1d1610]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Smoked-Glass Sticky Top Navigation Bar */}
        <div className="sticky top-0 z-30 flex flex-wrap items-center justify-between gap-2 px-4 sm:px-6 py-3 bg-[#090e0c]/92 backdrop-blur-md border-b border-white/10 text-[#faf3e3]">
          {prevName ? (
            <button
              type="button"
              onClick={handleBack}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#d6a34f]/55 bg-[#141d19] px-2.5 py-1.5 text-xs font-mono-code font-semibold text-[#f5d58e] hover:border-[#f5d58e] hover:text-white transition-colors max-w-[240px] truncate"
            >
              <ArrowLeft className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">Back to {prevName}</span>
            </button>
          ) : (
            <span className="inline-flex items-center rounded-lg border border-white/15 bg-white/5 px-2.5 py-1 text-[11px] font-mono-code font-bold tracking-wider text-[#f5d58e]">
              CASE FILE // {selected.kind.toUpperCase()}
            </span>
          )}

          <div className="flex items-center gap-1.5">
            <button
              type="button"
              onClick={() => onFocusGraph(selected)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-emerald-400/40 bg-[#0c1d16] px-2.5 py-1.5 text-xs font-mono-code font-semibold text-emerald-100 hover:border-emerald-300 transition-colors"
            >
              <Network className="w-3.5 h-3.5 text-emerald-300" /> Multiverse Web
            </button>
            <button
              type="button"
              onClick={() => onTracePath(selected)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-[#c58f36]/40 bg-[#14100d] px-2.5 py-1.5 text-xs font-mono-code font-semibold text-[#f5d58e] hover:border-[#f5d58e] transition-colors"
            >
              <GitBranch className="w-3.5 h-3.5" /> Trace Path
            </button>
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg text-[#e5dcc9]/75 hover:bg-white/10 hover:text-white transition-colors"
              aria-label="Close dossier"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* CHARACTER DOSSIER */}
        {selected.kind === 'character' && (() => {
          const c = charactersById.get(selected.id);
          if (!c) return <p className="p-6 text-sm text-[#61503e]">Character not found.</p>;
          const faction = factionsById.get(c.factionId);
          const originR = realitiesById.get(c.originRealityId);
          const currentR = realitiesById.get(c.currentRealityId);
          const accent = faction?.color ?? '#047857';
          const heroPlate = currentR?.imagePath ?? originR?.imagePath ?? './places/watchtower-616.jpg';
          const relatedThreads = THREADS.filter(
            (th) => (showTheories || !th.isTheory) && th.characterIds.includes(c.id),
          );
          const visibleJourney = c.journey.filter((j) => showTheories || !j.isTheory);
          const firstTitle = titlesById.get(c.firstAppearanceTitleId);
          const lastTitle = titlesById.get(c.lastSeenTitleId);

          return (
            <div className="flex-1 flex flex-col">
              {/* Dark Cinema Hero */}
              <div className="relative bg-[#07110d] text-[#faf4e6] overflow-hidden px-4 sm:px-6 pt-5 pb-6">
                <img
                  src={heroPlate}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-40 scale-105"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(6,13,10,0.72) 0%, rgba(7,15,12,0.52) 45%, rgba(6,12,9,0.97) 100%)',
                  }}
                />
                {faction && (
                  <div aria-hidden="true" className="pointer-events-none absolute top-4 right-5 opacity-15">
                    <FactionEmblemIcon emblem={faction.emblem} color={accent} className="w-28 h-28" />
                  </div>
                )}

                <div className="relative z-10 flex flex-col sm:flex-row gap-4 sm:gap-5 items-start sm:items-end">
                  <div className="-rotate-2 shrink-0">
                    <EntityVisual
                      variant="polaroid"
                      code={c.catalogCode}
                      title={c.name}
                      subtitle={c.alias}
                      accentColor={accent}
                      emblem={faction?.emblem ?? 'tva'}
                      wikiPage={c.wikiPage}
                      tmdbQuery={personTmdbQuery(c.actor)}
                      tmdbApiKey={tmdbApiKey}
                      clickImageToZoom
                    />
                  </div>

                  <div className="min-w-0 flex-1 space-y-2 pb-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded px-2 py-0.5 text-xs font-mono-code font-bold border text-[#faf3e3]"
                        style={{ borderColor: accent, backgroundColor: `${accent}33` }}
                      >
                        {faction?.shortName ?? c.factionId}
                      </span>
                      <span className="rounded px-2 py-0.5 text-xs font-mono-code font-bold bg-white/10 border border-white/25 text-[#faf3e3]">
                        {c.doomsdayStatus}
                      </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#fffaf0] leading-tight">
                      {c.name}
                    </h2>
                    <p className="text-xs sm:text-sm text-[#e5dcc9]/90">
                      {c.alias} · <span className="text-[#f5d58e]">Played by {c.actor}</span>
                    </p>

                    <div className="flex flex-wrap items-center gap-1.5 pt-1 text-xs font-mono-code">
                      <button
                        type="button"
                        onClick={() => handleNavigate({ kind: 'reality', id: c.originRealityId })}
                        className="rounded-lg bg-white/10 border border-white/25 px-2.5 py-1 text-[#faf3e3] hover:border-[#f5d58e]"
                      >
                        Origin: {originR?.code}
                      </button>
                      {c.currentRealityId !== c.originRealityId && (
                        <>
                          <ArrowRight className="w-3.5 h-3.5 text-emerald-300" />
                          <button
                            type="button"
                            onClick={() => handleNavigate({ kind: 'reality', id: c.currentRealityId })}
                            className="rounded-lg bg-emerald-500/20 border border-emerald-400/50 px-2.5 py-1 text-emerald-100 font-semibold hover:border-emerald-300"
                          >
                            Now: {currentR?.code}
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>

              {/* Warm Archival Paper Single-Flow Body */}
              <div className="p-4 sm:p-6 space-y-5 border-t-4 flex-1" style={{ borderTopColor: accent }}>
                <div className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-4 space-y-3 shadow-xs">
                  <div className="space-y-1">
                    <span className="text-[11px] font-mono-code uppercase tracking-widest text-[#9a3412] font-bold">
                      Subject Profile &amp; Stakes
                    </span>
                    <p className="text-base italic font-semibold text-[#1d1610] leading-snug">
                      {c.whoAreThey}
                    </p>
                  </div>

                  <div className="border-t border-[#e1d4b9] pt-3 space-y-1">
                    <span className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      How They Got Here
                    </span>
                    <Redactable
                      titleIds={[c.lastSeenTitleId]}
                      watchedSet={watchedSet}
                      spoilerShield={spoilerShield}
                      label="Journey Summary"
                    >
                      <p className="text-sm text-[#1d1610]/90 leading-relaxed">{c.howTheyGotHere}</p>
                    </Redactable>
                  </div>

                  <div className="border-t border-[#e1d4b9] pt-3 grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    <div>
                      <span className="font-mono-code uppercase text-[#61503e] text-[10px]">First Appearance</span>
                      {firstTitle && (
                        <button
                          type="button"
                          onClick={() => handleNavigate({ kind: 'title', id: firstTitle.id })}
                          className="block mt-0.5 text-[#9a3412] hover:underline text-left font-semibold"
                        >
                          {formatTitleWithYear(firstTitle)}
                        </button>
                      )}
                    </div>
                    <div>
                      <span className="font-mono-code uppercase text-[#61503e] text-[10px]">Last Seen</span>
                      {lastTitle && (
                        <button
                          type="button"
                          onClick={() => handleNavigate({ kind: 'title', id: lastTitle.id })}
                          className="block mt-0.5 text-[#9a3412] hover:underline text-left font-semibold"
                        >
                          {formatTitleWithYear(lastTitle)}
                        </button>
                      )}
                    </div>
                    <div>
                      <span className="font-mono-code uppercase text-[#61503e] text-[10px]">Current Status</span>
                      <Redactable titleIds={[c.lastSeenTitleId]} watchedSet={watchedSet} spoilerShield={spoilerShield}>
                        <p className="mt-0.5 text-[#047857] font-semibold">{c.lastKnownStatus}</p>
                      </Redactable>
                    </div>
                  </div>
                </div>

                {/* Multiverse Journey Rail */}
                {visibleJourney.length > 0 && (
                  <section aria-label="Multiverse Journey Rail" className="space-y-2.5">
                    <div className="flex items-center justify-between">
                      <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#9a3412] font-bold">
                        Multiverse Journey Rail
                      </h3>
                      <span className="text-[11px] font-mono-code text-[#61503e]">
                        {visibleJourney.length} Documented Stops
                      </span>
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {visibleJourney.map((j, idx) => {
                        const title = titlesById.get(j.titleId);
                        const watched = watchedSet.has(j.titleId);
                        const shiftedReality = j.realityShiftTo ? realitiesById.get(j.realityShiftTo) : null;
                        return (
                          <div
                            key={`${j.titleId}-${idx}`}
                            className={`rounded-xl border p-3 space-y-1.5 ${
                              j.titleId === 'avengers-doomsday'
                                ? 'border-2 border-[#047857] bg-[#047857]/10'
                                : 'border-[#cbb895] bg-[#fffaf0]'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-1.5 text-[11px] font-mono-code">
                              <span className="font-bold text-[#9a3412]">
                                {String(idx + 1).padStart(2, '0')} · {title?.year ?? 'TBD'}
                              </span>
                              <div className="flex items-center gap-1">
                                {watched && (
                                  <span className="inline-flex items-center gap-1 rounded bg-[#047857]/15 px-1.5 py-0.5 text-[#065f46] font-bold">
                                    <CheckCircle2 className="w-3 h-3" /> Seen
                                  </span>
                                )}
                                {shiftedReality && (
                                  <button
                                    type="button"
                                    onClick={() => handleNavigate({ kind: 'reality', id: shiftedReality.id })}
                                    className="rounded border border-[#c2410c]/50 bg-[#c2410c]/10 px-1.5 py-0.5 text-[#9a3412] font-bold hover:underline"
                                  >
                                    → {shiftedReality.code}
                                  </button>
                                )}
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => handleNavigate({ kind: 'title', id: j.titleId })}
                              className="text-sm font-bold text-[#1d1610] hover:text-[#9a3412] hover:underline text-left block"
                            >
                              {title ? title.title : j.titleId}
                            </button>
                            <Redactable titleIds={[j.titleId]} watchedSet={watchedSet} spoilerShield={spoilerShield}>
                              <p className="text-xs text-[#4a3b2c] leading-relaxed">{j.beat}</p>
                            </Redactable>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                {/* Alternate Reality Counterparts */}
                {c.otherPortrayals && c.otherPortrayals.length > 0 && (
                  <section className="space-y-2.5">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      Other Actors &amp; Multiverse Variants
                    </h3>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      {c.otherPortrayals.map((note, idx) => (
                        <div
                          key={`${note.actor}-${idx}`}
                          className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-3 flex flex-col justify-between gap-1.5"
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center justify-between gap-1.5">
                              <span className="text-xs font-bold text-[#1d1610]">{note.actor}</span>
                              {note.realityCode && (
                                <span className="text-[10px] font-mono-code font-bold text-[#9a3412] bg-[#efe3c8] px-1.5 py-0.5 rounded">
                                  {note.realityCode}
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-[#4a3b2c] leading-snug">{note.context}</p>
                          </div>
                          {note.relatedCharacterId && (
                            <button
                              type="button"
                              onClick={() => handleNavigate({ kind: 'character', id: note.relatedCharacterId! })}
                              className="text-left text-[11px] font-mono-code font-bold text-[#9a3412] hover:underline pt-1"
                            >
                              Open Variant Dossier →
                            </button>
                          )}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                {/* Linked Plot Threads */}
                {relatedThreads.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      Active Case Threads ({relatedThreads.length})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {relatedThreads.map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => handleNavigate({ kind: 'thread', id: th.id })}
                          className={`rounded-lg border px-3 py-1.5 text-xs font-medium text-left transition-colors ${
                            th.isTheory
                              ? 'border-[#7e22ce] bg-[#7e22ce]/10 text-[#581c87] hover:bg-[#7e22ce]/20'
                              : 'border-[#cbb895] bg-[#fffaf0] text-[#1d1610] hover:border-[#9a3412]'
                          }`}
                        >
                          {th.isTheory && <Sparkles className="w-3 h-3 inline mr-1 text-[#7e22ce]" />}
                          {th.title}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <SourceCitationsBlock
                  confidence={c.confidence}
                  sources={c.sources}
                  isTheory={c.isTheory}
                />
              </div>
            </div>
          );
        })()}

        {/* FILM / SERIES DOSSIER */}
        {selected.kind === 'title' && (() => {
          const t = titlesById.get(selected.id);
          if (!t) return <p className="p-6 text-sm text-[#61503e]">Title not found.</p>;
          const reality = realitiesById.get(t.realityId);
          const accent = reality?.color ?? '#c2410c';
          const watched = watchedSet.has(t.id);
          const heroPlate = reality?.imagePath ?? './places/watchtower-616.jpg';
          const titleThreads = THREADS.filter(
            (th) => (showTheories || !th.isTheory) && th.keyTitleIds.includes(t.id),
          );
          const postCreditsCount = t.postCredits?.length ?? 0;

          return (
            <div className="flex-1 flex flex-col">
              {/* Dark Cinema Hero */}
              <div className="relative bg-[#130e0b] text-[#faf4e6] overflow-hidden px-4 sm:px-6 pt-5 pb-6">
                <img
                  src={heroPlate}
                  alt=""
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-35 scale-105"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(16,12,9,0.74) 0%, rgba(18,13,10,0.48) 45%, rgba(14,10,8,0.97) 100%)',
                  }}
                />

                <div className="relative z-10 flex flex-col sm:flex-row gap-4 sm:gap-5 items-start sm:items-end">
                  <EntityVisual
                    variant="poster"
                    code={reality?.code ?? 'MCU'}
                    title={t.title}
                    subtitle={`${t.year}`}
                    accentColor={accent}
                    emblem={t.id === 'avengers-doomsday' ? 'doom' : 'tva'}
                    wikiPage={t.wikiPage}
                    tmdbQuery={titleTmdbQuery(t)}
                    tmdbApiKey={tmdbApiKey}
                    clickImageToZoom
                  />

                  <div className="min-w-0 flex-1 space-y-2 pb-1">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span
                        className="rounded px-2 py-0.5 text-xs font-mono-code font-bold border text-[#faf3e3]"
                        style={{ borderColor: accent, backgroundColor: `${accent}33` }}
                      >
                        {t.eraLabel}
                      </span>
                      <span className="rounded px-2 py-0.5 text-xs font-mono-code font-bold bg-white/10 border border-white/25 text-[#faf3e3] uppercase">
                        {t.importance}
                      </span>
                    </div>

                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#fffaf0] leading-tight">
                      {t.title}
                    </h2>

                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#e5dcc9]/85 font-mono-code">
                      <span>{t.releaseDate}</span>
                      {t.runtime && <span>· {t.runtime}</span>}
                      {reality && (
                        <button
                          type="button"
                          onClick={() => handleNavigate({ kind: 'reality', id: t.realityId })}
                          className="text-[#f5d58e] font-semibold hover:underline"
                        >
                          · {reality.name}
                        </button>
                      )}
                    </div>

                    <button
                      type="button"
                      onClick={() => onToggleWatched(t.id)}
                      className={`inline-flex items-center gap-2 rounded-lg border px-3 py-1.5 text-xs font-mono-code font-bold transition-colors ${
                        watched
                          ? 'border-emerald-400 bg-[#047857] text-white'
                          : 'border-[#d6a34f]/65 bg-white/10 text-[#f5d58e] hover:border-[#f5d58e]'
                      }`}
                    >
                      {watched ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                      {watched ? 'WATCHED · LOGGED IN TICKET' : 'MARK AS WATCHED'}
                    </button>
                  </div>
                </div>
              </div>

              {/* Warm Archival Paper Body */}
              <div className="p-4 sm:p-6 space-y-5 border-t-4 flex-1" style={{ borderTopColor: accent }}>
                <div className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-4 space-y-3 shadow-xs">
                  <div>
                    <span className="text-[11px] font-mono-code uppercase tracking-widest text-[#047857] font-bold">
                      Road to Doomsday Hook
                    </span>
                    <Redactable
                      titleIds={[t.id]}
                      watchedSet={watchedSet}
                      spoilerShield={spoilerShield}
                      label="Doomsday Link"
                    >
                      <p className="mt-1 text-base italic font-semibold text-[#1d1610] leading-snug">
                        {t.doomsdayConnection}
                      </p>
                    </Redactable>
                  </div>

                  <div className="border-t border-[#e1d4b9] pt-3">
                    <span className="text-[11px] font-mono-code uppercase tracking-widest text-[#9a3412] font-bold">
                      Story Summary
                    </span>
                    <Redactable titleIds={[t.id]} watchedSet={watchedSet} spoilerShield={spoilerShield}>
                      <p className="mt-1 text-sm text-[#1d1610]/90 leading-relaxed">{t.summary}</p>
                    </Redactable>
                  </div>
                </div>

                {/* 35mm Post-Credits Stinger Strip */}
                {postCreditsCount > 0 && (
                  <section aria-label="Post-Credits Stinger Reel" className="rounded-xl overflow-hidden bg-[#17120e] text-[#faf3e3] border border-[#3c2d22] shadow-md">
                    <div className="tva-film-sprockets border-b border-[#3c2d22]" />
                    <div className="p-4 space-y-3">
                      <div className="text-[11px] font-mono-code uppercase tracking-widest text-[#f59e0b] font-bold">
                        35mm Post-Credits Stingers ({postCreditsCount})
                      </div>
                      <div className="space-y-2.5">
                        {t.postCredits!.map((pc, idx) => (
                          <div key={idx} className="rounded-lg bg-[#f7efe0] p-3 text-[#1d1610] space-y-2">
                            <span className="tva-ink-stamp border-[#c2410c] bg-[#c2410c]/10 text-[#9a3412]">
                              {pc.label}
                            </span>
                            <Redactable
                              titleIds={[t.id]}
                              watchedSet={watchedSet}
                              spoilerShield={spoilerShield}
                              label="Post-Credits Scene"
                            >
                              <p className="text-xs text-[#1d1610] leading-relaxed">{pc.summary}</p>
                            </Redactable>
                            <div className="flex flex-wrap gap-3">
                              {pc.leadsToTitleId && (
                                <button
                                  type="button"
                                  onClick={() => handleNavigate({ kind: 'title', id: pc.leadsToTitleId! })}
                                  className="text-xs font-mono-code font-bold text-[#9a3412] hover:underline"
                                >
                                  Leads to → {titlesById.get(pc.leadsToTitleId)?.title}
                                </button>
                              )}
                              {pc.threadId && (
                                <button
                                  type="button"
                                  onClick={() => handleNavigate({ kind: 'thread', id: pc.threadId! })}
                                  className="text-xs font-mono-code font-bold text-[#047857] hover:underline"
                                >
                                  Case File → {threadsById.get(pc.threadId)?.title}
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                    <div className="tva-film-sprockets border-t border-[#3c2d22]" />
                  </section>
                )}

                <CastMedallionGrid
                  heading="Key Players in This Release"
                  characterIds={t.keyCharacterIds}
                  onNavigate={handleNavigate}
                  emptyMessage="Standalone multiversal foundation chapter."
                />

                {titleThreads.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      Plot Threads Connected ({titleThreads.length})
                    </h3>
                    <div className="flex flex-wrap gap-2">
                      {titleThreads.map((th) => (
                        <button
                          key={th.id}
                          type="button"
                          onClick={() => handleNavigate({ kind: 'thread', id: th.id })}
                          className="rounded-lg border border-[#cbb895] bg-[#fffaf0] px-3 py-1.5 text-xs font-semibold text-[#9a3412] hover:border-[#b45309]"
                        >
                          {th.title}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <SourceCitationsBlock confidence={t.confidence} sources={t.sources} />
              </div>
            </div>
          );
        })()}

        {/* REALITY DOSSIER */}
        {selected.kind === 'reality' && (() => {
          const r = realitiesById.get(selected.id);
          if (!r) return <p className="p-6 text-sm text-[#61503e]">Reality not found.</p>;
          const anchor = r.anchorBeingId ? charactersById.get(r.anchorBeingId) : null;
          const residents = CHARACTERS.filter(
            (c) => c.originRealityId === r.id || c.currentRealityId === r.id,
          );
          const rTitles = TITLES.filter((t) => t.realityId === r.id);

          return (
            <div className="flex-1 flex flex-col">
              {/* Panoramic Dark World Hero */}
              <div className="relative bg-[#07111a] text-[#faf4e6] overflow-hidden px-4 sm:px-6 pt-10 pb-6">
                {r.imagePath && (
                  <img
                    src={r.imagePath}
                    alt={r.placeName}
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-75 scale-105"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(6,13,20,0.68) 0%, rgba(7,16,24,0.4) 45%, rgba(5,12,18,0.97) 100%)',
                  }}
                />

                <div className="relative z-10 flex items-end justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    <span
                      className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-mono-code font-bold border text-[#faf3e3]"
                      style={{ borderColor: r.color, backgroundColor: `${r.color}38` }}
                    >
                      <Globe2 className="w-3.5 h-3.5" />
                      {r.code} · {r.status}
                    </span>
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#fffaf0]">
                      {r.name}
                    </h2>
                    <p className="text-xs font-mono-code text-[#e5dcc9]/85">
                      {r.designation} · Landmark: {r.placeName}
                    </p>
                  </div>

                  {r.imagePath && (
                    <button
                      type="button"
                      onClick={() =>
                        openLightbox({
                          url: r.imagePath!,
                          code: r.code,
                          title: r.name,
                          subtitle: r.placeName,
                          accentColor: r.color,
                        })
                      }
                      aria-label={`Inspect full ${r.name} artwork`}
                      className="shrink-0 rounded-lg border border-white/25 bg-black/55 p-2 text-[#faf3e3] hover:border-[#f5d58e]"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-5 border-t-4 flex-1" style={{ borderTopColor: r.color }}>
                <div className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-4 space-y-3 shadow-xs">
                  <p className="text-sm text-[#1d1610] leading-relaxed">{r.summary}</p>
                  {anchor && (
                    <div className="border-t border-[#e1d4b9] pt-3 flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <span className="text-[11px] font-mono-code uppercase text-[#9a3412] font-bold">
                          Anchor Being / Keystone
                        </span>
                        <div className="text-sm font-bold text-[#1d1610]">
                          {anchor.name} ({anchor.alias})
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleNavigate({ kind: 'character', id: anchor.id })}
                        className="rounded-lg border border-[#cbb895] bg-[#f7efe0] px-3 py-1.5 text-xs font-mono-code font-bold text-[#9a3412] hover:border-[#b45309]"
                      >
                        Open Dossier →
                      </button>
                    </div>
                  )}
                </div>

                {r.notableEvents.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#9a3412] font-bold">
                      Notable Multiversal Events
                    </h3>
                    <div className="border-l-2 border-dashed pl-4 ml-2 space-y-2.5" style={{ borderColor: r.color }}>
                      {r.notableEvents.map((ev, i) => (
                        <div key={i} className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-3 text-xs text-[#1d1610] leading-relaxed">
                          <span
                            className="font-mono-code font-bold mr-1.5 tva-accent-text"
                            style={{ '--entity-accent': r.color } as CSSProperties}
                          >
                            {String(i + 1).padStart(2, '0')} ·
                          </span>
                          {ev}
                        </div>
                      ))}
                    </div>
                  </section>
                )}

                <CastMedallionGrid
                  heading="Connected Players"
                  characterIds={residents.map((c) => c.id)}
                  onNavigate={handleNavigate}
                />

                {rTitles.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      Titles Set Here ({rTitles.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {rTitles.map((t) => (
                        <button
                          key={t.id}
                          type="button"
                          onClick={() => handleNavigate({ kind: 'title', id: t.id })}
                          className="rounded-lg border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1.5 text-xs font-semibold text-[#9a3412] hover:border-[#b45309]"
                        >
                          {formatTitleWithYear(t)}
                        </button>
                      ))}
                    </div>
                  </section>
                )}

                <OriginalMarvelInset
                  wikiPage={r.wikiPage}
                  preferGenuineWiki={r.preferGenuineWiki}
                  title={r.name}
                  code={r.code}
                  accentColor={r.color}
                />

                <SourceCitationsBlock
                  confidence={r.confidence}
                  sources={r.sources}
                  isTheory={r.isTheory}
                />
              </div>
            </div>
          );
        })()}

        {/* ICONIC PLACE DOSSIER */}
        {selected.kind === 'place' && (() => {
          const p = placesById.get(selected.id);
          if (!p) return <p className="p-6 text-sm text-[#61503e]">Place not found.</p>;
          const parentReality = realitiesById.get(p.realityId);
          const accent = parentReality?.color ?? '#c2410c';

          return (
            <div className="flex-1 flex flex-col">
              {/* Panoramic Landmark Hero */}
              <div className="relative bg-[#110c09] text-[#faf4e6] overflow-hidden px-4 sm:px-6 pt-10 pb-6">
                {p.imagePath && (
                  <img
                    src={p.imagePath}
                    alt={p.name}
                    className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-75 scale-105"
                  />
                )}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(14,10,8,0.68) 0%, rgba(16,12,9,0.4) 45%, rgba(12,9,7,0.97) 100%)',
                  }}
                />

                <div className="relative z-10 flex items-end justify-between gap-3">
                  <div className="min-w-0 space-y-1.5">
                    {parentReality && (
                      <button
                        type="button"
                        onClick={() => handleNavigate({ kind: 'reality', id: parentReality.id })}
                        className="inline-flex items-center gap-1.5 rounded px-2 py-0.5 text-xs font-mono-code font-bold border text-[#faf3e3] hover:brightness-110"
                        style={{ borderColor: accent, backgroundColor: `${accent}38` }}
                      >
                        <MapPin className="w-3.5 h-3.5" />
                        {parentReality.code} · {parentReality.name}
                      </button>
                    )}
                    <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#fffaf0]">
                      {p.name}
                    </h2>
                    <p className="text-xs font-mono-code text-[#e5dcc9]/85">
                      {p.keyCharacterIds.length} key players · {p.keyTitleIds.length} linked releases
                    </p>
                  </div>

                  {p.imagePath && (
                    <button
                      type="button"
                      onClick={() =>
                        openLightbox({
                          url: p.imagePath!,
                          code: parentReality?.code ?? 'SECTOR',
                          title: p.name,
                          subtitle: parentReality ? `${parentReality.code} · ${parentReality.name}` : p.name,
                          accentColor: accent,
                        })
                      }
                      aria-label={`Inspect full ${p.name} artwork`}
                      className="shrink-0 rounded-lg border border-white/25 bg-black/55 p-2 text-[#faf3e3] hover:border-[#f5d58e]"
                    >
                      <Maximize2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-5 border-t-4 flex-1" style={{ borderTopColor: accent }}>
                <div className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-4 space-y-3 shadow-xs">
                  <Redactable
                    titleIds={p.keyTitleIds}
                    watchedSet={watchedSet}
                    spoilerShield={spoilerShield}
                    label="Location Details"
                  >
                    <p className="text-sm text-[#1d1610] leading-relaxed">{p.summary}</p>
                  </Redactable>

                  {parentReality && (
                    <div className="border-t border-[#e1d4b9] pt-3 flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-mono-code uppercase text-[#61503e] font-bold">
                        Parent Reality Plane
                      </span>
                      <button
                        type="button"
                        onClick={() => handleNavigate({ kind: 'reality', id: parentReality.id })}
                        className="text-xs font-mono-code font-bold text-[#9a3412] hover:underline"
                      >
                        {parentReality.code} · {parentReality.name} →
                      </button>
                    </div>
                  )}
                </div>

                <CastMedallionGrid
                  heading="Key Players Spotted Here"
                  characterIds={p.keyCharacterIds}
                  onNavigate={handleNavigate}
                />

                {p.keyTitleIds.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      Key Appearances ({p.keyTitleIds.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {p.keyTitleIds.map((tId) => {
                        const t = titlesById.get(tId);
                        if (!t) return null;
                        return (
                          <button
                            key={tId}
                            type="button"
                            onClick={() => handleNavigate({ kind: 'title', id: tId })}
                            className="rounded-lg border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1.5 text-xs font-semibold text-[#9a3412] hover:border-[#b45309]"
                          >
                            {formatTitleWithYear(t)}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                <OriginalMarvelInset
                  wikiPage={p.wikiPage}
                  preferGenuineWiki={p.preferGenuineWiki}
                  title={p.name}
                  code={parentReality?.code ?? 'SECTOR'}
                  accentColor={accent}
                />

                <SourceCitationsBlock confidence="official" />
              </div>
            </div>
          );
        })()}

        {/* PLOT THREAD DOSSIER */}
        {selected.kind === 'thread' && (() => {
          const th = threadsById.get(selected.id);
          if (!th) return <p className="p-6 text-sm text-[#61503e]">Thread not found.</p>;
          const accent = th.isTheory ? '#7e22ce' : '#b91c1c';
          const plates = getThreadBackdropPlates([th.originTitleId, ...th.keyTitleIds]);

          return (
            <div className="flex-1 flex flex-col">
              {/* Split-World Convergence Hero */}
              <div className="relative bg-[#110c0b] text-[#faf4e6] overflow-hidden px-4 sm:px-6 pt-10 pb-6">
                <div className={`pointer-events-none absolute inset-0 grid ${plates.length > 1 ? 'grid-cols-2' : 'grid-cols-1'} opacity-55`}>
                  {plates.map((plateUrl, i) => (
                    <div
                      key={plateUrl}
                      className={`overflow-hidden ${i === 0 && plates.length > 1 ? 'border-r border-white/20' : ''}`}
                    >
                      <img src={plateUrl} alt="" aria-hidden="true" className="w-full h-full object-cover scale-105" />
                    </div>
                  ))}
                </div>
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0"
                  style={{
                    background:
                      'linear-gradient(180deg, rgba(14,10,9,0.72) 0%, rgba(14,10,9,0.48) 45%, rgba(12,8,7,0.97) 100%)',
                  }}
                />

                <div className="relative z-10 space-y-2">
                  <div className="flex flex-wrap gap-1.5">
                    <span
                      className="rounded px-2 py-0.5 text-xs font-mono-code font-bold border text-[#faf3e3]"
                      style={{ borderColor: accent, backgroundColor: `${accent}40` }}
                    >
                      {th.category} · {th.status}
                    </span>
                    {th.isTheory && (
                      <span className="inline-flex items-center gap-1 rounded px-2 py-0.5 text-xs font-mono-code font-bold border border-purple-400/60 bg-purple-900/50 text-purple-100">
                        <Sparkles className="w-3 h-3" /> Unconfirmed Theory
                      </span>
                    )}
                  </div>
                  <h2 className="text-2xl sm:text-3xl font-bold tracking-tight text-[#fffaf0]">
                    {th.title}
                  </h2>
                  <p className="text-xs font-mono-code text-[#e5dcc9]/80">
                    Origin: {titlesById.get(th.originTitleId)?.title ?? th.originTitleId} · {th.beats.length} Evidence Beats
                  </p>
                </div>
              </div>

              <div className="p-4 sm:p-6 space-y-5 border-t-4 flex-1" style={{ borderTopColor: accent }}>
                <div className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-4 space-y-3 shadow-xs">
                  <Redactable
                    titleIds={th.keyTitleIds}
                    watchedSet={watchedSet}
                    spoilerShield={spoilerShield}
                    label="Plot Thread"
                  >
                    <p className="text-base italic font-semibold text-[#1d1610] leading-snug">
                      {th.doomsdayImpact}
                    </p>
                    <p className="mt-2 pt-2 border-t border-[#e1d4b9] text-sm text-[#4a3b2c] leading-relaxed">
                      {th.summary}
                    </p>
                  </Redactable>
                </div>

                {/* Red-String Visual Evidence Chain */}
                {th.beats.length > 0 && (
                  <section aria-label="Red-String Evidence Chain" className="space-y-2.5">
                    <h3
                      className="text-[11px] font-mono-code uppercase tracking-widest font-bold tva-accent-text"
                      style={{ '--entity-accent': accent } as CSSProperties}
                    >
                      Red-String Evidence Chain
                    </h3>
                    <div className="border-l-2 border-dashed pl-4 ml-2 space-y-2.5" style={{ borderColor: accent }}>
                      {th.beats.map((b, i) => {
                        const t = titlesById.get(b.titleId);
                        return (
                          <div key={i} className="rounded-xl border border-[#cbb895] bg-[#fffaf0] p-3 space-y-1">
                            <button
                              type="button"
                              onClick={() => handleNavigate({ kind: 'title', id: b.titleId })}
                              className="text-xs font-mono-code font-bold text-[#9a3412] hover:underline text-left"
                            >
                              {String(i + 1).padStart(2, '0')} · {t ? formatTitleWithYear(t) : b.titleId}
                            </button>
                            <Redactable titleIds={[b.titleId]} watchedSet={watchedSet} spoilerShield={spoilerShield}>
                              <p className="text-xs text-[#1d1610]/90 leading-relaxed">{b.note}</p>
                            </Redactable>
                          </div>
                        );
                      })}
                    </div>
                  </section>
                )}

                <CastMedallionGrid
                  heading="Suspects &amp; Key Players"
                  characterIds={th.characterIds}
                  onNavigate={handleNavigate}
                />

                {th.keyTitleIds.length > 0 && (
                  <section className="space-y-2">
                    <h3 className="text-[11px] font-mono-code uppercase tracking-widest text-[#61503e] font-bold">
                      Related Releases ({th.keyTitleIds.length})
                    </h3>
                    <div className="flex flex-wrap gap-1.5">
                      {th.keyTitleIds.map((tId) => {
                        const t = titlesById.get(tId);
                        if (!t) return null;
                        return (
                          <button
                            key={tId}
                            type="button"
                            onClick={() => handleNavigate({ kind: 'title', id: tId })}
                            className="rounded-lg border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1.5 text-xs font-semibold text-[#9a3412] hover:border-[#b45309]"
                          >
                            {formatTitleWithYear(t)}
                          </button>
                        );
                      })}
                    </div>
                  </section>
                )}

                <SourceCitationsBlock
                  confidence={th.confidence}
                  sources={th.sources}
                  isTheory={th.isTheory}
                />
              </div>
            </div>
          );
        })()}
      </aside>
    </div>
  );
}
