import { useMemo, useRef, useState, type PointerEvent } from 'react';
import { ChevronDown, GraduationCap } from 'lucide-react';
import {
  DEFAULT_FEE_CASH,
  DEFAULT_FEE_XFER,
  DEFAULT_SWEEP_PCT,
  DEFAULT_TARGET_QRK,
  DEFAULT_TASKS,
  PLK_PER_NCL,
  PLK_PER_QRK,
  formatNzd,
  supplyBase,
} from '../lib/economy';
import { Emblem } from './AuthGate';
import { CurrencyValue } from './CurrencyValue';

const CHART_MAX_QRK = 10000;
const SVG_W = 680;
const SVG_H = 260;
const PAD_L = 58;
const PAD_R = 20;
const PAD_T = 20;
const PAD_B = 38;
const PLOT_W = SVG_W - PAD_L - PAD_R;
const PLOT_H = SVG_H - PAD_T - PAD_B;

const TABLE_SAMPLES_QRK = [0, 2500, 3500, 5000, 7500, 10000];

const DENOMINATIONS = [
  {
    code: 'PLK',
    name: 'Planck',
    ratio: 'Base unit',
    detail: 'Smallest indivisible integer unit used in ledger accounting so rounding errors cannot creep in.',
  },
  {
    code: 'QRK',
    name: 'Quark',
    ratio: '100 PLK',
    detail: 'Everyday task denomination. Daily habits and routine rewards are priced in QRK.',
  },
  {
    code: 'NCL',
    name: 'Nucleon',
    ratio: '100 QRK',
    detail: 'Reference headline rate unit (10,000 PLK) used to compare exchange rate across cycles.',
  },
  {
    code: 'ATM',
    name: 'Atom',
    ratio: '100 NCL',
    detail: '10,000 QRK. Useful shorthand for long-term household savings targets.',
  },
  {
    code: 'MOL',
    name: 'Molecule',
    ratio: '100 ATM',
    detail: '1,000,000 QRK. Full-scale benchmark unit of The Molecular Standard.',
  },
] as const;

