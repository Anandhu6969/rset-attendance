import { useEffect, useState, type ReactNode } from 'react';
import { useLocation } from 'react-router-dom';
import {
  electiveGroups,
  WINDOW_LABEL,
  WINDOWS,
  type Baseline,
  type Cutoffs,
  type Pause,
  type Semester,
  type Subject,
  type WindowKey,
} from '../lib/attendance';
import { formatDate, isDateStr } from '../lib/dates';
import { ImportError, parseBackup } from '../lib/io';
import { useData } from '../data/store';
import { useAuth } from '../data/auth';
import {
  deleteBaseline,
  deletePause,
  deleteSubject,
  makeBackup,
  newId,
  restoreBackup,
  saveBaseline,
  savePause,
  saveProfile,
  saveSubject,
} from '../data/repo';
import { notify } from '../data/notify';
import { downloadJson, pickJsonFile } from '../data/files';
import { getThemePref, setThemePref, type ThemePref } from '../data/theme';
import { Icon } from '../components/icons';
import { Button, CtaButton, DateField, Empty, Field, FrostChip, HeroBar, HeroTitle, IconButton, Screen, Section, Segmented, Sheet, SubjectBar, Toggle, cx, inputClass } from '../components/ui';
import { groupLabel } from './labels';

export function SettingsScreen() {
  const store = useData();
  const { uid, data } = store;
  const { user, signOut } = useAuth();
  const { hash } = useLocation();

  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView({ block: 'start' });
  }, [hash]);

  return (
    <Screen
      hero={
        <>
          <HeroBar title={user?.email ?? undefined} />
          <HeroTitle>Settings</HeroTitle>
          <div className="mt-4 flex flex-wrap gap-2">
            {[
              ['Dates', '#semester'],
              ['Cutoffs', '#cutoffs'],
              ['Subjects', '#subjects'],
              ['Portal sync', '#portal'],
            ].map(([label, href]) => (
              <a key={href} href={href} onClick={(e) => { e.preventDefault(); document.getElementById(href.slice(1))?.scrollIntoView({ behavior: 'smooth', block: 'start' }); }} className="press">
                <FrostChip>{label}</FrostChip>
              </a>
            ))}
          </div>
        </>
      }
    >
      <SemesterSection key={JSON.stringify(data.semester)} semester={data.semester} onSave={(semester) => saveProfile(uid, { semester })} />
      <CutoffSection
        key={JSON.stringify(data.settings)}
        cutoffs={data.settings.cutoffs}
        rounding={data.settings.rounding}
        onSave={(cutoffs, rounding) => saveProfile(uid, { settings: { cutoffs, rounding } })}
      />
      <ElectivesSection />
      <SubjectsSection />
      <PausesSection />
      <BaselinesSection />
      <ThemeSection />

      <Section title="Backup" description="Your data already lives in the cloud. This is an extra copy you can keep or move to another account.">
        <div className="grid grid-cols-2 gap-2">
          <Button
            variant="surface"
            icon="download"
            onClick={() => downloadJson(`attendance-backup-${store.today}.json`, makeBackup(store))}
          >
            Export all
          </Button>
          <Button
            variant="surface"
            icon="upload"
            onClick={async () => {
              const text = await pickJsonFile();
              if (!text) return;
              try {
                const backup = parseBackup(text);
                if (!confirm(`Replace ALL your current data with this backup (${backup.days.length} logged days)? This can’t be undone.`)) return;
                restoreBackup(uid, backup, store);
                notify('Backup restored', 'success');
              } catch (e) {
                notify(e instanceof ImportError ? e.message : `Import failed: ${(e as Error).message}`, 'error');
              }
            }}
          >
            Import backup
          </Button>
        </div>
      </Section>

      <Section title="Account">
        <div className="card flex items-center gap-3 p-4">
          {user?.photoURL ? <img src={user.photoURL} alt="" className="size-10 rounded-full" referrerPolicy="no-referrer" /> : null}
          <div className="min-w-0 flex-1">
            <p className="truncate font-semibold tracking-[-0.015em]">{user?.displayName ?? 'Signed in'}</p>
            <p className="truncate text-sm text-muted">{user?.email}</p>
          </div>
          <Button size="sm" icon="logout" onClick={() => signOut()}>
            Sign out
          </Button>
        </div>
      </Section>
    </Screen>
  );
}

