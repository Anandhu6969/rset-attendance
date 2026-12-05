import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  dayState,
  defaultEntries,
  entrySubject,
  inSemester,
  isGroupRef,
  isSwapped,
  pauseFor,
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
import { Icon, type IconName } from '../components/icons';
import {
  Button,
  CtaButton,
  FrostChip,
  HeroBar,
  HeroTitle,
  IconButton,
  Pill,
  Screen,
  Segmented,
  Sheet,
  Stepper,
  SubjectBar,
  SubjectDot,
  cx,
  inputClass,
  plural,
} from '../components/ui';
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
  const paused = pauseFor(date, data);
  const state = dayState(date, data, today);
  const pending = isHome ? pendingDays(data, today) : [];
  const confirmed = !!rec?.confirmed;
  const counted = cur.entries.filter((e) => e.status !== 'cancelled');
  const heldCount = counted.reduce((n, e) => n + e.weight, 0);
  const attendedCount = counted.filter((e) => e.status === 'present').reduce((n, e) => n + e.weight, 0);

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

  const go = (d: DateStr) => navigate(d === today ? '/' : `/day/${d}`);
  // Stepping day by day stays inside the semester (a date outside it can still be opened from the calendar).
  const start = semesterStart(data);
  const end = data.semester.semEndDate;
  const canGoBack = !start || date > start;
  const canGoForward = !end || date < end;

  // ── Primary action ──
  let primary: { label: string; onClick?: () => void; icon: IconName } = { label: '', icon: 'check' };
  if (dirty) primary = { label: isFuture && !cur.holiday ? 'Save plan' : 'Save day', onClick: () => persist(cur, 'Saved'), icon: 'check' };
  else if (cur.holiday) primary = { label: 'Holiday — nothing counts', icon: 'holiday' };
  else if (confirmed) primary = { label: 'Confirmed', icon: 'check' };
  else if (cur.entries.length === 0) primary = { label: 'No classes', icon: 'minus' };
  else if (isFuture) primary = { label: 'Can confirm on the day', icon: 'arrowRight' };
  else primary = { label: 'All as per timetable', onClick: () => persist(cur, `${formatDate(date)} confirmed`), icon: 'check' };

  return (
    <Screen
      dock={
        <div className="flex flex-col gap-2">
          <div className="flex gap-2">
            {!cur.holiday && (
              <Button size="sm" variant="surface" icon="holiday" className="flex-1" onClick={() => persist({ ...cur, holiday: true }, `${formatDate(date)} marked as holiday`)}>
                Holiday
              </Button>
            )}
            <Button size="sm" variant="surface" icon="plus" className="flex-1" onClick={() => setExtraOpen(true)} disabled={cur.holiday}>
              Extra period
            </Button>
            {dirty && (
              <Button size="sm" variant="surface" onClick={() => setDraft(null)}>
                Undo
              </Button>
            )}
          </div>
          <CtaButton label={primary.label} icon={primary.icon} tone={primary.onClick ? 'ink' : 'quiet'} disabled={!primary.onClick} onClick={primary.onClick} />
        </div>
      }
      hero={
        <>
          <HeroBar
            back={isHome ? undefined : '/calendar'}
            title={<span className="tnum">{formatDate(date)}</span>}
            actions={
              <>
                <IconButton
                  tone="frost"
                  icon="arrowLeft"
                  label={canGoBack ? 'Previous day' : 'This is the first day of the semester'}
                  disabled={!canGoBack}
                  onClick={() => go(addDays(date, -1))}
                />
                <IconButton
                  tone="frost"
                  icon="arrowRight"
                  label={canGoForward ? 'Next day' : 'This is the last day of the semester'}
                  disabled={!canGoForward}
                  onClick={() => go(addDays(date, 1))}
                />
              </>
            }
          />
          <HeroTitle>{date === today ? 'Today' : WEEKDAY_LONG[weekday(date)]}</HeroTitle>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <DayStateChip state={state} isFuture={isFuture} isToday={date === today} hasRecord={!!rec} />
            {!cur.holiday && cur.entries.length > 0 && (
              <FrostChip>
                <span className="tnum">
                  {plural(heldCount, 'period')} · {attendedCount} attended
                </span>
              </FrostChip>
            )}
          </div>
        </>
      }
    >
      {pending.length > 0 && (
        <Link to="/pending" className="press card mb-4 flex min-h-16 items-center gap-3 px-4 py-3">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-warn-soft text-warn">
            <Icon name="alert" />
          </span>
          <span className="flex-1">
            <span className="block text-[15px] font-semibold tracking-[-0.015em]">{plural(pending.length, 'day')} unconfirmed</span>
            <span className="block text-sm text-muted">Not counted yet</span>
          </span>
          <span className="flex items-center gap-1 text-sm font-semibold">
            Review <Icon name="arrowRight" size={18} />
          </span>
        </Link>
      )}

      {!inSemester(date, data) && <Notice>{outsideText(date, start, end)}</Notice>}
      {paused && (
        <Notice tone="paused">
          <strong className="font-semibold">Attendance paused{paused.label ? `: ${paused.label}` : ''}.</strong> Nothing on this day counts.
        </Notice>
      )}

      <div className="card mb-4 flex items-center gap-3 py-2 pr-2 pl-4">
        <label htmlFor="follows" className="text-sm font-medium text-muted">
          Timetable
        </label>
        <select
          id="follows"
          className={cx(inputClass, 'min-h-11 w-auto flex-1 font-medium')}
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
        <div className="card px-6 py-9 text-center">
          <Icon name="holiday" size={34} className="mx-auto text-accent" />
          <p className="mt-3 text-lg font-semibold tracking-[-0.02em]">Holiday</p>
          <p className="mt-1 text-sm text-muted">Every period on this day is treated as not held.</p>
          <Button className="mt-5" size="sm" onClick={() => edit((d) => void (d.holiday = false))}>
            Not a holiday
          </Button>
        </div>
      ) : cur.entries.length === 0 ? (
        <div className="rounded-[1.375rem] border border-dashed border-muted/35 px-6 py-9 text-center">
          <p className="font-semibold">No classes on {WEEKDAY_LONG[cur.followsDay ?? weekday(date)]}</p>
          <p className="mt-1 text-sm text-muted">If college is working, pick whose timetable it follows above, or add an extra period.</p>
        </div>
      ) : (
        <ol className="space-y-2.5">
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

      {isFuture && !cur.holiday && cur.entries.length > 0 && (
        <p className="mt-3 px-1 text-sm text-muted">Future days are saved as a plan and confirmed on the day.</p>
      )}

      {(confirmed || rec) && !dirty && (
        <button
          type="button"
          className="mt-6 px-1 text-sm text-muted underline underline-offset-4 hover:text-fg"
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
      <div aria-hidden="true" className="h-32" />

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
    </Screen>
  );
}

function outsideText(date: DateStr, start: DateStr | null, end: DateStr | null): string {
  if (!start) return 'No semester start yet: the first day you confirm becomes the start. You can also set it in Settings.';
  if (date < start) return `Before the semester start (${formatDate(start)}), so nothing on this day counts. Use Portal sync in Settings for earlier attendance.`;
  return `After the semester end (${formatDate(end ?? date)}), so nothing on this day counts.`;
}

function Notice({ children, tone = 'muted' }: { children: React.ReactNode; tone?: 'muted' | 'paused' }) {
  return (
    <p className={cx('mb-4 rounded-[1.375rem] px-5 py-4 text-sm leading-snug', tone === 'paused' ? 'bg-paused-soft text-paused' : 'card text-muted')}>
      {children}
    </p>
  );
}

/** Day state as a frosted chip on the gradient. */
function DayStateChip({ state, isFuture, isToday, hasRecord }: { state: ReturnType<typeof dayState>; isFuture: boolean; isToday: boolean; hasRecord: boolean }) {
  switch (state) {
    case 'confirmed':
      return <FrostChip icon="check">Confirmed</FrostChip>;
    case 'holiday':
      return <FrostChip icon="holiday">Holiday</FrostChip>;
    case 'paused':
      return <FrostChip icon="pause">Paused</FrostChip>;
    case 'pending':
      return <FrostChip icon="alert">Not confirmed</FrostChip>;
    case 'noclass':
      return <FrostChip>No classes</FrostChip>;
    case 'outside':
      return <FrostChip>Outside semester</FrostChip>;
    case 'upcoming':
      if (isToday) return <FrostChip>Not confirmed yet</FrostChip>;
      return <FrostChip>{isFuture && hasRecord ? 'Planned' : 'Upcoming'}</FrostChip>;
  }
}

/** Day state as a pill on light surfaces (calendar legend, lists). */
export function DayStatePill({ state, isFuture, isToday, hasRecord }: { state: ReturnType<typeof dayState>; isFuture: boolean; isToday: boolean; hasRecord: boolean }) {
  switch (state) {
    case 'confirmed':
      return <Pill tone="bg-safe-soft text-safe" icon="check">Confirmed</Pill>;
    case 'holiday':
      return <Pill tone="bg-raised text-fg" icon="holiday">Holiday</Pill>;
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
  const time = entry.start ? `${entry.start}${entry.end ? `–${entry.end}` : ''}` : null;

  return (
    <li className={cx('card p-3.5 transition-shadow', swapped && 'ring-1 ring-accent/45')}>
      <div className="flex items-center gap-3">
        <SubjectBar subject={actualSubject} className={cx('my-0.5', cancelled && 'opacity-35')} />
        <div className={cx('min-w-0 flex-1 transition-opacity', cancelled && 'opacity-55')}>
          {unresolvedGroup ? (
            <div className="text-[15px]">
              <span className="font-semibold">{groupLabel(unresolvedGroup)}</span>
              <Link to="/settings#electives" className="ml-2 text-sm text-warn underline underline-offset-4">
                Choose your elective
              </Link>
            </div>
          ) : (
            <div className={cx('truncate text-[16px] font-semibold tracking-[-0.02em]', !actualSubject && 'text-muted italic')}>
              {actualSubject ? actualSubject.short || actualSubject.name : entry.scheduledRef ?? 'No subject'}
            </div>
          )}
          <div className="mt-0.5 flex flex-wrap gap-x-2 text-[13px] text-muted tnum">
            <span>{entry.extra ? 'Extra period' : `P${entry.period}`}</span>
            {time && <span>{time}</span>}
            {entry.weight !== 1 && <span>counts as {entry.weight}</span>}
            {actualSubject && !actualSubject.tracked && <span>not tracked</span>}
          </div>
          {swapped && (
            <div className="mt-0.5 flex items-center gap-1 text-[13px] font-medium text-accent">
              <Icon name="swap" size={14} />
              Swapped from {scheduledSubject?.short ?? (entry.scheduledRef ? groupLabel(entry.scheduledRef) : '—')}
            </div>
          )}
        </div>
        {entry.extra ? (
          <IconButton icon="trash" label="Remove extra period" tone="raised" onClick={onRemove} />
        ) : (
          <IconButton
            icon="swap"
            label="Swapped — another teacher took this period"
            tone={swapOpen || swapped ? 'ink' : 'raised'}
            onClick={onToggleSwap}
            aria-expanded={swapOpen}
          />
        )}
      </div>

      <div className="mt-3">
        <Segmented label={`Status for period ${entry.period}`} value={entry.status} options={STATUS_OPTIONS} onChange={onStatus} />
      </div>

      <div className="collapse" data-open={swapOpen}>
        <div>
          <div className="mt-3 border-t border-line pt-3">
            <p className="mb-2.5 text-sm text-muted">Which subject did this period count for?</p>
            <div className="flex flex-wrap gap-2">
              {subjects.map((s) => {
                const on = (actual ?? '') === s.id;
                return (
                  <button
                    key={s.id}
                    type="button"
                    tabIndex={swapOpen ? 0 : -1}
                    onClick={() => onSwap(s.id)}
                    aria-pressed={on}
                    className={cx('press inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium', on ? 'bg-ink text-on-ink' : 'bg-raised text-fg hover:bg-line')}
                  >
                    <SubjectDot color={s.color} />
                    {s.short || s.name}
                    {s.id === resolved && <span className={cx('text-xs', on ? 'opacity-70' : 'text-muted')}>(scheduled)</span>}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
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
        <CtaButton
          label="Add period"
          icon="plus"
          tone={sid ? 'ink' : 'quiet'}
          disabled={!sid}
          onClick={() => {
            if (sid) onAdd(sid, status, weight);
            setSid(null);
            setStatus('present');
            setWeight(1);
          }}
        />
      }
    >
      <p className="mb-2.5 text-sm font-medium text-muted">Subject</p>
      <div className="flex flex-wrap gap-2">
        {subjects.map((s) => (
          <button
            key={s.id}
            type="button"
            aria-pressed={sid === s.id}
            onClick={() => setSid(s.id)}
            className={cx('press inline-flex min-h-10 items-center gap-2 rounded-full px-3.5 text-sm font-medium', sid === s.id ? 'bg-ink text-on-ink' : 'bg-raised hover:bg-line')}
          >
            <SubjectDot color={s.color} />
            {s.short || s.name}
          </button>
        ))}
      </div>
      <p className="mt-6 mb-2.5 text-sm font-medium text-muted">Were you there?</p>
      <Segmented
        label="Attendance"
        value={status}
        onChange={setStatus}
        options={[
          { value: 'present', label: 'Present', tone: 'safe' },
          { value: 'absent', label: 'Absent', tone: 'short' },
        ]}
      />
      <div className="mt-6 flex items-center justify-between">
        <span className="text-sm font-medium text-muted">Counts as</span>
        <Stepper label="periods" value={weight} min={1} max={6} onChange={setWeight} />
      </div>
    </Sheet>
  );
}
