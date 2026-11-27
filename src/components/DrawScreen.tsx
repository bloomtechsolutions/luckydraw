"use client";

import Link from "next/link";
import { useMemo, useRef, useState } from "react";
import Wheel, { type Segment, type WheelHandle } from "@/components/Wheel";
import Logo from "@/components/Logo";
import { DEFAULT_TOP_N, eligible, qualifying, topCutoff, type GrandDrawOptions } from "@/lib/grandPool";

type Prize = { id: string; name: string; quantity: number; drawn: number };
type WinnerInfo = { id: string; registrationId: string; name: string; staffId: string; department: string; prize: string; prizeId: string; matches?: number };
export type SupporterLite = { staffId: string; name: string; matches: number; wonMatch: boolean; drawn: boolean };

/** Match draw: pool sizes are pre-computed. Competition draw: the full supporter list, filtered by the draw settings. */
type Variant =
  | { kind: "match"; poolExcluding: number; poolIncluding: number }
  | { kind: "competition"; supporters: SupporterLite[] };

const SEGMENTS = 60;

function sample<T>(arr: T[], n: number) {
  const a = arr.slice();
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a.slice(0, n);
}

export default function DrawScreen({
  endpoint,
  backHref,
  prizesHref,
  heading = "Lucky Draw",
  title,
  subtitle,
  initialPrizes,
  initialSegments,
  initialWinners,
  variant,
}: {
  endpoint: string;
  backHref: string;
  prizesHref: string;
  heading?: string;
  title: string;
  subtitle: string;
  initialPrizes: Prize[];
  initialSegments: Segment[];
  initialWinners: WinnerInfo[];
  variant: Variant;
}) {
  const wheel = useRef<WheelHandle>(null);
  const [prizes, setPrizes] = useState(initialPrizes);
  const [prizeId, setPrizeId] = useState(initialPrizes.find((p) => p.drawn < p.quantity)?.id ?? "");
  const [segments, setSegments] = useState(initialSegments);
  const [winners, setWinners] = useState(initialWinners);
  const isComp = variant.kind === "competition";
  // Match draw: exclude winners of other matches (default on). Competition draw: exclude match-draw winners (default off).
  const [exclude, setExclude] = useState(!isComp);
  const [pool, setPool] = useState(variant.kind === "match" ? { excl: variant.poolExcluding, incl: variant.poolIncluding } : { excl: 0, incl: 0 });
  const [supporters, setSupporters] = useState(variant.kind === "competition" ? variant.supporters : []);
  const [opts, setOpts] = useState<Omit<GrandDrawOptions, "excludeMatchWinners">>({ pool: "top", topN: DEFAULT_TOP_N, minMatches: 1, mode: "equal" });
  const [topInput, setTopInput] = useState(String(DEFAULT_TOP_N));
  const maxMatches = useMemo(() => Math.max(1, ...supporters.map((s) => s.matches)), [supporters]);
  const fullOpts: GrandDrawOptions = { ...opts, excludeMatchWinners: exclude };
  const compPool = useMemo(() => eligible(supporters, fullOpts), [supporters, opts, exclude]); // eslint-disable-line react-hooks/exhaustive-deps
  const qualified = useMemo(() => qualifying(supporters, opts), [supporters, opts]);
  const cutoff = useMemo(() => topCutoff(supporters, opts.topN), [supporters, opts.topN]);

  /** Change draw settings and re-fill the (decorative) wheel to match the new pool. */
  function update(patch: Partial<typeof opts>, excludeNext = exclude) {
    const next = { ...opts, ...patch };
    setOpts(next);
    setExclude(excludeNext);
    const list = eligible(supporters, { ...next, excludeMatchWinners: excludeNext });
    setSegments(sample(list, SEGMENTS).map((s) => ({ id: s.staffId, name: s.name })));
  }
  const [spinning, setSpinning] = useState(false);
  const [result, setResult] = useState<WinnerInfo | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [sound, setSound] = useState(true);

  const poolSize = isComp ? compPool.length : exclude ? pool.excl : pool.incl;
  const prize = prizes.find((p) => p.id === prizeId);
  const allDone = prizes.length > 0 && prizes.every((p) => p.drawn >= p.quantity);

  async function spin(redrawWinnerId?: string) {
    if (spinning || !prizeId) return;
    setError(null);
    setSpinning(true);
    try {
      const body = isComp
        ? { prizeId, ...fullOpts, redrawWinnerId }
        : { prizeId, excludeOtherWinners: exclude, redrawWinnerId };
      const res = await fetch(endpoint, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const data = await res.json();
      if (!res.ok) {
        setError(data.error ?? "Draw failed");
        return;
      }
      setSegments(data.segments);
      await new Promise((r) => requestAnimationFrame(r));
      await wheel.current?.spinTo(data.winnerIndex);
      // Let the room see where the pointer landed before the reveal.
      await new Promise((r) => setTimeout(r, 1500));

      const w: WinnerInfo = data.winner;
      setWinners((ws) => [...ws, w]);
      setPrizes((ps) => ps.map((p) => (p.id === w.prizeId ? { ...p, drawn: p.drawn + 1 } : p)));
      setPool((p) => ({ excl: p.excl - 1, incl: p.incl - 1 }));
      setSupporters((list) => list.map((s) => (s.staffId === w.staffId ? { ...s, drawn: true } : s)));
      setResult(w);
      const confetti = (await import("canvas-confetti")).default;
      const burst = (x: number) => confetti({ particleCount: 140, spread: 80, startVelocity: 55, origin: { x, y: 0.7 }, zIndex: 60 });
      burst(0.2);
      burst(0.8);
      setTimeout(() => confetti({ particleCount: 200, spread: 120, origin: { y: 0.4 }, zIndex: 60 }), 350);
    } catch {
      setError("Network error. Please try again.");
    } finally {
      setSpinning(false);
    }
  }

  function closeResult() {
    if (!result) return;
    setSegments((s) => s.filter((x) => x.id !== result.registrationId));
    setResult(null);
    const current = prizes.find((p) => p.id === prizeId);
    if (current && current.drawn >= current.quantity) {
      const next = prizes.find((p) => p.drawn < p.quantity);
      if (next) setPrizeId(next.id);
    }
  }

  function redraw() {
    if (!result) return;
    const w = result;
    setSegments((s) => s.filter((x) => x.id !== w.registrationId));
    setWinners((ws) => ws.filter((x) => x.id !== w.id));
    setPrizes((ps) => ps.map((p) => (p.id === w.prizeId ? { ...p, drawn: p.drawn - 1 } : p)));
    setPrizeId(w.prizeId);
    setResult(null);
    spin(w.id);
  }

  function fullscreen() {
    if (document.fullscreenElement) document.exitFullscreen();
    else document.documentElement.requestFullscreen?.();
  }

  return (
    <div className="bg-stadium relative min-h-dvh overflow-hidden">
      <div className="orb -top-32 -left-32 h-[28rem] w-[28rem] bg-brand-500/35" />
      <div className="orb -right-40 -bottom-40 h-[30rem] w-[30rem] bg-pink-500/20 [animation-delay:-6s]" />
      <div className="relative flex items-center gap-3 px-4 py-3 text-sm text-white/70">
        <Link href={backHref} className="hover:text-white">← Back</Link>
        <span className="ml-auto flex items-center gap-2 font-bold tracking-widest text-white/80 uppercase"><Logo variant="mark" className="h-7 w-auto text-white" /> United BML</span>
        <span className="ml-auto" />
        <button onClick={() => setSound((s) => !s)} className="rounded-lg px-2 py-1 hover:bg-white/10">{sound ? "🔊" : "🔇"}</button>
        <button onClick={fullscreen} className="rounded-lg px-2 py-1 hover:bg-white/10">⛶ Fullscreen</button>
      </div>

      <div className="relative mx-auto grid max-w-7xl items-center gap-8 px-4 pb-10 lg:grid-cols-[1fr_380px]">
        <div className="mx-auto w-full max-w-[min(82vh,100%)]">
          <Wheel ref={wheel} segments={segments} sound={sound} />
        </div>

        <aside className="space-y-5">
          <div>
            <div className="text-sm font-semibold tracking-widest text-gold-300 uppercase">{subtitle}</div>
            <h1 className="text-3xl font-black">{title}</h1>
            <div className="text-gold-gradient text-xl font-black tracking-wide uppercase">{heading}</div>
            <p className="mt-1 text-brand-100">
              <strong className="text-white">{poolSize}</strong> eligible {isComp ? "supporter" : "participant"}{poolSize === 1 ? "" : "s"}
              {poolSize > segments.length && segments.length > 0 && (
                <span className="block text-xs opacity-80">
                  Wheel shows {segments.length} random names. {isComp && opts.mode === "weighted" ? "Chances depend on matches supported." : "Everyone has an equal chance."}
                </span>
              )}
            </p>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-brand-100 uppercase">Drawing for</div>
            {prizes.length === 0 && (
              <p className="rounded-xl bg-white/10 p-3 text-sm">No prizes set up. <Link className="underline" href={prizesHref}>Add prizes</Link> first.</p>
            )}
            {prizes.map((p) => {
              const done = p.drawn >= p.quantity;
              return (
                <button
                  key={p.id}
                  disabled={done || spinning}
                  onClick={() => setPrizeId(p.id)}
                  className={`flex w-full items-center gap-3 rounded-xl px-4 py-3 text-left transition ${
                    p.id === prizeId ? "bg-accent-400 text-brand-900" : "bg-white/10 hover:bg-white/15"
                  } ${done ? "opacity-40" : ""}`}
                >
                  <span className="text-2xl">🎁</span>
                  <span className="flex-1 font-bold">{p.name}</span>
                  <span className="text-sm font-semibold tabular-nums">{p.drawn}/{p.quantity}</span>
                </button>
              );
            })}
          </div>

          {isComp ? (
            <div className="space-y-3 rounded-2xl bg-white/5 p-4 text-sm ring-1 ring-white/10">
              <div className="text-xs font-semibold text-brand-100 uppercase">Who is in the draw</div>
              <Toggle
                value={opts.pool}
                disabled={spinning}
                options={[
                  ["top", "Most loyal supporters"],
                  ["all", "All supporters"],
                ]}
                onChange={(v) => update({ pool: v })}
              />
              {opts.pool === "top" ? (
                <div className="space-y-2">
                  <label className="flex items-center justify-between gap-3 text-brand-100">
                    <span>Top</span>
                    <input
                      type="number"
                      min={1}
                      value={topInput}
                      disabled={spinning}
                      onChange={(e) => {
                        setTopInput(e.target.value);
                        const n = Math.floor(Number(e.target.value));
                        if (n >= 1) update({ topN: n });
                      }}
                      className="w-20 rounded-lg bg-white/10 px-2 py-1 text-right font-bold text-white ring-1 ring-white/20"
                    />
                    <span className="flex-1">staff by matches supported</span>
                  </label>
                  <p className="text-xs text-white/60">
                    {qualified.length} qualify: everyone who supported <strong className="text-white">{cutoff}+ matches</strong>
                    {qualified.length > opts.topN ? ` (${qualified.length - opts.topN} extra tied with the last place)` : ""}.
                  </p>
                  <details className="text-xs text-white/70">
                    <summary className="cursor-pointer hover:text-white">Show qualifying list</summary>
                    <ol className="mt-2 max-h-48 space-y-0.5 overflow-y-auto pr-1">
                      {qualified.map((q, i) => (
                        <li key={q.staffId} className={`flex gap-2 ${q.drawn ? "line-through opacity-50" : ""}`}>
                          <span className="w-6 text-right tabular-nums opacity-60">{i + 1}.</span>
                          <span className="flex-1 truncate">{q.name}</span>
                          <span className="tabular-nums">{q.matches}</span>
                        </li>
                      ))}
                    </ol>
                  </details>
                </div>
              ) : (
                <label className="flex items-center justify-between gap-3 text-brand-100">
                  <span>Supported at least</span>
                  <select
                    value={opts.minMatches}
                    disabled={spinning}
                    onChange={(e) => update({ minMatches: Number(e.target.value) })}
                    className="rounded-lg bg-white/10 px-2 py-1 font-bold text-white ring-1 ring-white/20 [&>option]:text-night-900"
                  >
                    {Array.from({ length: maxMatches }, (_, i) => i + 1).map((n) => (
                      <option key={n} value={n}>{n} match{n === 1 ? "" : "es"}</option>
                    ))}
                  </select>
                </label>
              )}
              <div className="pt-1 text-xs font-semibold text-brand-100 uppercase">Chances</div>
              <Toggle
                value={opts.mode}
                disabled={spinning}
                options={[
                  ["equal", "Equal chance"],
                  ["weighted", "More matches = more chances"],
                ]}
                onChange={(v) => update({ mode: v })}
              />
              <label className="flex items-center gap-2 text-brand-100">
                <input
                  type="checkbox"
                  checked={exclude}
                  disabled={spinning}
                  onChange={(e) => update({}, e.target.checked)}
                  className="h-4 w-4 accent-amber-400"
                />
                Exclude staff who already won a match draw
              </label>
            </div>
          ) : (
            <label className="flex items-center gap-2 text-sm text-brand-100">
              <input type="checkbox" checked={exclude} onChange={(e) => setExclude(e.target.checked)} disabled={spinning} className="h-4 w-4 accent-amber-400" />
              Exclude staff who already won in other matches of this competition
            </label>
          )}

          <button
            onClick={() => spin()}
            disabled={spinning || !prize || prize.drawn >= prize.quantity || poolSize === 0}
            className="w-full rounded-2xl bg-accent-400 py-5 text-2xl font-black text-brand-900 shadow-lg shadow-amber-500/30 transition hover:scale-[1.02] hover:bg-accent-500 disabled:scale-100 disabled:opacity-40"
          >
            {spinning ? "Spinning…" : allDone ? "All prizes drawn 🎉" : "SPIN! 🎡"}
          </button>
          {error && <p className="rounded-xl bg-red-500/20 p-3 text-sm text-red-100">{error}</p>}

          <div>
            <div className="text-xs font-semibold text-brand-100 uppercase">Winners</div>
            <ol className="mt-2 space-y-1.5">
              {winners.map((w) => (
                <li key={w.id} className="flex items-center gap-2 rounded-lg bg-white/5 px-3 py-2 text-sm">
                  <span>🏆</span>
                  <span className="flex-1 truncate font-semibold">{w.name} <span className="font-mono text-xs opacity-70">{w.staffId}</span></span>
                  <span className="truncate text-xs text-accent-400">{w.prize}</span>
                </li>
              ))}
              {winners.length === 0 && <li className="text-sm opacity-60">No winners yet.</li>}
            </ol>
          </div>
        </aside>
      </div>

      {result && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-4 backdrop-blur-sm">
          <div className="animate-pop w-full max-w-xl overflow-hidden rounded-3xl bg-white text-center text-slate-900 shadow-2xl">
            <div className="flex items-center justify-center gap-3 bg-gradient-to-r from-brand-600 to-brand-900 px-6 py-4 text-white">
              <Logo variant="mark" className="h-10 w-auto text-white" />
              <div className="text-gold-gradient text-xl font-black tracking-widest uppercase">Congratulations!</div>
            </div>
            <div className="p-8 pt-6">
            <div className="mt-4 text-5xl leading-tight font-black break-words sm:text-6xl">{result.name}</div>
            <div className="mt-3 font-mono text-2xl font-bold text-slate-600">{result.staffId}</div>
            <div className="text-lg text-slate-500">{result.department}</div>
            {result.matches !== undefined && (
              <div className="mt-2 text-sm font-semibold text-brand-700">🏟️ Supported {result.matches} match{result.matches === 1 ? "" : "es"}</div>
            )}
            <div className="mt-5 inline-block rounded-full bg-accent-400 px-5 py-2 text-xl font-bold text-brand-900">🎁 {result.prize}</div>
            <div className="mt-8 grid gap-3 sm:grid-cols-2">
              <button onClick={redraw} className="btn-secondary py-3 text-base">Absent: re-draw</button>
              <button onClick={closeResult} autoFocus className="btn-primary py-3 text-base">Confirm winner ✓</button>
            </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

function Toggle<T extends string>({ value, options, onChange, disabled }: { value: T; options: [T, string][]; onChange: (v: T) => void; disabled?: boolean }) {
  return (
    <div className="grid grid-cols-2 gap-1 rounded-xl bg-white/10 p-1">
      {options.map(([k, label]) => (
        <button
          key={k}
          disabled={disabled}
          onClick={() => onChange(k)}
          className={`rounded-lg px-2 py-2 text-xs font-bold transition ${value === k ? "bg-gold-400 text-night-900" : "text-white/80 hover:bg-white/10"}`}
        >
          {label}
        </button>
      ))}
    </div>
  );
}