// ───────────────────────────── Semester dates ─────────────────────────────

/** Only the dates that are set are checked against each other; any of them may be empty. */
export function semesterError(s: Semester): string | null {
  const order: Array<[keyof Semester, string]> = [
    ['startDate', 'the semester start'],
    ['internal1Date', 'Internal 1'],
    ['internal2StartDate', 'the Internal 2 start'],
    ['internal2Date', 'Internal 2'],
    ['semEndDate', 'the semester end'],
  ];
  for (const [k] of order) if (s[k] !== null && !isDateStr(s[k])) return 'One of the dates is incomplete.';
  for (let i = 0; i < order.length; i++) {
    for (let j = i + 1; j < order.length; j++) {
      const a = s[order[i][0]], b = s[order[j][0]];
      if (!a || !b) continue;
      // Internal 2 (its start and its end) must be strictly after Internal 1; everything else may share a day.
      const strict = order[i][0] === 'internal1Date' && (order[j][0] === 'internal2Date' || order[j][0] === 'internal2StartDate');
      const bad = strict ? b <= a : b < a;
      if (bad) return `${capitalise(order[j][1])} must be ${strict ? 'after' : 'on or after'} ${order[i][1]}.`;
    }
  }
  return null;
}

const capitalise = (t: string) => t[0].toUpperCase() + t.slice(1);

export function SemesterFields({ value, onChange }: { value: Semester; onChange: (s: Semester) => void }) {
  const f = (k: keyof Semester, label: string, emptyHint: string, setHint?: string) => (
    <div>
      <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">{label}</span>
      <DateField label={label} clearable value={value[k]} onChange={(d) => onChange({ ...value, [k]: d })} placeholder="Not set" />
      <span className="mt-1.5 block px-1 text-xs leading-snug text-muted">{value[k] ? setHint : emptyHint}</span>
    </div>
  );
  return (
    <div className="grid grid-cols-1 gap-x-3 gap-y-4 min-[440px]:grid-cols-2">
      {f('startDate', 'Semester start', 'Not set: starts at your first logged day')}
      {f('internal1Date', 'Internal 1: last counted day', 'Not set: every day counts for Internal 1', 'Counts up to and including this day.')}
      {f('internal2StartDate', 'Internal 2: first counted day', 'Not set: the day after Internal 1', 'Days between the two internals are paused automatically.')}
      {f('internal2Date', 'Internal 2: last counted day', 'Not set: no projection for Internal 2', 'Counts up to and including this day.')}
      {f('semEndDate', 'Semester: last counted day', 'Not set: no projection for the semester', 'Counts up to and including this day.')}
    </div>
  );
}

function SemesterSection({ semester, onSave }: { semester: Semester; onSave: (s: Semester) => void }) {
  const [v, setV] = useState(semester);
  const err = semesterError(v);
  const dirty = JSON.stringify(v) !== JSON.stringify(semester);
  return (
    <Section
      id="semester"
      title="Semester dates"
      description="All optional and changeable any time. Everything is recalculated from your logged days, so nothing is lost when a date changes."
    >
      <div className="card p-4">
        <SemesterFields value={v} onChange={setV} />
      </div>
      {dirty && (
        <div className="pop mt-3 flex flex-wrap items-center gap-2">
          <Button variant="primary" icon="check" disabled={!!err} onClick={() => { onSave(v); notify('Dates saved', 'success'); }}>
            Save dates
          </Button>
          <Button variant="ghost" onClick={() => setV(semester)}>Cancel</Button>
          {err && <span className="px-1 text-sm text-short">{err}</span>}
        </div>
      )}
    </Section>
  );
}

