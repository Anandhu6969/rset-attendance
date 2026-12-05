/**
 * JSON import/export formats (pure: validation and conversion only, no I/O).
 *
 *  - Timetable bundle ("rset-timetable"): subjects + timetable versions. Shared between friends.
 *  - Full backup ("rset-attendance-backup"): everything a user has.
 */
import { isDateStr, type DateStr } from './dates';
import {
  DEFAULT_SETTINGS,
  EMPTY_SEMESTER,
  WINDOWS,
  type Baseline,
  type DayEntry,
  type DayRecord,
  type Pause,
  type Semester,
  type Settings,
  type Slot,
  type Subject,
  type TimetableVersion,
  type WindowKey,
} from './attendance';

export interface TimetableBundle {
  format: 'rset-timetable';
  version: 1;
  name?: string;
  subjects: Subject[];
  /** Pre-selected elective options (the person who shared it). Others can change them. */
  suggestedChoices?: Record<string, string>;
  /** Semester dates known when the file was made (any may be missing). */
  suggestedSemester?: Partial<Semester>;
  /** effectiveFrom may be null, meaning "from semester start". */
  timetables: Array<Omit<TimetableVersion, 'id' | 'effectiveFrom'> & { effectiveFrom: DateStr | null }>;
}

export interface Profile {
  /** True once first-time setup is done (semester dates may still be unset). */
  onboarded: boolean;
  settings: Settings;
  semester: Semester;
  electiveChoices: Record<string, string>;
}

export interface Backup {
  format: 'rset-attendance-backup';
  version: 1;
  exportedAt: string;
  profile: Profile;
  subjects: Subject[];
  timetables: TimetableVersion[];
  days: DayRecord[];
  pauses: Pause[];
  baselines: Baseline[];
}

export class ImportError extends Error {}

// ───────────────────────── small validators ─────────────────────────

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const TIME_RE = /^\d{1,2}:\d{2}$/;
const ID_RE = /^[A-Za-z0-9_-]{1,64}$/;

function fail(msg: string): never {
  throw new ImportError(msg);
}
function str(v: unknown, where: string): string {
  if (typeof v !== 'string') fail(`${where}: expected text`);
  return v;
}
function num(v: unknown, where: string, min = 0): number {
  if (typeof v !== 'number' || !Number.isFinite(v) || v < min) fail(`${where}: expected a number ≥ ${min}`);
  return v;
}
function date(v: unknown, where: string): DateStr {
  if (!isDateStr(v)) fail(`${where}: expected a date YYYY-MM-DD`);
  return v;
}
function arr(v: unknown, where: string): unknown[] {
  if (!Array.isArray(v)) fail(`${where}: expected a list`);
  return v;
}
function id(v: unknown, where: string): string {
  const s = str(v, where);
  if (!ID_RE.test(s)) fail(`${where}: ids may only contain letters, digits, "-" and "_"`);
  return s;
}

export function parseSubject(v: unknown, where = 'subject'): Subject {
  if (!isObj(v)) fail(`${where}: expected an object`);
  return {
    id: id(v.id, `${where}.id`),
    code: str(v.code ?? '', `${where}.code`),
    name: str(v.name, `${where}.name`),
    short: str(v.short ?? v.name, `${where}.short`),
    color: typeof v.color === 'string' ? v.color : '#94a3b8',
    group: v.group == null || v.group === '' ? null : str(v.group, `${where}.group`),
    tracked: v.tracked === undefined ? true : Boolean(v.tracked),
  };
}

export function parseSlot(v: unknown, where = 'slot'): Slot {
  if (!isObj(v)) fail(`${where}: expected an object`);
  const day = num(v.day, `${where}.day`, 1);
  if (day > 7 || !Number.isInteger(day)) fail(`${where}.day: expected 1 (Mon) … 7 (Sun)`);
  const start = str(v.start ?? '', `${where}.start`);
  const end = str(v.end ?? '', `${where}.end`);
  if (start && !TIME_RE.test(start)) fail(`${where}.start: expected HH:MM`);
  if (end && !TIME_RE.test(end)) fail(`${where}.end: expected HH:MM`);
  return {
    day,
    period: num(v.period, `${where}.period`, 0),
    start,
    end,
    subjectRef: v.subjectRef == null || v.subjectRef === '' ? null : str(v.subjectRef, `${where}.subjectRef`),
    weight: v.weight === undefined ? 1 : num(v.weight, `${where}.weight`, 0),
  };
}

