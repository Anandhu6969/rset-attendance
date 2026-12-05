import { Link } from 'react-router-dom';
import { defaultEntries, pendingDays, type DayRecord } from '../lib/attendance';
import { formatDate, weekday, WEEKDAY_LONG } from '../lib/dates';
import { useData } from '../data/store';
import { saveDay, saveDays } from '../data/repo';
import { notify } from '../data/notify';
import { Icon } from '../components/icons';
import { CtaButton, Empty, HeroBar, HeroTitle, IconButton, Screen, plural } from '../components/ui';

export function PendingScreen() {
  const { uid, data, today } = useData();
  const pending = pendingDays(data, today);

  /** Confirm as logged: the saved plan if there is one, else the timetable with everyone present. */
  const asConfirmed = (date: string): DayRecord => {
    const rec = data.days[date];
    const followsDay = rec?.followsDay ?? null;
    const entries = rec && rec.entries.length > 0 ? rec.entries : defaultEntries(date, data.timetables, followsDay);
    return { date, confirmed: true, holiday: false, followsDay, entries };
  };

  return (
    <Screen
      hero={
        <>
          <HeroBar back="/" title="Unconfirmed days" />
          <HeroTitle sub="These past working days aren’t counted anywhere yet. Open a day to mark absences, cancellations or swaps.">
            {pending.length === 0 ? 'All caught up' : plural(pending.length, 'day')}
          </HeroTitle>
        </>
      }
    >
      {pending.length === 0 ? (
        <Empty title="Nothing to confirm">Every past working day has been confirmed.</Empty>
      ) : (
        <>
          <CtaButton
            label={`Confirm all ${pending.length} as per timetable`}
            icon="check"
            onClick={() => {
              if (!confirm(`Confirm ${plural(pending.length, 'day')} as per timetable (present in every period)?`)) return;
              saveDays(uid, pending.map(asConfirmed));
              notify(`${plural(pending.length, 'day')} confirmed`, 'success');
            }}
          />

          <ul className="mt-5 space-y-2.5">
            {pending.map((d) => {
              const n = asConfirmed(d).entries.reduce((s, e) => s + e.weight, 0);
              return (
                <li key={d} className="card flex items-center gap-1.5 py-2 pr-2 pl-4">
                  <Link to={`/day/${d}`} className="flex min-h-14 flex-1 items-center gap-3">
                    <span className="flex-1">
                      <span className="block text-[16px] font-semibold tracking-[-0.02em]">{WEEKDAY_LONG[weekday(d)]}</span>
                      <span className="block text-[13px] text-muted tnum">
                        {formatDate(d)} · {plural(n, 'period')}
                      </span>
                    </span>
                    <Icon name="arrowRight" size={18} className="text-muted" />
                  </Link>
                  <IconButton
                    icon="holiday"
                    tone="raised"
                    label={`Mark ${formatDate(d)} as holiday`}
                    onClick={() => {
                      saveDay(uid, { ...asConfirmed(d), holiday: true });
                      notify(`${formatDate(d)} marked as holiday`, 'success');
                    }}
                  />
                  <IconButton
                    icon="check"
                    label={`Confirm ${formatDate(d)} as per timetable`}
                    tone="ink"
                    onClick={() => {
                      saveDay(uid, asConfirmed(d));
                      notify(`${formatDate(d)} confirmed`, 'success');
                    }}
                  />
                </li>
              );
            })}
          </ul>
        </>
      )}
    </Screen>
  );
}