// ───────────────────────────── Cutoffs ─────────────────────────────

function CutoffSection({ cutoffs, rounding, onSave }: { cutoffs: Cutoffs; rounding: boolean; onSave: (c: Cutoffs, r: boolean) => void }) {
  const [c, setC] = useState(cutoffs);
  const valid = WINDOWS.every((w) => c[w] >= 0 && c[w] <= 100);
  const dirty = JSON.stringify(c) !== JSON.stringify(cutoffs);
  return (
    <Section id="cutoffs" title="Attendance needed">
      <div className="card p-4">
      <div className="grid grid-cols-3 gap-3">
        {WINDOWS.map((w) => (
          <Field key={w} label={WINDOW_LABEL[w]}>
            <div className="relative">
              <input
                type="number"
                inputMode="decimal"
                min={0}
                max={100}
                step="0.5"
                className={cx(inputClass, 'pr-8')}
                value={Number.isNaN(c[w]) ? '' : c[w]}
                onChange={(e) => setC({ ...c, [w]: e.target.valueAsNumber })}
              />
              <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-muted">%</span>
            </div>
          </Field>
        ))}
      </div>
      {dirty && (
        <div className="pop mt-3 flex gap-2">
          <Button variant="primary" icon="check" disabled={!valid} onClick={() => { onSave(c, rounding); notify('Cutoffs saved', 'success'); }}>
            Save cutoffs
          </Button>
          <Button variant="ghost" onClick={() => setC(cutoffs)}>Cancel</Button>
        </div>
      )}
      <div className="mt-4 border-t border-line pt-3">
        <Toggle
          checked={rounding}
          onChange={(r) => onSave(cutoffs, r)}
          label="Round percentages"
          description={rounding ? '79.5% rounds to 80% and passes an 80% cutoff.' : 'Off: the exact value is compared, so 79.5% is short of 80%.'}
        />
      </div>
      </div>
    </Section>
  );
}

// ───────────────────────────── Electives ─────────────────────────────

function ElectivesSection() {
  const { uid, data } = useData();
  const groups = electiveGroups(data.subjects);
  return (
    <Section id="electives" title="Your electives" description="Timetable placeholders resolve to the option you pick here.">
      {groups.length === 0 ? (
        <Empty title="No elective groups">Give a subject a group (e.g. ELECTIVE_5) to make it an elective option.</Empty>
      ) : (
        <div className="card space-y-4 p-4">
          {groups.map((g) => (
            <Field key={g} label={groupLabel(g)}>
              <select
                className={inputClass}
                value={data.electiveChoices[g] ?? ''}
                onChange={(e) => {
                  const next = { ...data.electiveChoices };
                  if (e.target.value) next[g] = e.target.value;
                  else delete next[g];
                  saveProfile(uid, { electiveChoices: next });
                }}
              >
                <option value="">— Not chosen —</option>
                {data.subjects
                  .filter((s) => s.group === g)
                  .map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name}
                    </option>
                  ))}
              </select>
            </Field>
          ))}
        </div>
      )}
    </Section>
  );
}

// ───────────────────────────── Subjects ─────────────────────────────

const PALETTE = ['#38bdf8', '#818cf8', '#f472b6', '#fb923c', '#facc15', '#a3e635', '#34d399', '#c084fc', '#f87171', '#94a3b8'];