export function GuideView({ onStartTutorial }: { onStartTutorial?: () => void }) {
  const [poolNzd, setPoolNzd] = useState(600);
  const [targetQrk, setTargetQrk] = useState(DEFAULT_TARGET_QRK);
  const [walletsQrk, setWalletsQrk] = useState(2000);
  const [hoverQrk, setHoverQrk] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);

  const sim = useMemo(() => {
    const poolCents = poolNzd * 100;
    const targetPlk = targetQrk * PLK_PER_QRK;
    const supplyPlk = walletsQrk * PLK_PER_QRK;
    const basePlk = supplyBase(supplyPlk, targetPlk, 0);
    const ratePerPlk = basePlk > 0 ? poolCents / basePlk : 0;
    const nclCents = Math.floor(ratePerPlk * PLK_PER_NCL);
    const walletsClaimCents = Math.floor(supplyPlk * ratePerPlk);
    const claimPct = poolCents > 0 ? (walletsClaimCents / poolCents) * 100 : 0;

    // Max Y value for chart scaling (at 0 wallets, base = targetPlk)
    const peakNclCents =
      targetPlk > 0 ? Math.floor((poolCents / targetPlk) * PLK_PER_NCL) : 100;
    const yMaxCents = Math.max(100, Math.ceil((peakNclCents * 1.15) / 100) * 100);

    const points: Array<{ qrk: number; nclCents: number; x: number; y: number }> = [];
    const steps = 100;
    for (let i = 0; i <= steps; i++) {
      const qrk = (CHART_MAX_QRK * i) / steps;
      const bPlk = supplyBase(qrk * PLK_PER_QRK, targetPlk, 0);
      const rPlk = bPlk > 0 ? poolCents / bPlk : 0;
      const valCents = Math.floor(rPlk * PLK_PER_NCL);
      const x = PAD_L + (qrk / CHART_MAX_QRK) * PLOT_W;
      const y = PAD_T + PLOT_H - (valCents / yMaxCents) * PLOT_H;
      points.push({ qrk, nclCents: valCents, x, y });
    }

    const linePath = points
      .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(1)},${p.y.toFixed(1)}`)
      .join(' ');
    const areaPath = `${linePath} L${(PAD_L + PLOT_W).toFixed(1)},${(PAD_T + PLOT_H).toFixed(
      1
    )} L${PAD_L.toFixed(1)},${(PAD_T + PLOT_H).toFixed(1)} Z`;

    const currentX = PAD_L + (walletsQrk / CHART_MAX_QRK) * PLOT_W;
    const currentY = PAD_T + PLOT_H - (nclCents / yMaxCents) * PLOT_H;
    const targetX = PAD_L + (Math.min(targetQrk, CHART_MAX_QRK) / CHART_MAX_QRK) * PLOT_W;

    return {
      poolCents,
      targetPlk,
      basePlk,
      nclCents,
      walletsClaimCents,
      claimPct,
      yMaxCents,
      linePath,
      areaPath,
      currentX,
      currentY,
      targetX,
    };
  }, [poolNzd, targetQrk, walletsQrk]);

  const hoverPoint = useMemo(() => {
    if (hoverQrk === null) return null;
    const clamped = Math.max(0, Math.min(CHART_MAX_QRK, Math.round(hoverQrk / 100) * 100));
    const bPlk = supplyBase(clamped * PLK_PER_QRK, sim.targetPlk, 0);
    const rPlk = bPlk > 0 ? sim.poolCents / bPlk : 0;
    const nclCents = Math.floor(rPlk * PLK_PER_NCL);
    const claimCents = Math.floor(clamped * PLK_PER_QRK * rPlk);
    const x = PAD_L + (clamped / CHART_MAX_QRK) * PLOT_W;
    const y = PAD_T + PLOT_H - (nclCents / sim.yMaxCents) * PLOT_H;
    return { qrk: clamped, nclCents, claimCents, x, y };
  }, [hoverQrk, sim.poolCents, sim.targetPlk, sim.yMaxCents]);

  function handleChartPointerMove(e: PointerEvent<SVGSVGElement>) {
    if (!svgRef.current) return;
    const rect = svgRef.current.getBoundingClientRect();
    if (rect.width <= 0) return;
    const svgX = ((e.clientX - rect.left) / rect.width) * SVG_W;
    if (svgX < PAD_L || svgX > PAD_L + PLOT_W) {
      setHoverQrk(null);
      return;
    }
    const qrk = ((svgX - PAD_L) / PLOT_W) * CHART_MAX_QRK;
    setHoverQrk(qrk);
  }

  // Example task pricing at $600 pool & 3,500 QRK target
  const exBasePlk = DEFAULT_TARGET_QRK * PLK_PER_QRK;
  const exRatePerPlk = (600 * 100) / exBasePlk;

  return (
    <div className="space-y-12 pb-8">
      {/* Header */}
      <section className="flex flex-col sm:flex-row sm:items-center gap-6 pb-8 border-b border-line">
        <Emblem size={76} className="shrink-0" />
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-[0.2em] uppercase text-gold">
            Handbook &amp; Economics
          </p>
          <h1 className="font-serif text-4xl sm:text-5xl font-medium text-gold-bright leading-tight">
            How The Molecular Standard works
          </h1>
          <p className="text-sm text-stone max-w-2xl leading-relaxed">
            A fully backed household reward currency. Real dollars stay in your own bank accounts
            after bills and savings come out first; tokens simply divide the leftover reward pool
            fairly according to verified habits.
          </p>
          {onStartTutorial && (
            <div className="pt-2">
              <button
                type="button"
                onClick={onStartTutorial}
                className="inline-flex items-center gap-2 px-4 py-2 bg-gold text-obsidian text-xs font-semibold rounded-lg hover:bg-gold-bright transition-colors cursor-pointer whitespace-nowrap"
              >
                <GraduationCap className="w-4 h-4" />
                <span>Launch guided tutorial</span>
              </button>
            </div>
          )}
        </div>
      </section>

      {/* Money Flow Diagram */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Where the money goes</h2>
          <p className="text-sm text-stone mt-1">
            Mandatory household expenses are always deducted before a single dollar enters the pool.
          </p>
        </div>

        <div className="border border-line bg-panel rounded-xl p-6 space-y-5">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-3 items-stretch">
            <div className="border border-line bg-obsidian rounded-lg p-4">
              <p className="text-xs text-stone-dim uppercase tracking-wider mb-1">1 · Income</p>
              <p className="text-sm font-medium text-ivory">Members pay in</p>
              <p className="text-xs text-stone mt-1">Combined household wages or contributions on pay day.</p>
            </div>
            <div className="border border-line bg-obsidian rounded-lg p-4">
              <p className="text-xs text-stone-dim uppercase tracking-wider mb-1">2 · Mandatory</p>
              <p className="text-sm font-medium text-ivory">CAPEX &amp; OPEX</p>
              <p className="text-xs text-stone mt-1">Rent, utilities, groceries, debt payments, and planned capital outlays.</p>
            </div>
            <div className="border border-gold/40 bg-gold/8 rounded-lg p-4">
              <p className="text-xs text-gold uppercase tracking-wider mb-1">3 · Leftover</p>
              <p className="text-sm font-medium text-gold-bright">Reward pool (NZD)</p>
              <p className="text-xs text-stone mt-1">100% real cash backing every token held in household wallets.</p>
            </div>
            <div className="border border-line bg-obsidian rounded-lg p-4 space-y-1.5">
              <p className="text-xs text-stone-dim uppercase tracking-wider mb-1">4 · Outflows</p>
              <p className="text-xs text-ivory">· Cash out to NZD bank account</p>
              <p className="text-xs text-ivory">· Keep tokens for next cycle</p>
              <p className="text-xs text-sage">· Sweep unclaimed to savings vault</p>
            </div>
          </div>
          <p className="text-xs text-stone-dim pt-2 border-t border-line">
            Fees never disappear: cash-out fees ({DEFAULT_FEE_CASH}%) and transfer-burn backing (
            {DEFAULT_FEE_XFER}%) stay inside the reward pool, strengthening the exchange rate for
            everyone who holds.
          </p>
        </div>
      </section>

      {/* Exchange Rate Formula & 3 Principles */}
      <section className="space-y-5">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">The exchange rate</h2>
          <p className="text-sm text-stone mt-1">
            The value of every token floats smoothly with real cash on hand and tokens in circulation.
          </p>
        </div>

        <div className="border border-line bg-panel rounded-xl p-6 space-y-3">
          <p className="font-mono text-base sm:text-lg text-gold-bright tabular-nums">
            Rate (NZD per token) = Pool ÷ Supply base
          </p>
          <p className="font-mono text-xs sm:text-sm text-stone tabular-nums leading-relaxed">
            Supply base = max(tokens in wallets, cycle target − tokens already cashed, 25% of target)
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <div className="border border-line bg-panel rounded-xl p-5 space-y-2">
            <h3 className="font-serif text-xl text-gold-bright">Fully backed</h3>
            <p className="text-sm text-stone leading-relaxed">
              Because tokens in wallets never exceed the supply base, combined claims can never
              exceed the real NZD sitting in the reward pool.
            </p>
          </div>
          <div className="border border-line bg-panel rounded-xl p-5 space-y-2">
            <h3 className="font-serif text-xl text-gold-bright">No early jackpot</h3>
            <p className="text-sm text-stone leading-relaxed">
              The cycle target sets a floor on the supply base early in the month, so the very first
              task claimed does not hijack the entire pool.
            </p>
          </div>
          <div className="border border-line bg-panel rounded-xl p-5 space-y-2">
            <h3 className="font-serif text-xl text-gold-bright">Oversupply dilutes</h3>
            <p className="text-sm text-stone leading-relaxed">
              Once total wallets climb past the cycle target, issuing more tokens spreads the same
              dollars thinner—keeping effort calibrated to real value.
            </p>
          </div>
        </div>
      </section>

      {/* Interactive Simulator */}
      <section className="space-y-5">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Try it</h2>
            <p className="text-sm text-stone mt-1">
              Drag the sliders to see how pool size, cycle target, and total wallets move the rate.
            </p>
          </div>
          <div className="flex flex-wrap items-baseline gap-6 sm:text-right">
            <div>
              <p className="text-xs text-stone-dim">Live rate</p>
              <p className="font-mono text-2xl text-gold-bright tabular-nums">
                1 NCL ={' '}
                <CurrencyValue
                  cents={sim.nclCents}
                  plk={PLK_PER_NCL}
                  rateOverride={sim.basePlk > 0 ? sim.poolCents / sim.basePlk : 0}
                  prefer="nzd"
                />
              </p>
            </div>
            <div>
              <p className="text-xs text-stone-dim">Wallets claim</p>
              <p className="font-mono text-lg text-ivory tabular-nums">
                <CurrencyValue
                  cents={sim.walletsClaimCents}
                  plk={walletsQrk * PLK_PER_QRK}
                  rateOverride={sim.basePlk > 0 ? sim.poolCents / sim.basePlk : 0}
                />{' '}
                <span className="text-stone-dim text-sm">({sim.claimPct.toFixed(1)}%)</span>
              </p>
            </div>
          </div>
        </div>

        <div className="border border-line bg-panel rounded-xl p-6 space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
            <label className="space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone">Reward pool</span>
                <span className="font-mono text-gold-bright tabular-nums">
                  <CurrencyValue
                    cents={poolNzd * 100}
                    rateOverride={sim.basePlk > 0 ? sim.poolCents / sim.basePlk : 0}
                    prefer="nzd"
                  />
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={3000}
                step={50}
                value={poolNzd}
                onChange={(e) => setPoolNzd(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </label>

            <label className="space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone">Cycle target</span>
                <span className="font-mono text-gold-bright tabular-nums">
                  <CurrencyValue
                    plk={targetQrk * PLK_PER_QRK}
                    rateOverride={sim.basePlk > 0 ? sim.poolCents / sim.basePlk : 0}
                  />
                </span>
              </div>
              <input
                type="range"
                min={1000}
                max={10000}
                step={500}
                value={targetQrk}
                onChange={(e) => setTargetQrk(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </label>

            <label className="space-y-2 block">
              <div className="flex items-center justify-between text-xs">
                <span className="text-stone">Tokens in wallets</span>
                <span className="font-mono text-gold-bright tabular-nums">
                  <CurrencyValue
                    plk={walletsQrk * PLK_PER_QRK}
                    rateOverride={sim.basePlk > 0 ? sim.poolCents / sim.basePlk : 0}
                  />
                </span>
              </div>
              <input
                type="range"
                min={0}
                max={10000}
                step={100}
                value={walletsQrk}
                onChange={(e) => setWalletsQrk(Number(e.target.value))}
                className="w-full cursor-pointer"
              />
            </label>
          </div>

          {/* Interactive SVG Line Chart */}
          <div className="relative pt-2">
            <svg
              ref={svgRef}
              viewBox={`0 0 ${SVG_W} ${SVG_H}`}
              className="w-full h-auto block select-none touch-none"
              role="img"
              aria-label="Simulated exchange rate curve from 0 to 10,000 QRK"
              onPointerMove={handleChartPointerMove}
              onPointerLeave={() => setHoverQrk(null)}
            >
              <defs>
                <linearGradient id="goldAreaGrad" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" style={{ stopColor: 'var(--color-gold)', stopOpacity: 0.22 }} />
                  <stop offset="100%" style={{ stopColor: 'var(--color-gold)', stopOpacity: 0.01 }} />
                </linearGradient>
              </defs>

              {/* Horizontal gridlines */}
              {[0, 0.25, 0.5, 0.75, 1].map((frac) => {
                const y = PAD_T + PLOT_H * (1 - frac);
                const valCents = Math.round(sim.yMaxCents * frac);
                return (
                  <g key={frac}>
                    <line
                      x1={PAD_L}
                      y1={y}
                      x2={PAD_L + PLOT_W}
                      y2={y}
                      style={{ stroke: 'var(--color-line)' }}
                      strokeWidth="1"
                    />
                    <text
                      x={PAD_L - 8}
                      y={y + 4}
                      textAnchor="end"
                      style={{ fill: 'var(--color-stone-dim)' }}
                      fontSize="10"
                      fontFamily="'JetBrains Mono', monospace"
                    >
                      ${(valCents / 100).toFixed(0)}
                    </text>
                  </g>
                );
              })}

              {/* X-axis ticks */}
              {[0, 2500, 5000, 7500, 10000].map((tick) => {
                const x = PAD_L + (tick / CHART_MAX_QRK) * PLOT_W;
                return (
                  <text
                    key={tick}
                    x={x}
                    y={SVG_H - 12}
                    textAnchor="middle"
                    style={{ fill: 'var(--color-stone-dim)' }}
                    fontSize="10"
                    fontFamily="'JetBrains Mono', monospace"
                  >
                    {tick === 0 ? '0' : `${tick / 1000}k`}
                  </text>
                );
              })}

              {/* Cycle target marker */}
              <line
                x1={sim.targetX}
                y1={PAD_T}
                x2={sim.targetX}
                y2={PAD_T + PLOT_H}
                style={{ stroke: 'var(--color-line-strong)' }}
                strokeDasharray="4 4"
                strokeWidth="1"
              />
              <text
                x={Math.min(sim.targetX + 6, PAD_L + PLOT_W - 60)}
                y={PAD_T + 12}
                style={{ fill: 'var(--color-gold)' }}
                fontSize="10"
                fontFamily="'Plus Jakarta Sans', sans-serif"
              >
                Target
              </text>

              {/* Area and curve */}
              <path d={sim.areaPath} fill="url(#goldAreaGrad)" />
              <path
                d={sim.linePath}
                fill="none"
                style={{ stroke: 'var(--color-gold)' }}
                strokeWidth="2.2"
                strokeLinejoin="round"
              />

              {/* Active slider marker */}
              <circle
                cx={sim.currentX}
                cy={sim.currentY}
                r="5.5"
                style={{ fill: 'var(--color-obsidian)', stroke: 'var(--color-gold-bright)' }}
                strokeWidth="2.5"
              />

              {/* Hover crosshair */}
              {hoverPoint && (
                <g pointerEvents="none">
                  <line
                    x1={hoverPoint.x}
                    y1={PAD_T}
                    x2={hoverPoint.x}
                    y2={PAD_T + PLOT_H}
                    style={{ stroke: 'var(--color-gold-bright)' }}
                    strokeOpacity="0.45"
                    strokeWidth="1"
                    strokeDasharray="3 3"
                  />
                  <circle
                    cx={hoverPoint.x}
                    cy={hoverPoint.y}
                    r="4"
                    style={{ fill: 'var(--color-gold-bright)' }}
                  />
                </g>
              )}
            </svg>

            {hoverPoint && (
              <div
                className="pointer-events-none absolute top-2 z-10 border border-line-strong bg-obsidian/95 rounded-lg px-3 py-2 text-xs shadow-lg"
                style={{
                  left: hoverPoint.x > SVG_W * 0.65 ? undefined : `${(hoverPoint.x / SVG_W) * 100 + 2}%`,
                  right: hoverPoint.x > SVG_W * 0.65 ? `${((SVG_W - hoverPoint.x) / SVG_W) * 100 + 2}%` : undefined,
                }}
              >
                <p className="font-mono text-stone tabular-nums">
                  {hoverPoint.qrk.toLocaleString('en-NZ')} QRK in wallets
                </p>
                <p className="font-mono text-gold-bright tabular-nums font-medium">
                  1 NCL = {formatNzd(hoverPoint.nclCents)}
                </p>
                <p className="font-mono text-stone-dim tabular-nums">
                  Claim: {formatNzd(hoverPoint.claimCents)}
                </p>
              </div>
            )}
          </div>

          <details className="group border-t border-line pt-4">
            <summary className="flex items-center justify-between text-xs text-stone hover:text-ivory cursor-pointer list-none">
              <span>Show sample rate table at {formatNzd(sim.poolCents)} pool</span>
              <ChevronDown className="w-4 h-4 transition-transform group-open:rotate-180" />
            </summary>
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead>
                  <tr className="border-b border-line text-stone-dim">
                    <th className="py-2 pr-4 font-medium">Wallets (QRK)</th>
                    <th className="py-2 pr-4 font-medium">Supply base</th>
                    <th className="py-2 pr-4 font-medium text-right">1 NCL rate</th>
                    <th className="py-2 font-medium text-right">Total claim</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-line font-mono tabular-nums">
                  {TABLE_SAMPLES_QRK.map((qrk) => {
                    const bPlk = supplyBase(qrk * PLK_PER_QRK, sim.targetPlk, 0);
                    const rPlk = bPlk > 0 ? sim.poolCents / bPlk : 0;
                    const nclCents = Math.floor(rPlk * PLK_PER_NCL);
                    const claimCents = Math.floor(qrk * PLK_PER_QRK * rPlk);
                    return (
                      <tr key={qrk}>
                        <td className="py-2.5 pr-4 text-ivory">{qrk.toLocaleString('en-NZ')}</td>
                        <td className="py-2.5 pr-4 text-stone">
                          <CurrencyValue plk={bPlk} rateOverride={rPlk} prefer="qrk" />
                        </td>
                        <td className="py-2.5 pr-4 text-right text-gold-bright">
                          <CurrencyValue cents={nclCents} plk={PLK_PER_NCL} rateOverride={rPlk} prefer="nzd" />
                        </td>
                        <td className="py-2.5 text-right text-ivory">
                          <CurrencyValue cents={claimCents} plk={qrk * PLK_PER_QRK} rateOverride={rPlk} prefer="nzd" />
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </details>
        </div>
      </section>

      {/* Example Task Pricing */}
      <section className="space-y-4">
        <div>
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Default task pricing</h2>
          <p className="text-sm text-stone mt-1">
            Illustrative values using the baseline example of a $600 pool and 3,500 QRK target.
          </p>
        </div>

        <div className="border border-line bg-panel rounded-xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-stone-dim">
                  <th className="px-5 py-3 font-medium">Task</th>
                  <th className="px-5 py-3 font-medium">Cadence</th>
                  <th className="px-5 py-3 font-medium">Suggested proof</th>
                  <th className="px-5 py-3 font-medium text-right">Reward</th>
                  <th className="px-5 py-3 font-medium text-right">Est. NZD</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {DEFAULT_TASKS.map((t) => {
                  const estCents = Math.floor(t.qrk * PLK_PER_QRK * exRatePerPlk);
                  return (
                    <tr key={t.name} className="hover:bg-panel-hover/60 transition-colors">
                      <td className="px-5 py-3 text-ivory font-medium">{t.name}</td>
                      <td className="px-5 py-3 text-xs text-stone">
                        {t.limit === 'day' ? 'Once / day' : 'Milestone'}
                      </td>
                      <td className="px-5 py-3 text-xs text-stone-dim">{t.proof}</td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-gold-bright">
                        <CurrencyValue
                          plk={t.qrk * PLK_PER_QRK}
                          rateOverride={exRatePerPlk}
                          prefer="qrk"
                        />
                      </td>
                      <td className="px-5 py-3 text-right font-mono tabular-nums text-stone">
                        <CurrencyValue
                          cents={estCents}
                          plk={t.qrk * PLK_PER_QRK}
                          rateOverride={exRatePerPlk}
                          prefer="nzd"
                        />
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      {/* Approvals & Fees */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Approvals workflow</h2>
          <ol className="border border-line bg-panel rounded-xl divide-y divide-line">
            {[
              {
                step: '01',
                title: 'Submit claim or request',
                body: 'A Member claims a task, requests a cash-out, redeems a reward, or proposes a transfer.',
              },
              {
                step: '02',
                title: 'Attach proof',
                body: 'Add a quick note, link, or compressed photo so verification takes seconds.',
              },
              {
                step: '03',
                title: 'Admin review',
                body: 'A household Admin approves or declines from the Overview queue with an optional note.',
              },
              {
                step: '04',
                title: 'Locked in the ledger',
                body: 'Approvals lock the exact exchange rate at decision time in the append-only ledger.',
              },
            ].map((item) => (
              <li key={item.step} className="p-4 flex items-start gap-4">
                <span className="font-mono text-xs text-gold tabular-nums pt-0.5">{item.step}</span>
                <div>
                  <p className="text-sm font-medium text-ivory">{item.title}</p>
                  <p className="text-xs text-stone mt-1 leading-relaxed">{item.body}</p>
                </div>
              </li>
            ))}
          </ol>
        </div>

        <div className="space-y-4">
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Fees &amp; rules</h2>
          <div className="border border-line bg-panel rounded-xl overflow-hidden">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-line text-xs text-stone-dim">
                  <th className="px-4 py-3 font-medium">Action</th>
                  <th className="px-4 py-3 font-medium text-right">Fee</th>
                  <th className="px-4 py-3 font-medium">Where it goes</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-line text-xs">
                <tr>
                  <td className="px-4 py-3 text-ivory font-medium">Earn task</td>
                  <td className="px-4 py-3 text-right font-mono text-sage tabular-nums">0%</td>
                  <td className="px-4 py-3 text-stone">Full reward credited on approval</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 text-ivory font-medium">NZD cash-out</td>
                  <td className="px-4 py-3 text-right font-mono text-gold-bright tabular-nums">
                    {DEFAULT_FEE_CASH}%
                  </td>
                  <td className="px-4 py-3 text-stone">Stays in the reward pool</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 text-ivory font-medium">Peer transfer</td>
                  <td className="px-4 py-3 text-right font-mono text-gold-bright tabular-nums">
                    {DEFAULT_FEE_XFER}%
                  </td>
                  <td className="px-4 py-3 text-stone">Tokens burned; dollars stay in pool</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 text-ivory font-medium">Close pay cycle</td>
                  <td className="px-4 py-3 text-right font-mono text-ivory tabular-nums">
                    {DEFAULT_SWEEP_PCT}%
                  </td>
                  <td className="px-4 py-3 text-stone">Unclaimed pool swept to savings vault</td>
                </tr>
                <tr>
                  <td className="px-4 py-3 text-ivory font-medium">Vault withdrawal</td>
                  <td className="px-4 py-3 text-right font-mono text-stone tabular-nums">—</td>
                  <td className="px-4 py-3 text-stone">Requires stated purpose &amp; Admin action</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="text-xs text-stone-dim leading-relaxed">
            Admins can adjust target, fees, and sweep percentages anytime in Settings. Every rule
            change is permanently logged.
          </p>
        </div>
      </section>

      {/* Pay-day Routine & Denominations */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-8">
        <div className="space-y-4">
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Pay-day routine</h2>
          <div className="border border-line bg-panel rounded-xl p-5 space-y-4">
            {[
              'Close the previous pay cycle in Treasury to sweep unclaimed funds into the savings vault.',
              'Record total combined income along with mandatory CAPEX and OPEX bills.',
              'Verify the leftover NZD matches what you actually keep in your reward pool account.',
              'Approve pending cash-outs and export a JSON backup from Ledger whenever you like.',
            ].map((text, idx) => (
              <div key={text} className="flex items-start gap-3 text-sm">
                <span className="font-mono text-xs text-gold tabular-nums pt-0.5">
                  {idx + 1}.
                </span>
                <p className="text-stone leading-relaxed">{text}</p>
              </div>
            ))}
            <p className="text-xs text-stone-dim pt-3 border-t border-line leading-relaxed">
              Your household ledger syncs across devices automatically. You can download a portable
              JSON snapshot from the Ledger view at any time.
            </p>
          </div>
        </div>

        <div className="space-y-4">
          <h2 className="font-serif text-2xl sm:text-3xl text-gold-bright">Denominations</h2>
          <div className="border border-line bg-panel rounded-xl divide-y divide-line">
            {DENOMINATIONS.map((d) => (
              <div key={d.code} className="px-5 py-3.5 flex items-baseline justify-between gap-4">
                <div className="min-w-0">
                  <p className="text-sm text-ivory">
                    <span className="font-mono font-semibold text-gold-bright mr-2">{d.code}</span>
                    <span className="font-medium">{d.name}</span>
                  </p>
                  <p className="text-xs text-stone-dim mt-0.5 leading-relaxed">{d.detail}</p>
                </div>
                <span className="font-mono text-xs text-stone tabular-nums whitespace-nowrap shrink-0">
                  {d.ratio}
                </span>
              </div>
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
