"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { SentimentGlyph } from "@/components/SentimentTag";

/**
 * Price × Sentiment Overlay Chart.
 *
 * Primary timeline: Real daily price bars (left axis, ₹).
 * Overlay timeline: Real daily headline sentiment snapshots (right axis, −1.00 … +1.00).
 * Non-trading snapshot dates are mapped to the adjacent trading day bar so points
 * align perfectly with market sessions.
 */

interface Bar {
  date: string;
  close: number;
  open?: number | null;
  high?: number | null;
  low?: number | null;
}

interface Snap {
  date: string;
  score: number;
  articleCount: number;
}

const H = 320;
const PAD_L = 56;
const PAD_R = 48;
const PAD_T = 24;
const PAD_B = 32;

function fmtDay(d: string): string {
  const dt = new Date(`${d}T00:00:00Z`);
  return new Intl.DateTimeFormat("en-IN", {
    day: "2-digit",
    month: "short",
    timeZone: "UTC",
  }).format(dt);
}

export default function OverlayChart({ bars, snapshots }: { bars: Bar[]; snapshots: Snap[] }) {
  const [range, setRange] = useState<"1M" | "3M">("3M");
  const wrapRef = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(720);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver((entries) => {
      setWidth(Math.max(320, Math.floor(entries[0].contentRect.width)));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const filteredBars = useMemo(
    () => (range === "1M" ? bars.slice(-23) : bars.slice(-66)),
    [bars, range],
  );

  // Canonical date timeline: strictly the trading bar dates in chronological order
  const dates = useMemo(() => filteredBars.map((b) => b.date), [filteredBars]);
  const n = dates.length;

  // Map snapshots to trading bar dates (if snapshot date is a weekend/holiday, map to nearest bar date)
  const snapMap = useMemo(() => {
    const map = new Map<string, Snap>();
    if (dates.length === 0) return map;

    for (const s of snapshots) {
      if (dates.includes(s.date)) {
        map.set(s.date, s);
      } else {
        // Find nearest trading date on or before/after snapshot date
        let nearest = dates[0];
        let minDiff = Math.abs(new Date(s.date).getTime() - new Date(nearest).getTime());
        for (const d of dates) {
          const diff = Math.abs(new Date(s.date).getTime() - new Date(d).getTime());
          if (diff < minDiff) {
            minDiff = diff;
            nearest = d;
          }
        }
        // Only pair if within 3 calendar days
        if (minDiff <= 3 * 86400000 && !map.has(nearest)) {
          map.set(nearest, { ...s, date: nearest });
        }
      }
    }
    return map;
  }, [snapshots, dates]);

  const innerW = width - PAD_L - PAD_R;
  const innerH = H - PAD_T - PAD_B;

  const { pMin, pMax } = useMemo(() => {
    if (filteredBars.length === 0) return { pMin: 0, pMax: 1 };
    let lo = Infinity;
    let hi = -Infinity;
    for (const b of filteredBars) {
      if (b.close < lo) lo = b.close;
      if (b.close > hi) hi = b.close;
    }
    const pad = (hi - lo) * 0.1 || hi * 0.02 || 1;
    return { pMin: Math.max(0, lo - pad), pMax: hi + pad };
  }, [filteredBars]);

  if (n < 2) {
    return (
      <div className="flex h-40 items-center justify-center border border-dashed border-hairline font-mono text-[11px] uppercase tracking-[0.2em] text-ash">
        Not enough price bars to render chart
      </div>
    );
  }

  const xOfIndex = (i: number) => PAD_L + (i / (n - 1)) * innerW;
  const yPrice = (v: number) => PAD_T + (1 - (v - pMin) / (pMax - pMin)) * innerH;
  const yScore = (v: number) => PAD_T + (1 - (v + 1) / 2) * innerH;

  // Price path
  const pricePath = filteredBars
    .map((b, i) => `${i === 0 ? "M" : "L"}${xOfIndex(i).toFixed(1)},${yPrice(b.close).toFixed(1)}`)
    .join(" ");

  // Sentiment points and segments strictly aligned to trading index
  const snapIndices = dates
    .map((d, idx) => ({ idx, snap: snapMap.get(d) }))
    .filter((x): x is { idx: number; snap: Snap } => x.snap !== undefined);

  // Build sentiment segments (break line if gap between snapshot trading days > 4 bars)
  const sentimentSegments: string[] = [];
  let curSeg = "";
  let lastIdx = -10;
  for (const item of snapIndices) {
    if (item.idx - lastIdx > 4 && curSeg) {
      sentimentSegments.push(curSeg);
      curSeg = "";
    }
    curSeg += `${curSeg === "" ? "M" : "L"}${xOfIndex(item.idx).toFixed(1)},${yScore(item.snap.score).toFixed(1)} `;
    lastIdx = item.idx;
  }
  if (curSeg) sentimentSegments.push(curSeg);

  const priceTicks = [0, 1, 2, 3].map((i) => pMin + ((pMax - pMin) * i) / 3);
  const xLabels = [0, 1, 2, 3, 4]
    .map((i) => dates[Math.min(n - 1, Math.round(((n - 1) * i) / 4))])
    .filter((d, i, arr) => d && arr.indexOf(d) === i);

  const firstBar = filteredBars[0];
  const lastBar = filteredBars[filteredBars.length - 1];
  const rangePct =
    firstBar && lastBar ? ((lastBar.close - firstBar.close) / firstBar.close) * 100 : null;

  const hIdx = hoverIdx !== null ? hoverIdx : n - 1;
  const hoverBar = filteredBars[hIdx];
  const hoverDate = dates[hIdx];
  const hoverSnap = hoverDate ? snapMap.get(hoverDate) : undefined;

  function onMouseMove(e: React.MouseEvent<SVGSVGElement>) {
    const rect = e.currentTarget.getBoundingClientRect();
    const svgX = ((e.clientX - rect.left) / Math.max(1, rect.width)) * width;
    const frac = (svgX - PAD_L) / innerW;
    const idx = Math.round(frac * (n - 1));
    setHoverIdx(Math.max(0, Math.min(n - 1, idx)));
  }

  return (
    <div ref={wrapRef} className="w-full min-w-0 overflow-hidden">
      {/* Chart header & range toggle */}
      <div className="mb-3 flex flex-wrap items-center justify-between gap-3 font-mono text-[10px] uppercase tracking-[0.15em]">
        <div className="flex items-center gap-4 text-graphite">
          <span className="flex items-center gap-1.5 font-medium text-ink">
            <span className="inline-block h-[2px] w-5 bg-ink" /> Price ₹ (left)
          </span>
          <span className="flex items-center gap-1.5 font-medium text-graphite">
            <span className="inline-block w-5 border-t-2 border-dashed border-graphite" /> Mood Index (right)
          </span>
        </div>
        <div className="flex items-center gap-2">
          {rangePct != null && (
            <span className="tabular border border-hairline px-2 py-1 font-mono text-[10px]">
              {rangePct >= 0 ? "+" : "−"}
              {Math.abs(rangePct).toFixed(2)}%
            </span>
          )}
          {(["1M", "3M"] as const).map((r) => (
            <button
              key={r}
              type="button"
              onClick={() => setRange(r)}
              className={`border px-2.5 py-1 transition-colors ${
                range === r
                  ? "border-ink bg-ink text-paper"
                  : "border-hairline text-graphite hover:border-ink hover:text-ink"
              }`}
            >
              {r}
            </button>
          ))}
        </div>
      </div>

      {/* Main SVG Plot */}
      <div className="relative overflow-hidden border border-ink bg-paper">
        {/* Readout Strip (sits above SVG so it never overlaps Y-axis ticks) */}
        <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-1 border-b border-mist bg-smoke/40 px-3 py-2 font-mono text-[11px] tracking-wide">
          {hoverDate && hoverBar ? (
            <>
              <div className="flex items-center gap-3">
                <span className="font-semibold uppercase text-ash">{fmtDay(hoverDate)}</span>
                <span className="tabular font-semibold text-ink">
                  Close: ₹{hoverBar.close.toLocaleString("en-IN", { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </span>
              </div>
              <span className="tabular flex items-center gap-1.5 text-graphite">
                Sentiment:{" "}
                {hoverSnap ? (
                  <>
                    <SentimentGlyph
                      label={hoverSnap.score > 0.12 ? "bullish" : hoverSnap.score < -0.12 ? "bearish" : "neutral"}
                      className="h-2 w-2"
                    />
                    {hoverSnap.score >= 0 ? "+" : "−"}
                    {Math.abs(hoverSnap.score).toFixed(2)} ({hoverSnap.articleCount} news)
                  </>
                ) : (
                  <span className="text-ash">No headlines on this date</span>
                )}
              </span>
            </>
          ) : (
            <span className="uppercase text-ash">Hover chart for values</span>
          )}
        </div>

        <svg
          width="100%"
          height={H}
          viewBox={`0 0 ${width} ${H}`}
          preserveAspectRatio="none"
          className="block max-w-full cursor-crosshair"
          onMouseMove={onMouseMove}
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Price gridlines + left axis ticks */}
          {priceTicks.map((t, i) => (
            <g key={i}>
              <line
                x1={PAD_L}
                x2={width - PAD_R}
                y1={yPrice(t)}
                y2={yPrice(t)}
                stroke="#e5e5e5"
                strokeWidth="1"
              />
              <text
                x={PAD_L - 8}
                y={yPrice(t) + 3}
                textAnchor="end"
                fontSize="9"
                fill="#737373"
                fontFamily="var(--font-plex-mono), monospace"
              >
                {t.toLocaleString("en-IN", { maximumFractionDigits: 0 })}
              </text>
            </g>
          ))}

          {/* Sentiment zero reference line */}
          <line
            x1={PAD_L}
            x2={width - PAD_R}
            y1={yScore(0)}
            y2={yScore(0)}
            stroke="#d4d4d4"
            strokeWidth="1"
            strokeDasharray="2 4"
          />

          {/* Right axis ticks for Sentiment (-1, 0, +1) */}
          {[1, 0, -1].map((v) => (
            <text
              key={v}
              x={width - PAD_R + 8}
              y={yScore(v) + 3}
              fontSize="9"
              fill="#737373"
              fontFamily="var(--font-plex-mono), monospace"
            >
              {v > 0 ? "+1" : v < 0 ? "−1" : "0"}
            </text>
          ))}

          {/* Sentiment trend dashed line */}
          {sentimentSegments.map((d, i) => (
            <path key={i} d={d} fill="none" stroke="#737373" strokeWidth="1.5" strokeDasharray="4 3" />
          ))}

          {/* Sentiment Snapshot Square Markers */}
          {snapIndices.map(({ idx, snap }) => {
            const cx = xOfIndex(idx);
            const cy = yScore(snap.score);
            return (
              <g key={snap.date}>
                <rect
                  x={cx - 3}
                  y={cy - 3}
                  width="6"
                  height="6"
                  fill="#ffffff"
                  stroke="#0a0a0a"
                  strokeWidth="1.5"
                />
              </g>
            );
          })}

          {/* Price line (Solid Black) */}
          <path d={pricePath} fill="none" stroke="#0a0a0a" strokeWidth="2" />

          {/* X axis date labels */}
          {xLabels.map((d) => {
            const i = dates.indexOf(d);
            if (i === -1) return null;
            return (
              <text
                key={d}
                x={xOfIndex(i)}
                y={H - 10}
                textAnchor="middle"
                fontSize="9"
                fill="#737373"
                fontFamily="var(--font-plex-mono), monospace"
              >
                {fmtDay(d)}
              </text>
            );
          })}

          {/* Hover crosshair line & dots */}
          {hIdx !== null && (
            <g>
              <line
                x1={xOfIndex(hIdx)}
                x2={xOfIndex(hIdx)}
                y1={PAD_T}
                y2={H - PAD_B}
                stroke="#0a0a0a"
                strokeWidth="1"
                strokeDasharray="3 3"
              />
              {/* Highlight Price Dot */}
              <circle
                cx={xOfIndex(hIdx)}
                cy={yPrice(hoverBar.close)}
                r="4"
                fill="#0a0a0a"
                stroke="#ffffff"
                strokeWidth="1.5"
              />
              {/* Highlight Sentiment Marker if exists */}
              {hoverSnap && (
                <rect
                  x={xOfIndex(hIdx) - 4}
                  y={yScore(hoverSnap.score) - 4}
                  width="8"
                  height="8"
                  fill="#0a0a0a"
                  stroke="#ffffff"
                  strokeWidth="1.5"
                />
              )}
            </g>
          )}
        </svg>
      </div>

      {/* Footer explanation */}
      <div className="mt-2 flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
        <span>● Solid Line = Closing Price (₹) · ■ Squares = Headline Mood Index (-1 to +1)</span>
        <span>Dates aligned to NSE trading sessions</span>
      </div>
    </div>
  );
}
