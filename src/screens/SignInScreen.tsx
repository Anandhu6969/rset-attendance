import { useMemo } from 'react';
import { useAuth } from '../data/auth';
import { GoogleLogo } from '../components/icons';
import { cx } from '../components/ui';
import { addDays, makeDate, monthOf, todayStr, weekday, MONTH_LONG } from '../lib/dates';

export function SignInScreen() {
  const { signIn, error } = useAuth();
  return (
    <main className="hero pt-safe pb-safe flex h-dvh min-h-[34rem] flex-col overflow-hidden">
      <div className="mx-auto flex w-full max-w-md min-h-0 flex-1 flex-col px-6">
        <MonthTexture />
        <div className="enter shrink-0 pb-10">
          <h1 className="text-[3.4rem] leading-[0.98] font-light tracking-[-0.05em]">Attendance</h1>
          <p className="mt-5 max-w-[34ch] text-[17px] leading-relaxed text-white/85">
            Log what actually happened in each period and always know whether you’re safe for Internal 1, Internal 2 and the semester exam.
          </p>
          <button
            type="button"
            onClick={signIn}
            className="press mt-10 inline-flex min-h-14 w-full items-center justify-center gap-3 rounded-full bg-white px-6 text-[16px] font-semibold tracking-[-0.015em] text-[oklch(0.19_0.008_30)] shadow-[0_10px_30px_-12px_oklch(0.2_0.1_30/0.6)] hover:bg-white/92"
          >
            <GoogleLogo size={20} />
            Continue with Google
          </button>
          {error && <p className="frost mt-4 rounded-2xl px-4 py-3 text-sm text-white">{error}</p>}
          <p className="mt-6 text-sm text-white/75">Your data is private to your account and syncs across your devices.</p>
        </div>
      </div>
    </main>
  );
}

type Mark = 'attended' | 'missed' | 'today' | 'off' | 'ahead';

/**
 * The current month as a quiet calendar behind the title: weekdays so far are filled in,
 * one is a missed ring, today is solid white. Decorative only, so it fades out under the text.
 */
function MonthTexture() {
  const { label, cells } = useMemo(() => {
    const today = todayStr();
    const { year, month } = monthOf(today);
    const first = makeDate(year, month, 1);
    const out: Array<{ day: number; mark: Mark } | null> = Array.from({ length: weekday(first) - 1 }, () => null);
    let missedPlaced = false;
    for (let d = first; monthOf(d).month === month; d = addDays(d, 1)) {
      const day = Number(d.slice(8));
      let mark: Mark;
      if (d === today) mark = 'today';
      else if (weekday(d) > 5) mark = 'off';
      else if (d > today) mark = 'ahead';
      else if (!missedPlaced && day >= 3) {
        mark = 'missed';
        missedPlaced = true;
      } else mark = 'attended';
      out.push({ day, mark });
    }
    return { label: `${MONTH_LONG[month]} ${year}`, cells: out };
  }, []);

  return (
    <div
      aria-hidden="true"
      className="pointer-events-none min-h-0 flex-1 overflow-hidden pt-8 select-none [mask-image:linear-gradient(to_bottom,black_45%,transparent_92%)]"
    >
      <p className="enter text-[13px] font-medium tracking-[0.01em] text-white/70">{label}</p>
      <div className="mt-4 grid grid-cols-7 gap-x-2 gap-y-2.5 text-center text-[13px] tnum">
        {['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => (
          <span key={i} className="pb-1 text-[11px] font-medium text-white/45">
            {d}
          </span>
        ))}
        {cells.map((c, i) =>
          c === null ? (
            <span key={`blank-${i}`} />
          ) : (
            <span
              key={c.day}
              className={cx(
                'pop mx-auto flex aspect-square w-full max-w-11 items-center justify-center rounded-full',
                c.mark === 'attended' && 'bg-white/14 text-white/85',
                c.mark === 'missed' && 'border border-white/40 text-white/70',
                c.mark === 'today' && 'bg-white font-semibold text-[oklch(0.42_0.17_29)] shadow-[0_6px_20px_-8px_oklch(0.2_0.1_30/0.7)]',
                c.mark === 'off' && 'text-white/30',
                c.mark === 'ahead' && 'text-white/45',
              )}
              style={{ animationDelay: `${120 + i * 14}ms` }}
            >
              {c.day}
            </span>
          ),
        )}
      </div>
    </div>
  );
}
