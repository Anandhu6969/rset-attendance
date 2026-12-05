import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { dayState, semesterStart, type DayState } from '../lib/attendance';
import { addDays, formatDate, makeDate, monthOf, weekday, MONTH_LONG } from '../lib/dates';
import { useData } from '../data/store';
import { FrostChip, HeroBar, HeroTitle, IconButton, Screen, cx, plural } from '../components/ui';

const STATE_STYLE: Record<DayState, string> = {
  confirmed: 'bg-safe-soft text-safe',
  pending: 'bg-warn-soft text-warn',
  holiday: 'bg-raised text-fg ring-1 ring-inset ring-muted/45',
  paused: 'bg-paused-soft text-paused',
  noclass: 'text-muted',
  upcoming: 'text-fg',
  outside: 'text-muted/55',
};

const STATE_NAME: Record<DayState, string> = {
  confirmed: 'confirmed',
  pending: 'not confirmed',
  holiday: 'holiday',
  paused: 'paused',
  noclass: 'no classes',
  upcoming: 'upcoming',
  outside: 'outside the semester',
};

const LEGEND: Array<{ state: DayState; label: string }> = [
  { state: 'confirmed', label: 'Confirmed' },
  { state: 'pending', label: 'Not confirmed' },
  { state: 'holiday', label: 'Holiday' },
  { state: 'paused', label: 'Paused' },
];

export function CalendarScreen() {
  const { data, today } = useData();
  const navigate = useNavigate();
  const [cursor, setCursor] = useState(() => monthOf(today));
  const [dir, setDir] = useState(0);

  const cells = useMemo(() => {
    const first = makeDate(cursor.year, cursor.month, 1);
    const start = addDays(first, -(weekday(first) - 1)); // back to Monday
    return Array.from({ length: 42 }, (_, i) => addDays(start, i));
  }, [cursor]);
  const mm = String(cursor.month).padStart(2, '0');
  const visible = cells[35].slice(5, 7) === mm ? cells : cells.slice(0, 35);
  const states = visible.map((d) => dayState(d, data, today));

  const inMonth = visible.map((d, i) => ({ d, s: states[i] })).filter((x) => x.d.slice(5, 7) === mm);
  const confirmed = inMonth.filter((x) => x.s === 'confirmed').length;
  const pending = inMonth.filter((x) => x.s === 'pending').length;
  const holidays = inMonth.filter((x) => x.s === 'holiday').length;

  // Only the semester's months and days can be opened (when its dates are set).
  const start = semesterStart(data);
  const end = data.semester.semEndDate;
  const ym = (d: string) => d.slice(0, 7);
  const cursorYm = `${cursor.year}-${mm}`;
  const canPrev = !start || cursorYm > ym(start);
  const canNext = !end || cursorYm < ym(end);
  const openable = (d: string) => d === today || ((!start || d >= start) && (!end || d <= end));

  const shift = (n: number) => {
    const m = cursor.month - 1 + n;
    setDir(n);
    setCursor({ year: cursor.year + Math.floor(m / 12), month: (((m % 12) + 12) % 12) + 1 });
  };
  const monthName = `${MONTH_LONG[cursor.month]} ${cursor.year}`;

  return (
    <Screen
      hero={
        <>
          <HeroBar
            title={<span className="tnum">{cursor.year}</span>}
            actions={
              <>
                <IconButton tone="frost" icon="arrowLeft" label="Previous month" disabled={!canPrev} onClick={() => shift(-1)} />
                <IconButton tone="frost" icon="arrowRight" label="Next month" disabled={!canNext} onClick={() => shift(1)} />
              </>
            }
          />
          <HeroTitle>{MONTH_LONG[cursor.month]}</HeroTitle>
          <div className="mt-4 flex flex-wrap gap-2">
            <FrostChip icon="check">{confirmed} confirmed</FrostChip>
            {pending > 0 && <FrostChip icon="alert">{pending} not confirmed</FrostChip>}
            {holidays > 0 && <FrostChip icon="holiday">{plural(holidays, 'holiday')}</FrostChip>}
          </div>
        </>
      }
    >
      <div className="card p-3">
        <div className="grid grid-cols-7 text-center text-xs font-medium text-muted" aria-hidden="true">
          {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
            <div key={i} className="py-2">
              {d}
            </div>
          ))}
        </div>
        <div
          key={`${cursor.year}-${cursor.month}`}
          className="month-in grid grid-cols-7 gap-y-1"
          style={{ ['--from' as string]: `${dir * 14}px` }}
          role="grid"
          aria-label={monthName}
        >
          {visible.map((d, i) => {
            const st = states[i];
            const inside = d.slice(5, 7) === mm;
            const rec = data.days[d];
            const hasAbsence = !!rec?.confirmed && !rec.holiday && rec.entries.some((e) => e.status === 'absent');
            const hasSwap = !!rec?.entries.some((e) => e.actualSubjectId !== null);
            return (
              <div key={d} className="flex justify-center">
                <button
                  type="button"
                  disabled={!openable(d)}
                  onClick={() => navigate(d === today ? '/' : `/day/${d}`)}
                  aria-label={`${formatDate(d, 'weekday')}: ${STATE_NAME[st]}${hasAbsence ? ', has an absence' : ''}${hasSwap ? ', has a swap' : ''}`}
                  className={cx(
                    'press relative flex aspect-square disabled:pointer-events-none w-full max-w-12 flex-col items-center justify-center rounded-full text-[15px] font-medium tnum hover:brightness-[1.04]',
                    STATE_STYLE[st],
                    !inside && 'opacity-35',
                    d === today && 'ring-2 ring-ink ring-offset-2 ring-offset-surface',
                  )}
                >
                  {Number(d.slice(8))}
                  <span className="absolute bottom-[18%] flex gap-0.5">
                    {hasAbsence && <span className="size-1 rounded-full bg-short" />}
                    {hasSwap && <span className="size-1 rounded-full bg-accent" />}
                  </span>
                </button>
              </div>
            );
          })}
        </div>
      </div>

      <ul className="mt-5 flex flex-wrap gap-x-4 gap-y-2 px-1 text-sm text-muted">
        {LEGEND.map((l) => (
          <li key={l.state} className="flex items-center gap-2">
            <span className={cx('size-4 rounded-full', STATE_STYLE[l.state])} />
            {l.label}
          </li>
        ))}
        <li className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-short" /> Absence
        </li>
        <li className="flex items-center gap-2">
          <span className="size-1.5 rounded-full bg-accent" /> Swap
        </li>
      </ul>
      <p className="mt-4 px-1 text-sm text-muted">Tap any day to view or edit it. You can mark future holidays in advance too.</p>
    </Screen>
  );
}
