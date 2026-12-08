import { useMemo, useState } from 'react';
import { ArrowRight, Check, CheckSquare, Clock, Copy, ShieldCheck, Square, Ticket } from 'lucide-react';
import { BEGINNER_12_IDS, formatTitleWithYear, titlesById } from '../data/index.ts';
import type { EntityRef, Title } from '../data/types.ts';
import { SectionDivider } from './TvaArt.tsx';

export type ClearanceRank =
  | 'VARIANT ROOKIE'
  | 'TEMPORAL ANALYST'
  | 'SACRED TIMELINE AGENT'
  | 'LOOM MASTER';

const INFINITY_FIVE_IDS = [
  'iron-man',
  'captain-america-first-avenger',
  'the-avengers',
  'avengers-infinity-war',
  'avengers-endgame',
] as const;

/** Parses runtime strings like "2h 14m", "53m", or "6 eps" into approximate hours. */
export function parseRuntimeHours(runtime?: string): number {
  if (!runtime) return 2;
  const epsMatch = runtime.match(/(\d+)\s*eps?\b/i);
  if (epsMatch) {
    return Number(epsMatch[1]) * 0.75;
  }
  const hrMatch = runtime.match(/(\d+)\s*h\b/i);
  const minMatch = runtime.match(/(\d+)\s*m\b/i);
  if (hrMatch || minMatch) {
    const hrs = hrMatch ? Number(hrMatch[1]) : 0;
    const mins = minMatch ? Number(minMatch[1]) : 0;
    return hrs + mins / 60;
  }
  return 2;
}

/** Computes readiness rank and remaining watch time across the 12 essential starter titles. */
export function computeReadinessStats(watchedSet: ReadonlySet<string>): {
  done: number;
  total: number;
  pct: number;
  rank: ClearanceRank;
  remainingTitles: Title[];
  remainingHours: number;
} {
  const starterTitles = BEGINNER_12_IDS.map((id) => titlesById.get(id)).filter(
    (t): t is Title => Boolean(t),
  );
  const total = starterTitles.length;
  const remainingTitles = starterTitles.filter((t) => !watchedSet.has(t.id));
  const done = total - remainingTitles.length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;
  const remainingHours = Number(
    remainingTitles.reduce((sum, t) => sum + parseRuntimeHours(t.runtime), 0).toFixed(1),
  );

  const rank: ClearanceRank =
    done >= total
      ? 'LOOM MASTER'
      : done >= 7
        ? 'SACRED TIMELINE AGENT'
        : done >= 3
          ? 'TEMPORAL ANALYST'
          : 'VARIANT ROOKIE';

  return { done, total, pct, rank, remainingTitles, remainingHours };
}

