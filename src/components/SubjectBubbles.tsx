import { useEffect, useMemo, useState } from 'react';
import { hierarchy, pack } from 'd3-hierarchy';
import type { Status, SubjectReport, WindowKey } from '../lib/attendance';
import { formatPct } from './ui';

const SIZE = 340;
const PAD = 4;

const RING: Record<Status, string> = { safe: 'var(--safe)', borderline: 'var(--warn)', short: 'var(--short)', nodata: 'var(--muted)' };
const FILL: Record<Status, string> = { safe: 'var(--safe-soft)', borderline: 'var(--warn-soft)', short: 'var(--short-soft)', nodata: 'var(--raised)' };

interface Leaf {
  report?: SubjectReport;
  children?: Leaf[];
}

/**
 * One bubble per subject: its size follows the periods held, and its ring fills to the
 * attendance percentage in the subject's status colour.
 */
export function SubjectBubbles({
  reports,
  win,
  rounding,
  onPick,
}: {
  reports: SubjectReport[];
  win: WindowKey;
  rounding: boolean;
  onPick: (subjectId: string) => void;
}) {
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const raf = requestAnimationFrame(() => setReady(true));
    return () => cancelAnimationFrame(raf);
  }, []);

  const layout = useMemo(() => {
    // Size follows periods held, but compressed (square root, plus a floor) so one heavy
    // subject doesn't dwarf the rest and the cluster stays balanced.
    const maxHeld = Math.max(1, ...reports.map((r) => r.windows[win].held));
    const root = hierarchy<Leaf>({ children: reports.map((report) => ({ report })) })
      .sum((d) => (d.report ? Math.sqrt(d.report.windows[win].held / maxHeld) + 0.9 : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    const out = pack<Leaf>().size([SIZE, SIZE]).padding(12)(root).leaves();
    // Crop to the packed circles so they fill the card's width.
    const x0 = Math.min(...out.map((l) => l.x - l.r)) - PAD;
    const x1 = Math.max(...out.map((l) => l.x + l.r)) + PAD;
    const y0 = Math.min(...out.map((l) => l.y - l.r)) - PAD;
    const y1 = Math.max(...out.map((l) => l.y + l.r)) + PAD;
    return { leaves: out, box: `${x0} ${y0} ${x1 - x0} ${y1 - y0}` };
  }, [reports, win]);
  const { leaves, box } = layout;

  return (
    <svg viewBox={box} className="mx-auto block h-auto max-h-[22rem] w-full" role="group" aria-label="Subjects, sized by periods held">
      {leaves.map((leaf, k) => {
        const report = leaf.data.report!;
        const w = report.windows[win];
        const R = leaf.r;
        const tone = RING[w.stats.status];
        const t = Math.max(2.5, R * 0.055);
        const rr = R - t / 2;
        const C = 2 * Math.PI * rr;
        const f = w.stats.pct === null ? 0 : Math.min(1, w.stats.pct / 100);
        const name = report.subject.short || report.subject.name;
        const pctText = formatPct(w.stats.pct, rounding);
        const m = /^(\d+)(\.\d+)?%$/.exec(pctText);
        const big = R >= 30;
        const pctSize = Math.min(26, Math.max(13, R * 0.36));
        const nameSize = Math.min(13, Math.max(9.5, R * 0.19));
        const maxChars = Math.max(5, Math.floor((R * 1.5) / (nameSize * 0.56)));
        return (
          <g
            key={report.subject.id}
            transform={`translate(${leaf.x} ${leaf.y})`}
            role="button"
            tabIndex={0}
            aria-label={`${report.subject.name}: ${pctText}, ${w.attended} of ${w.held} periods`}
            onClick={() => onPick(report.subject.id)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                onPick(report.subject.id);
              }
            }}
            className="cursor-pointer outline-none [&:focus-visible_.disc]:stroke-fg"
          >
            <g className="grow" style={{ animationDelay: `${60 + k * 45}ms` }}>
              <circle className="disc" r={R} fill={FILL[w.stats.status]} stroke="transparent" strokeWidth="1.5" />
              <circle r={rr} fill="none" stroke={`color-mix(in oklch, ${tone} 22%, transparent)`} strokeWidth={t} />
              <circle
                r={rr}
                fill="none"
                stroke={tone}
                strokeWidth={t}
                strokeLinecap={f > 0 && f < 1 ? 'round' : 'butt'}
                transform="rotate(-90)"
                strokeDasharray={`${(ready ? f : 0) * C} ${C}`}
                style={{ transition: `stroke-dasharray 1100ms var(--ease-out-expo) ${120 + k * 45}ms` }}
              />
              <text
                textAnchor="middle"
                y={big ? pctSize * 0.12 : pctSize * 0.35}
                fontSize={pctSize}
                fontWeight={300}
                letterSpacing="-0.04em"
                fill="var(--fg)"
                className="tnum"
              >
                {m ? (
                  <>
                    {m[1]}
                    <tspan fillOpacity={0.5}>{m[2] ?? ''}%</tspan>
                  </>
                ) : (
                  pctText
                )}
              </text>
              {big && (
                <text textAnchor="middle" y={pctSize * 0.12 + nameSize + 6} fontSize={nameSize} fontWeight={550} letterSpacing="-0.01em" fill="var(--fg)" fillOpacity={0.72}>
                  {name.length > maxChars ? name.slice(0, maxChars - 1) + '…' : name}
                </text>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
