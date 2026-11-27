import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { competitionSupporters } from "@/lib/grandDraw";
import DrawScreen from "@/components/DrawScreen";

export const dynamic = "force-dynamic";

/** Competition-wide draw among everyone who supported any of its matches. */
export default async function CompetitionDrawPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await prisma.competition.findUnique({
    where: { id },
    include: {
      _count: { select: { matches: true } },
      grandPrizes: { orderBy: { sortOrder: "asc" }, include: { _count: { select: { winners: { where: { status: "VALID" } } } } } },
      grandWinners: { where: { status: "VALID" }, orderBy: { drawnAt: "asc" }, include: { prize: true } },
    },
  });
  if (!c) notFound();

  const supporters = (await competitionSupporters(c.id)).filter((s) => !s.drawn);
  const shuffled = supporters.slice().sort(() => Math.random() - 0.5);

  return (
    <DrawScreen
      endpoint={`/api/admin/competitions/${c.id}/draw`}
      backHref={`/admin/competitions/${c.id}`}
      prizesHref={`/admin/competitions/${c.id}#competition-draw`}
      heading="Grand Lucky Draw"
      title={c.name}
      subtitle={`All supporters · ${c._count.matches} matches`}
      initialPrizes={c.grandPrizes.map((p) => ({ id: p.id, name: p.name, quantity: p.quantity, drawn: p._count.winners }))}
      initialSegments={shuffled.slice(0, 60).map((s) => ({ id: s.staffId, name: s.name }))}
      initialWinners={c.grandWinners.map((w) => ({
        id: w.id,
        registrationId: w.staffId,
        name: w.name,
        staffId: w.staffId,
        department: w.department,
        prize: w.prize.name,
        prizeId: w.prizeId,
        matches: w.matchesAttended,
      }))}
      variant={{ kind: "competition", supporters: supporters.map(({ staffId, name, matches, wonMatch }) => ({ staffId, name, matches, wonMatch })) }}
    />
  );
}
