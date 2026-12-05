import { useMemo, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { electiveGroups, resolveRef, semesterStart, versionFor, type Slot, type Subject, type TimetableVersion } from '../lib/attendance';
import { formatDate, isDateStr, WEEKDAY_LONG, WEEKDAY_SHORT, type DateStr } from '../lib/dates';
import { ImportError, makeTimetableBundle, parseTimetableBundle } from '../lib/io';
import { useData } from '../data/store';
import { deleteTimetable, importTimetableBundle, newId, saveProfile, saveTimetable } from '../data/repo';
import { notify } from '../data/notify';
import { downloadJson, pickJsonFile } from '../data/files';
import seed from '../../seed/s8-csa.json';
import { Icon } from '../components/icons';
import { Button, CtaButton, DateField, Empty, Field, FrostChip, HeroBar, HeroTitle, IconButton, Pill, Screen, Sheet, Stepper, SubjectDot, inputClass, plural } from '../components/ui';
import { groupLabel } from './labels';

// ───────────────────────────── Versions list ─────────────────────────────

export function TimetableListScreen() {
  const { uid, data, today } = useData();
  const navigate = useNavigate();
  const [newOpen, setNewOpen] = useState<null | { copyFrom: TimetableVersion | null }>(null);
  const versions = [...data.timetables].sort((a, b) => b.effectiveFrom.localeCompare(a.effectiveFrom));
  const active = versionFor(today, data.timetables);
  const earliestId = versions[versions.length - 1]?.id;

  const runImport = (text: string | object) => {
    try {
      const bundle = parseTimetableBundle(text);
      const defaultFrom = semesterStart(data) ?? today;
      const clash = bundle.timetables.some((t) => data.timetables.some((v) => v.effectiveFrom === (t.effectiveFrom ?? defaultFrom)));
      if (clash && !confirm('A version with the same effective-from date exists and will be replaced. Past attendance is not affected. Continue?')) return;
      importTimetableBundle(uid, bundle, defaultFrom, data.timetables);
      // Keep existing elective choices; fill in any groups not chosen yet.
      const choices = { ...bundle.suggestedChoices, ...data.electiveChoices };
      saveProfile(uid, { electiveChoices: choices });
      notify(`Imported ${plural(bundle.timetables.length, 'timetable version')} and ${plural(bundle.subjects.length, 'subject')}`, 'success');
    } catch (e) {
      notify(e instanceof ImportError ? e.message : `Import failed: ${(e as Error).message}`, 'error');
    }
  };

  return (
    <Screen
      hero={
        <>
          <HeroBar title={active ? `In use: ${active.name || 'Timetable'}` : 'No timetable in use'} />
          <HeroTitle sub="Each date uses the latest version that started on or before it. Changing the timetable never rewrites days you’ve already logged.">
            Timetable
          </HeroTitle>
          <div className="mt-4 flex flex-wrap gap-2">
            <FrostChip icon="timetable">{plural(versions.length, 'version')}</FrostChip>
            <FrostChip>{plural(data.subjects.length, 'subject')}</FrostChip>
          </div>
        </>
      }
    >
      <div className="space-y-2.5">
        {versions.length === 0 && <Empty title="No timetable yet">Create one, load the S8 CS A timetable, or import a friend’s file.</Empty>}
        {versions.map((v) => (
          <Link
            key={v.id}
            to={`/timetable/${v.id}`}
            className="press card flex min-h-18 items-center gap-3 px-4 py-3.5"
          >
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="truncate text-[16px] font-semibold tracking-[-0.02em]">{v.name || 'Timetable'}</span>
                {active?.id === v.id && <Pill tone="bg-accent-soft text-accent">In use today</Pill>}
                {v.effectiveFrom > today && <Pill tone="bg-raised text-muted">Upcoming</Pill>}
              </span>
              <span className="mt-0.5 block text-[13px] text-muted tnum">
                From {formatDate(v.effectiveFrom)}
                {v.id === earliestId && versions.length > 1 && ' (and any earlier date)'} · {plural(v.slots.length, 'slot')}
              </span>
            </span>
            <span className="flex size-10 items-center justify-center rounded-full bg-raised">
              <Icon name="arrowRight" size={18} />
            </span>
          </Link>
        ))}
      </div>

      <div className="mt-5 grid grid-cols-2 gap-2">
        <Button icon="plus" variant="surface" onClick={() => setNewOpen({ copyFrom: null })}>
          New version
        </Button>
        <Button icon="copy" variant="surface" disabled={!active} onClick={() => setNewOpen({ copyFrom: active })}>
          Duplicate current
        </Button>
        <Button icon="upload" variant="surface" onClick={async () => { const t = await pickJsonFile(); if (t) runImport(t); }}>
          Import JSON
        </Button>
        <Button
          icon="download"
          variant="surface"
          disabled={versions.length === 0}
          onClick={() => downloadJson('timetable.json', makeTimetableBundle(data.subjects, data.timetables, data.electiveChoices, undefined, data.semester))}
        >
          Export JSON
        </Button>
      </div>
      <Button variant="ghost" className="mt-2 w-full" onClick={() => runImport(seed)}>
        Load S8 CS A timetable
      </Button>

      <p className="mt-6 px-1 text-sm text-muted">
        Subjects and electives are managed in{' '}
        <Link to="/settings#subjects" className="text-accent underline underline-offset-4">
          Settings
        </Link>
        . Export shares subjects, electives and every version, so classmates can import it and pick their own electives.
      </p>

      <NewVersionSheet
        open={newOpen !== null}
        copyFrom={newOpen?.copyFrom ?? null}
        existing={data.timetables}
        defaultDate={today}
        onClose={() => setNewOpen(null)}
        onCreate={(effectiveFrom, name) => {
          const v: TimetableVersion = { id: newId(uid, 'timetables'), name, effectiveFrom, slots: newOpen?.copyFrom ? structuredClone(newOpen.copyFrom.slots) : [] };
          saveTimetable(uid, v);
          setNewOpen(null);
          navigate(`/timetable/${v.id}`);
        }}
      />
    </Screen>
  );
}

function NewVersionSheet({
  open,
  copyFrom,
  existing,
  defaultDate,
  onClose,
  onCreate,
}: {
  open: boolean;
  copyFrom: TimetableVersion | null;
  existing: TimetableVersion[];
  defaultDate: DateStr;
  onClose: () => void;
  onCreate: (effectiveFrom: DateStr, name: string) => void;
}) {
  const [date, setDate] = useState(defaultDate);
  const [name, setName] = useState('');
  const taken = existing.some((v) => v.effectiveFrom === date);
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title={copyFrom ? 'Duplicate timetable' : 'New timetable version'}
      footer={
        <CtaButton
          label="Create"
          icon="plus"
          tone={!isDateStr(date) || taken ? 'quiet' : 'ink'}
          disabled={!isDateStr(date) || taken}
          onClick={() => onCreate(date, name.trim() || (copyFrom ? `${copyFrom.name || 'Timetable'} (edited)` : 'Timetable'))}
        />
      }
    >
      <div className="space-y-4">
        <Field label="Effective from" hint={taken ? 'Another version already starts on this date.' : 'Dates from this day on use this version.'}>
          <DateField label="Effective from" value={date} onChange={(d) => setDate(d ?? '')} />
        </Field>
        <Field label="Name (optional)">
          <input className={inputClass} value={name} placeholder="e.g. After mid-sem change" onChange={(e) => setName(e.target.value)} />
        </Field>
        {copyFrom && <p className="text-sm text-muted">Starts as a copy of “{copyFrom.name || 'Timetable'}” ({plural(copyFrom.slots.length, 'slot')}).</p>}
      </div>
    </Sheet>
  );
}

