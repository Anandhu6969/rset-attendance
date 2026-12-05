import { useState } from 'react';
import type { TrendPoint } from '../lib/attendance';
import { formatDate } from '../lib/dates';
import { formatPct } from './ui';

const W = 340;
const H = 128;
const PAD_T = 12;
const PAD_B = 8;
const PAD_X = 6;

/**
 * The overall percentage over the window, drawn in white on the gradient panel, with
 * the cutoff as a dashed rule and a black bubble on the selected week.
 */
export function TrendChart({ points, cutoff, rounding }: { points: TrendPoint[]; cutoff: number; rounding: boolean }) {
  const pts = points.filter((p): p is TrendPoint & { pct: number } => p.pct !== null);
  const [sel, setSel] = useState<number | null>(null);

  if (pts.length < 2) {
    return <p className="mt-6 text-sm text-white/75">The trend line shows up once you have logged a week of classes.</p>;
  }

  const values = pts.map((p) => p.pct);
  let lo = Math.max(0, Math.min(cutoff, ...values) - 8);
  let hi = Math.min(100, Math.max(cutoff, ...values) + 5);
  if (hi - lo < 12) {
    lo = Math.max(0, hi - 12);
    hi = lo + 12;
  }
  const n = pts.length;
  const x = (i: number) => PAD_X + (i * (W - 2 * PAD_X)) / (n - 1);
  const y = (v: number) => PAD_T + ((hi - v) / (hi - lo)) * (H - PAD_T - PAD_B);

  // Horizontal-tangent cubic segments: smooth, and never overshoots a real value.
  let line = `M${x(0)},${y(pts[0].pct)}`;
  for (let i = 1; i < n; i++) {
    const xm = (x(i - 1) + x(i)) / 2;
    line += ` C${xm},${y(pts[i - 1].pct)} ${xm},${y(pts[i].pct)} ${x(i)},${y(pts[i].pct)}`;
  }
  const area = `${line} L${x(n - 1)},${H} L${x(0)},${H} Z`;

  const i = sel ?? n - 1;
  const p = pts[i];
  const left = (x(i) / W) * 100;
  const top = (y(p.pct) / H) * 100;
  const shift = left < 18 ? '-14%' : left > 82 ? '-86%' : '-50%';

  const pick = (clientX: number, el: Element) => {
    const r = el.getBoundingClientRect();
    const f = (clientX - r.left) / r.width;
    setSel(Math.max(0, Math.min(n - 1, Math.round(((f * W - PAD_X) / (W - 2 * PAD_X)) * (n - 1)))));
  };

  return (
    <div className="mt-7">
      <div
        className="relative touch-pan-y select-none"
        onPointerDown={(e) => pick(e.clientX, e.currentTarget)}
        onPointerMove={(e) => pick(e.clientX, e.currentTarget)}
        onPointerLeave={() => setSel(null)}
      >
        <svg
          viewBox={`0 0 ${W} ${H}`}
          className="block h-auto w-full overflow-visible"
          role="img"
          aria-label={`Overall attendance from ${formatDate(pts[0].date)} to ${formatDate(pts[n - 1].date)}: ${formatPct(pts[0].pct, rounding)} to ${formatPct(pts[n - 1].pct, rounding)}. Cutoff ${cutoff}%.`}
        >
          <defs>
            <linearGradient id="trend-fill" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0" stopColor="white" stopOpacity="0.3" />
              <stop offset="1" stopColor="white" stopOpacity="0" />
            </linearGradient>
          </defs>
          <path d={area} fill="url(#trend-fill)" className="enter-late" />
          <line x1={0} x2={W} y1={y(cutoff)} y2={y(cutoff)} stroke="white" strokeOpacity="0.55" strokeWidth="1" strokeDasharray="3 4" />
          <path d={line} fill="none" stroke="white" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" pathLength={1} className="draw" />
          <line x1={x(i)} x2={x(i)} y1={y(p.pct)} y2={H} stroke="white" strokeOpacity="0.4" strokeWidth="1" />
          <circle cx={x(i)} cy={y(p.pct)} r="5.5" fill="white" stroke="oklch(0.19 0.008 30)" strokeWidth="2" />
        </svg>
        <div
          aria-hidden="true"
          className="pointer-events-none absolute rounded-2xl bg-[oklch(0.17_0.006_30)] px-3 py-2 text-white shadow-[0_10px_24px_-10px_oklch(0_0_0/0.6)] transition-[left,top] duration-200 ease-out"
          style={{ left: `${left}%`, top: `${top}%`, transform: `translate(${shift}, calc(-100% - 14px))` }}
        >
          <div className="text-[15px] leading-tight font-semibold tnum">{formatPct(p.pct, rounding)}</div>
          <div className="text-[11px] leading-tight text-white/65 tnum">{formatDate(p.date)}</div>
        </div>
        <span className="pointer-events-none absolute right-0 text-[11px] font-medium text-white/80 tnum" style={{ top: `calc(${(y(cutoff) / H) * 100}% + 3px)` }}>
          need {cutoff}%
        </span>
      </div>
      <div className="mt-2 flex justify-between text-xs text-white/70 tnum">
        <span>{formatDate(pts[0].date, 'dm')}</span>
        <span>{formatDate(pts[n - 1].date, 'dm')}</span>
      </div>
    </div>
  );
}
