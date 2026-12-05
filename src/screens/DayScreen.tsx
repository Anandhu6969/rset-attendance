import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  dayState,
  defaultEntries,
  entrySubject,
  inSemester,
  isGroupRef,
  isSwapped,
  pauseOn,
  pendingDays,
  semesterStart,
  resolveRef,
  type DayEntry,
  type DayRecord,
  type EntryStatus,
  type Subject,
} from '../lib/attendance';
import { addDays, formatDate, weekday, WEEKDAY_LONG, type DateStr } from '../lib/dates';
import { useData } from '../data/store';
import { deleteDay, saveDay } from '../data/repo';
import { notify } from '../data/notify';
import { Icon } from '../components/icons';
import { Button, IconButton, Page, Pill, Segmented, Sheet, Stepper, SubjectDot, SubjectLabel, cx, inputClass, plural } from '../components/ui';
import { groupLabel } from './labels';

interface Draft {
  holiday: boolean;
  followsDay: number | null;
  entries: DayEntry[];
}

const STATUS_OPTIONS: Array<{ value: EntryStatus; label: string; tone: 'safe' | 'short' | 'muted' }> = [
  { value: 'present', label: 'Present', tone: 'safe' },
  { value: 'absent', label: 'Absent', tone: 'short' },
  { value: 'cancelled', label: 'Cancelled', tone: 'muted' },
];

