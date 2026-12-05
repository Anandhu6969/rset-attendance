import { Link } from 'react-router-dom';
import { defaultEntries, pendingDays, type DayRecord } from '../lib/attendance';
import { formatDate } from '../lib/dates';
import { useData } from '../data/store';
import { saveDay, saveDays } from '../data/repo';
import { notify } from '../data/notify';
import { Icon } from '../components/icons';
import { Button, Empty, IconButton, Page, plural } from '../components/ui';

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
    <Page title="Unconfirmed days" back="/">
      <p className="text-sm text-muted">
        These past working days haven’t been confirmed, so they aren’t counted anywhere yet. Open a day to mark absences, cancellations or swaps.
      </p>

      {pending.length === 0 ? (
        <div className="mt-6">
          <Empty title="All caught up">Every past working day has been confirmed.</Empty>
        </div>
      ) : (
        <>
          <Button
            variant="primary"
            size="lg"
            icon="check"
            className="mt-5 w-full"
            onClick={() => {
              if (!confirm(`Confirm ${plural(pending.length, 'day')} as per timetable (present in every period)?`)) return;
              saveDays(uid, pending.map(asConfirmed));
              notify(`${plural(pending.length, 'day')} confirmed`, 'success');
            }}
          >
            Confirm all {pending.length} as per timetable
          </Button>

          <ul className="mt-5 divide-y divide-line overflow-hidden rounded-2xl border border-line bg-surface">
            {pending.map((d) => {
              const n = asConfirmed(d).entries.reduce((s, e) => s + e.weight, 0);
              return (
                <li key={d} className="flex items-center gap-1 pl-4 pr-2">
                  <Link to={`/day/${d}`} className="flex min-h-14 flex-1 items-center gap-3 py-2">
                    <span className="flex-1">
                      <span className="block font-medium">{formatDate(d, { weekday: 'short', day: 'numeric', month: 'short' })}</span>
                      <span className="block text-sm text-muted">{plural(n, 'period')}</span>
                    </span>
                    <Icon name="right" size={18} className="text-muted" />
                  </Link>
                  <IconButton
                    icon="sun"
                    label={`Mark ${formatDate(d)} as holiday`}
                    onClick={() => {
                      saveDay(uid, { ...asConfirmed(d), holiday: true });
                      notify(`${formatDate(d)} marked as holiday`, 'success');
                    }}
                  />
                  <IconButton
                    icon="check"
                    label={`Confirm ${formatDate(d)} as per timetable`}
                    className="text-safe"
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
    </Page>
  );
}
