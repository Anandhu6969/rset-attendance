import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  buildReports,
  currentWindow,
  eligibilitySummary,
  examDatesMissing,
  overallTally,
  overallTrend,
  pendingDays,
  windowRange,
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
import { TrendChart } from '../components/TrendChart';
import { SubjectBubbles } from '../components/SubjectBubbles';
import {
  Empty,
  Figure,
  FrostChip,
  HeroBar,
  Pill,
  STATUS_DOT,
  STATUS_FG,
  STATUS_TEXT,
  STATUS_TONE,
  Screen,
  Section,
  Segmented,
  SubjectBar,
  cx,
  formatPct,
  plural,
} from '../components/ui';

export function DashboardScreen() {
  const { data, today } = useData();
  const reports = useMemo(() => buildReports(data, today), [data, today]);
  const summary = eligibilitySummary(reports);
  const now = currentWindow(data.semester, today);
  const [win, setWin] = useState<WindowKey>(now);
  const [open, setOpen] = useState<string | null>(null);
  const pending = pendingDays(data, today).length;
  const rounding = data.settings.rounding;
  const cutoff = data.settings.cutoffs[win];

  const overall = useMemo(() => overallTally(data, win, today), [data, win, today]);
  const trend = useMemo(() => overallTrend(data, win, today), [data, win, today]);
  const overallPct = overall.held > 0 ? (100 * overall.attended) / overall.held : null;
  const withData = reports.filter((r) => r.windows[win].held > 0);
  const short = withData.filter((r) => !r.windows[win].stats.meets).length;

  const pick = (id: string) => {
    setOpen(id);
    requestAnimationFrame(() => document.getElementById(`subject-${id}`)?.scrollIntoView({ behavior: 'smooth', block: 'center' }));
  };

  return (
    <Screen
      hero={
        <>
          <HeroBar title={<span className="tnum">{rangeText(windowRange(win, data), win)}</span>} />
          <Segmented frost label="Exam window" value={win} onChange={setWin} options={WINDOWS.map((w) => ({ value: w, label: WINDOW_LABEL[w] }))} />
          <p className="mt-7 text-[15px] text-white/80">Overall attendance</p>
          <Figure value={overallPct} rounding={rounding} className="mt-1 block text-[4.5rem] leading-none font-light tracking-[-0.055em]" />
          <div className="mt-4 flex flex-wrap gap-2">
            {withData.length > 0 && (
              <FrostChip icon={short ? 'alert' : 'check'}>
                {short ? `${short} of ${withData.length} below ${cutoff}%` : `All ${plural(withData.length, 'subject')} safe`}
              </FrostChip>
            )}
            <FrostChip>
              <span className="tnum">
                {overall.attended} / {overall.held} periods
              </span>
            </FrostChip>
          </div>
          <TrendChart points={trend} cutoff={cutoff} rounding={rounding} />
        </>
      }
    >
      {pending > 0 && (
        <Link to="/pending" className="press card mb-3 flex min-h-14 items-center gap-3 px-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-warn-soft text-warn">
            <Icon name="alert" size={19} />
          </span>
          <span className="flex-1 text-[15px] font-medium">{plural(pending, 'unconfirmed day')} not counted</span>
          <Icon name="arrowRight" size={18} className="text-muted" />
        </Link>
      )}
      {examDatesMissing(data.semester) && (
        <Link to="/settings#semester" className="press card mb-3 flex min-h-14 items-center gap-3 px-4">
          <span className="flex size-9 items-center justify-center rounded-full bg-raised">
            <Icon name="calendar" size={19} />
          </span>
          <span className="flex-1 text-[15px] font-medium">Exam dates not set</span>
          <span className="text-sm text-muted">Add</span>
          <Icon name="arrowRight" size={18} className="text-muted" />
        </Link>
      )}

      {/* Eligibility per window; also a second way to switch windows */}
      <div className="card grid grid-cols-3 gap-1 p-1.5">
        {WINDOWS.map((w) => {
          const ok = summary[w];
          const examDate = data.semester[EXAM_DATE_KEY[w]];
          const closed = !!examDate && today > examDate;
          return (
            <button
              key={w}
              type="button"
              onClick={() => setWin(w)}
              aria-pressed={win === w}
              className={cx('press rounded-[1rem] px-3 py-3 text-left', win === w ? 'bg-raised' : 'hover:bg-raised/60')}
            >
              <div className="flex items-center justify-between gap-1">
                <span className="text-sm font-semibold tracking-[-0.015em]">{WINDOW_SHORT[w]}</span>
                {ok === null ? (
                  <span className="size-6 text-center text-muted" aria-label="No data">
                    –
                  </span>
                ) : (
                  <span
                    className={cx('inline-flex size-6 items-center justify-center rounded-full', ok ? 'bg-safe-soft text-safe' : 'bg-short-soft text-short')}
                    aria-label={ok ? 'Eligible' : 'Not eligible'}
                  >
                    <Icon name={ok ? 'check' : 'x'} size={14} strokeWidth={2.2} />
                  </span>
                )}
              </div>
              <div className="mt-1.5 text-xs text-muted tnum">
                {closed ? 'Final' : examDate ? `${w === now ? 'Now · ' : ''}${formatDate(examDate, 'dm')}` : 'Date not set'}
              </div>
            </button>
          );
        })}
      </div>

      {reports.length === 0 ? (
        <div className="mt-6">
          <Empty title="No tracked subjects">
            Add subjects and choose your electives in{' '}
            <Link to="/settings" className="text-accent underline underline-offset-4">
              Settings
            </Link>
            .
          </Empty>
        </div>
      ) : (
        <>
          <Section title="Subjects" description={`Bigger bubbles have had more periods. The ring fills to your attendance. Tap one for details.`}>
            <div className="card px-3 py-4">
              <SubjectBubbles reports={reports} win={win} rounding={rounding} onPick={pick} />
              <div className="mt-3 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-muted">
                {(['safe', 'borderline', 'short'] as const).map((s) => (
                  <span key={s} className="inline-flex items-center gap-1.5">
                    <span className={cx('size-2 rounded-full', STATUS_DOT[s])} />
                    {STATUS_TEXT[s]}
                  </span>
                ))}
              </div>
            </div>
          </Section>

          <ul className="mt-4 space-y-2.5">
            {reports.map((r) => (
              <SubjectRow key={r.subject.id} report={r} win={win} rounding={rounding} open={open === r.subject.id} onToggle={() => setOpen(open === r.subject.id ? null : r.subject.id)} />
            ))}
          </ul>
        </>
      )}
    </Screen>
  );
}

