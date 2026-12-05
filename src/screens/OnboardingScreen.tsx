import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  DEFAULT_SETTINGS,
  EMPTY_SEMESTER,
  electiveGroups,
  pendingPlaceholders,
  type AttendanceData,
  type Semester,
  type TimetableVersion,
} from '../lib/attendance';
import { formatDate } from '../lib/dates';
import { ImportError, parseBackup, parseTimetableBundle, type TimetableBundle } from '../lib/io';
import { useStore } from '../data/store';
import { completeOnboarding, newId, restoreBackup } from '../data/repo';
import { notify } from '../data/notify';
import { pickJsonFile } from '../data/files';
import seed from '../../seed/s8-csa.json';
import { Icon } from '../components/icons';
import { Button, CtaButton, HeroTitle, IconButton, cx, plural } from '../components/ui';
import { SemesterFields, semesterError } from './SettingsScreen';
import { groupLabel } from './labels';

type Step = 'dates' | 'timetable' | 'electives';

const SEED = parseTimetableBundle(seed);
/** The S8 CS A semester started on Monday 30 Nov 2026. */
const DEFAULT_SEMESTER: Semester = { ...EMPTY_SEMESTER, ...SEED.suggestedSemester };

export function OnboardingScreen() {
  const store = useStore();
  const navigate = useNavigate();
  const [step, setStep] = useState<Step>('dates');
  const [semester, setSemester] = useState<Semester>(DEFAULT_SEMESTER);
  const [bundle, setBundle] = useState<TimetableBundle | null>(null);
  const [source, setSource] = useState<'seed' | 'file' | 'empty' | null>(null);
  const [choices, setChoices] = useState<Record<string, string>>({});
  const err = semesterError(semester);
  const groups = bundle ? electiveGroups(bundle.subjects) : [];
  const noExamDates = !semester.internal1Date && !semester.internal2Date && !semester.semEndDate;

  const choose = (b: TimetableBundle | null, src: 'seed' | 'file' | 'empty') => {
    setBundle(b);
    setSource(src);
    setChoices(b?.suggestedChoices ?? {});
  };

  const finish = () => {
    const today = store.today;
    const versions: TimetableVersion[] = (bundle?.timetables ?? []).map((t) => ({
      id: newId(store.uid, 'timetables'),
      // "From semester start"; with no start date the earliest version covers every date anyway.
      effectiveFrom: t.effectiveFrom ?? semester.startDate ?? today,
      slots: t.slots,
      ...(t.name ? { name: t.name } : {}),
    }));
    const subjects = bundle?.subjects ?? [];
    // Every working day from the start up to yesterday becomes an unconfirmed day to review.
    const draft: AttendanceData = {
      semester,
      settings: store.profile.settings ?? DEFAULT_SETTINGS,
      electiveChoices: choices,
      subjects,
      timetables: versions,
      days: {},
      pauses: [],
      baselines: [],
    };
    const pending = pendingPlaceholders(draft, today);
    completeOnboarding(
      store.uid,
      { onboarded: true, settings: draft.settings, semester, electiveChoices: choices },
      subjects,
      versions,
      pending,
    );
    if (pending.length > 0) {
      notify(`${plural(pending.length, 'day')} since ${formatDate(semester.startDate!)} to review`, 'info');
      navigate('/pending', { replace: true });
    } else {
      navigate('/', { replace: true });
    }
  };

  const restore = async () => {
    const text = await pickJsonFile();
    if (!text) return;
    try {
      const backup = parseBackup(text);
      restoreBackup(store.uid, backup, store);
      notify('Backup restored', 'success');
    } catch (e) {
      notify(e instanceof ImportError ? e.message : `Import failed: ${(e as Error).message}`, 'error');
    }
  };

  const steps: Step[] = ['dates', 'timetable', 'electives'];
  const idx = steps.indexOf(step);
  const copy: Record<Step, { title: string; sub: string }> = {
    dates: {
      title: 'Your semester',
      sub: 'Fill in what you know and leave the rest empty. Exam dates can be added in Settings any time; everything is recalculated from your logged days.',
    },
    timetable: { title: 'Timetable', sub: 'It pre-fills each day. You’ll only change what actually happened.' },
    electives: { title: 'Your electives', sub: 'Elective slots in the timetable count for the option you pick.' },
  };

  return (
    <div className="flex min-h-dvh flex-col">
      <header className="hero pt-safe rounded-b-[2rem] pb-8">
        <div className="mx-auto w-full max-w-xl px-5">
          <div className="flex items-center gap-3 pt-5">
            <div className="flex flex-1 gap-1.5" role="progressbar" aria-valuemin={1} aria-valuemax={3} aria-valuenow={idx + 1} aria-label={`Step ${idx + 1} of 3`}>
              {steps.map((s, i) => (
                <span key={s} className="h-1 flex-1 overflow-hidden rounded-full bg-white/25">
                  <span className={cx('block h-full rounded-full bg-white transition-[width] duration-500 ease-[var(--ease-out-expo)]', i <= idx ? 'w-full' : 'w-0')} />
                </span>
              ))}
            </div>
            <span className="text-sm text-white/80 tnum">{idx + 1} / 3</span>
          </div>
          <div key={step} className="enter">
            <HeroTitle sub={copy[step].sub}>{copy[step].title}</HeroTitle>
          </div>
        </div>
      </header>

      <main key={step} className="enter mx-auto flex w-full max-w-xl flex-1 flex-col px-4 pt-5 pb-[max(1.5rem,env(safe-area-inset-bottom))]">
        {step === 'dates' && (
          <>
            <div className="card p-4">
              <SemesterFields value={semester} onChange={setSemester} />
            </div>
            {err && <p className="mt-3 px-1 text-sm text-short">{err}</p>}
            <div className="mt-auto space-y-2 pt-8">
              <CtaButton label={noExamDates ? 'Skip exam dates for now' : 'Continue'} tone={err ? 'quiet' : 'ink'} disabled={!!err} onClick={() => setStep('timetable')} />
              <Button variant="ghost" className="w-full" icon="upload" onClick={restore}>
                Restore from a backup file
              </Button>
            </div>
          </>
        )}

        {step === 'timetable' && (
          <>
            <div className="space-y-2.5">
              <Choice
                selected={source === 'seed'}
                title="Use S8 CS A timetable"
                detail="Rajagiri School of Engineering and Technology · 9 subjects, 3 elective groups"
                onClick={() => choose(SEED, 'seed')}
              />
              <Choice
                selected={source === 'file'}
                title={source === 'file' && bundle ? `Imported: ${bundle.name ?? 'timetable.json'}` : 'Import a JSON file'}
                detail={source === 'file' && bundle ? `${plural(bundle.subjects.length, 'subject')}, ${plural(bundle.timetables.length, 'version')}` : 'A timetable a classmate exported for you'}
                onClick={async () => {
                  const text = await pickJsonFile();
                  if (!text) return;
                  try {
                    choose(parseTimetableBundle(text), 'file');
                  } catch (e) {
                    notify(e instanceof ImportError ? e.message : (e as Error).message, 'error');
                  }
                }}
              />
              <Choice selected={source === 'empty'} title="Start empty" detail="Add subjects and build the timetable yourself" onClick={() => choose(null, 'empty')} />
            </div>
            {semester.startDate && semester.startDate < store.today && source !== null && source !== 'empty' && (
              <p className="mt-4 px-1 text-sm text-muted tnum">Days since {formatDate(semester.startDate)} will be added as unconfirmed, ready for you to review.</p>
            )}
            <div className="mt-auto flex items-center gap-2 pt-8">
              <IconButton icon="arrowLeft" label="Back" tone="raised" className="size-14" onClick={() => setStep('dates')} />
              <CtaButton
                className="flex-1"
                label={groups.length > 0 ? 'Continue' : 'Finish'}
                icon={groups.length > 0 ? 'arrowRight' : 'check'}
                tone={source === null ? 'quiet' : 'ink'}
                disabled={source === null}
                onClick={() => (groups.length > 0 ? setStep('electives') : finish())}
              />
            </div>
          </>
        )}

        {step === 'electives' && bundle && (
          <>
            <div className="space-y-6">
              {groups.map((g) => (
                <fieldset key={g}>
                  <legend className="mb-2 px-1 text-[13px] font-medium text-muted">{groupLabel(g)}</legend>
                  <div className="space-y-2">
                    {bundle.subjects
                      .filter((s) => s.group === g)
                      .map((s) => {
                        const on = choices[g] === s.id;
                        return (
                          <label
                            key={s.id}
                            className={cx('press card flex min-h-16 cursor-pointer items-center gap-3 px-4 py-3', on && 'ring-2 ring-ink')}
                          >
                            <input type="radio" name={g} className="sr-only" checked={on} onChange={() => setChoices({ ...choices, [g]: s.id })} />
                            <span className="flex-1">
                              <span className="block text-[15px] font-semibold tracking-[-0.015em]">{s.name}</span>
                              <span className="block text-[13px] text-muted">{s.code}</span>
                            </span>
                            <span className={cx('flex size-7 items-center justify-center rounded-full transition-colors', on ? 'bg-ink text-on-ink' : 'bg-raised text-transparent')}>
                              <Icon name="check" size={16} strokeWidth={2} />
                            </span>
                          </label>
                        );
                      })}
                  </div>
                </fieldset>
              ))}
            </div>
            <div className="mt-auto flex items-center gap-2 pt-8">
              <IconButton icon="arrowLeft" label="Back" tone="raised" className="size-14" onClick={() => setStep('timetable')} />
              <CtaButton
                className="flex-1"
                label="Finish"
                icon="check"
                tone={groups.some((g) => !choices[g]) ? 'quiet' : 'ink'}
                disabled={groups.some((g) => !choices[g])}
                onClick={finish}
              />
            </div>
          </>
        )}
      </main>
    </div>
  );
}

function Choice({ selected, title, detail, onClick }: { selected: boolean; title: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx('press card flex min-h-18 w-full items-center gap-3 px-4 py-3.5 text-left', selected && 'ring-2 ring-ink')}
    >
      <span className="flex-1">
        <span className="block text-[16px] font-semibold tracking-[-0.02em]">{title}</span>
        <span className="mt-0.5 block text-[13px] text-muted">{detail}</span>
      </span>
      <span className={cx('flex size-7 shrink-0 items-center justify-center rounded-full transition-colors', selected ? 'bg-ink text-on-ink' : 'bg-raised text-transparent')}>
        <Icon name="check" size={16} strokeWidth={2} />
      </span>
    </button>
  );
}