function parseEntry(v: unknown, where: string): DayEntry {
  if (!isObj(v)) fail(`${where}: expected an object`);
  const status = v.status;
  if (status !== 'present' && status !== 'absent' && status !== 'cancelled') fail(`${where}.status: invalid`);
  return {
    period: num(v.period, `${where}.period`, 0),
    scheduledRef: v.scheduledRef == null ? null : str(v.scheduledRef, `${where}.scheduledRef`),
    actualSubjectId: v.actualSubjectId == null ? null : str(v.actualSubjectId, `${where}.actualSubjectId`),
    status,
    weight: v.weight === undefined ? 1 : num(v.weight, `${where}.weight`, 0),
    extra: Boolean(v.extra),
    ...(typeof v.start === 'string' ? { start: v.start } : {}),
    ...(typeof v.end === 'string' ? { end: v.end } : {}),
  };
}

function parseDay(v: unknown, where: string): DayRecord {
  if (!isObj(v)) fail(`${where}: expected an object`);
  const followsDay = v.followsDay == null ? null : num(v.followsDay, `${where}.followsDay`, 1);
  return {
    date: date(v.date, `${where}.date`),
    confirmed: Boolean(v.confirmed),
    holiday: Boolean(v.holiday),
    followsDay,
    entries: arr(v.entries ?? [], `${where}.entries`).map((e, i) => parseEntry(e, `${where}.entries[${i}]`)),
  };
}

function parsePause(v: unknown, where: string): Pause {
  if (!isObj(v)) fail(`${where}: expected an object`);
  const from = date(v.from, `${where}.from`);
  const to = date(v.to, `${where}.to`);
  if (to < from) fail(`${where}: "to" is before "from"`);
  return { id: id(v.id, `${where}.id`), from, to, label: typeof v.label === 'string' ? v.label : '' };
}

function parseBaseline(v: unknown, where: string): Baseline {
  if (!isObj(v)) fail(`${where}: expected an object`);
  if (!WINDOWS.includes(v.window as WindowKey)) fail(`${where}.window: expected int1, int2 or sem`);
  const held = num(v.held, `${where}.held`);
  const attended = num(v.attended, `${where}.attended`);
  if (attended > held) fail(`${where}: attended is more than held`);
  return {
    id: id(v.id, `${where}.id`),
    subjectId: str(v.subjectId, `${where}.subjectId`),
    window: v.window as WindowKey,
    asOfDate: date(v.asOfDate, `${where}.asOfDate`),
    held,
    attended,
  };
}

export function parseSettings(v: unknown): Settings {
  if (!isObj(v)) return DEFAULT_SETTINGS;
  const c = isObj(v.cutoffs) ? v.cutoffs : {};
  const cut = (k: WindowKey) =>
    typeof c[k] === 'number' && c[k] >= 0 && c[k] <= 100 ? (c[k] as number) : DEFAULT_SETTINGS.cutoffs[k];
  return { cutoffs: { int1: cut('int1'), int2: cut('int2'), sem: cut('sem') }, rounding: Boolean(v.rounding) };
}

/** Every semester date is optional: anything that isn't a valid date becomes null. */
export function parseSemester(v: unknown): Semester {
  if (!isObj(v)) return { ...EMPTY_SEMESTER };
  const d = (x: unknown) => (isDateStr(x) ? x : null);
  return {
    startDate: d(v.startDate),
    internal1Date: d(v.internal1Date),
    internal2StartDate: d(v.internal2StartDate),
    internal2Date: d(v.internal2Date),
    semEndDate: d(v.semEndDate),
  };
}

function parsePartialSemester(v: unknown): Partial<Semester> | undefined {
  if (!isObj(v)) return undefined;
  const out: Partial<Semester> = {};
  for (const [k, x] of Object.entries(parseSemester(v)) as Array<[keyof Semester, DateStr | null]>) if (x) out[k] = x;
  return Object.keys(out).length ? out : undefined;
}

/** Older profiles had no `onboarded` flag but always had all four dates. */
export function parseOnboarded(p: Record<string, unknown>): boolean {
  if (typeof p.onboarded === 'boolean') return p.onboarded;
  const s = parseSemester(p.semester);
  return !!(s.startDate && s.internal1Date && s.internal2Date && s.semEndDate);
}

// ───────────────────────────── Timetable ─────────────────────────────