function SubjectsSection() {
  const { uid, data } = useData();
  const [editing, setEditing] = useState<Subject | null>(null);
  const isNew = editing ? !data.subjects.some((s) => s.id === editing.id) : false;

  return (
    <Section
      id="subjects"
      title="Subjects"
      action={
        <Button
          size="sm"
          icon="plus"
          onClick={() => setEditing({ id: newId(uid), code: '', name: '', short: '', color: PALETTE[data.subjects.length % PALETTE.length], group: null, tracked: true })}
        >
          Add
        </Button>
      }
    >
      {data.subjects.length === 0 ? (
        <Empty title="No subjects yet">Add one, or load a timetable from the Timetable tab.</Empty>
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {data.subjects.map((s) => (
            <li key={s.id}>
              <button type="button" onClick={() => setEditing(s)} className="flex min-h-16 w-full items-center gap-3 px-4 py-2.5 text-left transition-colors hover:bg-raised/60">
                <SubjectBar subject={s} className={cx('my-1', !s.tracked && 'opacity-40')} />
                <span className="min-w-0 flex-1">
                  <span className={cx('block truncate text-[15px] font-semibold tracking-[-0.015em]', !s.tracked && 'text-muted')}>{s.name}</span>
                  {(s.code || s.group || !s.tracked) && (
                    <span className="block truncate text-[13px] text-muted">
                      {[s.code, s.group && `${groupLabel(s.group)} option`, !s.tracked && 'not tracked'].filter(Boolean).join(' · ')}
                    </span>
                  )}
                </span>
                <Icon name="pencil" size={16} className="text-muted" />
              </button>
            </li>
          ))}
        </ul>
      )}

      {editing && (
        <SubjectSheet
          key={editing.id}
          initial={editing}
          isNew={isNew}
          groups={electiveGroups(data.subjects)}
          onClose={() => setEditing(null)}
          onSave={(s) => {
            saveSubject(uid, s);
            setEditing(null);
          }}
          onDelete={() => {
            const used = data.timetables.some((t) => t.slots.some((x) => x.subjectRef === editing.id)) || Object.values(data.days).some((d) => d.entries.some((e) => e.actualSubjectId === editing.id || e.scheduledRef === editing.id));
            if (!confirm(used ? 'This subject is used in your timetable or logged days. Those periods will show as “Unknown subject”. Delete anyway?' : 'Delete this subject?')) return;
            deleteSubject(uid, editing.id);
            setEditing(null);
          }}
        />
      )}
    </Section>
  );
}

function SubjectSheet({ initial, isNew, groups, onClose, onSave, onDelete }: { initial: Subject; isNew: boolean; groups: string[]; onClose: () => void; onSave: (s: Subject) => void; onDelete: () => void }) {
  const [s, setS] = useState(initial);
  const set = (p: Partial<Subject>) => setS({ ...s, ...p });
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Add subject' : 'Edit subject'}
      footer={
        <div className="flex gap-2">
          {!isNew && <Button variant="danger" size="lg" icon="trash" onClick={onDelete}>Delete</Button>}
          <CtaButton
            className="flex-1"
            label="Save subject"
            icon="check"
            tone={s.name.trim() ? 'ink' : 'quiet'}
            disabled={!s.name.trim()}
            onClick={() => onSave({ ...s, name: s.name.trim(), code: s.code.trim(), short: s.short.trim() || s.name.trim(), group: s.group?.trim() || null })}
          />
        </div>
      }
    >
      <div className="space-y-4">
        <Field label="Name">
          <input className={inputClass} value={s.name} onChange={(e) => set({ name: e.target.value })} placeholder="e.g. Data Structures" />
        </Field>
        <Field label="Subject code" hint="Optional. Shown with the subject when filled in.">
          <input className={inputClass} value={s.code} onChange={(e) => set({ code: e.target.value })} placeholder="e.g. CS201" autoCapitalize="characters" />
        </Field>
        <Field label="Short name" hint="Used where space is tight. Defaults to the name.">
          <input className={inputClass} value={s.short} onChange={(e) => set({ short: e.target.value })} placeholder="e.g. DS" />
        </Field>
        <Field label="Elective group" hint="Leave empty for a core subject. Options of the same group share a timetable placeholder.">
          <input className={inputClass} list="groups" value={s.group ?? ''} onChange={(e) => set({ group: e.target.value.toUpperCase().replace(/\s+/g, '_') || null })} placeholder="e.g. ELECTIVE_1" />
          <datalist id="groups">
            {groups.map((g) => <option key={g} value={g} />)}
          </datalist>
        </Field>
        <div>
          <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">Colour</span>
          <div className="flex flex-wrap gap-2">
            {PALETTE.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={`Colour ${c}`}
                aria-pressed={s.color === c}
                onClick={() => set({ color: c })}
                className={cx('press size-10 rounded-full ring-offset-2 ring-offset-surface', s.color === c && 'ring-2 ring-fg')}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
        <Toggle checked={s.tracked} onChange={(tracked) => set({ tracked })} label="Track attendance" description="Untracked subjects (like Activity) don’t appear on the dashboard." />
      </div>
    </Sheet>
  );
}