export function DayScreen({ date, isHome = false }: { date: DateStr; isHome?: boolean }) {
  const store = useData();
  const { uid, data, today } = store;
  const navigate = useNavigate();
  const rec: DayRecord | undefined = data.days[date];
  const subjectsById = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);

  const base: Draft = useMemo(
    () =>
      rec
        ? { holiday: rec.holiday, followsDay: rec.followsDay, entries: rec.entries.length || rec.holiday ? rec.entries : defaultEntries(date, data.timetables, rec.followsDay) }
        : { holiday: false, followsDay: null, entries: defaultEntries(date, data.timetables) },
    [rec, date, data.timetables],
  );
  const [draft, setDraft] = useState<Draft | null>(null);
  const [swapIndex, setSwapIndex] = useState<number | null>(null);
  const [extraOpen, setExtraOpen] = useState(false);

  const cur = draft ?? base;
  const dirty = draft !== null && JSON.stringify(draft) !== JSON.stringify(base);
  const isFuture = date > today;
  const paused = pauseOn(date, data.pauses);
  const state = dayState(date, data, today);
  const pending = isHome ? pendingDays(data, today) : [];
  const confirmed = !!rec?.confirmed;
  const counted = cur.entries.filter((e) => e.status !== 'cancelled');

  const edit = (fn: (d: Draft) => void) => {
    const next = structuredClone(cur);
    fn(next);
    setDraft(next);
  };

  const persist = (d: Draft, message: string) => {
    // A non-holiday future day is saved as an unconfirmed plan, so it is never counted until confirmed.
    const record: DayRecord = { date, confirmed: d.holiday || !isFuture, holiday: d.holiday, followsDay: d.followsDay, entries: d.entries };
    saveDay(uid, record);
    setDraft(null);
    setSwapIndex(null);
    notify(message, 'success');
  };

  const setFollows = (value: number | null) =>
    edit((d) => {
      d.followsDay = value;
      d.entries = [...defaultEntries(date, data.timetables, value), ...d.entries.filter((e) => e.extra)];
    });

  const title = date === today ? 'Today' : formatDate(date, { weekday: 'short', day: 'numeric', month: 'short' });
  const go = (d: DateStr) => navigate(d === today ? '/' : `/day/${d}`);

  // ── Primary action ──
  let primary: { label: string; onClick?: () => void; disabled?: boolean; icon?: 'check' } = { label: '' };
  if (dirty) primary = { label: isFuture && !cur.holiday ? 'Save plan' : 'Save day', icon: 'check', onClick: () => persist(cur, 'Saved') };
  else if (cur.holiday) primary = { label: 'Holiday — nothing counts', disabled: true };
  else if (confirmed) primary = { label: 'Confirmed', icon: 'check', disabled: true };
  else if (cur.entries.length === 0) primary = { label: 'No classes', disabled: true };
  else if (isFuture) primary = { label: 'Can confirm on the day', disabled: true };
  else primary = { label: 'All as per timetable', icon: 'check', onClick: () => persist(cur, `${formatDate(date)} confirmed`) };

  return (
    <Page
      title={title}
      back={isHome ? undefined : '/calendar'}
      actions={
        <>
          <IconButton icon="left" label="Previous day" onClick={() => go(addDays(date, -1))} />
          <IconButton icon="right" label="Next day" onClick={() => go(addDays(date, 1))} />
        </>
      }
    >
      <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
        <span>{formatDate(date, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</span>
        <DayStatePill state={state} isFuture={isFuture} isToday={date === today} hasRecord={!!rec} />
      </div>

      {pending.length > 0 && (
        <Link
          to="/pending"
          className="mt-4 flex min-h-12 items-center gap-3 rounded-2xl border border-warn/40 bg-warn-soft px-4 py-3 text-warn"
        >
          <Icon name="alert" />
          <span className="flex-1 text-[15px] font-medium">
            {plural(pending.length, 'day')} unconfirmed — not counted yet
          </span>
          <span className="text-sm font-semibold">Review</span>
          <Icon name="right" size={18} />
        </Link>
      )}

      {!inSemester(date, data) && <Notice>{outsideText(date, semesterStart(data), data.semester.semEndDate)}</Notice>}
      {paused && (
        <Notice tone="paused">
          <strong className="font-semibold">Attendance paused{paused.label ? `: ${paused.label}` : ''}.</strong> Nothing on this day counts.
        </Notice>
      )}

      <div className="mt-5 flex items-center gap-3">
        <label htmlFor="follows" className="text-sm text-muted">
          Timetable
        </label>
        <select
          id="follows"
          className={cx(inputClass, 'w-auto flex-1')}
          value={cur.followsDay ?? ''}
          onChange={(e) => setFollows(e.target.value ? Number(e.target.value) : null)}
        >
          <option value="">{WEEKDAY_LONG[weekday(date)]}’s own</option>
          {[1, 2, 3, 4, 5, 6].filter((d) => d !== weekday(date)).map((d) => (
            <option key={d} value={d}>
              Follows {WEEKDAY_LONG[d]}
            </option>
          ))}
        </select>
      </div>

      {cur.holiday ? (
        <div className="mt-5 rounded-2xl border border-line bg-surface px-5 py-6 text-center">
          <Icon name="sun" size={28} className="mx-auto text-muted" />
          <p className="mt-2 font-medium">Holiday</p>
          <p className="mt-1 text-sm text-muted">Every period on this day is treated as not held.</p>
          <Button className="mt-4" size="sm" onClick={() => edit((d) => void (d.holiday = false))}>
            Not a holiday
          </Button>
        </div>
      ) : cur.entries.length === 0 ? (
        <div className="mt-5 rounded-2xl border border-dashed border-line px-5 py-8 text-center">
          <p className="font-medium">No classes on {WEEKDAY_LONG[cur.followsDay ?? weekday(date)]}</p>
          <p className="mt-1 text-sm text-muted">If college is working, pick whose timetable it follows above, or add an extra period.</p>
        </div>
      ) : (
        <ol className="mt-4 space-y-2.5">
          {cur.entries.map((e, i) => (
            <EntryRow
              key={`${e.period}-${i}`}
              entry={e}
              subjects={data.subjects}
              subjectsById={subjectsById}
              resolved={resolveRef(e.scheduledRef, data.subjects, data.electiveChoices)}
              actual={entrySubject(e, data)}
              swapOpen={swapIndex === i}
              onToggleSwap={() => setSwapIndex(swapIndex === i ? null : i)}
              onStatus={(s) => edit((d) => void (d.entries[i].status = s))}
              onSwap={(sid) => {
                edit((d) => {
                  const scheduled = resolveRef(e.scheduledRef, data.subjects, data.electiveChoices);
                  d.entries[i].actualSubjectId = sid === scheduled ? null : sid;
                  if (d.entries[i].status === 'cancelled') d.entries[i].status = 'present';
                });
                setSwapIndex(null);
              }}
              onRemove={() => edit((d) => void d.entries.splice(i, 1))}
            />
          ))}
        </ol>
      )}

      {!cur.holiday && cur.entries.length > 0 && (
        <p className="mt-3 text-sm text-muted">
          {plural(counted.reduce((n, e) => n + e.weight, 0), 'period')} held ·{' '}
          {counted.filter((e) => e.status === 'present').reduce((n, e) => n + e.weight, 0)} attended
          {isFuture && !cur.holiday && ' · future days are saved as a plan and confirmed on the day'}
        </p>
      )}

      {(confirmed || rec) && !dirty && (
        <button
          type="button"
          className="mt-6 text-sm text-muted underline underline-offset-4 hover:text-fg"
          onClick={() => {
            if (confirm('Clear everything logged for this day? It will go back to the timetable default and count as unconfirmed.')) {
              deleteDay(uid, date);
              setDraft(null);
            }
          }}
        >
          Reset this day
        </button>
      )}

      {/* Room for the docked action bar */}
      <div aria-hidden="true" className="h-36" />

      {/* Action bar, docked above the tab bar */}
      <div className="fixed inset-x-0 bottom-[calc(4rem+env(safe-area-inset-bottom))] z-30 border-t border-line bg-bg/95 backdrop-blur-md">
        <div className="mx-auto flex max-w-xl flex-col gap-2 px-4 py-3">
          <div className="flex gap-2">
            {!cur.holiday && (
              <Button size="sm" icon="sun" className="flex-1" onClick={() => persist({ ...cur, holiday: true }, `${formatDate(date)} marked as holiday`)}>
                Holiday
              </Button>
            )}
            <Button size="sm" icon="plus" className="flex-1" onClick={() => setExtraOpen(true)} disabled={cur.holiday}>
              Extra period
            </Button>
            {dirty && (
              <Button size="sm" variant="ghost" onClick={() => setDraft(null)}>
                Undo
              </Button>
            )}
          </div>
          <Button size="lg" variant={primary.onClick ? 'primary' : 'secondary'} icon={primary.icon} disabled={primary.disabled} onClick={primary.onClick}>
            {primary.label}
          </Button>
        </div>
      </div>

      <ExtraPeriodSheet
        open={extraOpen}
        subjects={data.subjects}
        onClose={() => setExtraOpen(false)}
        onAdd={(sid, status, weight) => {
          edit((d) => {
            const nextPeriod = Math.max(0, ...d.entries.map((x) => x.period)) + 1;
            d.entries.push({ period: nextPeriod, scheduledRef: null, actualSubjectId: sid, status, weight, extra: true });
          });
          setExtraOpen(false);
        }}
      />
    </Page>
  );
}

function outsideText(date: DateStr, start: DateStr | null, end: DateStr | null): string {
  if (!start) return 'No semester start yet: the first day you confirm becomes the start. You can also set it in Settings.';
  if (date < start) return `Before the semester start (${formatDate(start)}), so nothing on this day counts. Use Portal sync in Settings for earlier attendance.`;
  return `After the semester end (${formatDate(end ?? date)}), so nothing on this day counts.`;
}

function Notice({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'paused' }) {
  return (
    <p
      className={cx(
        'mt-4 rounded-2xl border px-4 py-3 text-sm',
        tone === 'paused' ? 'border-paused/40 bg-paused-soft text-paused' : 'border-line bg-surface text-muted',
      )}
    >
      {children}
    </p>
  );
}

export function DayStatePill({ state, isFuture, isToday, hasRecord }: { state: ReturnType<typeof dayState>; isFuture: boolean; isToday: boolean; hasRecord: boolean }) {
  switch (state) {
    case 'confirmed':
      return <Pill tone="bg-safe-soft text-safe" icon="check">Confirmed</Pill>;
    case 'holiday':
      return <Pill tone="bg-raised text-fg" icon="sun">Holiday</Pill>;
    case 'paused':
      return <Pill tone="bg-paused-soft text-paused" icon="pause">Paused</Pill>;
    case 'pending':
      return <Pill tone="bg-warn-soft text-warn" icon="alert">Not confirmed</Pill>;
    case 'noclass':
      return <Pill tone="bg-raised text-muted">No classes</Pill>;
    case 'outside':
      return <Pill tone="bg-raised text-muted">Outside semester</Pill>;
    case 'upcoming':
      if (isToday) return <Pill tone="bg-accent-soft text-accent">Not confirmed yet</Pill>;
      return <Pill tone="bg-raised text-muted">{isFuture && hasRecord ? 'Planned' : 'Upcoming'}</Pill>;
  }
}

function EntryRow({
  entry,
  subjects,
  subjectsById,
  resolved,
  actual,
  swapOpen,
  onToggleSwap,
  onStatus,
  onSwap,
  onRemove,
}: {
  entry: DayEntry;
  subjects: Subject[];
  subjectsById: Map<string, Subject>;
  resolved: string | null;
  actual: string | null;
  swapOpen: boolean;
  onToggleSwap: () => void;
  onStatus: (s: EntryStatus) => void;
  onSwap: (subjectId: string) => void;
  onRemove: () => void;
}) {
  const swapped = isSwapped(entry);
  const actualSubject = actual ? subjectsById.get(actual) : undefined;
  const scheduledSubject = resolved ? subjectsById.get(resolved) : undefined;
  const unresolvedGroup = !resolved && isGroupRef(entry.scheduledRef, subjects) ? entry.scheduledRef : null;
  const cancelled = entry.status === 'cancelled';

  return (
    <li className={cx('rounded-2xl border bg-surface p-3', swapped ? 'border-accent/50' : 'border-line')}>
      <div className="flex items-start gap-3">
        <div className="w-12 shrink-0 pt-0.5 text-center">
          <div className="text-[15px] font-semibold">{entry.extra ? 'Extra' : `P${entry.period}`}</div>
          {entry.start && <div className="text-xs text-muted tabular-nums">{entry.start}</div>}
        </div>
        <div className={cx('min-w-0 flex-1 pt-0.5', cancelled && 'opacity-55')}>
          {swapped ? (
            <>
              <div className="flex items-center gap-1.5 text-sm text-muted">
                <span className="truncate line-through decoration-muted/60">
                  {scheduledSubject?.short ?? (entry.scheduledRef ? groupLabel(entry.scheduledRef) : '—')}
                </span>
                <Icon name="right" size={14} />
                <span className="font-medium text-accent">Swapped</span>
              </div>
              <div className="text-[15px] font-medium">
                <SubjectLabel subject={actualSubject} />
              </div>
            </>
          ) : unresolvedGroup ? (
            <div className="text-[15px]">
              <span className="font-medium">{groupLabel(unresolvedGroup)}</span>
              <Link to="/settings#electives" className="ml-2 text-sm text-warn underline underline-offset-4">
                Choose your elective
              </Link>
            </div>
          ) : (
            <div className="text-[15px] font-medium">
              <SubjectLabel subject={actualSubject} fallback={entry.scheduledRef ?? 'No subject'} />
            </div>
          )}
          <div className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-muted">
            {entry.weight !== 1 && <span>counts as {entry.weight}</span>}
            {actualSubject && !actualSubject.tracked && <span>not tracked</span>}
          </div>
        </div>
        {entry.extra ? (
          <IconButton icon="trash" label="Remove extra period" onClick={onRemove} className="-mt-1 -mr-1" />
        ) : (
          <IconButton
            icon="swap"
            label="Swapped — another teacher took this period"
            onClick={onToggleSwap}
            aria-expanded={swapOpen}
            className={cx('-mt-1 -mr-1', (swapOpen || swapped) && 'bg-accent-soft text-accent')}
          />
        )}
      </div>

      <div className="mt-2.5">
        <Segmented label={`Status for period ${entry.period}`} value={entry.status} options={STATUS_OPTIONS} onChange={onStatus} />
      </div>

      {swapOpen && (
        <div className="mt-3 border-t border-line pt-3">
          <p className="mb-2 text-sm text-muted">Which subject did this period count for?</p>
          <div className="flex flex-wrap gap-2">
            {subjects.map((s) => {
              const on = (actual ?? '') === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => onSwap(s.id)}
                  aria-pressed={on}
                  className={cx(
                    'inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm',
                    on ? 'border-accent bg-accent-soft text-fg' : 'border-line bg-raised text-fg hover:border-muted/50',
                  )}
                >
                  <SubjectDot color={s.color} />
                  {s.short || s.name}
                  {s.id === resolved && <span className="text-xs text-muted">(scheduled)</span>}
                </button>
              );
            })}
          </div>
        </div>
      )}
    </li>
  );
}

