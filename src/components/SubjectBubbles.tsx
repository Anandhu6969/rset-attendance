import { useEffect, useMemo, useState } from 'react';
import { hierarchy, pack } from 'd3-hierarchy';
import type { Status, SubjectReport, WindowKey } from '../lib/attendance';
import { formatPct } from './ui';

const SIZE = 340;
const PAD = 4;

const RING: Record<Status, string> = { safe: 'var(--safe)', borderline: 'var(--warn)', short: 'var(--short)', nodata: 'var(--muted)' };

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
    const maxHeld = Math.max(1, ...reports.map((r) => r.windows[win].held));
    const root = hierarchy<Leaf>({ children: reports.map((report) => ({ report })) })
      .sum((d) => (d.report ? d.report.windows[win].held + maxHeld * 0.25 + 1 : 0))
      .sort((a, b) => (b.value ?? 0) - (a.value ?? 0));
    const out = pack<Leaf>().size([SIZE, SIZE]).padding(6)(root).leaves();
    // Crop to the packed circles so they fill the card's width.
    const x0 = Math.min(...out.map((l) => l.x - l.r)) - PAD;
    const x1 = Math.max(...out.map((l) => l.x + l.r)) + PAD;
    const y0 = Math.min(...out.map((l) => l.y - l.r)) - PAD;
    const y1 = Math.max(...out.map((l) => l.y + l.r)) + PAD;
    return { leaves: out, box: `${x0} ${y0} ${x1 - x0} ${y1 - y0}` };
  }, [reports, win]);
  const { leaves, box } = layout;

  return (
    <svg viewBox={box} className="mx-auto block h-auto max-h-80 w-full" role="group" aria-label="Subjects, sized by periods held">
      {leaves.map((leaf, k) => {
        const report = leaf.data.report!;
        const w = report.windows[win];
        const R = leaf.r;
        const t = Math.max(4, R * 0.15);
        const rr = R - t / 2;
        const C = 2 * Math.PI * rr;
        const f = w.stats.pct === null ? 0 : Math.min(1, w.stats.pct / 100);
        const name = report.subject.short || report.subject.name;
        const big = R >= 26;
        const nameSize = Math.min(15, Math.max(9, R * 0.3));
        const pctSize = Math.min(13, Math.max(8.5, R * 0.24));
        const pctText = formatPct(w.stats.pct, rounding);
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
            className="cursor-pointer outline-none [&:focus-visible>circle:first-child]:stroke-accent"
          >
            <g className="grow" style={{ animationDelay: `${60 + k * 45}ms` }}>
              <circle r={R} fill="var(--raised)" stroke="transparent" strokeWidth="2" />
              <circle r={rr} fill="none" stroke="var(--line)" strokeWidth={t} />
              <circle
                r={rr}
                fill="none"
                stroke={RING[w.stats.status]}
                strokeWidth={t}
                strokeLinecap={f > 0 && f < 1 ? 'round' : 'butt'}
                transform="rotate(-90)"
                strokeDasharray={`${(ready ? f : 0) * C} ${C}`}
                style={{ transition: `stroke-dasharray 1100ms var(--ease-out-expo) ${120 + k * 45}ms` }}
              />
              <text
                textAnchor="middle"
                y={big ? -2 : nameSize * 0.35}
                fontSize={nameSize}
                fontWeight={600}
                letterSpacing="-0.02em"
                fill="var(--fg)"
              >
                {name.length > 9 && R < 40 ? name.slice(0, 8) + '…' : name}
              </text>
              {big && (
                <text textAnchor="middle" y={pctSize + 3} fontSize={pctSize} fontWeight={500} fill="var(--muted)" className="tnum">
                  {pctText}
                </text>
              )}
            </g>
          </g>
        );
      })}
    </svg>
  );
}
