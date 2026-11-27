import "server-only";
import { randomInt } from "crypto";
import { prisma } from "./db";

export type Supporter = { staffId: string; name: string; department: string; matches: number; wonMatch: boolean; drawn: boolean };

export type GrandDrawOptions = {
  /** "equal": one chance each. "weighted": one chance per match supported. */
  mode: "equal" | "weighted";
  /** Only staff who supported at least this many matches. */
  minMatches: number;
  /** Leave out staff who already won a prize in one of the competition's match draws. */
  excludeMatchWinners: boolean;
};

/** Every distinct staff member who registered for any match in the competition. */
export async function competitionSupporters(competitionId: string): Promise<Supporter[]> {
  const [groups, latest, matchWinners, grandDrawn] = await Promise.all([
    prisma.registration.groupBy({ by: ["staffId"], where: { match: { competitionId } }, _count: { _all: true } }),
    prisma.registration.findMany({
      where: { match: { competitionId } },
      orderBy: { createdAt: "desc" },
      distinct: ["staffId"],
      select: { staffId: true, name: true, department: true },
    }),
    prisma.winner.findMany({ where: { status: "VALID", match: { competitionId } }, select: { registration: { select: { staffId: true } } } }),
    // Anyone already drawn in the competition draw (including absent/re-drawn) is out.
    prisma.grandWinner.findMany({ where: { competitionId }, select: { staffId: true } }),
  ]);
  const info = new Map(latest.map((l) => [l.staffId, l]));
  const won = new Set(matchWinners.map((w) => w.registration.staffId));
  const drawn = new Set(grandDrawn.map((w) => w.staffId));
  return groups.map((g) => ({
    staffId: g.staffId,
    name: info.get(g.staffId)?.name ?? g.staffId,
    department: info.get(g.staffId)?.department ?? "",
    matches: g._count._all,
    wonMatch: won.has(g.staffId),
    drawn: drawn.has(g.staffId),
  }));
}

export function eligibleSupporters(all: Supporter[], o: GrandDrawOptions) {
  return all.filter((s) => !s.drawn && s.matches >= o.minMatches && !(o.excludeMatchWinners && s.wonMatch));
}

/** Fair random pick; in weighted mode each supporter's chance is proportional to matches supported. */
export function pickSupporter(pool: Supporter[], mode: GrandDrawOptions["mode"]) {
  if (mode === "equal") return pool[randomInt(pool.length)];
  const total = pool.reduce((n, s) => n + s.matches, 0);
  let ticket = randomInt(total);
  for (const s of pool) {
    if (ticket < s.matches) return s;
    ticket -= s.matches;
  }
  return pool[pool.length - 1];
}
