// Shared (client + server) rules for who is in the competition-draw pool.

export type PoolSupporter = { staffId: string; matches: number; wonMatch: boolean; drawn: boolean };

export type GrandDrawOptions = {
  /** "top": the N staff who supported the most matches. "all": everyone who supported at least `minMatches`. */
  pool: "top" | "all";
  topN: number;
  minMatches: number;
  /** "equal": one chance each. "weighted": one chance per match supported. */
  mode: "equal" | "weighted";
  /** Leave out staff who already won a prize in one of the competition's match draws. */
  excludeMatchWinners: boolean;
};

export const DEFAULT_TOP_N = 30;

/**
 * The qualifying group before anyone is drawn.
 * Top N is ranked over ALL supporters (drawn or not) so the list stays fixed during the draw,
 * and anyone tied with the N-th place is included rather than cut by an arbitrary tie-break.
 */
export function qualifying<T extends PoolSupporter>(all: T[], o: Pick<GrandDrawOptions, "pool" | "topN" | "minMatches">): T[] {
  if (o.pool === "all") return all.filter((s) => s.matches >= o.minMatches);
  if (all.length === 0) return [];
  const ranked = all.slice().sort((a, b) => b.matches - a.matches);
  const cutoff = ranked[Math.min(Math.max(1, o.topN), ranked.length) - 1].matches;
  return ranked.filter((s) => s.matches >= cutoff);
}

/** Who can still win the next spin. */
export function eligible<T extends PoolSupporter>(all: T[], o: GrandDrawOptions): T[] {
  return qualifying(all, o).filter((s) => !s.drawn && !(o.excludeMatchWinners && s.wonMatch));
}

/** Minimum matches needed to make the top-N list (for display). */
export function topCutoff(all: PoolSupporter[], topN: number) {
  const q = qualifying(all, { pool: "top", topN, minMatches: 1 });
  return q.length ? q[q.length - 1].matches : 0;
}

export function parseOptions(b: Partial<GrandDrawOptions>): GrandDrawOptions {
  const int = (v: unknown, d: number, max: number) => Math.max(1, Math.min(max, Math.floor(Number(v)) || d));
  return {
    pool: b.pool === "all" ? "all" : "top",
    topN: int(b.topN, DEFAULT_TOP_N, 10000),
    minMatches: int(b.minMatches, 1, 1000),
    mode: b.mode === "weighted" ? "weighted" : "equal",
    excludeMatchWinners: b.excludeMatchWinners ?? false,
  };
}
