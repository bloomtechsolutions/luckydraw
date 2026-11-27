import { NextResponse } from "next/server";
import { prisma } from "@/lib/db";
import { guard } from "@/lib/api";
import { shuffle } from "@/lib/draw";
import { competitionSupporters, eligibleSupporters, pickSupporter, type GrandDrawOptions } from "@/lib/grandDraw";

export const dynamic = "force-dynamic";

const MAX_SEGMENTS = 60;

export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await guard();
  if (denied) return denied;
  const { id } = await params;
  const body = (await req.json().catch(() => ({}))) as Partial<GrandDrawOptions> & { prizeId?: string; redrawWinnerId?: string };
  const opts: GrandDrawOptions = {
    mode: body.mode === "weighted" ? "weighted" : "equal",
    minMatches: Math.max(1, Math.min(100, Number(body.minMatches) || 1)),
    excludeMatchWinners: body.excludeMatchWinners ?? false,
  };

  const prize = body.prizeId ? await prisma.grandPrize.findFirst({ where: { id: body.prizeId, competitionId: id } }) : null;
  if (!prize) return NextResponse.json({ error: "Choose a prize first." }, { status: 400 });

  if (body.redrawWinnerId) {
    await prisma.grandWinner.updateMany({ where: { id: body.redrawWinnerId, competitionId: id, status: "VALID" }, data: { status: "REDRAWN" } });
  }

  const drawn = await prisma.grandWinner.count({ where: { prizeId: prize.id, status: "VALID" } });
  if (drawn >= prize.quantity) {
    return NextResponse.json({ error: `All ${prize.quantity} "${prize.name}" prize(s) have been drawn.` }, { status: 400 });
  }

  const pool = eligibleSupporters(await competitionSupporters(id), opts);
  if (pool.length === 0) return NextResponse.json({ error: "No eligible supporters left with these settings." }, { status: 400 });

  const picked = pickSupporter(pool, opts.mode);
  const winner = await prisma.grandWinner.create({
    data: { competitionId: id, prizeId: prize.id, staffId: picked.staffId, name: picked.name, department: picked.department, matchesAttended: picked.matches },
  });

  const others = shuffle(pool.filter((p) => p.staffId !== picked.staffId)).slice(0, MAX_SEGMENTS - 1);
  const segments = shuffle([picked, ...others]).map((p) => ({ id: p.staffId, name: p.name }));

  return NextResponse.json({
    winner: {
      id: winner.id,
      registrationId: picked.staffId,
      name: picked.name,
      staffId: picked.staffId,
      department: picked.department,
      matches: picked.matches,
      prize: prize.name,
      prizeId: prize.id,
    },
    segments,
    winnerIndex: segments.findIndex((s) => s.id === picked.staffId),
    poolSize: pool.length,
  });
}
