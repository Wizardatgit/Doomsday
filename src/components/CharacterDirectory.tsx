import { useEffect, useMemo, useState } from 'react';
import { ArrowRight, Paperclip, RotateCcw, Search, X } from 'lucide-react';
import {
  CHARACTERS,
  FACTIONS,
  REALITIES,
  factionsById,
  realitiesById,
  titlesById,
} from '../data/index.ts';
import type { DoomsdayStatus, EntityRef } from '../data/types.ts';
import { personTmdbQuery } from '../lib/tmdb.ts';
import { EntityVisual, ViewHeroBanner } from './TvaArt.tsx';
import { Redactable } from './Redactable.tsx';

export function CharacterDirectory({
  watchedSet,
  spoilerShield,
  tmdbApiKey,
  onSelect,
}: {
  watchedSet: Set<string>;
  spoilerShield: boolean;
  tmdbApiKey: string;
  onSelect: (ref: EntityRef) => void;
}) {
  const [query, setQuery] = useState('');
  const [factionFilter, setFactionFilter] = useState('all');
  const [realityFilter, setRealityFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState<'all' | DoomsdayStatus>('all');
  const [openVariants, setOpenVariants] = useState<Set<string>>(() => new Set());

  useEffect(() => {
    if (openVariants.size === 0) return;
    const closeAll = () => setOpenVariants(new Set());
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeAll();
    };
    window.addEventListener('click', closeAll);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('click', closeAll);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [openVariants.size]);

  const toggleVariantNote = (id: string) => {
    setOpenVariants((prev) => (prev.has(id) ? new Set() : new Set([id])));
  };

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return CHARACTERS.filter((c) => {
      if (factionFilter !== 'all' && c.factionId !== factionFilter) return false;
      if (realityFilter !== 'all' && c.currentRealityId !== realityFilter && c.originRealityId !== realityFilter) {
        return false;
      }
      if (statusFilter !== 'all' && c.doomsdayStatus !== statusFilter) return false;
      if (!q) return true;
      const otherActors = (c.otherPortrayals ?? []).map((p) => p.actor).join(' ');
      return `${c.name} ${c.alias} ${c.actor} ${otherActors} ${c.whoAreThey} ${c.tags.join(' ')}`.toLowerCase().includes(q);
    });
  }, [query, factionFilter, realityFilter, statusFilter]);

  return (
    <div className="space-y-5">
      <ViewHeroBanner
        staticImagePath="./places/watchtower-616.jpg"
        posterInsetWikiPage="The_Avengers_(2012_film)"
        catalogStamp="TVA PERSONNEL ARCHIVE // SUBJECT ROSTER"
        title={`Personnel Mugshots & Dossiers (${filtered.length})`}
        subtitle="Every player’s archival Polaroid, origin reality, and step-by-step path into Avengers: Doomsday."
        accentColor="#1d4ed8"
        emblem="avengers"
      />

      <div className="tva-folder rounded-md p-4">
        <div className="flex flex-wrap gap-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="w-4 h-4 text-[#61503e] absolute left-3 top-2.5" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter by character, alias, or actor..."
              aria-label="Filter characters by name, alias, or actor"
              className="w-full rounded border border-[#cbb895] bg-[#fffaf0] pl-9 pr-3 py-1.5 text-xs text-[#1d1610] focus:border-[#b45309] focus:outline-none"
            />
          </div>

          <select
            value={factionFilter}
            onChange={(e) => setFactionFilter(e.target.value)}
            aria-label="Filter by faction"
            className="rounded border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1.5 text-xs font-mono-code text-[#1d1610]"
          >
            <option value="all">All Factions</option>
            {FACTIONS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.shortName}
              </option>
            ))}
          </select>

          <select
            value={realityFilter}
            onChange={(e) => setRealityFilter(e.target.value)}
            aria-label="Filter by reality"
            className="rounded border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1.5 text-xs font-mono-code text-[#1d1610]"
          >
            <option value="all">All Realities</option>
            {REALITIES.map((r) => (
              <option key={r.id} value={r.id}>
                {r.code} - {r.name}
              </option>
            ))}
          </select>

          <select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value as 'all' | DoomsdayStatus)}
            aria-label="Filter by Doomsday status"
            className="rounded border border-[#cbb895] bg-[#fffaf0] px-2.5 py-1.5 text-xs font-mono-code text-[#1d1610]"
          >
            <option value="all">All Statuses</option>
            <option value="confirmed">Confirmed Cast</option>
            <option value="likely">Likely / Bridge</option>
            <option value="wildcard">Wildcard</option>
            <option value="legacy">Legacy / Anchor</option>
          </select>

          {(query !== '' ||
            factionFilter !== 'all' ||
            realityFilter !== 'all' ||
            statusFilter !== 'all') && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setFactionFilter('all');
                setRealityFilter('all');
                setStatusFilter('all');
              }}
              className="inline-flex items-center gap-1 rounded border border-[#b45309] bg-[#b45309]/10 px-2.5 py-1.5 text-xs font-mono-code font-semibold text-[#9a3412] hover:bg-[#b45309]/20"
            >
              <RotateCcw className="w-3.5 h-3.5" /> Reset Filters
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 items-stretch">
        {filtered.map((c) => {
          const faction = factionsById.get(c.factionId);
          const originR = realitiesById.get(c.originRealityId);
          const currentR = realitiesById.get(c.currentRealityId);
          const lastTitle = titlesById.get(c.lastSeenTitleId);
          const variantList = c.otherPortrayals ?? [];
          const variantsOpen = openVariants.has(c.id);
          const compactAlias = c.alias.split('(')[0]!.trim() || c.alias;

          return (
            <div
              key={c.id}
              onClick={() => onSelect({ kind: 'character', id: c.id })}
              className={`relative tva-folder tva-comic-corner rounded-md p-3.5 cursor-pointer hover:border-[#b45309] transition-colors flex flex-col gap-3 border-t-[3px] ${
                variantsOpen ? 'z-30' : 'z-0'
              }`}
              style={{ borderTopColor: faction?.color ?? '#c2410c' }}
            >
              <div className="flex gap-3.5 items-start flex-1">
                <EntityVisual
                  variant="polaroid"
                  code={c.catalogCode}
                  title={c.name}
                  subtitle={compactAlias}
                  accentColor={faction?.color ?? '#c2410c'}
                  emblem={faction?.emblem ?? 'tva'}
                  wikiPage={c.wikiPage}
                  tmdbQuery={personTmdbQuery(c.actor)}
                  tmdbApiKey={tmdbApiKey}
                  compact
                />
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center justify-between gap-1">
                    <span
                      className="tva-ink-stamp tva-stamp-angled bg-[#fffaf0] text-[#1d1610]"
                      style={{
                        borderColor: faction?.color ?? '#b45309',
                      }}
                    >
                      <span
                        className="w-1.5 h-1.5 rounded-full shrink-0"
                        style={{ backgroundColor: faction?.color ?? '#b45309' }}
                        aria-hidden="true"
                      />
                      {faction?.shortName}
                    </span>
                    <span className="text-[11px] font-mono-code uppercase font-semibold text-[#61503e]">
                      {c.doomsdayStatus}
                    </span>
                  </div>
                  <div>
                    <h3 className="text-sm font-bold text-[#1d1610] truncate">
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          onSelect({ kind: 'character', id: c.id });
                        }}
                        className="text-left hover:text-[#9a3412] hover:underline truncate max-w-full block"
                      >
                        {c.name}
                      </button>
                    </h3>
                    <p className="text-xs text-[#9a3412] font-medium truncate">
                      {c.alias} · <span className="text-[#61503e]">{c.actor}</span>
                    </p>
                  </div>

                  <div className="pt-1 border-t border-[#e1d4b9] space-y-1 text-[11px] font-mono-code">
                    <div className="flex items-center gap-1 text-[#61503e] flex-wrap">
                      <span>{originR?.code}</span>
                      {c.currentRealityId !== c.originRealityId && (
                        <>
                          <ArrowRight className="w-3 h-3 text-[#c2410c]" />
                          <span className="text-[#9a3412] font-bold">{currentR?.code}</span>
                        </>
                      )}
                      <span>· {lastTitle?.title}</span>
                    </div>
                    <Redactable titleIds={[c.lastSeenTitleId]} watchedSet={watchedSet} spoilerShield={spoilerShield}>
                      <p className="text-[11px] font-sans font-medium text-[#047857] truncate">
                        {c.lastKnownStatus}
                      </p>
                    </Redactable>
                  </div>

                  {variantList.length > 0 && (
                    <div className="pt-1">
                      <button
                        type="button"
                        aria-expanded={variantsOpen}
                        onClick={(e) => {
                          e.stopPropagation();
                          toggleVariantNote(c.id);
                        }}
                        className={`inline-flex items-center gap-1 rounded border px-2 py-0.5 text-[11px] font-mono-code font-bold transition-colors ${
                          variantsOpen
                            ? 'border-[#1d1610] bg-[#1d1610] text-[#f59e0b]'
                            : 'border-[#b45309]/50 bg-[#fef3c7]/70 text-[#92400e] hover:border-[#b45309]'
                        }`}
                      >
                        <Paperclip className="w-3 h-3" />
                        {variantsOpen ? 'Hide Variants' : `Variant Note (${variantList.length})`}
                      </button>
                    </div>
                  )}
                </div>
              </div>

              {variantsOpen && variantList.length > 0 && (
                <div
                  role="region"
                  aria-label={`${c.name} variant and recast notes`}
                  onClick={(e) => e.stopPropagation()}
                  className="absolute left-2.5 right-2.5 top-full mt-1.5 z-30 rounded border-2 border-[#b45309]/70 bg-[#fef9c3] p-3 space-y-2 shadow-2xl"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-mono-code font-bold uppercase text-[#9a3412]">
                      Paperclipped Variant / Recast Log
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setOpenVariants(new Set());
                      }}
                      aria-label="Close variant note"
                      className="rounded p-0.5 text-[#9a3412] hover:bg-[#fde68a] hover:text-[#1d1610]"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                  {variantList.map((v, idx) => (
                    <div key={`${v.actor}-${idx}`} className="text-xs text-[#1d1610] space-y-0.5 border-t border-dashed border-[#d4c3a3] pt-1.5 first:border-none first:pt-0">
                      <div className="flex flex-wrap items-center justify-between gap-1.5">
                        <span className="font-bold">
                          {v.actor} {v.realityCode ? `(${v.realityCode})` : ''}
                        </span>
                        {v.relatedCharacterId && (
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              onSelect({ kind: 'character', id: v.relatedCharacterId! });
                            }}
                            className="text-[11px] font-mono-code font-bold text-[#9a3412] hover:underline"
                          >
                            Open Variant →
                          </button>
                        )}
                      </div>
                      <p className="text-[11px] text-[#4a3b2c] leading-snug">{v.context}</p>
                    </div>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}