// ───────────────────────────── Pauses ─────────────────────────────

function PausesSection() {
  const { uid, data, today } = useData();
  const [open, setOpen] = useState(false);
  const [p, setP] = useState<Pause>({ id: '', from: today, to: today, label: '' });
  const valid = isDateStr(p.from) && isDateStr(p.to) && p.from <= p.to;
  const pauses = [...data.pauses].sort((a, b) => a.from.localeCompare(b.from));
  return (
    <Section
      id="pauses"
      title="Attendance pauses"
      description="Date ranges where nothing counts, e.g. the week before exams."
      action={<Button size="sm" icon="plus" onClick={() => { setP({ id: newId(uid, 'pauses'), from: today, to: today, label: '' }); setOpen(true); }}>Add</Button>}
    >
      {pauses.length === 0 ? (
        <Empty title="No pauses" />
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {pauses.map((x) => (
            <li key={x.id} className="flex min-h-16 items-center gap-3 pr-2 pl-4">
              <span className="flex size-9 items-center justify-center rounded-full bg-paused-soft text-paused">
                <Icon name="pause" size={18} />
              </span>
              <span className="flex-1">
                <span className="block text-[15px] font-semibold tracking-[-0.015em]">{x.label || 'Pause'}</span>
                <span className="block text-[13px] text-muted tnum">
                  {formatDate(x.from)} – {formatDate(x.to)}
                </span>
              </span>
              <IconButton icon="trash" label="Delete pause" onClick={() => confirm('Delete this pause?') && deletePause(uid, x.id)} />
            </li>
          ))}
        </ul>
      )}
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title="Add a pause"
        footer={<CtaButton label="Save pause" icon="check" tone={valid ? 'ink' : 'quiet'} disabled={!valid} onClick={() => { savePause(uid, { ...p, label: p.label.trim() }); setOpen(false); }} />}
      >
        <div className="space-y-4">
          <Field label="Label">
            <input className={inputClass} value={p.label} placeholder="e.g. Before Internal 1" onChange={(e) => setP({ ...p, label: e.target.value })} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="From">
              <DateField label="From" value={p.from} onChange={(d) => setP({ ...p, from: d ?? '' })} />
            </Field>
            <Field label="To" hint={valid ? undefined : '“To” must be on or after “From”.'}>
              <DateField label="To" value={p.to} onChange={(d) => setP({ ...p, to: d ?? '' })} />
            </Field>
          </div>
        </div>
      </Sheet>
    </Section>
  );
}

// ───────────────────────────── Portal sync ─────────────────────────────

