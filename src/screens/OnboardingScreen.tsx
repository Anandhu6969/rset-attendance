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
import { Button, cx, plural } from '../components/ui';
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

  return (
    <div className="pt-safe mx-auto flex min-h-dvh w-full max-w-xl flex-col px-5 pb-8">
      <div className="mt-6 flex gap-1.5" aria-label={`Step ${idx + 1} of 3`}>
        {steps.map((s, i) => (
          <span key={s} className={cx('h-1 flex-1 rounded-full', i <= idx ? 'bg-accent' : 'bg-line')} />
        ))}
      </div>

      {step === 'dates' && (
        <>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">Your semester</h1>
          <p className="mt-2 text-muted">
            Fill in what you know and leave the rest empty. Exam dates can be added in Settings any time; everything is recalculated from your logged days.
          </p>
          <div className="mt-6">
            <SemesterFields value={semester} onChange={setSemester} />
          </div>
          {err && <p className="mt-3 text-sm text-short">{err}</p>}
          <div className="mt-auto pt-8">
            <Button variant="primary" size="lg" className="w-full" disabled={!!err} onClick={() => setStep('timetable')}>
              {noExamDates ? 'Skip exam dates for now' : 'Continue'}
            </Button>
            <Button variant="ghost" className="mt-2 w-full" icon="upload" onClick={restore}>
              Restore from a backup file
            </Button>
          </div>
        </>
      )}

      {step === 'timetable' && (
        <>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">Timetable</h1>
          <p className="mt-2 text-muted">It pre-fills each day. You’ll only change what actually happened.</p>
          <div className="mt-6 space-y-2.5">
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
            <p className="mt-4 text-sm text-muted">
              Days since {formatDate(semester.startDate)} will be added as unconfirmed, ready for you to review.
            </p>
          )}
          <div className="mt-auto flex gap-2 pt-8">
            <Button size="lg" onClick={() => setStep('dates')}>Back</Button>
            <Button
              variant="primary"
              size="lg"
              className="flex-1"
              disabled={source === null}
              onClick={() => (groups.length > 0 ? setStep('electives') : finish())}
            >
              {groups.length > 0 ? 'Continue' : 'Finish'}
            </Button>
          </div>
        </>
      )}

      {step === 'electives' && bundle && (
        <>
          <h1 className="mt-8 text-2xl font-semibold tracking-tight">Your electives</h1>
          <p className="mt-2 text-muted">Elective slots in the timetable count for the option you pick.</p>
          <div className="mt-6 space-y-6">
            {groups.map((g) => (
              <fieldset key={g}>
                <legend className="mb-2 text-sm font-medium text-muted">{groupLabel(g)}</legend>
                <div className="space-y-2">
                  {bundle.subjects
                    .filter((s) => s.group === g)
                    .map((s) => (
                      <label
                        key={s.id}
                        className={cx(
                          'flex min-h-12 cursor-pointer items-center gap-3 rounded-xl border px-4 py-2',
                          choices[g] === s.id ? 'border-accent bg-accent-soft/60' : 'border-line bg-surface',
                        )}
                      >
                        <input type="radio" name={g} className="size-4" checked={choices[g] === s.id} onChange={() => setChoices({ ...choices, [g]: s.id })} />
                        <span className="flex-1">
                          <span className="block font-medium">{s.name}</span>
                          <span className="block text-xs text-muted">{s.code}</span>
                        </span>
                      </label>
                    ))}
                </div>
              </fieldset>
            ))}
          </div>
          <div className="mt-auto flex gap-2 pt-8">
            <Button size="lg" onClick={() => setStep('timetable')}>Back</Button>
            <Button variant="primary" size="lg" className="flex-1" disabled={groups.some((g) => !choices[g])} onClick={finish}>
              Finish
            </Button>
          </div>
        </>
      )}
    </div>
  );
}

function Choice({ selected, title, detail, onClick }: { selected: boolean; title: string; detail: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={selected}
      className={cx(
        'flex min-h-16 w-full items-center gap-3 rounded-2xl border px-4 py-3 text-left transition-colors',
        selected ? 'border-accent bg-accent-soft/60' : 'border-line bg-surface hover:border-muted/50',
      )}
    >
      <span className="flex-1">
        <span className="block font-medium">{title}</span>
        <span className="block text-sm text-muted">{detail}</span>
      </span>
      {selected && <Icon name="check" className="text-accent" />}
    </button>
  );
}
