import Link from "next/link";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/db";
import { fmtDateTime } from "@/lib/format";
import { matchLabel, registrationState } from "@/lib/match";
import { departmentBreakdown, topSupporters, uniqueSupporters } from "@/lib/stats";
import StatCard from "@/components/StatCard";
import StatusBadge from "@/components/StatusBadge";
import ConfirmButton from "@/components/ConfirmButton";
import { ColumnBars, HorizontalBars } from "@/components/Charts";
import { addGrandPrize, deleteCompetition, deleteGrandPrize, deleteGrandWinner, updateCompetition } from "../../../actions";
import TopList from "@/components/TopList";
import { competitionSupporters } from "@/lib/grandDraw";
import { DEFAULT_TOP_N, qualifying } from "@/lib/grandPool";

export const dynamic = "force-dynamic";

export default async function CompetitionPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const c = await prisma.competition.findUnique({
    where: { id },
    include: {
      matches: { orderBy: { startsAt: "asc" }, include: { _count: { select: { registrations: true } } } },
      grandPrizes: { orderBy: { sortOrder: "asc" }, include: { winners: { where: { status: "VALID" } } } },
      grandWinners: { orderBy: { drawnAt: "asc" }, include: { prize: true } },
    },
  });
  if (!c) notFound();

  const [depts, top, unique, winners] = await Promise.all([
    departmentBreakdown({ match: { competitionId: id } }),
    topSupporters(id, 10),
    uniqueSupporters(id),
    prisma.winner.count({ where: { status: "VALID", match: { competitionId: id } } }),
  ]);
  const total = c.matches.reduce((n, m) => n + m._count.registrations, 0);
  const loyal = qualifying(await competitionSupporters(id), { pool: "top", topN: DEFAULT_TOP_N, minMatches: 1 });
  const loyalCutoff = loyal.length ? loyal[loyal.length - 1].matches : 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <Link href="/admin" className="text-sm text-slate-500 hover:text-slate-800">← Dashboard</Link>
          <h1 className="mt-1 text-2xl font-extrabold">{c.name}</h1>
          {c.description && <p className="text-slate-600">{c.description}</p>}
        </div>
        <div className="flex flex-wrap gap-2">
          <a href={`/api/admin/export?competition=${c.id}&format=xlsx`} className="btn-secondary">⬇ Export all (Excel)</a>
          <a href={`/admin/competitions/${c.id}/draw`} target="_blank" className="btn bg-gold-400 text-night-900 hover:bg-gold-500">🏆 Competition draw</a>
          <Link href={`/admin/competitions/${c.id}/new-match`} className="btn-primary">+ New match</Link>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4">
        <StatCard label="Matches" value={c.matches.length} />
        <StatCard label="Registrations" value={total} />
        <StatCard label="Unique supporters" value={unique} />
        <StatCard label="Winners" value={winners} />
      </div>

      <section className="card overflow-hidden">
        <h2 className="border-b border-slate-100 px-5 py-3 font-bold">Matches</h2>
        {c.matches.length === 0 ? (
          <p className="px-5 py-4 text-sm text-slate-500">No matches yet.</p>
        ) : (
          <ul className="divide-y divide-slate-100">
            {c.matches.map((m) => (
              <li key={m.id}>
                <Link href={`/admin/matches/${m.id}`} className="flex items-center gap-3 px-5 py-3 hover:bg-slate-50">
                  <div className="min-w-0 flex-1">
                    <div className="truncate font-medium">{matchLabel(m)}</div>
                    <div className="text-xs text-slate-500">{fmtDateTime(m.startsAt)}{m.venue ? ` · ${m.venue}` : ""}</div>
                  </div>
                  <StatusBadge state={registrationState(m)} />
                  <div className="w-14 text-right text-lg font-bold tabular-nums">{m._count.registrations}</div>
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section id="competition-draw" className="card scroll-mt-20 overflow-hidden">
        <div className="flex flex-wrap items-center gap-3 border-b border-slate-100 bg-gradient-to-r from-brand-600 to-brand-900 px-5 py-4 text-white">
          <span className="text-2xl">🏆</span>
          <div className="min-w-0 flex-1">
            <h2 className="font-bold">Competition lucky draw</h2>
            <p className="text-sm text-white/75">
              By default the draw is among the top {DEFAULT_TOP_N} staff who supported the most of the {c.matches.length} matches. On the draw screen you can change the number, switch to all {unique} supporters, or give more chances to those who came more often.
            </p>
          </div>
          <a href={`/admin/competitions/${c.id}/draw`} target="_blank" className="btn bg-gold-400 text-night-900 hover:bg-gold-500">Open draw screen</a>
        </div>
        <div className="grid gap-6 p-5 lg:grid-cols-2">
          <div>
            <h3 className="font-semibold">Prizes</h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {c.grandPrizes.map((p) => (
                <li key={p.id} className="flex items-center gap-3 py-2.5">
                  <span className="text-xl">🎁</span>
                  <div className="flex-1">
                    <div className="font-medium">{p.name}</div>
                    <div className="text-xs text-slate-500">{p.winners.length} / {p.quantity} drawn</div>
                  </div>
                  <ConfirmButton action={deleteGrandPrize.bind(null, p.id)} confirm={`Delete prize "${p.name}"? Its winners will also be removed.`}>Delete</ConfirmButton>
                </li>
              ))}
              {c.grandPrizes.length === 0 && <li className="py-3 text-sm text-slate-500">No prizes yet. Add at least one before the draw.</li>}
            </ul>
            <form action={addGrandPrize.bind(null, c.id)} className="mt-3 flex gap-2">
              <input name="name" required placeholder="Prize name, e.g. Grand prize: iPhone" className="input" />
              <input name="quantity" type="number" min={1} max={500} defaultValue={1} className="input w-20" aria-label="Quantity" />
              <button className="btn-primary">Add</button>
            </form>
          </div>
          <div>
            <h3 className="font-semibold">Winners</h3>
            <ul className="mt-2 divide-y divide-slate-100">
              {c.grandWinners.map((w) => (
                <li key={w.id} className={`flex items-center gap-3 py-2.5 ${w.status === "REDRAWN" ? "opacity-50" : ""}`}>
                  <span className="text-xl">{w.status === "VALID" ? "🏆" : "↺"}</span>
                  <div className="min-w-0 flex-1">
                    <div className={`font-medium ${w.status === "REDRAWN" ? "line-through" : ""}`}>
                      {w.name} <span className="font-mono text-xs text-slate-500">{w.staffId}</span>
                    </div>
                    <div className="text-xs text-slate-500">
                      {w.prize.name} · {w.department} · supported {w.matchesAttended} match{w.matchesAttended === 1 ? "" : "es"} · {fmtDateTime(w.drawnAt)}
                      {w.status === "REDRAWN" ? " · absent, re-drawn" : ""}
                    </div>
                  </div>
                  <ConfirmButton action={deleteGrandWinner.bind(null, w.id)} confirm="Remove this draw result?">Remove</ConfirmButton>
                </li>
              ))}
              {c.grandWinners.length === 0 && <li className="py-3 text-sm text-slate-500">No winners drawn yet.</li>}
            </ul>
          </div>
          <div className="lg:col-span-2">
            <details className="rounded-xl bg-slate-50 p-4 ring-1 ring-slate-200">
              <summary className="cursor-pointer font-semibold">
                Qualifying now: top {DEFAULT_TOP_N} most loyal supporters{" "}
                <span className="font-normal text-slate-500">
                  ({loyal.length} people with {loyalCutoff}+ matches{loyal.length > DEFAULT_TOP_N ? `, incl. ${loyal.length - DEFAULT_TOP_N} tied with last place` : ""})
                </span>
              </summary>
              <ol className="mt-3 grid gap-x-6 gap-y-1 text-sm sm:grid-cols-2 lg:grid-cols-3">
                {loyal.map((s, i) => (
                  <li key={s.staffId} className={`flex gap-2 ${s.drawn ? "text-slate-400 line-through" : ""}`}>
                    <span className="w-6 text-right text-slate-400 tabular-nums">{i + 1}.</span>
                    <span className="min-w-0 flex-1 truncate">{s.name} <span className="font-mono text-xs text-slate-500">{s.staffId}</span></span>
                    <span className="font-semibold tabular-nums">{s.matches}</span>
                  </li>
                ))}
              </ol>
            </details>
          </div>
        </div>
      </section>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card p-5">
          <h2 className="mb-3 font-bold">Supporters per match</h2>
          <ColumnBars data={c.matches.map((m, i) => ({ label: m.teamA && m.teamB ? `${m.teamA} v ${m.teamB}` : `M${i + 1}`, value: m._count.registrations }))} />
        </section>
        <section className="card p-5">
          <h2 className="mb-3 font-bold">By department</h2>
          <HorizontalBars data={depts} />
        </section>
      </div>

      <section className="card p-5">
        <h2 className="font-bold">🏅 Most loyal supporters</h2>
        <TopList rows={top} />
      </section>

      <details className="card p-5">
        <summary className="cursor-pointer font-bold">Competition settings</summary>
        <form action={updateCompetition.bind(null, c.id)} className="mt-4 space-y-3">
          <input name="name" required defaultValue={c.name} className="input" />
          <textarea name="description" rows={2} defaultValue={c.description ?? ""} className="input" />
          <button className="btn-primary">Save</button>
        </form>
        <div className="mt-6 border-t border-slate-100 pt-4">
          <ConfirmButton action={deleteCompetition.bind(null, c.id)} confirm={`Delete "${c.name}" and ALL its matches, registrations and winners? This cannot be undone.`}>
            Delete competition
          </ConfirmButton>
        </div>
      </details>
    </div>
  );
}