export function parseTimetableBundle(input: unknown): TimetableBundle {
  const v = typeof input === 'string' ? safeJson(input) : input;
  if (!isObj(v) || v.format !== 'rset-timetable') fail('This is not a timetable file (format must be "rset-timetable").');
  const subjects = arr(v.subjects, 'subjects').map((s, i) => parseSubject(s, `subjects[${i}]`));
  const ids = new Set<string>();
  for (const s of subjects) {
    if (ids.has(s.id)) fail(`Duplicate subject id "${s.id}"`);
    ids.add(s.id);
  }
  const timetables = arr(v.timetables, 'timetables').map((t, i) => {
    if (!isObj(t)) fail(`timetables[${i}]: expected an object`);
    return {
      name: typeof t.name === 'string' ? t.name : undefined,
      effectiveFrom: t.effectiveFrom == null ? null : date(t.effectiveFrom, `timetables[${i}].effectiveFrom`),
      slots: arr(t.slots, `timetables[${i}].slots`).map((s, j) => parseSlot(s, `timetables[${i}].slots[${j}]`)),
    };
  });
  if (timetables.length === 0) fail('The file has no timetable versions.');
  const suggestedChoices: Record<string, string> = {};
  if (isObj(v.suggestedChoices)) {
    for (const [g, sid] of Object.entries(v.suggestedChoices)) if (typeof sid === 'string' && ids.has(sid)) suggestedChoices[g] = sid;
  }
  const suggestedSemester = parsePartialSemester(v.suggestedSemester);
  return {
    format: 'rset-timetable',
    version: 1,
    name: typeof v.name === 'string' ? v.name : undefined,
    subjects,
    suggestedChoices,
    ...(suggestedSemester ? { suggestedSemester } : {}),
    timetables,
  };
}

export function makeTimetableBundle(
  subjects: readonly Subject[],
  timetables: readonly TimetableVersion[],
  electiveChoices: Record<string, string>,
  name?: string,
  semester?: Semester,
): TimetableBundle {
  const suggestedSemester = semester ? parsePartialSemester(semester) : undefined;
  return {
    format: 'rset-timetable',
    version: 1,
    ...(name ? { name } : {}),
    subjects: subjects.map((s) => ({ ...s })),
    suggestedChoices: { ...electiveChoices },
    ...(suggestedSemester ? { suggestedSemester } : {}),
    timetables: [...timetables]
      .sort((a, b) => a.effectiveFrom.localeCompare(b.effectiveFrom))
      .map((t) => ({ ...(t.name ? { name: t.name } : {}), effectiveFrom: t.effectiveFrom, slots: t.slots.map((s) => ({ ...s })) })),
  };
}

// ───────────────────────────── Backup ─────────────────────────────

export function parseBackup(input: unknown): Backup {
  const v = typeof input === 'string' ? safeJson(input) : input;
  if (!isObj(v) || v.format !== 'rset-attendance-backup') fail('This is not a backup file (format must be "rset-attendance-backup").');
  const p = isObj(v.profile) ? v.profile : {};
  const choices: Record<string, string> = {};
  if (isObj(p.electiveChoices)) for (const [k, s] of Object.entries(p.electiveChoices)) if (typeof s === 'string') choices[k] = s;
  return {
    format: 'rset-attendance-backup',
    version: 1,
    exportedAt: typeof v.exportedAt === 'string' ? v.exportedAt : '',
    profile: { onboarded: true, settings: parseSettings(p.settings), semester: parseSemester(p.semester), electiveChoices: choices },
    subjects: arr(v.subjects ?? [], 'subjects').map((s, i) => parseSubject(s, `subjects[${i}]`)),
    timetables: arr(v.timetables ?? [], 'timetables').map((t, i) => {
      if (!isObj(t)) fail(`timetables[${i}]: expected an object`);
      return {
        id: id(t.id, `timetables[${i}].id`),
        ...(typeof t.name === 'string' ? { name: t.name } : {}),
        effectiveFrom: date(t.effectiveFrom, `timetables[${i}].effectiveFrom`),
        slots: arr(t.slots, `timetables[${i}].slots`).map((s, j) => parseSlot(s, `timetables[${i}].slots[${j}]`)),
      };
    }),
    days: arr(v.days ?? [], 'days').map((d, i) => parseDay(d, `days[${i}]`)),
    pauses: arr(v.pauses ?? [], 'pauses').map((d, i) => parsePause(d, `pauses[${i}]`)),
    baselines: arr(v.baselines ?? [], 'baselines').map((d, i) => parseBaseline(d, `baselines[${i}]`)),
  };
}

function safeJson(text: string): unknown {
  try {
    return JSON.parse(text);
  } catch {
    fail('The file is not valid JSON.');
  }
}