// ───────────────────────────── Grid editor ─────────────────────────────

export function TimetableEditorScreen() {
  const { id } = useParams();
  const { uid, data } = useData();
  const navigate = useNavigate();
  const v = data.timetables.find((t) => t.id === id);
  const [editing, setEditing] = useState<{ index: number | null; slot: Slot } | null>(null);
  const [extraPeriods, setExtraPeriods] = useState<number[]>([]);
  const subjectsById = useMemo(() => new Map(data.subjects.map((s) => [s.id, s])), [data.subjects]);

  if (!v) return <Navigate to="/timetable" replace />;

  const periods = [...new Set([...v.slots.map((s) => s.period), ...extraPeriods, 1, 2, 3, 4])].sort((a, b) => a - b);
  const days = [1, 2, 3, 4, 5, 6, ...(v.slots.some((s) => s.day === 7) ? [7] : [])];
  const update = (patch: Partial<TimetableVersion>) => saveTimetable(uid, { ...v, ...patch });
  const dateTaken = (d: string) => data.timetables.some((t) => t.id !== v.id && t.effectiveFrom === d);

  /** Times for a new slot: copy from the same period on another day, preferring a similar weekday. */
  const guessTimes = (day: number, period: number) => {
    const same = v.slots.filter((s) => s.period === period);
    const pick = same.find((s) => (day === 5) === (s.day === 5)) ?? same[0];
    return pick ? { start: pick.start, end: pick.end } : { start: '', end: '' };
  };

  return (
    <Screen
      hero={
        <>
          <HeroBar
            back="/timetable"
            title={<span className="tnum">From {formatDate(v.effectiveFrom)}</span>}
            actions={
              <>
                <IconButton
                  tone="frost"
                  icon="download"
                  label="Export this version"
                  onClick={() => downloadJson('timetable.json', makeTimetableBundle(data.subjects, [v], data.electiveChoices, v.name, data.semester))} />
                <IconButton
                  tone="frost"
                  icon="trash"
                  label="Delete this version"
                  onClick={() => {
                    if (!confirm('Delete this timetable version? Days already logged keep their periods.')) return;
                    deleteTimetable(uid, v.id);
                    navigate('/timetable');
                  }}
                />
              </>
            }
          />
          <HeroTitle>{v.name || 'Timetable'}</HeroTitle>
          <div className="mt-4 flex flex-wrap gap-2">
            <FrostChip icon="timetable">{plural(v.slots.length, 'slot')}</FrostChip>
          </div>
        </>
      }
    >
      <div className="card grid grid-cols-2 gap-3 p-4">
        <Field label="Name">
          <input className={inputClass} defaultValue={v.name ?? ''} onBlur={(e) => e.target.value !== (v.name ?? '') && update({ name: e.target.value })} />
        </Field>
        <Field label="Effective from">
          <DateField
            label="Effective from"
            value={v.effectiveFrom}
            onChange={(d) => {
              if (!d || !isDateStr(d)) return;
              if (dateTaken(d)) return notify('Another version already starts on that date.', 'error');
              update({ effectiveFrom: d });
            }}
          />
        </Field>
      </div>

      <div className="card mt-3 overflow-x-auto p-2">
        <table className="w-max border-separate border-spacing-1">
          <thead>
            <tr>
              <th className="w-12" />
              {periods.map((p) => (
                <th key={p} className="min-w-[5.5rem] px-1 pt-1 text-left text-xs font-medium text-muted">
                  P{p}
                </th>
              ))}
              <th>
                <IconButton icon="plus" tone="raised" label="Add a period column" onClick={() => setExtraPeriods([...extraPeriods, Math.max(...periods) + 1])} className="size-9" />
              </th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day}>
                <th scope="row" className="pr-1 pl-2 text-left text-sm font-medium text-muted">
                  {WEEKDAY_SHORT[day]}
                </th>
                {periods.map((p) => {
                  const index = v.slots.findIndex((s) => s.day === day && s.period === p);
                  const slot = index >= 0 ? v.slots[index] : null;
                  if (!slot)
                    return (
                      <td key={p}>
                        <button
                          type="button"
                          aria-label={`Add ${WEEKDAY_LONG[day]} period ${p}`}
                          onClick={() => setEditing({ index: null, slot: { day, period: p, ...guessTimes(day, p), subjectRef: null, weight: 1 } })}
                          className="press flex h-16 w-full items-center justify-center rounded-2xl border border-dashed border-muted/30 text-muted/70 hover:border-muted/60 hover:text-fg"
                        >
                          <Icon name="plus" size={16} />
                        </button>
                      </td>
                    );
                  const resolved = resolveRef(slot.subjectRef, data.subjects, data.electiveChoices);
                  const subj = slot.subjectRef ? subjectsById.get(slot.subjectRef) : undefined;
                  const isGroup = !subj && !!slot.subjectRef;
                  const color = resolved ? subjectsById.get(resolved)?.color : undefined;
                  return (
                    <td key={p}>
                      <button
                        type="button"
                        onClick={() => setEditing({ index, slot })}
                        className="press flex h-16 w-full flex-col justify-center rounded-2xl px-2.5 text-left hover:brightness-[0.98]"
                        style={{ background: color ? `color-mix(in oklch, ${color} 14%, var(--surface))` : 'var(--raised)' }}
                      >
                        <span className="flex items-center gap-1.5 text-[13px] font-medium">
                          {color && <SubjectDot color={color} className="size-2" />}
                          <span className="truncate">{subj ? subj.short || subj.name : isGroup ? groupLabel(slot.subjectRef!) : '—'}</span>
                        </span>
                        <span className="mt-0.5 text-[11px] text-muted tnum">
                          {slot.start || '--:--'}
                          {slot.weight !== 1 && ` · ×${slot.weight}`}
                        </span>
                      </button>
                    </td>
                  );
                })}
                <td />
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="mt-3 px-1 text-sm text-muted">Tap a slot to edit it, or an empty cell to add one. Elective placeholders show the group name.</p>

      {editing && (
        <SlotSheet
          key={`${editing.index}-${editing.slot.day}-${editing.slot.period}`}
          initial={editing.slot}
          isNew={editing.index === null}
          subjects={data.subjects}
          onClose={() => setEditing(null)}
          onDelete={() => {
            update({ slots: v.slots.filter((_, i) => i !== editing.index) });
            setEditing(null);
          }}
          onSave={(slot) => {
            const others = v.slots.filter((s, i) => i !== editing.index && !(s.day === slot.day && s.period === slot.period));
            update({ slots: [...others, slot].sort((a, b) => a.day - b.day || a.period - b.period) });
            setEditing(null);
          }}
        />
      )}
    </Screen>
  );
}