function BaselinesSection() {
  const { uid, data, today } = useData();
  const tracked = data.subjects.filter((s) => s.tracked);
  const blank = (): Baseline => ({ id: newId(uid, 'baselines'), subjectId: tracked[0]?.id ?? '', window: 'sem', asOfDate: today, held: 0, attended: 0 });
  const [b, setB] = useState<Baseline | null>(null);
  const byId = new Map(data.subjects.map((s) => [s.id, s]));
  const list = [...data.baselines].sort((x, y) => y.asOfDate.localeCompare(x.asOfDate));
  const err = b && (b.attended > b.held ? 'Attended can’t be more than held.' : !b.subjectId ? 'Pick a subject.' : !isDateStr(b.asOfDate) ? 'Pick a date.' : null);

  return (
    <Section
      id="portal"
      title="Portal sync"
      description="Copy the official numbers from the college portal. Stats then use them plus whatever you log after that date."
      action={<Button size="sm" icon="plus" onClick={() => setB(blank())} disabled={tracked.length === 0}>Add</Button>}
    >
      {list.length === 0 ? (
        <Empty title="Not synced yet" />
      ) : (
        <ul className="card divide-y divide-line overflow-hidden">
          {list.map((x) => {
            const s = byId.get(x.subjectId);
            return (
              <li key={x.id} className="flex min-h-16 items-center gap-3 pr-2 pl-4">
                <SubjectBar subject={s} className="my-3.5" />
                <button type="button" className="min-w-0 flex-1 py-2 text-left" onClick={() => setB(x)}>
                  <span className="block truncate text-[15px] font-semibold tracking-[-0.015em]">{s?.name ?? 'Unknown subject'}</span>
                  <span className="block text-[13px] text-muted tnum">
                    {WINDOW_LABEL[x.window]} · {x.attended}/{x.held} as of {formatDate(x.asOfDate)}
                  </span>
                </button>
                <IconButton icon="trash" label="Delete sync" onClick={() => confirm('Delete this portal sync?') && deleteBaseline(uid, x.id)} />
              </li>
            );
          })}
        </ul>
      )}
      <Sheet
        open={b !== null}
        onClose={() => setB(null)}
        title="Portal sync"
        footer={<CtaButton label="Save" icon="check" tone={err ? 'quiet' : 'ink'} disabled={!!err} onClick={() => { if (b) saveBaseline(uid, b); setB(null); }} />}
      >
        {b && (
          <div className="space-y-4">
            <Field label="Subject">
              <select className={inputClass} value={b.subjectId} onChange={(e) => setB({ ...b, subjectId: e.target.value })}>
                {tracked.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
              </select>
            </Field>
            <div>
              <span className="mb-1.5 block px-1 text-[13px] font-medium text-muted">Window</span>
              <Segmented<WindowKey> label="Window" value={b.window} onChange={(w) => setB({ ...b, window: w })} options={WINDOWS.map((w) => ({ value: w, label: WINDOW_LABEL[w] }))} />
            </div>
            <Field label="As of date" hint="Days you logged on or before this date are ignored for this subject and window.">
              <DateField label="As of date" value={b.asOfDate} onChange={(d) => setB({ ...b, asOfDate: d ?? '' })} />
            </Field>
            <div className="grid grid-cols-2 gap-3">
              <NumberField label="Held" value={b.held} onChange={(held) => setB({ ...b, held })} />
              <NumberField label="Attended" value={b.attended} onChange={(attended) => setB({ ...b, attended })} />
            </div>
            {err && <p className="text-sm text-short">{err}</p>}
          </div>
        )}
      </Sheet>
    </Section>
  );
}

function NumberField({ label, value, onChange }: { label: string; value: number; onChange: (n: number) => void }) {
  return (
    <Field label={label}>
      <input type="number" inputMode="numeric" min={0} className={inputClass} value={value} onChange={(e) => onChange(Math.max(0, Math.floor(e.target.valueAsNumber || 0)))} />
    </Field>
  );
}

// ───────────────────────────── Theme ─────────────────────────────

function ThemeSection() {
  const [pref, setPref] = useState<ThemePref>(getThemePref);
  const options: Array<{ value: ThemePref; label: ReactNode }> = [
    { value: 'system', label: 'System' },
    { value: 'light', label: 'Light' },
    { value: 'dark', label: 'Dark' },
  ];
  return (
    <Section title="Appearance">
      <Segmented label="Theme" value={pref} options={options} onChange={(p) => { setPref(p); setThemePref(p); }} />
    </Section>
  );
}