/** Interactive "Am I Ready for Doomsday?" TVA Clearance Card and personal catch-up ticket. */
export function ReadinessTicket({
  watchedSet,
  onToggleWatched,
  onSelect,
  onOpenTimeline,
}: {
  watchedSet: Set<string>;
  onToggleWatched: (titleId: string) => void;
  onSelect: (ref: EntityRef) => void;
  onOpenTimeline: () => void;
}) {
  const [copyStatus, setCopyStatus] = useState<string | null>(null);

  const starterTitles = useMemo(
    () => BEGINNER_12_IDS.map((id) => titlesById.get(id)).filter((t): t is Title => Boolean(t)),
    [],
  );

  const stats = useMemo(() => computeReadinessStats(watchedSet), [watchedSet]);
  const nextUp = stats.remainingTitles[0] ?? null;

  const markInfinitySeen = () => {
    for (const id of INFINITY_FIVE_IDS) {
      if (!watchedSet.has(id)) {
        onToggleWatched(id);
      }
    }
  };

  const allInfinitySeen = INFINITY_FIVE_IDS.every((id) => watchedSet.has(id));

  const handleCopyTicket = async () => {
    const lines = [
      `TVA CLEARANCE TICKET // ${stats.rank} (${stats.done}/${stats.total} · ${stats.pct}%)`,
      stats.remainingTitles.length === 0
        ? 'Status: Ready for Avengers: Doomsday!'
        : `Remaining Catch-Up (${stats.remainingTitles.length} titles, ~${stats.remainingHours} hrs):`,
      ...stats.remainingTitles.map((t, idx) => `${idx + 1}. ${formatTitleWithYear(t)}`),
    ];
    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopyStatus('Watch ticket copied to clipboard.');
    } catch {
      setCopyStatus('Copy unavailable in this browser context.');
    }
  };

  return (
    <section className="space-y-3" aria-label="TVA Doomsday Readiness Check">
      <SectionDivider
        badge="CLEARANCE // CHECK"
        title="Am I Ready for Doomsday? (12-Title Quick Ticket)"
        accentColor="#047857"
        rightSlot={
          <button
            type="button"
            onClick={onOpenTimeline}
            className="text-xs font-mono-code font-semibold text-[#9a3412] hover:underline inline-flex items-center gap-1"
          >
            Full Watch Order <ArrowRight className="w-3.5 h-3.5" />
          </button>
        }
      />

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 items-stretch">
        {/* Left: Interactive 12-Title Quick Checklist */}
        <div className="xl:col-span-7 tva-folder rounded-md p-4 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#cbb895] pb-2.5">
            <div>
              <h3 className="text-sm font-bold text-[#1d1610]">
                Tap What You Have Already Seen
              </h3>
              <p className="text-xs text-[#61503e]">
                Check off any of the 12 core catch-up movies &amp; shows to stamp your clearance ticket.
              </p>
            </div>
            <button
              type="button"
              onClick={markInfinitySeen}
              disabled={allInfinitySeen}
              className={`inline-flex items-center gap-1.5 rounded border px-2.5 py-1.5 text-[11px] font-mono-code font-bold transition-colors ${
                allInfinitySeen
                  ? 'border-[#047857]/40 bg-[#047857]/10 text-[#065f46] cursor-default'
                  : 'border-[#1d1610] bg-[#1d1610] text-[#f59e0b] hover:bg-[#2c2219]'
              }`}
            >
              <Check className="w-3.5 h-3.5" />
              {allInfinitySeen ? 'Infinity Saga Checked' : 'Seen Infinity Saga (5)'}
            </button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {starterTitles.map((t, idx) => {
              const checked = watchedSet.has(t.id);
              return (
                <button
                  key={t.id}
                  type="button"
                  aria-pressed={checked}
                  onClick={() => onToggleWatched(t.id)}
                  className={`rounded border px-2.5 py-2 text-left transition-colors flex items-center gap-2.5 ${
                    checked
                      ? 'border-[#047857] bg-[#047857]/10 text-[#1d1610]'
                      : 'border-[#cbb895] bg-[#fffaf0] text-[#1d1610] hover:border-[#b45309]'
                  }`}
                >
                  <span className={`shrink-0 ${checked ? 'text-[#047857]' : 'text-[#61503e]'}`}>
                    {checked ? <CheckSquare className="w-4 h-4" /> : <Square className="w-4 h-4" />}
                  </span>
                  <div className="min-w-0 flex-1">
                    <div className={`text-xs font-bold truncate ${checked ? 'line-through text-[#61503e]' : 'text-[#1d1610]'}`}>
                      {idx + 1}. {t.title}
                    </div>
                    <div className="text-[11px] font-mono-code text-[#61503e]">
                      {t.year} · {t.runtime ?? 'Feature'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Right: Perforated TVA Clearance Ticket */}
        <div className="xl:col-span-5 tva-sheet rounded-md border-2 border-dashed border-[#b45309] p-4 sm:p-5 flex flex-col justify-between gap-4 bg-[#fffdf7]">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-dashed border-[#d4c3a3] pb-2.5">
              <span className="inline-flex items-center gap-1.5 text-[11px] font-mono-code font-bold uppercase tracking-wider text-[#9a3412]">
                <Ticket className="w-4 h-4" /> TVA WATCH TICKET
              </span>
              <span
                className={`tva-ink-stamp tva-stamp-angled ${
                  stats.done >= stats.total
                    ? 'border-[#047857] bg-[#047857]/15 text-[#065f46]'
                    : 'border-[#9a3412] bg-[#9a3412]/10 text-[#9a3412]'
                }`}
              >
                <ShieldCheck className="w-3.5 h-3.5" /> {stats.rank}
              </span>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-xs font-mono-code">
                <span className="font-bold text-[#1d1610]">
                  {stats.done} of {stats.total} Core Chapters Seen
                </span>
                <span className="font-bold text-[#047857] tabular-nums">{stats.pct}%</span>
              </div>
              <div className="h-2.5 rounded-full bg-[#e6d8be] border border-[#cbb895] overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#c2410c] via-[#d97706] to-[#047857] transition-all duration-300"
                  style={{ width: `${stats.pct}%` }}
                />
              </div>
              <div className="flex items-center justify-between text-xs text-[#61503e]">
                <span className="inline-flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-[#b45309]" />
                  {stats.remainingTitles.length === 0
                    ? '0 hrs left - Cleared for Dec 18!'
                    : `~${stats.remainingHours} hrs remaining (${stats.remainingTitles.length} left)`}
                </span>
              </div>
            </div>

            {nextUp ? (
              <div className="space-y-2.5">
                <div className="rounded border border-[#d4c3a3] bg-[#faf4e6] p-3 space-y-1.5">
                  <div className="text-[11px] font-mono-code uppercase font-bold text-[#9a3412]">
                    Recommended Up Next
                  </div>
                  <button
                    type="button"
                    onClick={() => onSelect({ kind: 'title', id: nextUp.id })}
                    className="text-sm font-bold text-[#1d1610] hover:text-[#9a3412] hover:underline text-left block"
                  >
                    {formatTitleWithYear(nextUp)} →
                  </button>
                  <p className="text-xs text-[#61503e] leading-snug line-clamp-2">
                    {nextUp.doomsdayConnection}
                  </p>
                </div>

                {stats.remainingTitles.length > 1 && (
                  <div className="rounded border border-[#e1d4b9] bg-[#faf4e6]/60 p-2.5 space-y-1">
                    <div className="text-[10px] font-mono-code uppercase font-bold text-[#61503e]">
                      Still To Watch ({stats.remainingTitles.length - 1} more in queue)
                    </div>
                    <div className="space-y-1">
                      {stats.remainingTitles.slice(1, 5).map((rem) => (
                        <button
                          key={rem.id}
                          type="button"
                          onClick={() => onSelect({ kind: 'title', id: rem.id })}
                          className="w-full flex items-center justify-between gap-2 text-left text-xs text-[#1d1610] hover:text-[#9a3412] py-0.5 border-b border-dotted border-[#d4c3a3] last:border-none"
                        >
                          <span className="truncate font-medium">{rem.title}</span>
                          <span className="text-[10px] font-mono-code text-[#61503e] shrink-0">
                            {rem.runtime ?? `${rem.year}`}
                          </span>
                        </button>
                      ))}
                      {stats.remainingTitles.length > 5 && (
                        <div className="text-[10px] font-mono-code text-[#9a3412] pt-0.5">
                          +{stats.remainingTitles.length - 5} more remaining
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            ) : (
              <div className="rounded border border-[#047857] bg-[#047857]/10 p-3 text-xs font-semibold text-[#065f46]">
                All 12 essential Doomsday chapters cleared! You know every major player, world, and rift.
              </div>
            )}
          </div>

          <div className="space-y-1.5 border-t border-dashed border-[#d4c3a3] pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={handleCopyTicket}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded bg-[#1d1610] px-3 py-2 text-xs font-mono-code font-bold text-[#f59e0b] hover:bg-[#32261c]"
              >
                <Copy className="w-3.5 h-3.5" /> Copy My Watch Ticket
              </button>
              <button
                type="button"
                onClick={onOpenTimeline}
                className="rounded border border-[#cbb895] bg-[#fffaf0] px-3 py-2 text-xs font-mono-code font-semibold text-[#1d1610] hover:border-[#b45309]"
              >
                Open Reel
              </button>
            </div>
            {copyStatus && (
              <p role="status" aria-live="polite" className="text-[11px] font-mono-code font-semibold text-[#047857]">
                {copyStatus}
              </p>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