function ExtraPeriodSheet({
  open,
  subjects,
  onClose,
  onAdd,
}: {
  open: boolean;
  subjects: Subject[];
  onClose: () => void;
  onAdd: (subjectId: string, status: EntryStatus, weight: number) => void;
}) {
  const [sid, setSid] = useState<string | null>(null);
  const [status, setStatus] = useState<EntryStatus>('present');
  const [weight, setWeight] = useState(1);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Add an extra period"
      footer={
        <Button
          variant="primary"
          size="lg"
          className="w-full"
          disabled={!sid}
          onClick={() => {
            if (sid) onAdd(sid, status, weight);
            setSid(null);
            setStatus('present');
            setWeight(1);
          }}
        >
          Add period
        </Button>
      }
    >
      <p className="mb-2 text-sm text-muted">Subject</p>
      <div className="flex flex-wrap gap-2">
        {subjects.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={sid === s.id}
            onClick={() => setSid(s.id)}
            className={cx(
              'inline-flex min-h-10 items-center gap-2 rounded-full border px-3 text-sm',
              sid === s.id ? 'border-accent bg-accent-soft' : 'border-line bg-raised hover:border-muted/50',
            )}
          >
            <SubjectDot color={s.color} />
            {s.short || s.name}
          </button>
        ))}
      </div>
      <p className="mt-5 mb-2 text-sm text-muted">Were you there?</p>
      <Segmented
        label="Attendance"
        value={status}
        onChange={setStatus}
        options={[
          { value: 'present', label: 'Present', tone: 'safe' },
          { value: 'absent', label: 'Absent', tone: 'short' },
        ]}
      />
      <div className="mt-5 flex items-center justify-between">
        <span className="text-sm text-muted">Counts as</span>
        <Stepper label="periods" value={weight} min={1} max={6} onChange={setWeight} />
      </div>
    </Sheet>
  );
}