export function SubjectRefSelect({ value, onChange, subjects, id }: { value: string | null; onChange: (v: string | null) => void; subjects: Subject[]; id?: string }) {
  const groups = electiveGroups(subjects);
  const core = subjects.filter((s) => !s.group);
  const options = subjects.filter((s) => s.group);
  return (
    <select id={id} className={inputClass} value={value ?? ''} onChange={(e) => onChange(e.target.value || null)}>
      <option value="">— No subject —</option>
      {groups.length > 0 && (
        <optgroup label="Elective placeholders (each person’s choice)">
          {groups.map((g) => (
            <option key={g} value={g}>
              {groupLabel(g)}
            </option>
          ))}
        </optgroup>
      )}
      <optgroup label="Subjects">
        {[...core, ...options].map((s) => (
          <option key={s.id} value={s.id}>
            {s.name}
            {s.group ? ` (${groupLabel(s.group)} option)` : ''}
          </option>
        ))}
      </optgroup>
    </select>
  );
}

function SlotSheet({
  initial,
  isNew,
  subjects,
  onClose,
  onSave,
  onDelete,
}: {
  initial: Slot;
  isNew: boolean;
  subjects: Subject[];
  onClose: () => void;
  onSave: (s: Slot) => void;
  onDelete: () => void;
}) {
  const [s, setS] = useState<Slot>(initial);
  const set = (patch: Partial<Slot>) => setS({ ...s, ...patch });
  return (
    <Sheet
      open
      onClose={onClose}
      title={isNew ? 'Add slot' : 'Edit slot'}
      footer={
        <div className="flex gap-2">
          {!isNew && (
            <Button variant="danger" size="lg" icon="trash" onClick={onDelete}>
              Delete
            </Button>
          )}
          <CtaButton className="flex-1" label="Save slot" icon="check" onClick={() => onSave(s)} />
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Day">
            <select className={inputClass} value={s.day} onChange={(e) => set({ day: Number(e.target.value) })}>
              {[1, 2, 3, 4, 5, 6, 7].map((d) => (
                <option key={d} value={d}>
                  {WEEKDAY_LONG[d]}
                </option>
              ))}
            </select>
          </Field>
          <Field label="Period number">
            <input type="number" inputMode="numeric" min={0} className={inputClass} value={s.period} onChange={(e) => set({ period: Math.max(0, Number(e.target.value) || 0) })} />
          </Field>
          <Field label="Starts">
            <input type="time" className={inputClass} value={s.start} onChange={(e) => set({ start: e.target.value })} />
          </Field>
          <Field label="Ends">
            <input type="time" className={inputClass} value={s.end} onChange={(e) => set({ end: e.target.value })} />
          </Field>
        </div>
        <Field label="Subject" hint="Use an elective placeholder so classmates with different electives can share this timetable.">
          <SubjectRefSelect value={s.subjectRef} onChange={(v) => set({ subjectRef: v })} subjects={subjects} />
        </Field>
        <div className="flex items-center justify-between gap-3">
          <span>
            <span className="block text-[15px]">Counts as</span>
            <span className="block text-sm text-muted">e.g. a 2-hour lab block marked as 2 periods</span>
          </span>
          <Stepper label="periods" value={s.weight} min={1} max={6} onChange={(w) => set({ weight: w })} />
        </div>
      </div>
    </Sheet>
  );
}