function SubjectRow({ report, win, rounding, open, onToggle }: { report: SubjectReport; win: WindowKey; rounding: boolean; open: boolean; onToggle: () => void }) {
  const { subject } = report;
  const w = report.windows[win];
  const status = w.stats.status;
  const pct = w.stats.pct;

  return (
    <li id={`subject-${subject.id}`} className="card scroll-mt-24 overflow-hidden">
      <button type="button" onClick={onToggle} aria-expanded={open} className="flex w-full items-center gap-3 p-4 text-left">
        <SubjectBar subject={subject} className="my-0.5" />
        <div className="min-w-0 flex-1">
          <div className="line-clamp-2 text-[16px] leading-tight font-semibold tracking-[-0.02em]">{subject.name}</div>
          <div className="mt-0.5 text-[13px] leading-snug text-muted">{w.closed ? closedVerdict(w) : advice(w)}</div>
        </div>
        <div className="text-right">
          <Figure value={pct} rounding={rounding} animate={false} className={cx('text-[1.6rem] leading-none font-normal tracking-[-0.04em]', STATUS_FG[status])} />
          <div className="mt-1 text-xs text-muted tnum">
            {w.attended}/{w.held}
          </div>
        </div>
        <Icon name="arrowRight" size={18} className={cx('shrink-0 text-muted transition-transform duration-300 ease-[var(--ease-out-expo)]', open && 'rotate-90')} />
      </button>

      {/* Progress against the cutoff */}
      <div className="relative mx-4 mb-4 h-1.5 rounded-full bg-raised">
        <div
          className={cx('h-full rounded-full transition-[width] duration-700 ease-[var(--ease-out-expo)]', STATUS_DOT[status])}
          style={{ width: `${Math.min(100, pct ?? 0)}%` }}
        />
        <span aria-hidden="true" className="absolute -top-1 h-3.5 w-0.5 rounded-full bg-fg/70" style={{ left: `${w.cutoff}%` }} />
      </div>

      <div className="collapse" data-open={open}>
        <div>
          <div className="space-y-2.5 border-t border-line px-4 pt-3.5 pb-4 text-sm">
            <div className="flex flex-wrap items-center gap-2">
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
              <span className="text-muted">
                need {w.cutoff}%{rounding && ' (rounded)'}
                {subject.code && ` · ${subject.code}`}
              </span>
            </div>

            {w.gap === 'no-int1' ? (
              <p className="text-muted">
                Internal 2 starts after the{' '}
                <Link to="/settings#semester" className="text-accent underline underline-offset-4">
                  Internal 1 date is set
                </Link>
                .
              </p>
            ) : (
              !w.closed &&
              !w.dateSet && (
                <p className="text-muted">
                  <Link to="/settings#semester" className="text-accent underline underline-offset-4">
                    Set the exam date
                  </Link>{' '}
                  to see a projection.
                </p>
              )
            )}
            {w.projection && <p>{projectionText(w)}</p>}
            {w.closed && w.range?.to && <p className="text-muted tnum">Window closed on {formatDate(w.range.to)}. Final figure.</p>}
            {w.baseline && (
              <p className="text-muted tnum">
                Synced with the portal as of {formatDate(w.baseline.asOfDate)} ({w.baseline.attended}/{w.baseline.held})
              </p>
            )}

            <div className="flex gap-2 pt-1">
              {WINDOWS.filter((k) => k !== win).map((k) => {
                const o = report.windows[k];
                return (
                  <span key={k} className="inline-flex items-center gap-1.5 rounded-full bg-raised px-3 py-1.5 text-[13px]">
                    <span className="text-muted">{WINDOW_SHORT[k]}</span>
                    <span className={cx('font-semibold tnum', STATUS_FG[o.stats.status])}>{formatPct(o.stats.pct, rounding)}</span>
                  </span>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </li>
  );
}

function rangeText(range: ReturnType<typeof windowRange>, win: WindowKey): string {
  if (!range) return win === 'int2' ? 'Starts after the Internal 1 date is set' : 'Starts at your first logged day';
  return range.to ? `${formatDate(range.from)} – ${formatDate(range.to)}` : `From ${formatDate(range.from)}`;
}

function closedVerdict(w: WindowReport): string {
  if (w.eligible === null) return 'No classes held';
  return w.eligible ? 'Eligible · final' : 'Not eligible · final';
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
