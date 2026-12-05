import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  buildReports,
  currentWindow,
  eligibilitySummary,
  examDatesMissing,
  pendingDays,
  windowRange,
  windowTitle,
  EXAM_DATE_KEY,
  WINDOW_LABEL,
  WINDOW_SHORT,
  WINDOWS,
  type SubjectReport,
  type WindowKey,
  type WindowReport,
} from '../lib/attendance';
import { formatDate } from '../lib/dates';
import { useData } from '../data/store';
import { Icon } from '../components/icons';
import { Empty, Page, Pill, STATUS_FG, STATUS_TEXT, STATUS_TONE, SubjectDot, cx, formatPct, plural } from '../components/ui';

export function DashboardScreen() {
  const { data, today } = useData();
  const reports = useMemo(() => buildReports(data, today), [data, today]);
  const summary = eligibilitySummary(reports);
  const now = currentWindow(data.semester, today);
  const [win, setWin] = useState<WindowKey>(now);
  const pending = pendingDays(data, today).length;
  const rounding = data.settings.rounding;

  return (
    <Page title="Dashboard">
      {/* Eligibility summary */}
      <div className="rounded-2xl border border-line bg-surface p-4">
        <p className="text-sm text-muted">Eligible for</p>
        <div className="mt-2 grid grid-cols-3 gap-2">
          {WINDOWS.map((w) => {
            const ok = summary[w];
            const examDate = data.semester[EXAM_DATE_KEY[w]];
            const closed = !!examDate && today > examDate;
            return (
              <div
                key={w}
                className={cx(
                  'rounded-xl border px-3 py-2.5',
                  w === now ? 'border-accent/60 bg-accent-soft/50' : 'border-line',
                )}
              >
                <div className="flex items-center justify-between gap-1">
                  <span className="text-sm font-semibold">{WINDOW_SHORT[w]}</span>
                  {ok === null ? (
                    <span className="text-muted" aria-label="No data">—</span>
                  ) : (
                    <span className={cx('inline-flex size-6 items-center justify-center rounded-full', ok ? 'bg-safe-soft text-safe' : 'bg-short-soft text-short')} aria-label={ok ? 'Eligible' : 'Not eligible'}>
                      <Icon name={ok ? 'check' : 'x'} size={15} strokeWidth={2.5} />
                    </span>
                  )}
                </div>
                <div className="mt-1 text-xs text-muted">
                  {closed ? 'Final' : w === now ? 'Now · ' : ''}
                  {!closed && (examDate ? formatDate(examDate) : 'Date not set')}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {examDatesMissing(data.semester) && (
        <Link
          to="/settings#semester"
          className="mt-3 flex min-h-11 items-center gap-2 rounded-xl border border-line bg-surface px-3 text-sm text-muted hover:text-fg"
        >
          <Icon name="calendar" size={18} />
          <span className="flex-1">Exam dates not set – tap to add</span>
          <Icon name="right" size={16} />
        </Link>
      )}

      {pending > 0 && (
        <Link to="/pending" className="mt-3 flex min-h-11 items-center gap-2 rounded-xl px-1 text-sm text-warn">
          <Icon name="alert" size={18} />
          <span className="flex-1">{plural(pending, 'unconfirmed day')} not counted</span>
          <span className="font-semibold">Review</span>
        </Link>
      )}

      {/* Window switcher */}
      <div role="tablist" aria-label="Exam window" className="sticky top-[calc(3.5rem+env(safe-area-inset-top))] z-10 -mx-4 mt-4 bg-bg/90 px-4 py-2 backdrop-blur-md">
        <div className="flex rounded-xl bg-raised p-1">
          {WINDOWS.map((w) => (
            <button
              key={w}
              role="tab"
              aria-selected={win === w}
              onClick={() => setWin(w)}
              className={cx(
                'min-h-10 flex-1 rounded-lg text-sm font-medium transition-colors',
                win === w ? 'bg-surface text-fg shadow-[0_1px_3px_oklch(0_0_0/0.15)]' : 'text-muted hover:text-fg',
              )}
            >
              {WINDOW_LABEL[w]}
            </button>
          ))}
        </div>
        <p className="mt-2 px-1 text-xs text-muted">
          {windowTitle(win, data.semester)} · {rangeText(windowRange(win, data), win)} · need {data.settings.cutoffs[win]}%
          {rounding && ' (rounded)'}
        </p>
      </div>

      {reports.length === 0 ? (
        <div className="mt-4">
          <Empty title="No tracked subjects">
            Add subjects and choose your electives in <Link to="/settings" className="text-accent underline underline-offset-4">Settings</Link>.
          </Empty>
        </div>
      ) : (
        <ul className="mt-2 space-y-3">
          {reports.map((r) => (
            <SubjectCard key={r.subject.id} report={r} win={win} rounding={rounding} />
          ))}
        </ul>
      )}
    </Page>
  );
}

function SubjectCard({ report, win, rounding }: { report: SubjectReport; win: WindowKey; rounding: boolean }) {
  const { subject } = report;
  const w = report.windows[win];
  const status = w.stats.status;

  return (
    <li className="rounded-2xl border border-line bg-surface p-4">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <SubjectDot color={subject.color} />
            <h3 className="truncate text-[15px] font-semibold">{subject.name}</h3>
          </div>
          <p className="mt-0.5 pl-[18px] text-xs text-muted">{subject.code}</p>
        </div>
        <div className="text-right">
          <div className={cx('text-2xl font-semibold tabular-nums tracking-tight', STATUS_FG[status])}>{formatPct(w.stats.pct, rounding)}</div>
          <div className="text-xs text-muted tabular-nums">
            {w.attended}/{w.held}
          </div>
        </div>
      </div>

      <div className="mt-3 flex flex-wrap items-center gap-2">
        {w.closed ? (
          w.eligible === null ? (
            <Pill tone="bg-raised text-muted">No classes held</Pill>
          ) : (
            <Pill tone={w.eligible ? 'bg-safe-soft text-safe' : 'bg-short-soft text-short'} icon={w.eligible ? 'check' : 'x'}>
              {w.eligible ? 'Eligible' : 'Not eligible'}
            </Pill>
          )
        ) : (
          <Pill tone={STATUS_TONE[status]}>{STATUS_TEXT[status]}</Pill>
        )}
        {!w.closed && <span className="text-sm">{advice(w)}</span>}
      </div>

      {w.gap === 'no-int1' ? (
        <p className="mt-2 text-sm text-muted">
          Internal 2 starts after the{' '}
          <Link to="/settings#semester" className="text-accent underline underline-offset-4">Internal 1 date is set</Link>.
        </p>
      ) : (
        !w.closed &&
        !w.dateSet && (
          <p className="mt-2 text-sm text-muted">
            <Link to="/settings#semester" className="text-accent underline underline-offset-4">Set exam date</Link> to see projection.
          </p>
        )
      )}
      {w.projection && <p className="mt-2 text-sm text-muted">{projectionText(w)}</p>}
      {w.closed && w.range?.to && <p className="mt-2 text-sm text-muted">Window closed on {formatDate(w.range.to)}. Final figure.</p>}
      {w.baseline && (
        <p className="mt-1 text-xs text-muted">
          Synced with portal as of {formatDate(w.baseline.asOfDate)} ({w.baseline.attended}/{w.baseline.held})
        </p>
      )}

      {/* Other windows at a glance */}
      <div className="mt-3 flex gap-4 border-t border-line pt-3 text-xs">
        {WINDOWS.filter((k) => k !== win).map((k) => {
          const o = report.windows[k];
          return (
            <span key={k} className="text-muted">
              {WINDOW_SHORT[k]} <span className={cx('font-semibold tabular-nums', STATUS_FG[o.stats.status])}>{formatPct(o.stats.pct, rounding)}</span>
            </span>
          );
        })}
      </div>
    </li>
  );
}

function rangeText(range: ReturnType<typeof windowRange>, win: WindowKey): string {
  if (!range) return win === 'int2' ? 'starts after Internal 1 date is set' : 'starts at your first logged day';
  return range.to ? `${formatDate(range.from)} – ${formatDate(range.to)}` : `from ${formatDate(range.from)}`;
}

function advice(w: WindowReport): string {
  const s = w.stats;
  if (s.status === 'nodata') {
    if (w.gap === 'no-int1') return 'Not started';
    return w.notStarted && w.range ? `Starts ${formatDate(w.range.from)}` : 'Nothing held yet';
  }
  if (s.canMiss !== null) {
    if (s.canMiss === Infinity) return 'Can miss any number';
    return s.canMiss === 0 ? 'Can’t miss the next period' : `Can miss ${plural(s.canMiss, 'period')}`;
  }
  if (s.mustAttend === Infinity) return 'Can’t reach the cutoff';
  return `Attend the next ${plural(s.mustAttend ?? 0, 'period')} in a row`;
}

function projectionText(w: WindowReport): string {
  const p = w.projection!;
  const end = w.range?.to ? formatDate(w.range.to) : '';
  if (p.remaining === 0) return `No more classes scheduled before ${end}.`;
  const left = `${plural(p.remaining, 'period')} left until ${end}`;
  if (!p.reachable) return `${left}. Can’t reach ${w.cutoff}% even with full attendance.`;
  if (p.canMissAll) return `${left}. You’ll stay above ${w.cutoff}% even if you miss all of them.`;
  if (p.maxMiss === 0) return `${left}. You need every one of them.`;
  return `${left}. You can miss up to ${p.maxMiss} of them.`;
}
